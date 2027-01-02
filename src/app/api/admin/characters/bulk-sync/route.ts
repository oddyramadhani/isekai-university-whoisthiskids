import { NextRequest, NextResponse } from "next/server";
import { getCurrentUserLight } from "@/lib/auth";
import { getSql, invalidateCharacterCache } from "@/lib/db";
import {
  fetchDedicatedGameCharacters,
  GAME_SOURCES,
  type GameSourceId,
} from "@/lib/game-adapters";
import {
  fetchHolodexVtuberCharacters,
  VTUBER_SOURCES,
  type VtuberSourceId,
} from "@/lib/vtuber-adapters";
import type { CategoryId, MediaType, PreviewCharacter } from "@/data/preview-data";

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

const MEDIA_CHARS_PAGE_QUERY = `
query ($page: Int, $perPage: Int, $type: MediaType) {
  Page(page: $page, perPage: $perPage) {
    pageInfo { hasNextPage currentPage }
    media(type: $type, sort: [POPULARITY_DESC], isAdult: false) {
      id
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
}
`;

const FRANCHISE_QUERY = `
query ($search: String, $charPage: Int) {
  Media(search: $search, sort: [POPULARITY_DESC]) {
    id
    isAdult
    title { romaji english }
    characters(sort: [ROLE, FAVOURITES_DESC], page: $charPage, perPage: 25) {
      pageInfo { hasNextPage currentPage }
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
  /endfield/i,
  /wuthering waves/i,
  /zenless zone zero/i,
  /project sekai/i,
  /girls'? frontline/i,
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
  /hologra/i,
  /nijisanji/i,
  /vshojo/i,
  /maha5/i,
  /aka virtual/i,
  /re:memories/i,
  /phase connect/i,
  /jkt48v/i,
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

export interface StagedCharacterItem extends PreviewCharacter {
  externalId: string;
  role?: string;
  importStatus: "new" | "duplicate" | "disambiguate";
  statusReason?: string;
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

function stripSeriesSuffix(name: string): string {
  return name.replace(/\s+\([^)]+\)$/, "").trim();
}

function sortedNameSignature(name: string): string {
  return stripSeriesSuffix(name)
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, "")
    .split(/\s+/)
    .filter(Boolean)
    .sort()
    .join(" ");
}

function shortSeriesLabel(origin: string): string {
  const cleaned = origin
    .replace(/\s*\(TV\)\s*$/i, "")
    .replace(/\s*Season\s*\d+\s*$/i, "")
    .trim();
  return cleaned.length > 26 ? `${cleaned.slice(0, 24).trim()}…` : cleaned;
}

function originsOverlap(a: string, b: string): boolean {
  const na = a.toLowerCase().replace(/[^a-z0-9\s]/g, "").trim();
  const nb = b.toLowerCase().replace(/[^a-z0-9\s]/g, "").trim();
  if (!na || !nb) return false;
  if (na === nb) return true;
  const isHoloA = /hololive|holo no graffiti|hologra/.test(na);
  const isHoloB = /hololive|holo no graffiti|hologra/.test(nb);
  if (isHoloA && isHoloB) return true;
  const prefixA = na.slice(0, 10);
  const prefixB = nb.slice(0, 10);
  return na.includes(prefixB) || nb.includes(prefixA);
}

function mapNode(
  node: AniNode,
  origin: string,
  forcedCategory?: CategoryId | "auto",
  role?: string
): (PreviewCharacter & { externalId: string; role?: string }) | null {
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
    previewRating: favsToRating(node.favourites),
    imageUrl,
    externalId: String(node.id),
    role,
  };
}

interface ExistingDbRow {
  id: string;
  name: string;
  origin: string;
  aliases: string[] | null;
}

const SERIES_SUFFIX_SQL_REGEX = "\\s+\\([^)]+\\)$";

/**
 * Fetches only existing DB rows that could collide with the current batch (by exact ID,
 * exact base name, or swapped 2-word name order), avoiding full-table scans on every
 * preview/commit/auto-sync page (cuts 300-page AniList sync egress by ~98%).
 */
async function fetchCandidateExistingRows(
  sql: NonNullable<ReturnType<typeof getSql>>,
  candidates: Array<{ id: string; name: string }>
): Promise<ExistingDbRow[]> {
  if (candidates.length === 0) return [];
  const candidateIds = Array.from(new Set(candidates.map((c) => c.id)));
  const nameKeys = new Set<string>();
  for (const c of candidates) {
    const base = stripSeriesSuffix(c.name).toLowerCase().trim();
    if (!base) continue;
    nameKeys.add(base);
    const words = base.split(/\s+/).filter(Boolean);
    if (words.length === 2) {
      nameKeys.add(`${words[1]} ${words[0]}`);
    }
  }
  const candidateNames = Array.from(nameKeys);

  return (await sql`
    SELECT id, name, origin, aliases
    FROM characters
    WHERE id = ANY(${candidateIds})
       OR LOWER(REGEXP_REPLACE(name, ${SERIES_SUFFIX_SQL_REGEX}, '')) = ANY(${candidateNames})
  `) as ExistingDbRow[];
}

function classifyAgainstExisting(
  candidates: Array<PreviewCharacter & { externalId: string; role?: string }>,
  existingRows: ExistingDbRow[]
): {
  staged: StagedCharacterItem[];
  existingRenames: Array<{ id: string; name: string }>;
} {
  const existingIds = new Set(existingRows.map((r) => r.id));
  const byExactBase = new Map<string, ExistingDbRow[]>();
  const bySortedSig = new Map<string, ExistingDbRow[]>();

  for (const row of existingRows) {
    const base = stripSeriesSuffix(row.name).toLowerCase();
    const bList = byExactBase.get(base) ?? [];
    bList.push(row);
    byExactBase.set(base, bList);

    const sig = sortedNameSignature(row.name);
    if (sig) {
      const sList = bySortedSig.get(sig) ?? [];
      sList.push(row);
      bySortedSig.set(sig, sList);
    }
  }

  const seenBatchIds = new Set<string>();
  const staged: StagedCharacterItem[] = [];
  const existingRenames: Array<{ id: string; name: string }> = [];

  for (const raw of candidates) {
    if (seenBatchIds.has(raw.id)) continue;
    seenBatchIds.add(raw.id);

    const item: StagedCharacterItem = {
      ...raw,
      importStatus: "new",
    };

    // Guard 1: Exact AniList ID already exists
    if (existingIds.has(item.id)) {
      item.importStatus = "duplicate";
      item.statusReason = "ID sudah ada di database";
      staged.push(item);
      continue;
    }

    const baseKey = stripSeriesSuffix(item.name).toLowerCase();
    const sortedSig = sortedNameSignature(item.name);

    // Guard 2: Same person (exact base name OR swapped word order like "Gojo Satoru" vs "Satoru Gojo") + overlapping origin
    const potentialMatches = [
      ...(byExactBase.get(baseKey) ?? []),
      ...(bySortedSig.get(sortedSig) ?? []),
    ];

    const samePerson = potentialMatches.find((ex) =>
      originsOverlap(ex.origin, item.origin)
    );
    if (samePerson) {
      item.importStatus = "duplicate";
      item.statusReason = `Sudah ada sebagai "${samePerson.name}"`;
      staged.push(item);
      continue;
    }

    // Guard 3: Same exact base name from DIFFERENT series -> auto format "Name (Series)"
    const diffSeriesExact = (byExactBase.get(baseKey) ?? []).filter(
      (ex) => !originsOverlap(ex.origin, item.origin)
    );
    if (diffSeriesExact.length > 0) {
      const bare = stripSeriesSuffix(item.name);
      item.name = `${bare} (${shortSeriesLabel(item.origin)})`;
      if (!item.aliases.some((a) => a.toLowerCase() === bare.toLowerCase())) {
        item.aliases = [bare, ...item.aliases].slice(0, 8);
      }
      item.importStatus = "disambiguate";
      item.statusReason = `Nama sama di series lain · otomatis jadi "${item.name}"`;
      for (const ex of diffSeriesExact) {
        if (!/\([^)]+\)$/.test(ex.name)) {
          existingRenames.push({
            id: ex.id,
            name: `${stripSeriesSuffix(ex.name)} (${shortSeriesLabel(ex.origin)})`,
          });
        }
      }
    }

    // Track in-batch so duplicates inside the same batch are also caught
    existingIds.add(item.id);
    const virtualRow: ExistingDbRow = {
      id: item.id,
      name: item.name,
      origin: item.origin,
      aliases: item.aliases,
    };
    const bList = byExactBase.get(baseKey) ?? [];
    bList.push(virtualRow);
    byExactBase.set(baseKey, bList);
    if (sortedSig) {
      const sList = bySortedSig.get(sortedSig) ?? [];
      sList.push(virtualRow);
      bySortedSig.set(sortedSig, sList);
    }

    staged.push(item);
  }

  return { staged, existingRenames };
}

export async function POST(request: NextRequest) {
  const sql = getSql();
  if (!sql) {
    return NextResponse.json(
      { error: "DATABASE_URL belum dikonfigurasi." },
      { status: 503 }
    );
  }

  const admin = await getCurrentUserLight();
  if (!admin || admin.role !== "SUPER_ADMIN") {
    return NextResponse.json(
      { error: "Hanya Super Admin yang bisa melakukan Bulk Import." },
      { status: 403 }
    );
  }

  try {
    const body = (await request.json()) as {
      action?:
        | "preview"
        | "commit"
        | "fix_vtuber_categories"
        | "auto_sync_anilist_page"
        | "invalidate_cache";
      finalizeCache?: boolean;
      mode?: "top" | "franchise" | "game" | "vtuber";
      gameId?: GameSourceId;
      vtuberId?: VtuberSourceId;
      holodexApiKey?: string;
      includeInactive?: boolean;
      page?: number;
      search?: string;
      category?: CategoryId | "auto";
      includeBackground?: boolean;
      includeVariants?: boolean;
      includeNpcs?: boolean;
      characters?: Array<PreviewCharacter & { externalId?: string }>;
    };

    if (body.action === "invalidate_cache") {
      await invalidateCharacterCache();
      return NextResponse.json({ ok: true, cacheInvalidated: true });
    }

    if (body.action === "auto_sync_anilist_page") {
      // AniList hard-caps Page(page) at 100 (offset 5,000).
      // We split 300 pages across 3 phases so auto-sync never hits HTTP 400 on page 101+:
      // - Pages 1..100   : Top Characters by Favourites (5,000 characters)
      // - Pages 101..200 : Top 1,000 Anime x 25 characters each (incl. supporting & NPCs)
      // - Pages 201..300 : Top 1,000 Manga/Manhwa x 25 characters each
      const page = Math.max(1, Math.min(300, Number(body.page) || 1));
      const isTopCharPhase = page <= 100;
      const isAnimeMediaPhase = page > 100 && page <= 200;
      const subPage = isTopCharPhase
        ? page
        : isAnimeMediaPhase
          ? page - 100
          : page - 200;
      const phaseLabel = isTopCharPhase
        ? "Fase 1/3 · Top Karakter"
        : isAnimeMediaPhase
          ? "Fase 2/3 · Top Anime"
          : "Fase 3/3 · Top Manga";

      const res = await fetch(ANILIST_ENDPOINT, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify(
          isTopCharPhase
            ? {
                query: TOP_PAGE_QUERY,
                variables: { page: subPage, perPage: 50 },
              }
            : {
                query: MEDIA_CHARS_PAGE_QUERY,
                variables: {
                  page: subPage,
                  perPage: 10,
                  type: isAnimeMediaPhase ? "ANIME" : "MANGA",
                },
              }
        ),
      });

      if (res.status === 429) {
        const retryHeader = Number(res.headers.get("retry-after"));
        const retryAfterSec =
          Number.isFinite(retryHeader) && retryHeader > 0
            ? Math.min(120, Math.ceil(retryHeader))
            : 35;
        return NextResponse.json(
          {
            error: "Rate limit AniList tercapai, menunggu jeda otomatis.",
            retryAfterSec,
          },
          { status: 429 }
        );
      }

      if (!res.ok) {
        return NextResponse.json(
          { error: `AniList merespon status ${res.status} pada halaman ${page}.` },
          { status: 502 }
        );
      }

      const rawCandidates: Array<
        PreviewCharacter & { externalId: string; role?: string }
      > = [];

      if (isTopCharPhase) {
        const json = (await res.json()) as {
          data?: {
            Page?: {
              pageInfo?: { hasNextPage?: boolean; currentPage?: number };
              characters?: AniNode[];
            };
          };
        };
        for (const node of json.data?.Page?.characters ?? []) {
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
          const mapped = mapNode(
            node,
            origin,
            body.category ?? "auto",
            bestEdge.characterRole
          );
          if (mapped) rawCandidates.push(mapped);
        }
      } else {
        const json = (await res.json()) as {
          data?: {
            Page?: {
              media?: Array<{
                title?: { romaji?: string; english?: string };
                characters?: {
                  edges?: Array<{ role?: string; node: AniNode }>;
                };
              }>;
            };
          };
        };
        for (const m of json.data?.Page?.media ?? []) {
          const origin =
            m.title?.english || m.title?.romaji || "Anime Populer";
          for (const edge of m.characters?.edges ?? []) {
            if (!edge?.node) continue;
            const mapped = mapNode(
              edge.node,
              origin,
              body.category ?? "auto",
              edge.role
            );
            if (mapped) rawCandidates.push(mapped);
          }
        }
      }

      const hasNextPage = page < 300;

      const existingRows = await fetchCandidateExistingRows(sql, rawCandidates);

      const { staged, existingRenames } = classifyAgainstExisting(
        rawCandidates,
        existingRows
      );
      const toInsert = staged.filter((s) => s.importStatus !== "duplicate");
      const skippedCount = staged.length - toInsert.length;

      const uniqueRenames = new Map<string, string>();
      for (const r of existingRenames) uniqueRenames.set(r.id, r.name);
      if (uniqueRenames.size > 0) {
        await Promise.all(
          Array.from(uniqueRenames.entries()).map(([id, name]) =>
            sql`UPDATE characters SET name = ${name} WHERE id = ${id}`
          )
        );
      }

      let insertedCount = 0;
      const CONCURRENCY = 10;
      for (let i = 0; i < toInsert.length; i += CONCURRENCY) {
        const chunk = toInsert.slice(i, i + CONCURRENCY);
        const results = await Promise.all(
          chunk.map((c) =>
            sql`
              INSERT INTO characters (
                id, name, aliases, origin, media_type, category, category_label,
                kanji_mark, traits, fact_sheet, crest_tone, rating, image_url, source, external_id
              )
              VALUES (
                ${c.id},
                ${c.name.slice(0, 80)},
                ${c.aliases.slice(0, 8)},
                ${c.origin.slice(0, 80)},
                ${c.mediaType},
                ${c.category},
                ${c.categoryLabel},
                ${c.kanjiMark.slice(0, 2)},
                ${c.traits.slice(0, 4)},
                ${c.factSheet.slice(0, 260)},
                ${c.crestTone},
                ${Math.min(99, Math.max(50, Number(c.previewRating) || 80))},
                ${c.imageUrl ?? null},
                'anilist',
                ${c.externalId}
              )
              ON CONFLICT (id) DO NOTHING
              RETURNING id
            `
          )
        );
        for (const rows of results) {
          if (Array.isArray(rows) && rows.length > 0) insertedCount++;
        }
      }

      // Defer cross-lambda catalog cache invalidation until the final page (or explicit finalizeCache)
      // so 300-page auto-sync does not blow away cached metadata/top-200 on every intermediate page.
      if ((!hasNextPage || body.finalizeCache === true) && (insertedCount > 0 || body.finalizeCache === true)) {
        await invalidateCharacterCache();
      }

      const totalRows = (await sql`
        SELECT COUNT(*)::int AS total FROM characters
      `) as Array<{ total: number }>;

      return NextResponse.json({
        ok: true,
        page,
        phaseLabel,
        hasNextPage,
        fetched: rawCandidates.length,
        insertedCount,
        skippedCount: skippedCount + (toInsert.length - insertedCount),
        totalInDatabase: totalRows[0]?.total ?? 0,
      });
    }

    if (body.action === "fix_vtuber_categories") {
      const updatedRows = (await sql`
        UPDATE characters
        SET category = 'vtuber',
            media_type = 'Streamer',
            category_label = 'Streamer / VTuber'
        WHERE (category <> 'vtuber' OR media_type <> 'Streamer')
          AND origin ~* 'holo no graffiti|hologra|hololive|nijisanji|vshojo|maha5|aka virtual|re:memories|phase connect|kizuna ai|vtuber|jkt48v'
        RETURNING id, name, origin
      `) as Array<{ id: string; name: string; origin: string }>;

      await invalidateCharacterCache();
      return NextResponse.json({
        ok: true,
        updatedCount: updatedRows.length,
        sampleNames: updatedRows.slice(0, 6).map((r) => r.name),
      });
    }

    const action = body.action === "commit" ? "commit" : "preview";

    // ==================== ACTION 2: COMMIT SELECTED CHARACTERS ====================
    if (action === "commit") {
      const incoming = Array.isArray(body.characters) ? body.characters : [];
      if (incoming.length === 0) {
        return NextResponse.json(
          { error: "Pilih minimal 1 karakter untuk dimasukkan ke database." },
          { status: 400 }
        );
      }

      const validIncoming = incoming
        .slice(0, 120)
        .filter(
          (c) =>
            c &&
            typeof c.id === "string" &&
            typeof c.name === "string" &&
            typeof c.origin === "string" &&
            isOfficialPortrait(c.imageUrl)
        )
        .map((c) => ({
          ...c,
          externalId: c.externalId || c.id.replace(/^ani-/, ""),
        }));

      const existingRows = await fetchCandidateExistingRows(sql, validIncoming);

      const { staged, existingRenames } = classifyAgainstExisting(
        validIncoming,
        existingRows
      );

      const toInsert = staged.filter((s) => s.importStatus !== "duplicate");
      const skippedCount = staged.length - toInsert.length;

      // Rename existing same-name cross-series rows if needed (dedup by id)
      const uniqueRenames = new Map<string, string>();
      for (const r of existingRenames) uniqueRenames.set(r.id, r.name);
      if (uniqueRenames.size > 0) {
        await Promise.all(
          Array.from(uniqueRenames.entries()).map(([id, name]) =>
            sql`UPDATE characters SET name = ${name} WHERE id = ${id}`
          )
        );
      }

      // Insert strictly with ON CONFLICT (id) DO NOTHING so existing curated entries are NEVER overwritten
      let insertedCount = 0;
      const CONCURRENCY = 10;
      for (let i = 0; i < toInsert.length; i += CONCURRENCY) {
        const chunk = toInsert.slice(i, i + CONCURRENCY);
        const results = await Promise.all(
          chunk.map((c) => {
            const sourceTag = c.id.startsWith("vt-hd-")
              ? "holodex"
              : c.id.startsWith("ani-")
                ? "anilist"
                : "game-api";
            return sql`
              INSERT INTO characters (
                id, name, aliases, origin, media_type, category, category_label,
                kanji_mark, traits, fact_sheet, crest_tone, rating, image_url, source, external_id
              )
              VALUES (
                ${c.id},
                ${c.name.slice(0, 80)},
                ${c.aliases.slice(0, 8)},
                ${c.origin.slice(0, 80)},
                ${c.mediaType},
                ${c.category},
                ${c.categoryLabel},
                ${c.kanjiMark.slice(0, 2)},
                ${c.traits.slice(0, 4)},
                ${c.factSheet.slice(0, 260)},
                ${c.crestTone},
                ${Math.min(99, Math.max(50, Number(c.previewRating) || 80))},
                ${c.imageUrl ?? null},
                ${sourceTag},
                ${c.externalId}
              )
              ON CONFLICT (id) DO NOTHING
              RETURNING id
            `;
          })
        );
        for (const rows of results) {
          if (Array.isArray(rows) && rows.length > 0) insertedCount++;
        }
      }

      await invalidateCharacterCache();
      const totalRows = (await sql`
        SELECT COUNT(*)::int AS total FROM characters
      `) as Array<{ total: number }>;

      return NextResponse.json({
        ok: true,
        insertedCount,
        skippedCount: skippedCount + (toInsert.length - insertedCount),
        totalInDatabase: totalRows[0]?.total ?? 0,
      });
    }

    // ==================== ACTION 1: PREVIEW (ANILIST, GAME APIs, OR HOLODEX VTUBER API) ====================
    const mode =
      body.mode === "vtuber"
        ? "vtuber"
        : body.mode === "game"
          ? "game"
          : body.mode === "franchise"
            ? "franchise"
            : "top";
    const includeBackground = Boolean(body.includeBackground);
    const includeVariants = Boolean(body.includeVariants);
    const includeNpcs = body.includeNpcs !== false;
    const includeInactive = Boolean(body.includeInactive);
    const rawCandidates: Array<
      PreviewCharacter & { externalId: string; role?: string }
    > = [];
    let resolvedLabel = "";
    let nextPage: number | null = null;

    if (mode === "vtuber") {
      const validVtubers = new Set<VtuberSourceId>(
        VTUBER_SOURCES.map((v) => v.id)
      );
      const vtuberId = body.vtuberId;
      if (!vtuberId || !validVtubers.has(vtuberId)) {
        return NextResponse.json(
          { error: "Pilih agensi VTuber yang valid terlebih dahulu." },
          { status: 400 }
        );
      }
      const fetched = await fetchHolodexVtuberCharacters(vtuberId, {
        apiKey: body.holodexApiKey,
        includeInactive,
      });
      resolvedLabel = fetched.label;
      rawCandidates.push(...fetched.characters);
    } else if (mode === "game") {
      const validGames = new Set<GameSourceId>(GAME_SOURCES.map((g) => g.id));
      const gameId = body.gameId;
      if (!gameId || !validGames.has(gameId)) {
        return NextResponse.json(
          { error: "Pilih sumber game yang valid terlebih dahulu." },
          { status: 400 }
        );
      }
      const fetched = await fetchDedicatedGameCharacters(
        gameId,
        includeVariants,
        includeNpcs
      );
      resolvedLabel = fetched.label;
      rawCandidates.push(...fetched.characters);
    } else if (mode === "franchise") {
      const search = body.search?.trim();
      if (!search || search.length < 2) {
        return NextResponse.json(
          { error: "Masukkan nama series atau franchise minimal 2 huruf." },
          { status: 400 }
        );
      }

      // Auto-paginate up to 8 pages (up to 200 characters including supporting & NPCs)
      const MAX_FRANCHISE_PAGES = 8;
      for (let charPage = 1; charPage <= MAX_FRANCHISE_PAGES; charPage++) {
        const res = await fetch(ANILIST_ENDPOINT, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify({
            query: FRANCHISE_QUERY,
            variables: { search, charPage },
          }),
        });
        if (!res.ok) {
          if (charPage === 1) {
            return NextResponse.json(
              { error: `AniList merespon status ${res.status}. Coba sebentar lagi.` },
              { status: 502 }
            );
          }
          break;
        }

        const json = (await res.json()) as {
          data?: {
            Media?: {
              isAdult?: boolean;
              title?: { romaji?: string; english?: string };
              characters?: {
                pageInfo?: { hasNextPage?: boolean };
                edges?: Array<{ role?: string; node: AniNode }>;
              };
            };
          };
        };

        const media = json.data?.Media;
        if (!media) {
          if (charPage === 1) {
            return NextResponse.json(
              { error: `Franchise "${search}" tidak ditemukan di AniList.` },
              { status: 404 }
            );
          }
          break;
        }
        if (media.isAdult) {
          return NextResponse.json(
            { error: "Judul ini ditandai 18+ dan diblokir oleh filter." },
            { status: 400 }
          );
        }

        resolvedLabel = media.title?.english || media.title?.romaji || search;
        const edges = media.characters?.edges ?? [];
        let hitBackgroundOnly = edges.length > 0;

        for (const edge of edges) {
          if (edge.role !== "BACKGROUND") hitBackgroundOnly = false;
          if (!includeBackground && edge.role === "BACKGROUND") continue;
          const mapped = mapNode(
            edge.node,
            resolvedLabel,
            body.category,
            edge.role
          );
          if (mapped) rawCandidates.push(mapped);
        }

        const hasNext = Boolean(media.characters?.pageInfo?.hasNextPage);
        if (!hasNext || (!includeBackground && hitBackgroundOnly)) break;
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
      resolvedLabel = `Top Populer AniList · Halaman ${page}`;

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
        const mapped = mapNode(
          node,
          origin,
          body.category,
          bestEdge.characterRole
        );
        if (mapped) rawCandidates.push(mapped);
      }
    }

    const [existingRows, totalRows] = await Promise.all([
      fetchCandidateExistingRows(sql, rawCandidates),
      sql`SELECT COUNT(*)::int AS total FROM characters`,
    ]);
    const totalInDatabase = Number(
      (totalRows as Array<{ total?: number }>)[0]?.total ?? 0
    );

    const { staged } = classifyAgainstExisting(rawCandidates, existingRows);

    return NextResponse.json({
      ok: true,
      label: resolvedLabel,
      nextPage,
      totalInDatabase,
      summary: {
        fetched: staged.length,
        newCount: staged.filter((s) => s.importStatus === "new").length,
        disambiguateCount: staged.filter(
          (s) => s.importStatus === "disambiguate"
        ).length,
        duplicateCount: staged.filter((s) => s.importStatus === "duplicate")
          .length,
      },
      characters: staged,
    });
  } catch (err) {
    console.error("[POST /api/admin/characters/bulk-sync]", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error && err.message
            ? err.message
            : "Gagal memproses Bulk Import karakter.",
      },
      { status: 500 }
    );
  }
}
