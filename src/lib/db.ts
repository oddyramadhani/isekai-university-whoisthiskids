import { neon, type NeonQueryFunction } from "@neondatabase/serverless";
import {
  PREVIEW_CHARACTERS,
  type CategoryId,
  type CharacterDifficultyInfo,
  type CharacterDifficultyTier,
  type MediaType,
  type PreviewCharacter,
} from "../data/preview-data.ts";

let cachedSql: NeonQueryFunction<false, false> | null = null;
let seededChecked = false;
let extraTablesChecked = false;
let characterCache: {
  data: PreviewCharacter[];
  byId: Map<string, PreviewCharacter>;
  expiresAt: number;
} | null = null;
let characterLoadPromise: Promise<PreviewCharacter[]> | null = null;
let homeShowcaseCache: {
  total: number;
  pool: PreviewCharacter[];
  expiresAt: number;
} | null = null;

// 30-minute in-memory TTL + 24-hour cross-lambda Next.js Data Cache (invalidated on admin edits)
const CHARACTER_CACHE_TTL_MS = 30 * 60_000;
const HOME_SHOWCASE_TTL_MS = 30 * 60_000;
const CHARACTERS_CACHE_TAG = "characters-catalog";

export function invalidateCharacterCache(): void {
  characterCache = null;
  characterLoadPromise = null;
  homeShowcaseCache = null;
  import("next/cache")
    .then((mod) => {
      if (typeof mod.revalidateTag === "function") {
        mod.revalidateTag(CHARACTERS_CACHE_TAG);
      }
    })
    .catch(() => {
      // Outside Next.js request/runtime (e.g., node --test)
    });
}

export async function ensureExtraTables(): Promise<void> {
  if (extraTablesChecked) return;
  const sql = getSql();
  if (!sql) return;
  await sql`
    CREATE TABLE IF NOT EXISTS character_stats (
      character_id TEXT PRIMARY KEY,
      attempts INT NOT NULL DEFAULT 0,
      solves INT NOT NULL DEFAULT 0,
      forfeits INT NOT NULL DEFAULT 0,
      total_solve_sec INT NOT NULL DEFAULT 0,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;
  await sql`
    CREATE TABLE IF NOT EXISTS tournaments (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'OPEN',
      max_players INT NOT NULL DEFAULT 8,
      round_themes JSONB NOT NULL DEFAULT '[]'::jsonb,
      participants JSONB NOT NULL DEFAULT '[]'::jsonb,
      bracket JSONB NOT NULL DEFAULT '[]'::jsonb,
      champion_user_id TEXT,
      champion_title TEXT NOT NULL DEFAULT 'Grand Champion',
      created_by TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;
  try {
    const existingCheck = (await sql`
      SELECT pg_get_constraintdef(oid) AS def
      FROM pg_constraint
      WHERE conname = 'room_messages_kind_check'
      LIMIT 1
    `) as Array<{ def?: string }>;
    const def = existingCheck[0]?.def ?? "";
    if (def && !def.includes("'chat'")) {
      await sql`
        ALTER TABLE room_messages
        DROP CONSTRAINT IF EXISTS room_messages_kind_check
      `;
      await sql`
        ALTER TABLE room_messages
        ADD CONSTRAINT room_messages_kind_check
        CHECK (kind IN ('question', 'guess', 'system', 'chat'))
      `;
    }
  } catch {
    // Ignore if table does not exist yet or constraint already matches
  }
  extraTablesChecked = true;
}

export function computeCharacterDifficulty(
  attempts: number,
  solves: number
): CharacterDifficultyInfo {
  const safeAttempts = Math.max(0, Number(attempts) || 0);
  const safeSolves = Math.max(0, Math.min(safeAttempts, Number(solves) || 0));
  const solveRate =
    safeAttempts > 0 ? Math.round((safeSolves / safeAttempts) * 100) : 0;
  let tier: CharacterDifficultyTier = "Baru";
  if (safeAttempts >= 3) {
    if (solveRate >= 70) tier = "Mudah";
    else if (solveRate >= 45) tier = "Sedang";
    else if (solveRate >= 22) tier = "Sulit";
    else tier = "Legendaris";
  }
  return { tier, attempts: safeAttempts, solves: safeSolves, solveRate };
}

export async function recordCharacterOutcome(
  characterId: string,
  outcome: "solved" | "wrong" | "forfeit",
  solveSec = 0
): Promise<void> {
  if (!characterId) return;
  const sql = getSql();
  if (!sql) return;
  try {
    await ensureExtraTables();
    const addSolve = outcome === "solved" ? 1 : 0;
    const addForfeit = outcome === "forfeit" ? 1 : 0;
    const clampedSec =
      outcome === "solved" ? Math.max(0, Math.min(3600, Math.round(solveSec))) : 0;
    await sql`
      INSERT INTO character_stats (character_id, attempts, solves, forfeits, total_solve_sec, updated_at)
      VALUES (${characterId}, 1, ${addSolve}, ${addForfeit}, ${clampedSec}, NOW())
      ON CONFLICT (character_id) DO UPDATE
      SET attempts = character_stats.attempts + 1,
          solves = character_stats.solves + ${addSolve},
          forfeits = character_stats.forfeits + ${addForfeit},
          total_solve_sec = character_stats.total_solve_sec + ${clampedSec},
          updated_at = NOW()
    `;
  } catch {
    // Non-blocking telemetry write
  }
}

async function queryCatalogFromDb(): Promise<PreviewCharacter[]> {
  const sql = getSql();
  if (!sql) return PREVIEW_CHARACTERS;

  const runSelect = async () =>
    (await sql`
      SELECT c.id, c.name, c.aliases, c.origin, c.media_type, c.category, c.category_label,
             c.kanji_mark, c.traits, LEFT(c.fact_sheet, 180) AS fact_sheet,
             c.crest_tone, c.rating, c.image_url,
             COALESCE(cs.attempts, 0)::int AS stat_attempts,
             COALESCE(cs.solves, 0)::int AS stat_solves
      FROM characters c
      LEFT JOIN character_stats cs ON cs.character_id = c.id
      ORDER BY c.rating DESC, c.name ASC
    `) as DbCharacterRow[];

  let rows: DbCharacterRow[];
  try {
    rows = await runSelect();
  } catch (err) {
    const code =
      err && typeof err === "object" && "code" in err
        ? String((err as { code?: unknown }).code ?? "")
        : "";
    if (code === "42P01") {
      await ensureExtraTables();
      rows = await runSelect();
    } else {
      throw err;
    }
  }

  if (rows.length === 0 && !seededChecked) {
    await ensureStarterCharactersSeeded();
    rows = await runSelect();
  } else {
    seededChecked = true;
  }

  return rows.map(mapDbCharacter);
}

async function fetchCatalogWithCrossLambdaCache(): Promise<PreviewCharacter[]> {
  try {
    const mod = await import("next/cache");
    if (typeof mod.unstable_cache === "function") {
      const cachedFn = mod.unstable_cache(
        async () => queryCatalogFromDb(),
        ["isu-characters-catalog-v1"],
        { revalidate: 86_400, tags: [CHARACTERS_CACHE_TAG] }
      );
      return await cachedFn();
    }
  } catch {
    // Fallback to direct DB query when outside Next.js incremental cache runtime (or if payload > 2MB)
  }
  return queryCatalogFromDb();
}

export async function getCachedDbCharacters(): Promise<PreviewCharacter[]> {
  if (characterCache && Date.now() < characterCache.expiresAt) {
    return characterCache.data;
  }
  if (!getSql()) return PREVIEW_CHARACTERS;
  if (characterLoadPromise) {
    return characterLoadPromise;
  }

  characterLoadPromise = fetchCatalogWithCrossLambdaCache()
    .then((mapped) => {
      characterCache = {
        data: mapped,
        byId: new Map(mapped.map((c) => [c.id, c])),
        expiresAt: Date.now() + CHARACTER_CACHE_TTL_MS,
      };
      return mapped;
    })
    .finally(() => {
      characterLoadPromise = null;
    });

  return characterLoadPromise;
}

export async function getCachedCharacterMap(): Promise<
  Map<string, PreviewCharacter>
> {
  if (characterCache && Date.now() < characterCache.expiresAt) {
    return characterCache.byId;
  }
  const list = await getCachedDbCharacters();
  return characterCache?.byId ?? new Map(list.map((c) => [c.id, c]));
}

export async function getHomeShowcaseData(): Promise<{
  total: number;
  pool: PreviewCharacter[];
}> {
  if (homeShowcaseCache && Date.now() < homeShowcaseCache.expiresAt) {
    return { total: homeShowcaseCache.total, pool: homeShowcaseCache.pool };
  }
  // If full catalog is already warm in this lambda's RAM, derive in 0 DB queries!
  if (characterCache && Date.now() < characterCache.expiresAt) {
    const withArt = characterCache.data.filter((c) => Boolean(c.imageUrl));
    const pool = (withArt.length >= 30 ? withArt : characterCache.data).slice(0, 80);
    homeShowcaseCache = {
      total: characterCache.data.length,
      pool,
      expiresAt: Date.now() + HOME_SHOWCASE_TTL_MS,
    };
    return { total: homeShowcaseCache.total, pool };
  }

  const sql = getSql();
  if (!sql) {
    return { total: PREVIEW_CHARACTERS.length, pool: PREVIEW_CHARACTERS };
  }

  const loadShowcase = async () => {
    const [countRows, topRows] = await Promise.all([
      sql`SELECT COUNT(*)::int AS total FROM characters`,
      sql`
        SELECT id, name, aliases, origin, media_type, category, category_label,
               kanji_mark, traits, LEFT(fact_sheet, 160) AS fact_sheet,
               crest_tone, rating, image_url
        FROM characters
        WHERE image_url IS NOT NULL
        ORDER BY rating DESC
        LIMIT 80
      `,
    ]);
    const total = Number(
      (countRows as Array<{ total?: number }>)[0]?.total ?? 0
    );
    const mapped = (topRows as DbCharacterRow[]).map(mapDbCharacter);
    if (total === 0 && !seededChecked) {
      await ensureStarterCharactersSeeded();
      return {
        total: PREVIEW_CHARACTERS.length,
        pool: PREVIEW_CHARACTERS,
      };
    }
    return {
      total: total || mapped.length,
      pool: mapped.length > 0 ? mapped : PREVIEW_CHARACTERS,
    };
  };

  let res: { total: number; pool: PreviewCharacter[] };
  try {
    const mod = await import("next/cache");
    if (typeof mod.unstable_cache === "function") {
      const cachedShowcase = mod.unstable_cache(
        loadShowcase,
        ["isu-home-showcase-v1"],
        { revalidate: 3600, tags: [CHARACTERS_CACHE_TAG] }
      );
      res = await cachedShowcase();
    } else {
      res = await loadShowcase();
    }
  } catch {
    res = await loadShowcase();
  }

  homeShowcaseCache = {
    total: res.total,
    pool: res.pool,
    expiresAt: Date.now() + HOME_SHOWCASE_TTL_MS,
  };
  return res;
}

export function getBackendEnvStatus() {
  const superAdminIds = (process.env.SUPER_ADMIN_DISCORD_IDS ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);

  return {
    hasDatabaseUrl: Boolean(process.env.DATABASE_URL?.trim()),
    hasDiscordAuth: Boolean(
      process.env.DISCORD_CLIENT_ID?.trim() &&
        process.env.DISCORD_CLIENT_SECRET?.trim() &&
        process.env.AUTH_SECRET?.trim()
    ),
    superAdminCount: superAdminIds.length,
  };
}

export function isSuperAdminDiscordId(discordId?: string | null): boolean {
  if (!discordId) return false;
  const allowlist = (process.env.SUPER_ADMIN_DISCORD_IDS ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);
  return allowlist.includes(discordId);
}

export function getSql() {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) return null;
  if (!cachedSql) {
    cachedSql = neon(url);
  }
  return cachedSql;
}

export function requireSql() {
  const sql = getSql();
  if (!sql) {
    throw new Error("DATABASE_URL is not configured.");
  }
  return sql;
}

export interface DbCharacterRow {
  id: string;
  name: string;
  aliases: string[];
  origin: string;
  media_type: MediaType;
  category: CategoryId;
  category_label: string;
  kanji_mark: string;
  traits: string[];
  fact_sheet: string;
  crest_tone: string;
  rating: number;
  image_url: string | null;
  stat_attempts?: number;
  stat_solves?: number;
}

export const VTUBER_ORIGIN_REGEX =
  /holo no graffiti|hologra|hololive|nijisanji|vshojo|maha5|aka virtual|re:memories|phase connect|kizuna ai|vtuber|jkt48v/i;

export function mapDbCharacter(row: DbCharacterRow): PreviewCharacter {
  const isVtuber =
    row.category === "vtuber" ||
    row.media_type === "Streamer" ||
    VTUBER_ORIGIN_REGEX.test(row.origin);
  const isMergedMeme =
    !isVtuber && (row.category === "meme-anime" || row.media_type === "Meme");
  return {
    id: row.id,
    name: row.name,
    aliases: Array.isArray(row.aliases) ? row.aliases : [],
    origin: row.origin,
    mediaType: isVtuber
      ? "Streamer"
      : isMergedMeme
        ? "Anime"
        : row.media_type,
    category: isVtuber
      ? "vtuber"
      : isMergedMeme
        ? "anime-japan"
        : row.category,
    categoryLabel: isVtuber
      ? "Streamer / VTuber"
      : isMergedMeme
        ? "Anime & Kultur Jepang"
        : row.category_label,
    kanjiMark: row.kanji_mark,
    traits: Array.isArray(row.traits) ? row.traits : [],
    factSheet: row.fact_sheet,
    crestTone: row.crest_tone,
    previewRating: Number(row.rating) || 80,
    imageUrl: row.image_url ?? undefined,
    difficulty: computeCharacterDifficulty(
      row.stat_attempts ?? 0,
      row.stat_solves ?? 0
    ),
  };
}

/**
 * Auto-seeds the 24 curated starter characters into Neon.tech once if the characters table is empty.
 */
export async function ensureStarterCharactersSeeded(): Promise<void> {
  if (seededChecked) return;
  const sql = getSql();
  if (!sql) return;

  const countRows = (await sql`SELECT COUNT(*)::int AS total FROM characters`) as Array<{
    total: number;
  }>;
  if ((countRows[0]?.total ?? 0) > 0) {
    seededChecked = true;
    return;
  }

  for (const char of PREVIEW_CHARACTERS) {
    await sql`
      INSERT INTO characters (
        id, name, aliases, origin, media_type, category, category_label,
        kanji_mark, traits, fact_sheet, crest_tone, rating, image_url, source
      )
      VALUES (
        ${char.id},
        ${char.name},
        ${char.aliases},
        ${char.origin},
        ${char.mediaType},
        ${char.category},
        ${char.categoryLabel},
        ${char.kanjiMark},
        ${char.traits},
        ${char.factSheet},
        ${char.crestTone},
        ${char.previewRating},
        ${char.imageUrl ?? null},
        'curated'
      )
      ON CONFLICT (id) DO NOTHING
    `;
  }

  seededChecked = true;
}
