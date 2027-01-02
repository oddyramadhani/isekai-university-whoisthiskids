import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getCurrentUserLight } from "@/lib/auth";
import {
  ensureExtraTables,
  getCachedTournaments,
  getSql,
  invalidateTournamentCache,
} from "@/lib/db";
import {
  sanitizeGrantedTitleColor,
  sanitizeProfileBadgeImageUrl,
  sanitizeTournamentChampionBadge,
} from "@/lib/profile-badges";
import {
  getRoundNamesForSize,
  TOURNAMENT_THEME_PRESETS,
  type TournamentRoundTheme,
} from "@/lib/tournament-engine";

export async function GET(request: NextRequest) {
  const sql = getSql();
  const isPoll = request.nextUrl.searchParams.get("poll") === "1";

  if (!sql) {
    return NextResponse.json(
      isPoll
        ? {
            mode: "preview",
            poll: true,
            themePresets: TOURNAMENT_THEME_PRESETS,
            tournaments: [],
          }
        : {
            mode: "preview",
            user: null,
            themePresets: TOURNAMENT_THEME_PRESETS,
            tournaments: [],
          }
    );
  }

  try {
    const [user, tournaments] = await Promise.all([
      isPoll ? Promise.resolve(null) : getCurrentUserLight().catch(() => null),
      getCachedTournaments(),
    ]);

    return NextResponse.json(
      isPoll
        ? {
            mode: "live",
            poll: true,
            themePresets: TOURNAMENT_THEME_PRESETS,
            tournaments,
          }
        : {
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
            tournaments,
          },
      { headers: { "Cache-Control": "private, no-store" } }
    );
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

  const user = await getCurrentUserLight();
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
      championTitleColor?: string;
      championBadge?: {
        imageUrl?: string;
        description?: string;
        url?: string;
      } | null;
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
    const championTitleColor = sanitizeGrantedTitleColor(
      body.championTitleColor
    );

    const rawBadgeImg =
      body.championBadge && typeof body.championBadge.imageUrl === "string"
        ? body.championBadge.imageUrl.trim()
        : "";
    if (rawBadgeImg && !sanitizeProfileBadgeImageUrl(rawBadgeImg)) {
      return NextResponse.json(
        {
          error:
            "URL gambar badge turnamen harus diawali https:// atau menggunakan preset /badges/.",
        },
        { status: 400 }
      );
    }
    const championBadge = rawBadgeImg
      ? sanitizeTournamentChampionBadge(
          {
            ...body.championBadge,
            url: body.championBadge?.url || "/tournaments",
          },
          `Juara 1 · ${title}`
        )
      : null;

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
        id, title, status, max_players, round_themes, participants, bracket,
        champion_title, champion_title_color, champion_badge, created_by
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
        ${championTitleColor},
        ${championBadge ? JSON.stringify(championBadge) : null}::jsonb,
        ${user.id}
      )
    `;

    await invalidateTournamentCache();
    return NextResponse.json({ ok: true, id });
  } catch {
    return NextResponse.json(
      { error: "Gagal membuat turnamen baru." },
      { status: 500 }
    );
  }
}
