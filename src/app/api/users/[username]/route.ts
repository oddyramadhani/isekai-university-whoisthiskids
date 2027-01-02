import { NextRequest, NextResponse } from "next/server";
import type { PreviewCharacter } from "@/data/preview-data";
import { getCurrentUserLight } from "@/lib/auth";
import { getCharactersByIds, getSql } from "@/lib/db";
import {
  extractGrantedTitleColor,
  extractUserProfileBadges,
} from "@/lib/profile-badges";
import { extractUserProgression } from "@/lib/progression";
import { extractRecentMatches } from "@/lib/room-helpers";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ username: string }> }
) {
  const { username } = await context.params;
  const slug = decodeURIComponent(username).toLowerCase().trim();
  const sql = getSql();

  if (!sql) {
    return NextResponse.json({ mode: "preview", profile: null });
  }

  try {
    const [viewer, rawRows] = await Promise.all([
      getCurrentUserLight(),
      sql`
        SELECT id, username_slug, nickname, sigil_id, granted_title, profile_config, wins, points
        FROM users
        WHERE LOWER(username_slug) = ${slug}
        LIMIT 1
      `,
    ]);
    const rows = rawRows as Array<{
      id: string;
      username_slug: string;
      nickname: string;
      sigil_id: string;
      granted_title: string | null;
      profile_config: Record<string, unknown> | null;
      wins: number;
      points: number;
    }>;

    const row = rows[0];
    if (!row) {
      return NextResponse.json(
        { mode: "live", error: "Profil tidak ditemukan." },
        { status: 404 }
      );
    }

    const oshiIds = Array.isArray(row.profile_config?.oshiIds)
      ? (row.profile_config.oshiIds as unknown[]).filter(
          (id): id is string => typeof id === "string"
        )
      : [];

    const progression = extractUserProgression(
      row.profile_config ?? undefined
    );
    const topIds = progression.collectionIds.slice(0, 24);
    const neededIds = [...oshiIds, ...topIds];
    const charById =
      neededIds.length > 0
        ? await getCharactersByIds(neededIds)
        : new Map<string, PreviewCharacter>();

    const oshiCharacters = oshiIds
      .map((id) => charById.get(id))
      .filter((c): c is PreviewCharacter => Boolean(c));
    const collectionCharacters = topIds
      .map((id) => charById.get(id))
      .filter((c): c is PreviewCharacter => Boolean(c));

    const publicProfileConfig: Record<string, unknown> = {};
    if (row.profile_config && typeof row.profile_config === "object") {
      for (const [key, val] of Object.entries(row.profile_config)) {
        if (!key.startsWith("_")) {
          publicProfileConfig[key] = val;
        }
      }
    }

    return NextResponse.json(
      {
        mode: "live",
        isOwner: viewer?.id === row.id,
        profile: {
          id: row.id,
          usernameSlug: row.username_slug,
          nickname: row.nickname,
          sigilId: row.sigil_id,
          grantedTitle: row.granted_title ?? "",
          grantedTitleColor: extractGrantedTitleColor(row.profile_config),
          profileBadges: extractUserProfileBadges(row.profile_config),
          profileConfig: publicProfileConfig,
          wins: Number(row.wins) || 0,
          points: Number(row.points) || 0,
          oshiCharacters,
          collectionCharacters,
          progression,
          recentMatches: extractRecentMatches(row.profile_config),
        },
      },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  } catch {
    return NextResponse.json(
      { error: "Gagal memuat profil dari database." },
      { status: 500 }
    );
  }
}
