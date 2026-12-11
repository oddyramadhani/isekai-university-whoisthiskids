import { NextRequest, NextResponse } from "next/server";
import type { PreviewCharacter } from "@/data/preview-data";
import { getCurrentUser } from "@/lib/auth";
import { getSql, mapDbCharacter, type DbCharacterRow } from "@/lib/db";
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
      getCurrentUser(),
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

    let oshiCharacters: PreviewCharacter[] = [];
    if (oshiIds.length > 0) {
      const charRows = (await sql`
        SELECT id, name, aliases, origin, media_type, category, category_label,
               kanji_mark, traits, fact_sheet, crest_tone, rating, image_url
        FROM characters
        WHERE id = ANY(${oshiIds})
      `) as DbCharacterRow[];
      oshiCharacters = charRows.map(mapDbCharacter);
    }

    const progression = extractUserProgression(
      row.profile_config ?? undefined
    );
    let collectionCharacters: PreviewCharacter[] = [];
    if (progression.collectionIds.length > 0) {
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
      isOwner: viewer?.id === row.id,
      profile: {
        id: row.id,
        usernameSlug: row.username_slug,
        nickname: row.nickname,
        sigilId: row.sigil_id,
        grantedTitle: row.granted_title ?? "",
        profileConfig: row.profile_config ?? {},
        wins: Number(row.wins) || 0,
        points: Number(row.points) || 0,
        oshiCharacters,
        collectionCharacters,
        progression,
        recentMatches: extractRecentMatches(row.profile_config),
      },
    });
  } catch {
    return NextResponse.json(
      { error: "Gagal memuat profil dari database." },
      { status: 500 }
    );
  }
}
