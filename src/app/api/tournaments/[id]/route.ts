import { NextRequest, NextResponse } from "next/server";
import { getCurrentUserLight } from "@/lib/auth";
import {
  ensureExtraTables,
  getSql,
  invalidateLeaderboardCache,
  invalidateTournamentCache,
  sampleGameCharactersFromDb,
} from "@/lib/db";
import {
  advanceTournamentMatchWinner,
  buildInitialBracket,
  createTournamentMatchRoom,
  syncTournamentRoomFinished,
  TOURNAMENT_THEME_PRESETS,
  type TournamentMatch,
  type TournamentParticipant,
  type TournamentRoundTheme,
} from "@/lib/tournament-engine";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const sql = getSql();
  if (!sql) {
    return NextResponse.json(
      { error: "DATABASE_URL belum dikonfigurasi." },
      { status: 503 }
    );
  }

  const user = await getCurrentUserLight();
  if (!user) {
    return NextResponse.json(
      { error: "Login Discord diperlukan untuk mengikuti turnamen." },
      { status: 401 }
    );
  }

  const { id } = await context.params;

  try {
    await ensureExtraTables();
    const rows = (await sql`
      SELECT id, title, status, max_players, round_themes, participants, bracket, champion_title
      FROM tournaments
      WHERE id = ${id}
      LIMIT 1
    `) as Array<{
      id: string;
      title: string;
      status: "OPEN" | "ACTIVE" | "FINISHED";
      max_players: number;
      round_themes: TournamentRoundTheme[];
      participants: TournamentParticipant[];
      bracket: TournamentMatch[];
      champion_title: string;
    }>;

    const trn = rows[0];
    if (!trn) {
      return NextResponse.json(
        { error: "Turnamen tidak ditemukan." },
        { status: 404 }
      );
    }

    const body = (await request.json()) as {
      action?: string;
      matchId?: string;
      winnerUserId?: string;
    };

    const participants = Array.isArray(trn.participants)
      ? [...trn.participants]
      : [];
    const maxPlayers: 4 | 8 | 16 =
      trn.max_players === 4 ? 4 : trn.max_players === 16 ? 16 : 8;

    switch (body.action) {
      case "register": {
        if (trn.status !== "OPEN") {
          return NextResponse.json(
            { error: "Pendaftaran turnamen sudah ditutup." },
            { status: 409 }
          );
        }
        if (participants.some((p) => p.userId === user.id)) {
          return NextResponse.json({ ok: true });
        }
        if (participants.length >= maxPlayers) {
          return NextResponse.json(
            { error: "Slot peserta turnamen sudah penuh." },
            { status: 409 }
          );
        }
        participants.push({
          userId: user.id,
          usernameSlug: user.usernameSlug,
          nickname: user.nickname,
          sigilId: user.sigilId,
          checkedIn: true,
          joinedAt: new Date().toISOString(),
        });
        await sql`
          UPDATE tournaments
          SET participants = ${JSON.stringify(participants)}::jsonb, updated_at = NOW()
          WHERE id = ${id}
        `;
        await invalidateTournamentCache();
        return NextResponse.json({ ok: true });
      }

      case "unregister": {
        if (trn.status !== "OPEN") {
          return NextResponse.json(
            { error: "Turnamen sudah berjalan." },
            { status: 409 }
          );
        }
        const nextList = participants.filter((p) => p.userId !== user.id);
        await sql`
          UPDATE tournaments
          SET participants = ${JSON.stringify(nextList)}::jsonb, updated_at = NOW()
          WHERE id = ${id}
        `;
        await invalidateTournamentCache();
        return NextResponse.json({ ok: true });
      }

      case "checkin": {
        if (trn.status !== "OPEN") {
          return NextResponse.json({ ok: true });
        }
        const idx = participants.findIndex((p) => p.userId === user.id);
        if (idx === -1) {
          return NextResponse.json(
            { error: "Daftar terlebih dahulu sebelum Check-In." },
            { status: 400 }
          );
        }
        participants[idx] = { ...participants[idx], checkedIn: true };
        await sql`
          UPDATE tournaments
          SET participants = ${JSON.stringify(participants)}::jsonb, updated_at = NOW()
          WHERE id = ${id}
        `;
        await invalidateTournamentCache();
        return NextResponse.json({ ok: true });
      }

      case "start_tournament": {
        if (user.role !== "SUPER_ADMIN") {
          return NextResponse.json(
            { error: "Hanya SUPER_ADMIN yang dapat memulai bracket." },
            { status: 403 }
          );
        }
        if (trn.status !== "OPEN") {
          return NextResponse.json(
            { error: "Bracket turnamen sudah dimulai." },
            { status: 409 }
          );
        }
        const checked = participants.filter((p) => p.checkedIn);
        const activePool = checked.length >= 2 ? checked : participants;
        if (activePool.length < 2) {
          return NextResponse.json(
            { error: "Minimal butuh 2 peserta terdaftar untuk memulai bracket." },
            { status: 400 }
          );
        }

        const bracket = buildInitialBracket(
          activePool,
          maxPlayers,
          Array.isArray(trn.round_themes) ? trn.round_themes : []
        );

        const themePoolCache = new Map<
          string,
          Awaited<ReturnType<typeof sampleGameCharactersFromDb>>
        >();
        for (const match of bracket) {
          if (match.status === "READY" && match.player1 && match.player2) {
            let pool = themePoolCache.get(match.themeId);
            if (!pool) {
              const preset =
                TOURNAMENT_THEME_PRESETS.find((t) => t.id === match.themeId) ??
                TOURNAMENT_THEME_PRESETS[0];
              pool =
                preset.seriesKeywords.length > 0
                  ? await sampleGameCharactersFromDb({
                      categories: preset.categories,
                      seriesKeywords: preset.seriesKeywords,
                      limit: 80,
                    })
                  : [];
              themePoolCache.set(match.themeId, pool);
            }
            match.roomCode = await createTournamentMatchRoom(
              sql,
              id,
              match,
              pool
            );
          }
        }

        await sql`
          UPDATE tournaments
          SET status = 'ACTIVE',
              bracket = ${JSON.stringify(bracket)}::jsonb,
              updated_at = NOW()
          WHERE id = ${id}
        `;
        await invalidateTournamentCache();
        return NextResponse.json({ ok: true });
      }

      case "force_winner": {
        if (user.role !== "SUPER_ADMIN") {
          return NextResponse.json(
            { error: "Hanya SUPER_ADMIN yang dapat menentukan pemenang walkover." },
            { status: 403 }
          );
        }
        if (!body.matchId || !body.winnerUserId) {
          return NextResponse.json(
            { error: "Match atau pemenang tidak valid." },
            { status: 400 }
          );
        }
        await advanceTournamentMatchWinner(
          sql,
          id,
          body.matchId,
          body.winnerUserId
        );
        await Promise.all([
          invalidateTournamentCache(),
          invalidateLeaderboardCache(),
        ]);
        return NextResponse.json({ ok: true });
      }

      case "sync_match": {
        const match = (trn.bracket ?? []).find((m) => m.id === body.matchId);
        if (match?.roomCode) {
          await syncTournamentRoomFinished(sql, id, match.id, match.roomCode);
          await invalidateTournamentCache();
        }
        return NextResponse.json({ ok: true });
      }

      default:
        return NextResponse.json(
          { error: "Aksi turnamen tidak dikenali." },
          { status: 400 }
        );
    }
  } catch {
    return NextResponse.json(
      { error: "Gagal memproses aksi turnamen." },
      { status: 500 }
    );
  }
}
