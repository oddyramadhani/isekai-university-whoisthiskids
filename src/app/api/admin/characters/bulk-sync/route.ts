import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getSql, invalidateCharacterCache } from "@/lib/db";
import type { CategoryId, MediaType } from "@/data/preview-data";

const ANILIST_ENDPOINT = "https://graphql.anilist.co";

const TOP_PAGE_QUERY = `
query ($page: Int, $perPage: Int) {
  Page(page: $page, perPage: $perPage) {
    pageInfo { hasNextPage currentPage }
    characters(sort: [FAVOURITES_DESC]) {
      id
      name { full native alternative }
      image { large }
      description(asHtml: false)
      favourites
      media(sort: [POPULARITY_DESC], perPage: 3) {
        edges {
          characterRole
          node {
            isAdult
            title { romaji english }
          }
        }
      }
    }
  }
}
`;

const FRANCHISE_QUERY = `
query ($search: String) {
  Media(search: $search, sort: [POPULARITY_DESC]) {
    isAdult
    title { romaji english }
    characters(sort: [ROLE, FAVOURITES_DESC], perPage: 25) {
      edges {
        role
        node {
          id
          name { full native alternative }
          image { large }
          description(asHtml: false)
          favourites
        }
      }
    }
  }
}
`;

const GAME_PATTERNS = [
  /genshin/i,
  /blue archive/i,
  /honkai/i,
  /star rail/i,
  /arknights/i,
  /wuthering waves/i,
  /zenless zone zero/i,
  /fate\//i,
  /persona/i,
  /uma\s*musume/i,
  /umamusume/i,
  /azur lane/i,
  /nikke/i,
  /touhou/i,
  /danganronpa/i,
  /nier/i,
  /steins;gate/i,
  /final fantasy/i,
  /fire emblem/i,
  /pok[eé]mon/i,
  /granblue/i,
  /princess connect/i,
  /bang dream/i,
  /vocaloid/i,
  /cyberpunk/i,
];

const VTUBER_PATTERNS = [
  /hololive/i,
  /holo no graffiti/i,
  /nijisanji/i,
  /vshojo/i,
  /kizuna ai/i,
  /vtuber/i,
];

const CATEGORY_META: Record<CategoryId, { mediaType: MediaType; label: string }> =
  {
    "game-anime": { mediaType: "Game", label: "Game Anime Style" },
    vtuber: { mediaType: "Streamer", label: "Streamer / VTuber" },
    "meme-anime": { mediaType: "Meme", label: "Meme Anime" },
    "anime-japan": { mediaType: "Anime", label: "Anime & Kultur Jepang" },
  };

const TONES = ["#F0C457", "#41DFB3", "#F28FB0", "#68B5F0", "#B39DF2", "#F26D7D"];

interface AniNode {
  id: number;
  name?: { full?: string; native?: string; alternative?: string[] };
  image?: { large?: string };
  description?: string;
  favourites?: number;
  media?: {
    edges?: Array<{
      characterRole?: string;
      node?: {
        isAdult?: boolean;
        title?: { romaji?: string; english?: string };
      };
    }>;
  };
}

function isOfficialPortrait(url?: string): url is string {
  if (!url || !url.startsWith("https://")) return false;
  if (/default\.(jpg|png|jpeg|webp)$/i.test(url)) return false;
  return true;
}

function cleanDesc(raw?: string): string {
  if (!raw) return "";
  return raw
    .replace(/~!([\s\S]*?)!~/g, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/<[^>]+>/g, "")
    .replace(/[_*#~`>]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function favsToRating(favs?: number): number {
  const n = Number(favs) || 0;
  if (n >= 50000) return 99;
  if (n >= 20000) return 97;
  if (n >= 10000) return 95;
  if (n >= 4000) return 92;
  if (n >= 1500) return 89;
  if (n >= 500) return 85;
  if (n >= 150) return 80;
  return Math.max(70, Math.min(79, 70 + Math.floor(n / 18)));
}

function detectCategory(
  name: string,
  origin: string,
  forced?: CategoryId | "auto"
): CategoryId {
  if (forced && forced !== "auto" && forced in CATEGORY_META) return forced;
  const combined = `${name} ${origin}`;
  if (VTUBER_PATTERNS.some((rx) => rx.test(combined))) return "vtuber";
  if (GAME_PATTERNS.some((rx) => rx.test(origin))) return "game-anime";
  return "anime-japan";
}

function mapNode(
  node: AniNode,
  origin: string,
  forcedCategory?: CategoryId | "auto"
) {
  const fullName = node.name?.full?.trim();
  const imageUrl = node.image?.large?.trim();
  if (!fullName || !isOfficialPortrait(imageUrl)) return null;

  const cleanOrigin = (origin || "Anime Populer").trim().slice(0, 80);
  const category = detectCategory(fullName, cleanOrigin, forcedCategory);
  const meta = CATEGORY_META[category];

  const altAliases = Array.isArray(node.name?.alternative)
    ? node.name.alternative
        .map((s) => s.trim())
        .filter((s) => s.length >= 2 && s.length <= 40)
    : [];
  const nameTokens = fullName
    .split(/\s+/)
    .map((p) => p.replace(/[^a-zA-Z0-9'-]/g, ""))
    .filter((p) => p.length >= 3);
  const aliases = Array.from(new Set([...altAliases, ...nameTokens])).slice(
    0,
    8
  );

  const desc = cleanDesc(node.description);
  const factSheet = desc
    ? desc.slice(0, 230) + (desc.length > 230 ? "..." : "")
    : `${fullName} adalah karakter populer dari ${cleanOrigin}.`;

  const nativeClean = (node.name?.native ?? "").replace(/\s+/g, "").trim();
  const kanjiMark = nativeClean
    ? Array.from(nativeClean)[0]
    : fullName.charAt(0).toUpperCase();

  return {
    id: `ani-${node.id}`,
    name: fullName.slice(0, 80),
    aliases,
    origin: cleanOrigin,
    mediaType: meta.mediaType,
    category,
    categoryLabel: meta.label,
    kanjiMark,
    traits: [meta.mediaType, cleanOrigin.slice(0, 26)],
    factSheet,
    crestTone: TONES[Math.abs(node.id) % TONES.length],
    rating: favsToRating(node.favourites),
    imageUrl,
    externalId: String(node.id),
  };
}

export async function POST(request: NextRequest) {
  const sql = getSql();
  if (!sql) {
    return NextResponse.json(
      { error: "DATABASE_URL belum dikonfigurasi." },
      { status: 503 }
    );
  }

  const admin = await getCurrentUser();
  if (!admin || admin.role !== "SUPER_ADMIN") {
    return NextResponse.json(
      { error: "Hanya Super Admin yang bisa melakukan Bulk Import." },
      { status: 403 }
    );
  }

  try {
    const body = (await request.json()) as {
      mode?: "top" | "franchise";
      page?: number;
      search?: string;
      category?: CategoryId | "auto";
    };

    const mode = body.mode === "franchise" ? "franchise" : "top";
    const rowsToInsert: Array<NonNullable<ReturnType<typeof mapNode>>> = [];
    let resolvedLabel = "";
    let nextPage: number | null = null;

    if (mode === "franchise") {
      const search = body.search?.trim();
      if (!search || search.length < 2) {
        return NextResponse.json(
          { error: "Masukkan nama series/franchise minimal 2 huruf." },
          { status: 400 }
        );
      }
      const res = await fetch(ANILIST_ENDPOINT, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          query: FRANCHISE_QUERY,
          variables: { search },
        }),
      });
      if (!res.ok) {
        return NextResponse.json(
          { error: `AniList merespon status ${res.status}. Coba sebentar lagi.` },
          { status: 502 }
        );
      }
      const json = (await res.json()) as {
        data?: {
          Media?: {
            isAdult?: boolean;
            title?: { romaji?: string; english?: string };
            characters?: {
              edges?: Array<{ role?: string; node: AniNode }>;
            };
          };
        };
      };
      const media = json.data?.Media;
      if (!media) {
        return NextResponse.json(
          { error: `Franchise "${search}" tidak ditemukan di AniList.` },
          { status: 404 }
        );
      }
      if (media.isAdult) {
        return NextResponse.json(
          { error: "Judul ini ditandai 18+ (NSFW) dan diblokir oleh filter." },
          { status: 400 }
        );
      }
      resolvedLabel = media.title?.english || media.title?.romaji || search;
      for (const edge of media.characters?.edges ?? []) {
        if (edge.role === "BACKGROUND") continue;
        const mapped = mapNode(edge.node, resolvedLabel, body.category);
        if (mapped) rowsToInsert.push(mapped);
      }
    } else {
      const page = Math.max(1, Math.min(100, Number(body.page) || 1));
      const res = await fetch(ANILIST_ENDPOINT, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          query: TOP_PAGE_QUERY,
          variables: { page, perPage: 50 },
        }),
      });
      if (!res.ok) {
        return NextResponse.json(
          { error: `AniList merespon status ${res.status}. Coba sebentar lagi.` },
          { status: 502 }
        );
      }
      const json = (await res.json()) as {
        data?: {
          Page?: {
            pageInfo?: { hasNextPage?: boolean; currentPage?: number };
            characters?: AniNode[];
          };
        };
      };
      const pageData = json.data?.Page;
      nextPage = pageData?.pageInfo?.hasNextPage ? page + 1 : null;
      resolvedLabel = `Top Populer AniList Halaman ${page}`;

      for (const node of pageData?.characters ?? []) {
        const edges = node.media?.edges ?? [];
        const bestEdge =
          edges.find(
            (e) =>
              e?.node &&
              !e.node.isAdult &&
              (e.characterRole === "MAIN" || e.characterRole === "SUPPORTING")
          ) || edges.find((e) => e?.node && !e.node.isAdult);
        if (!bestEdge?.node || bestEdge.node.isAdult) continue;
        const origin =
          bestEdge.node.title?.english ||
          bestEdge.node.title?.romaji ||
          "Anime Populer";
        const mapped = mapNode(node, origin, body.category);
        if (mapped) rowsToInsert.push(mapped);
      }
    }

    // Prevent duplicates & disambiguate same-name characters from different series
    const existingRows = (await sql`
      SELECT id, name, origin FROM characters
    `) as Array<{ id: string; name: string; origin: string }>;

    const stripSuffix = (n: string) => n.replace(/\s+\([^)]+\)$/, "").trim();
    const shortSeries = (origin: string) => {
      const cleaned = origin
        .replace(/\s*\(TV\)\s*$/i, "")
        .replace(/\s*Season\s*\d+\s*$/i, "")
        .trim();
      return cleaned.length > 26 ? `${cleaned.slice(0, 24).trim()}…` : cleaned;
    };

    const byBaseName = new Map<
      string,
      Array<{ id: string; name: string; origin: string }>
    >();
    for (const ex of existingRows) {
      const key = stripSuffix(ex.name).toLowerCase();
      const bucket = byBaseName.get(key) ?? [];
      bucket.push(ex);
      byBaseName.set(key, bucket);
    }

    const dedupedBatch: typeof rowsToInsert = [];
    const existingRenames: Array<{ id: string; name: string }> = [];

    for (const c of rowsToInsert) {
      const baseKey = stripSuffix(c.name).toLowerCase();
      const existingBucket = byBaseName.get(baseKey) ?? [];

      // Skip if exact same person (same base name & overlapping origin) already exists under another ID
      const sameSeriesExisting = existingBucket.find(
        (ex) =>
          ex.id !== c.id &&
          (ex.origin.toLowerCase().includes(c.origin.toLowerCase().slice(0, 10)) ||
            c.origin.toLowerCase().includes(ex.origin.toLowerCase().slice(0, 10)))
      );
      if (sameSeriesExisting) continue;

      const diffSeriesExisting = existingBucket.filter((ex) => ex.id !== c.id);
      if (diffSeriesExisting.length > 0) {
        const bareName = stripSuffix(c.name);
        c.name = `${bareName} (${shortSeries(c.origin)})`;
        if (!c.aliases.some((a) => a.toLowerCase() === bareName.toLowerCase())) {
          c.aliases = [bareName, ...c.aliases].slice(0, 8);
        }
        for (const ex of diffSeriesExisting) {
          if (!/\([^)]+\)$/.test(ex.name)) {
            existingRenames.push({
              id: ex.id,
              name: `${stripSuffix(ex.name)} (${shortSeries(ex.origin)})`,
            });
          }
        }
      }

      existingBucket.push({ id: c.id, name: c.name, origin: c.origin });
      byBaseName.set(baseKey, existingBucket);
      dedupedBatch.push(c);
    }

    if (existingRenames.length > 0) {
      await Promise.all(
        existingRenames.map((r) =>
          sql`UPDATE characters SET name = ${r.name} WHERE id = ${r.id}`
        )
      );
    }

    // Batch upsert into Neon.tech in parallel chunks of 10
    const CONCURRENCY = 10;
    for (let i = 0; i < dedupedBatch.length; i += CONCURRENCY) {
      const chunk = dedupedBatch.slice(i, i + CONCURRENCY);
      await Promise.all(
        chunk.map((c) =>
          sql`
            INSERT INTO characters (
              id, name, aliases, origin, media_type, category, category_label,
              kanji_mark, traits, fact_sheet, crest_tone, rating, image_url, source, external_id
            )
            VALUES (
              ${c.id}, ${c.name}, ${c.aliases}, ${c.origin}, ${c.mediaType}, ${c.category},
              ${c.categoryLabel}, ${c.kanjiMark}, ${c.traits}, ${c.factSheet}, ${c.crestTone},
              ${c.rating}, ${c.imageUrl}, 'anilist', ${c.externalId}
            )
            ON CONFLICT (id) DO UPDATE SET
              name = EXCLUDED.name,
              aliases = EXCLUDED.aliases,
              origin = EXCLUDED.origin,
              rating = EXCLUDED.rating,
              image_url = EXCLUDED.image_url,
              fact_sheet = EXCLUDED.fact_sheet
          `
        )
      );
    }

    invalidateCharacterCache();
    const totalRows = (await sql`
      SELECT COUNT(*)::int AS total FROM characters
    `) as Array<{ total: number }>;

    return NextResponse.json({
      ok: true,
      label: resolvedLabel,
      importedCount: dedupedBatch.length,
      nextPage,
      totalInDatabase: totalRows[0]?.total ?? dedupedBatch.length,
    });
  } catch (err) {
    console.error("[POST /api/admin/characters/bulk-sync]", err);
    return NextResponse.json(
      { error: "Gagal melakukan Bulk Import dari AniList." },
      { status: 500 }
    );
  }
}
