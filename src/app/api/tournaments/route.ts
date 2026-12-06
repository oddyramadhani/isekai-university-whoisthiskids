import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { ensureExtraTables, getSql } from "@/lib/db";
import {
  getRoundNamesForSize,
  TOURNAMENT_THEME_PRESETS,
  type TournamentMatch,
  type TournamentParticipant,
  type TournamentRoundTheme,
} from "@/lib/tournament-engine";

export async function GET() {
  const sql = getSql();
  const user = await getCurrentUser().catch(() => null);

  if (!sql) {
    return NextResponse.json({
      mode: "preview",
      user: null,
      themePresets: TOURNAMENT_THEME_PRESETS,
      tournaments: [],
    });
  }

  try {
    await ensureExtraTables();
    const rows = (await sql`
      SELECT id, title, status, max_players, round_themes, participants, bracket,
             champion_user_id, champion_title, created_at
      FROM tournaments
      ORDER BY
        CASE status WHEN 'ACTIVE' THEN 0 WHEN 'OPEN' THEN 1 ELSE 2 END,
        created_at DESC
      LIMIT 20
    `) as Array<{
      id: string;
      title: string;
      status: "OPEN" | "ACTIVE" | "FINISHED";
      max_players: number;
      round_themes: TournamentRoundTheme[];
      participants: TournamentParticipant[];
      bracket: TournamentMatch[];
      champion_user_id: string | null;
      champion_title: string;
      created_at: string;
    }>;

    return NextResponse.json({
      mode: "live",
      user: user
        ? {
            id: user.id,
            nickname: user.nickname,
            usernameSlug: user.usernameSlug,
            sigilId: user.sigilId,
            role: user.role,
          }
        : null,
      themePresets: TOURNAMENT_THEME_PRESETS,
      tournaments: rows.map((r) => ({
        id: r.id,
        title: r.title,
        status: r.status,
        maxPlayers: Number(r.max_players) || 8,
        roundThemes: Array.isArray(r.round_themes) ? r.round_themes : [],
        participants: Array.isArray(r.participants) ? r.participants : [],
        bracket: Array.isArray(r.bracket) ? r.bracket : [],
        championUserId: r.champion_user_id,
        championTitle: r.champion_title,
        createdAt: r.created_at,
      })),
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Gagal memuat daftar turnamen.",
      },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const sql = getSql();
  if (!sql) {
    return NextResponse.json(
      { error: "DATABASE_URL belum dikonfigurasi." },
      { status: 503 }
    );
  }

  const user = await getCurrentUser();
  if (!user || user.role !== "SUPER_ADMIN") {
    return NextResponse.json(
      { error: "Hanya SUPER_ADMIN yang dapat membuat turnamen resmi." },
      { status: 403 }
    );
  }

  try {
    await ensureExtraTables();
    const body = (await request.json()) as {
      title?: string;
      maxPlayers?: number;
      championTitle?: string;
      roundThemeIds?: string[];
    };

    const title = (body.title ?? "").trim().slice(0, 64);
    if (title.length < 3) {
      return NextResponse.json(
        { error: "Nama turnamen minimal 3 karakter." },
        { status: 400 }
      );
    }

    const maxPlayers: 4 | 8 | 16 =
      body.maxPlayers === 4 ? 4 : body.maxPlayers === 16 ? 16 : 8;
    const championTitle =
      (body.championTitle ?? "").trim().slice(0, 36) || "Grand Champion";

    const roundNames = getRoundNamesForSize(maxPlayers);
    const rawThemes = Array.isArray(body.roundThemeIds)
      ? body.roundThemeIds
      : [];
    const roundThemes: TournamentRoundTheme[] = roundNames.map((rName, idx) => {
      const requestedId = rawThemes[idx] ?? "all-star";
      const preset =
        TOURNAMENT_THEME_PRESETS.find((t) => t.id === requestedId) ??
        TOURNAMENT_THEME_PRESETS[0];
      return {
        roundIndex: idx,
        roundName: rName,
        themeId: preset.id,
        themeLabel: preset.label,
      };
    });

    const id = `trn_${crypto.randomUUID().slice(0, 10)}`;
    await sql`
      INSERT INTO tournaments (
        id, title, status, max_players, round_themes, participants, bracket, champion_title, created_by
      )
      VALUES (
        ${id},
        ${title},
        'OPEN',
        ${maxPlayers},
        ${JSON.stringify(roundThemes)}::jsonb,
        '[]'::jsonb,
        '[]'::jsonb,
        ${championTitle},
        ${user.id}
      )
    `;

    return NextResponse.json({ ok: true, id });
  } catch {
    return NextResponse.json(
      { error: "Gagal membuat turnamen baru." },
      { status: 500 }
    );
  }
}
