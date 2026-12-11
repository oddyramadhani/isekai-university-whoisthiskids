import { NextRequest, NextResponse } from "next/server";
import type { PreviewCharacter } from "@/data/preview-data";
import { getCurrentUser } from "@/lib/auth";
import {
  getBackendEnvStatus,
  getSql,
  mapDbCharacter,
  type DbCharacterRow,
} from "@/lib/db";
import {
  extractRecentMatches,
  preserveInternalProfileKeys,
  sanitizeProfileConfigPayload,
} from "@/lib/room-helpers";
import { extractUserProgression } from "@/lib/progression";

const VALID_SIGILS = new Set(["torii", "tsuki", "koe", "wara"]);

export async function GET() {
  const env = getBackendEnvStatus();
  const sql = getSql();

  if (!sql) {
    return NextResponse.json({
      mode: "preview",
      env,
      user: null,
      leaderboard: [],
    });
  }

  try {
    const [user, rawLeaderboard] = await Promise.all([
      getCurrentUser(),
      sql`
        SELECT username_slug, nickname, sigil_id, granted_title, wins, points,
               profile_config->>'avatarImageUrl' AS avatar_url,
               profile_config->>'bannerImageUrl' AS banner_url,
               profile_config->>'bannerId' AS banner_id
        FROM users
        WHERE points > 0 OR wins > 0
        ORDER BY points DESC, wins DESC, updated_at ASC
        LIMIT 10
      `,
    ]);
    const leaderboardRows = rawLeaderboard as Array<{
      username_slug: string;
      nickname: string;
      sigil_id: string;
      granted_title: string | null;
      wins: number;
      points: number;
      avatar_url: string | null;
      banner_url: string | null;
      banner_id: string | null;
    }>;

    let oshiCharacters: PreviewCharacter[] = [];
    const oshiIds = Array.isArray(user?.profileConfig?.oshiIds)
      ? (user.profileConfig.oshiIds as unknown[]).filter(
          (id): id is string => typeof id === "string"
        )
      : [];
    if (oshiIds.length > 0) {
      const charRows = (await sql`
        SELECT id, name, aliases, origin, media_type, category, category_label,
               kanji_mark, traits, fact_sheet, crest_tone, rating, image_url
        FROM characters
        WHERE id = ANY(${oshiIds})
      `) as DbCharacterRow[];
      const byId = new Map(charRows.map((r) => [r.id, mapDbCharacter(r)]));
      oshiCharacters = oshiIds
        .map((id) => byId.get(id))
        .filter((c): c is PreviewCharacter => Boolean(c));
    }

    const progression = user
      ? extractUserProgression(
          user.profileConfig as Record<string, unknown> | undefined
        )
      : null;
    let collectionCharacters: PreviewCharacter[] = [];
    if (progression && progression.collectionIds.length > 0) {
      const topIds = progression.collectionIds.slice(0, 24);
      const collRows = (await sql`
        SELECT id, name, aliases, origin, media_type, category, category_label,
               kanji_mark, traits, fact_sheet, crest_tone, rating, image_url
        FROM characters
        WHERE id = ANY(${topIds})
      `) as DbCharacterRow[];
      const byId = new Map(collRows.map((r) => [r.id, mapDbCharacter(r)]));
      collectionCharacters = topIds
        .map((id) => byId.get(id))
        .filter((c): c is PreviewCharacter => Boolean(c));
    }

    return NextResponse.json({
      mode: "live",
      env,
      user: user
        ? {
            ...user,
            oshiCharacters,
            collectionCharacters,
            progression,
            recentMatches: extractRecentMatches(
              user.profileConfig as Record<string, unknown> | undefined
            ),
          }
        : null,
      leaderboard: leaderboardRows.map((row, idx) => ({
        rank: idx + 1,
        slug: row.username_slug,
        nickname: row.nickname,
        sigilId: row.sigil_id,
        grantedTitle: row.granted_title ?? "",
        wins: Number(row.wins) || 0,
        points: Number(row.points) || 0,
        avatarImageUrl: row.avatar_url ?? "",
        bannerImageUrl: row.banner_url ?? "",
        bannerId: row.banner_id ?? "",
      })),
    });
  } catch (err) {
    return NextResponse.json(
      {
        mode: "live",
        env,
        user: null,
        leaderboard: [],
        error:
          err instanceof Error
            ? err.message
            : "Gagal membaca data dari server.",
      },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  const sql = getSql();
  if (!sql) {
    return NextResponse.json(
      { error: "DATABASE_URL belum dikonfigurasi." },
      { status: 503 }
    );
  }

  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { error: "Login Discord diperlukan untuk menyimpan profil ke database." },
      { status: 401 }
    );
  }

  try {
    const body = (await request.json()) as {
      nickname?: string;
      sigilId?: string;
      profileConfig?: Record<string, unknown>;
    };

    const nextNickname =
      typeof body.nickname === "string" && body.nickname.trim().length > 0
        ? body.nickname.trim().slice(0, 20)
        : user.nickname;

    const nextSigil =
      typeof body.sigilId === "string" && VALID_SIGILS.has(body.sigilId)
        ? body.sigilId
        : user.sigilId;

    const existingProfileMap = user.profileConfig as
      | Record<string, unknown>
      | undefined;
    const existingProg = extractUserProgression(existingProfileMap);
    const nextConfig = body.profileConfig
      ? preserveInternalProfileKeys(
          existingProfileMap,
          sanitizeProfileConfigPayload(
            body.profileConfig,
            existingProg.dailyStreak.bestStreak
          )
        )
      : user.profileConfig;

    await sql`
      UPDATE users
      SET nickname = ${nextNickname},
          sigil_id = ${nextSigil},
          profile_config = ${JSON.stringify(nextConfig)}::jsonb,
          updated_at = NOW()
      WHERE id = ${user.id}
    `;

    const updated = await getCurrentUser();
    let oshiCharacters: PreviewCharacter[] = [];
    const updatedOshiIds = Array.isArray(updated?.profileConfig?.oshiIds)
      ? (updated.profileConfig.oshiIds as unknown[]).filter(
          (id): id is string => typeof id === "string"
        )
      : [];
    if (updatedOshiIds.length > 0) {
      const charRows = (await sql`
        SELECT id, name, aliases, origin, media_type, category, category_label,
               kanji_mark, traits, fact_sheet, crest_tone, rating, image_url
        FROM characters
        WHERE id = ANY(${updatedOshiIds})
      `) as DbCharacterRow[];
      const byId = new Map(charRows.map((r) => [r.id, mapDbCharacter(r)]));
      oshiCharacters = updatedOshiIds
        .map((id) => byId.get(id))
        .filter((c): c is PreviewCharacter => Boolean(c));
    }
    const updatedProg = updated
      ? extractUserProgression(
          updated.profileConfig as Record<string, unknown> | undefined
        )
      : null;
    return NextResponse.json({
      user: updated
        ? {
            ...updated,
            oshiCharacters,
            progression: updatedProg,
            recentMatches: extractRecentMatches(
              updated.profileConfig as Record<string, unknown> | undefined
            ),
          }
        : null,
    });
  } catch {
    return NextResponse.json(
      { error: "Gagal memperbarui profil." },
      { status: 400 }
    );
  }
}
