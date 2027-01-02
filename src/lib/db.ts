import { neon, type NeonQueryFunction } from "@neondatabase/serverless";
import {
  PREVIEW_CHARACTERS,
  type CategoryId,
  type CharacterDifficultyInfo,
  type CharacterDifficultyTier,
  type MediaType,
  type PreviewCharacter,
} from "../data/preview-data.ts";
import {
  canonicalizeSeriesName,
  matchesCharacterSearch,
  normalizeSearchText,
  sortMatchedCharacters,
} from "./character-search.ts";
import {
  CATALOG_INDEX_SHARD_SIZE,
  encodeSearchIndexTuple,
  type CatalogIndexMetaDTO,
  type CatalogIndexShardDTO,
  type SearchIndexTuple,
} from "./catalog-index.ts";
import {
  sanitizeGrantedTitleColor,
  sanitizeTournamentChampionBadge,
  type TournamentChampionBadgeConfig,
} from "./profile-badges.ts";
import { POKAJAN_SERIES_PRESETS } from "./pokajan-engine.ts";

let cachedSqlClient: {
  url: string;
  sql: NeonQueryFunction<false, false>;
} | null = null;
let seededChecked = false;
let extraTablesChecked = false;
let characterCache: {
  data: PreviewCharacter[];
  byId: Map<string, PreviewCharacter>;
  uniqueSeries: string[];
  expiresAt: number;
} | null = null;
let characterLoadPromise: Promise<PreviewCharacter[]> | null = null;
let catalogVersionNonce = 0;
let catalogMetaCache: {
  data: CatalogMetaDTO;
  expiresAt: number;
} | null = null;
let catalogIndexMetaCache: {
  data: CatalogIndexMetaDTO;
  expiresAt: number;
} | null = null;
const catalogIndexShardCache = new Map<
  number,
  { data: CatalogIndexShardDTO; expiresAt: number }
>();
const topCharactersCache = new Map<
  CatalogCategoryKey,
  { data: PreviewCharacter[]; expiresAt: number }
>();
const dailyTargetCache = new Map<
  string,
  { data: PreviewCharacter | null; expiresAt: number }
>();
let homeShowcaseCache: {
  total: number;
  pool: PreviewCharacter[];
  expiresAt: number;
} | null = null;
let leaderboardCache: {
  rows: CachedLeaderboardRow[];
  expiresAt: number;
} | null = null;
let tournamentsCache: {
  rows: CachedTournamentRow[];
  expiresAt: number;
} | null = null;
let pokajanEligibleOriginsCache: {
  origins: string[];
  expiresAt: number;
} | null = null;

// 30-minute in-memory TTL + 24-hour cross-lambda Next.js Data Cache (invalidated on admin edits)
const CHARACTER_CACHE_TTL_MS = 30 * 60_000;
const POKAJAN_ORIGINS_CACHE_TTL_MS = 20 * 60_000;
const HOME_SHOWCASE_TTL_MS = 30 * 60_000;
const LEADERBOARD_CACHE_TTL_MS = 60_000;
const TOURNAMENTS_CACHE_TTL_MS = 15_000;
export const CATALOG_CACHE_CHUNK_SIZE = 1500;
export const CATALOG_TOP_CACHE_LIMIT = 200;
const CHARACTERS_CACHE_TAG = "characters-catalog";
const LEADERBOARD_CACHE_TAG = "leaderboard-top10";
const TOURNAMENTS_CACHE_TAG = "tournaments-list";

export type CatalogCategoryKey =
  | "all"
  | "anime-japan"
  | "game-anime"
  | "vtuber";

export interface CatalogMetaDTO {
  catalogVersion: string;
  total: number;
  countsByCategory: {
    "anime-japan": number;
    "game-anime": number;
    vtuber: number;
  };
  uniqueSeries: string[];
}

export interface CharacterQueryOptions {
  search?: string;
  series?: string;
  category?: string;
  allowedCategories?: string[];
  ids?: string[];
  random?: boolean;
  offset?: number;
  limit?: number;
}

export interface CharacterQueryResult {
  mode: "live" | "preview";
  totalInDatabase: number;
  totalMatched: number;
  characters: PreviewCharacter[];
  uniqueSeries: string[];
}

export interface SampleGameCharactersOptions {
  categories?: string[];
  customIds?: string[];
  seriesKeywords?: string[];
  limit?: number;
  preferImages?: boolean;
}

export type CompactCharacterTuple = [
  id: string,
  name: string,
  aliases: string[],
  origin: string,
  mediaType: MediaType,
  category: CategoryId,
  kanjiMark: string,
  traits: string[],
  factSheet: string,
  crestTone: string,
  rating: number,
  imageUrl: string | null,
  statAttempts: number,
  statSolves: number,
  customCategoryLabel?: string,
];

export interface CachedLeaderboardRow {
  rank: number;
  slug: string;
  nickname: string;
  sigilId: string;
  grantedTitle: string;
  grantedTitleColor: string;
  wins: number;
  points: number;
  avatarImageUrl: string;
  bannerImageUrl: string;
  bannerId: string;
}

export interface CachedTournamentRow {
  id: string;
  title: string;
  status: "OPEN" | "ACTIVE" | "FINISHED";
  maxPlayers: number;
  roundThemes: unknown[];
  participants: unknown[];
  bracket: unknown[];
  championUserId: string | null;
  championTitle: string;
  championTitleColor: string;
  championBadge: TournamentChampionBadgeConfig | null;
  createdAt: string;
}

const DEFAULT_CATEGORY_LABELS: Record<CategoryId, string> = {
  "game-anime": "Game Anime Style",
  vtuber: "Streamer / VTuber",
  "meme-anime": "Anime & Kultur Jepang",
  "anime-japan": "Anime & Kultur Jepang",
};

export function encodeCharacterTuple(
  row: DbCharacterRow
): CompactCharacterTuple {
  const mapped = mapDbCharacter(row);
  const attempts = mapped.difficulty?.attempts ?? 0;
  const solves = mapped.difficulty?.solves ?? 0;
  const tuple: CompactCharacterTuple = [
    mapped.id,
    mapped.name,
    mapped.aliases,
    mapped.origin,
    mapped.mediaType,
    mapped.category,
    mapped.kanjiMark,
    mapped.traits,
    mapped.factSheet,
    mapped.crestTone,
    mapped.previewRating,
    mapped.imageUrl ?? null,
    attempts,
    solves,
  ];
  if (mapped.categoryLabel !== DEFAULT_CATEGORY_LABELS[mapped.category]) {
    tuple.push(mapped.categoryLabel);
  }
  return tuple;
}

export function decodeCharacterTuple(
  tuple: CompactCharacterTuple
): PreviewCharacter {
  const category = tuple[5];
  return {
    id: tuple[0],
    name: tuple[1],
    aliases: Array.isArray(tuple[2]) ? tuple[2] : [],
    origin: tuple[3],
    mediaType: tuple[4],
    category,
    categoryLabel: tuple[14] ?? DEFAULT_CATEGORY_LABELS[category],
    kanjiMark: tuple[6],
    traits: Array.isArray(tuple[7]) ? tuple[7] : [],
    factSheet: tuple[8],
    crestTone: tuple[9],
    previewRating: Number(tuple[10]) || 80,
    imageUrl: tuple[11] ?? undefined,
    difficulty: computeCharacterDifficulty(tuple[12] ?? 0, tuple[13] ?? 0),
  };
}

function computeTopUniqueSeries(list: PreviewCharacter[]): string[] {
  const seriesCounts = new Map<string, number>();
  for (const item of list) {
    const canon = canonicalizeSeriesName(item.origin);
    seriesCounts.set(canon, (seriesCounts.get(canon) ?? 0) + 1);
  }
  return Array.from(seriesCounts.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 24)
    .map(([name]) => name);
}

async function revalidateCacheTagSafe(tag: string): Promise<void> {
  try {
    const mod = await import("next/cache");
    if (typeof mod.revalidateTag === "function") {
      mod.revalidateTag(tag);
    }
  } catch {
    // Outside Next.js request/runtime (e.g., node --test)
  }
}

export async function invalidateCharacterCache(): Promise<void> {
  catalogVersionNonce += 1;
  characterCache = null;
  characterLoadPromise = null;
  catalogMetaCache = null;
  catalogIndexMetaCache = null;
  catalogIndexShardCache.clear();
  topCharactersCache.clear();
  dailyTargetCache.clear();
  homeShowcaseCache = null;
  pokajanEligibleOriginsCache = null;
  await revalidateCacheTagSafe(CHARACTERS_CACHE_TAG);
}

export async function invalidateLeaderboardCache(): Promise<void> {
  leaderboardCache = null;
  await revalidateCacheTagSafe(LEADERBOARD_CACHE_TAG);
}

export async function invalidateTournamentCache(): Promise<void> {
  tournamentsCache = null;
  await revalidateCacheTagSafe(TOURNAMENTS_CACHE_TAG);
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
      champion_title_color TEXT,
      champion_badge JSONB,
      created_by TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;
  try {
    await sql`
      ALTER TABLE tournaments
      ADD COLUMN IF NOT EXISTS champion_title_color TEXT
    `;
    await sql`
      ALTER TABLE tournaments
      ADD COLUMN IF NOT EXISTS champion_badge JSONB
    `;
  } catch {
    // Ignore if tournaments migration cannot run
  }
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
  try {
    await sql`
      CREATE INDEX IF NOT EXISTS idx_characters_rating_name_id
      ON characters (rating DESC, name ASC, id ASC)
    `;
    await sql`
      CREATE INDEX IF NOT EXISTS idx_characters_category_rating
      ON characters (category, rating DESC)
    `;
    await sql`
      CREATE INDEX IF NOT EXISTS idx_characters_bare_name
      ON characters (LOWER(REGEXP_REPLACE(name, '\\s+\\([^)]+\\)$', '')))
    `;
    await sql`
      CREATE INDEX IF NOT EXISTS idx_characters_with_image_id
      ON characters (id) WHERE image_url IS NOT NULL
    `;
  } catch {
    // Ignore if table does not exist yet or index already exists
  }
  try {
    await sql`CREATE EXTENSION IF NOT EXISTS pg_trgm`;
    await sql`
      CREATE INDEX IF NOT EXISTS idx_characters_name_trgm
      ON characters USING gin (name gin_trgm_ops)
    `;
    await sql`
      CREATE INDEX IF NOT EXISTS idx_characters_origin_trgm
      ON characters USING gin (origin gin_trgm_ops)
    `;
  } catch {
    // Optional pg_trgm extension may require higher privileges on some hosts
  }
  try {
    await sql`
      ALTER TABLE room_players
      ADD COLUMN IF NOT EXISTS last_seen_at TIMESTAMPTZ
    `;
  } catch {
    // Ignore if room_players does not exist yet
  }
  try {
    await sql`
      ALTER TABLE room_messages
      ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    `;
    await sql`
      CREATE INDEX IF NOT EXISTS idx_room_messages_room_updated
      ON room_messages (room_code, updated_at)
    `;
  } catch {
    // Ignore if room_messages does not exist yet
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

async function queryCatalogShardFromDb(
  shardIndex: number
): Promise<CompactCharacterTuple[]> {
  const sql = getSql();
  if (!sql) return [];

  const offset = shardIndex * CATALOG_CACHE_CHUNK_SIZE;
  const runSelect = async () =>
    (await sql`
      SELECT c.id, c.name, c.aliases, c.origin, c.media_type, c.category, c.category_label,
             c.kanji_mark, c.traits, LEFT(c.fact_sheet, 180) AS fact_sheet,
             c.crest_tone, c.rating, c.image_url,
             COALESCE(cs.attempts, 0)::int AS stat_attempts,
             COALESCE(cs.solves, 0)::int AS stat_solves
      FROM characters c
      LEFT JOIN character_stats cs ON cs.character_id = c.id
      ORDER BY c.rating DESC, c.name ASC, c.id ASC
      LIMIT ${CATALOG_CACHE_CHUNK_SIZE}
      OFFSET ${offset}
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

  return rows.map(encodeCharacterTuple);
}

async function queryCatalogMetaFromDb(): Promise<{
  total: number;
  shardCount: number;
}> {
  const sql = getSql();
  if (!sql) {
    return { total: PREVIEW_CHARACTERS.length, shardCount: 0 };
  }
  const countRows = (await sql`
    SELECT COUNT(*)::int AS total FROM characters
  `) as Array<{ total: number }>;
  let total = Number(countRows[0]?.total ?? 0);
  if (total === 0 && !seededChecked) {
    await ensureStarterCharactersSeeded();
    const recount = (await sql`
      SELECT COUNT(*)::int AS total FROM characters
    `) as Array<{ total: number }>;
    total = Number(recount[0]?.total ?? 0);
  } else {
    seededChecked = true;
  }
  return {
    total,
    shardCount: Math.ceil(total / CATALOG_CACHE_CHUNK_SIZE),
  };
}

async function queryCatalogFromDb(): Promise<PreviewCharacter[]> {
  const meta = await queryCatalogMetaFromDb();
  if (meta.shardCount === 0) return PREVIEW_CHARACTERS;
  const shards = await Promise.all(
    Array.from({ length: meta.shardCount }, (_, idx) =>
      queryCatalogShardFromDb(idx)
    )
  );
  return shards.flat().map(decodeCharacterTuple);
}

async function fetchCatalogWithCrossLambdaCache(): Promise<PreviewCharacter[]> {
  try {
    const mod = await import("next/cache");
    if (typeof mod.unstable_cache === "function") {
      const getCachedMeta = mod.unstable_cache(
        async () => queryCatalogMetaFromDb(),
        ["isu-catalog-meta-v2"],
        { revalidate: 86_400, tags: [CHARACTERS_CACHE_TAG] }
      );
      const meta = await getCachedMeta();
      if (meta.shardCount === 0) return PREVIEW_CHARACTERS;

      const shards = await Promise.all(
        Array.from({ length: meta.shardCount }, (_, idx) => {
          const getCachedShard = mod.unstable_cache(
            async () => queryCatalogShardFromDb(idx),
            ["isu-catalog-shard-v2", String(idx)],
            { revalidate: 86_400, tags: [CHARACTERS_CACHE_TAG] }
          );
          return getCachedShard();
        })
      );
      return shards.flat().map(decodeCharacterTuple);
    }
  } catch {
    // Fallback to direct DB query when outside Next.js incremental cache runtime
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
        uniqueSeries: computeTopUniqueSeries(mapped),
        expiresAt: Date.now() + CHARACTER_CACHE_TTL_MS,
      };
      return mapped;
    })
    .finally(() => {
      characterLoadPromise = null;
    });

  return characterLoadPromise;
}

export async function getCachedUniqueSeries(): Promise<string[]> {
  if (characterCache && Date.now() < characterCache.expiresAt) {
    return characterCache.uniqueSeries;
  }
  const list = await getCachedDbCharacters();
  return characterCache?.uniqueSeries ?? computeTopUniqueSeries(list);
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

const SQL_SYNONYM_GROUPS: string[][] = [
  ["attack on titan", "shingeki no kyojin", "aot", "snk"],
  ["demon slayer", "kimetsu no yaiba", "kny"],
  ["frieren", "sousou no frieren", "beyond journeys end"],
  ["my hero academia", "boku no hero academia", "mha", "bnha"],
  ["jujutsu kaisen", "jjk"],
  ["sword art online", "sao"],
  ["konosuba", "kono subarashii sekai", "gods blessing on this wonderful world"],
  ["re zero", "rezero", "starting life in another world", "kara hajimeru isekai"],
  ["mushoku tensei", "jobless reincarnation", "isekai ittara honki dasu"],
  ["that time i got reincarnated as a slime", "tensura", "tensei shitara slime"],
  ["the eminence in shadow", "kage no jitsuryokusha"],
  ["kaguya sama", "love is war", "kokurasetai"],
  ["oshi no ko"],
  ["chainsaw man", "csm"],
  ["bocchi the rock", "btr"],
  ["spy x family", "spy family"],
  ["tokyo ghoul"],
  ["fullmetal alchemist", "fma", "hagane no renkinjutsushi"],
  ["hunter x hunter", "hxh"],
  ["neon genesis evangelion", "evangelion", "nge"],
  ["puella magi madoka magica", "madoka magica"],
  ["steins gate", "steinsgate"],
  ["fate grand order", "fgo", "fate stay night", "typemoon"],
  ["genshin impact", "genshin"],
  ["honkai star rail", "star rail", "hsr"],
  ["zenless zone zero", "zzz"],
  ["honkai impact 3rd", "honkai impact", "houkai 3rd", "hi3"],
  ["blue archive", "ba", "kivotos"],
  ["arknights", "rhodes island"],
  ["arknights endfield", "endfield"],
  ["wuthering waves", "wuwa"],
  ["uma musume", "umamusume", "pretty derby"],
  ["azur lane"],
  ["project sekai", "colorful stage", "pjsk", "proseka"],
  ["pokemon", "pok_mon", "pokedex", "pocket monsters"],
  ["hololive", "holo no graffiti", "hologra", "holoid", "hololive indonesia", "holoen"],
  ["nijisanji", "niji", "nijisanji id", "nijisanji en"],
];

function escapeIlikeLiteral(raw: string): string {
  return raw.replace(/[\\%_]/g, "\\$&");
}

function termToSqlIlikePattern(term: string): string {
  // Replace spaces with % so punctuation separators like "Re:ZERO", "Honkai: Star Rail",
  // "SPY×FAMILY", or "Fate/Grand Order" match cleanly in SQL ILIKE.
  if (term === "pok_mon") return "%pok_mon%";
  const parts = term
    .split(/\s+/)
    .filter(Boolean)
    .map((p) => escapeIlikeLiteral(p));
  if (parts.length === 0) return "";
  return `%${parts.join("%")}%`;
}

/**
 * Expands a search or series query into SQL `ILIKE ANY(...)` pattern groups (AND across groups,
 * OR within each group) using the same franchise abbreviations and synonyms as `character-search.ts`.
 */
export function expandSqlSearchPatterns(rawQuery: string): string[][] {
  const norm = normalizeSearchText(rawQuery);
  if (!norm) return [];

  const wholeGroupPatterns = new Set<string>();
  const addGroupTerms = (group: string[]) => {
    for (const term of group) {
      const pat = termToSqlIlikePattern(term);
      if (pat) wholeGroupPatterns.add(pat);
    }
  };

  for (const group of SQL_SYNONYM_GROUPS) {
    if (
      group.some(
        (term) =>
          term === norm ||
          (norm.length >= 4 && term.includes(norm)) ||
          (term.length >= 4 && norm.includes(term))
      )
    ) {
      addGroupTerms(group);
    }
  }

  if (wholeGroupPatterns.size > 0) {
    const direct = termToSqlIlikePattern(norm);
    if (direct) wholeGroupPatterns.add(direct);
    if (norm.includes("pokemon")) wholeGroupPatterns.add("%pok_mon%");
    return [Array.from(wholeGroupPatterns)];
  }

  const tokens = norm.split(" ").filter(Boolean).slice(0, 4);
  return tokens.map((tok) => {
    const pats = new Set<string>();
    const direct = termToSqlIlikePattern(tok);
    if (direct) pats.add(direct);
    if (tok === "pokemon" || tok === "pokedex") pats.add("%pok_mon%");
    for (const group of SQL_SYNONYM_GROUPS) {
      if (group.some((term) => term === tok)) {
        for (const term of group) {
          const pat = termToSqlIlikePattern(term);
          if (pat) pats.add(pat);
        }
      }
    }
    return Array.from(pats);
  });
}

function fnv1aHash32(str: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

const VTUBER_ORIGIN_SQL_REGEX =
  "holo no graffiti|hologra|hololive|nijisanji|vshojo|maha5|aka virtual|re:memories|phase connect|kizuna ai|vtuber|jkt48v";

function normalizeCatalogCategoryKey(raw?: string): CatalogCategoryKey {
  if (raw === "game-anime" || raw === "vtuber" || raw === "anime-japan") {
    return raw;
  }
  if (raw === "meme-anime") return "anime-japan";
  return "all";
}

function buildCategoryPredicateSql(categories: CatalogCategoryKey[]): string {
  const unique = Array.from(new Set(categories)).filter((c) => c !== "all");
  if (unique.length === 0 || unique.length >= 3) return "TRUE";
  const isVtuberExpr = `(c.category = 'vtuber' OR c.media_type = 'Streamer' OR c.origin ~* '${VTUBER_ORIGIN_SQL_REGEX}')`;
  const parts: string[] = [];
  if (unique.includes("vtuber")) {
    parts.push(isVtuberExpr);
  }
  if (unique.includes("game-anime")) {
    parts.push(`(NOT ${isVtuberExpr} AND c.category = 'game-anime')`);
  }
  if (unique.includes("anime-japan")) {
    parts.push(`(NOT ${isVtuberExpr} AND c.category IN ('anime-japan', 'meme-anime'))`);
  }
  return parts.length > 0 ? `(${parts.join(" OR ")})` : "TRUE";
}

function buildLiveCatalogVersion(
  total: number,
  maxCreatedAt: string | null | undefined,
  maxId: string | null | undefined,
  nonce: number
): string {
  const fingerprint = fnv1aHash32(
    `${total}|${maxCreatedAt ?? ""}|${maxId ?? ""}`
  ).toString(36);
  return nonce > 0
    ? `live-${total}-${fingerprint}-${nonce}`
    : `live-${total}-${fingerprint}`;
}

function getCatalogSnapshotBaseUrl(): string | undefined {
  const raw = process.env.CATALOG_SNAPSHOT_PUBLIC_URL?.trim();
  if (!raw) return undefined;
  const cleaned = raw.replace(/\/+$/, "");
  return cleaned || undefined;
}

function computePreviewCatalogMeta(): CatalogMetaDTO {
  const counts = { "anime-japan": 0, "game-anime": 0, vtuber: 0 };
  for (const c of PREVIEW_CHARACTERS) {
    const k = normalizeCatalogCategoryKey(c.category);
    if (k !== "all") counts[k]++;
  }
  return {
    catalogVersion: "preview-v1",
    total: PREVIEW_CHARACTERS.length,
    countsByCategory: counts,
    uniqueSeries: computeTopUniqueSeries(PREVIEW_CHARACTERS),
  };
}

async function queryCatalogMetaSummaryFromDb(
  sql: NeonQueryFunction<false, false>,
  nonce: number
): Promise<CatalogMetaDTO> {
  const runMetaQueries = async () =>
    Promise.all([
      sql`
        SELECT
          COUNT(*)::int AS total,
          COUNT(*) FILTER (
            WHERE category = 'vtuber' OR media_type = 'Streamer' OR origin ~* ${VTUBER_ORIGIN_SQL_REGEX}
          )::int AS vtuber_count,
          COUNT(*) FILTER (
            WHERE NOT (category = 'vtuber' OR media_type = 'Streamer' OR origin ~* ${VTUBER_ORIGIN_SQL_REGEX})
              AND category = 'game-anime'
          )::int AS game_count,
          MAX(created_at)::text AS max_created_at,
          MAX(id) AS max_id
        FROM characters
      `,
      sql`
        SELECT origin, COUNT(*)::int AS cnt
        FROM characters
        GROUP BY origin
        ORDER BY cnt DESC
        LIMIT 120
      `,
    ]);

  let [countRows, originRows] = await runMetaQueries();
  let cRow = (
    countRows as Array<{
      total?: number;
      vtuber_count?: number;
      game_count?: number;
      max_created_at?: string | null;
      max_id?: string | null;
    }>
  )[0];
  let total = Number(cRow?.total ?? 0);
  if (total === 0 && !seededChecked) {
    await ensureStarterCharactersSeeded();
    [countRows, originRows] = await runMetaQueries();
    cRow = (
      countRows as Array<{
        total?: number;
        vtuber_count?: number;
        game_count?: number;
        max_created_at?: string | null;
        max_id?: string | null;
      }>
    )[0];
    total = Number(cRow?.total ?? 0);
    if (total === 0) {
      return computePreviewCatalogMeta();
    }
  }
  seededChecked = true;

  const vtuberCount = Number(cRow?.vtuber_count ?? 0);
  const gameCount = Number(cRow?.game_count ?? 0);
  const animeCount = Math.max(0, total - vtuberCount - gameCount);

  const seriesCounts = new Map<string, number>();
  for (const row of originRows as Array<{ origin: string; cnt: number }>) {
    const canon = canonicalizeSeriesName(row.origin);
    seriesCounts.set(canon, (seriesCounts.get(canon) ?? 0) + (Number(row.cnt) || 0));
  }
  const uniqueSeries = Array.from(seriesCounts.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 24)
    .map(([name]) => name);

  return {
    catalogVersion: buildLiveCatalogVersion(
      total,
      cRow?.max_created_at,
      cRow?.max_id,
      nonce
    ),
    total,
    countsByCategory: {
      "anime-japan": animeCount,
      "game-anime": gameCount,
      vtuber: vtuberCount,
    },
    uniqueSeries,
  };
}

/**
 * Lightweight (~2 KB) catalog metadata cached 30m in RAM + 24h in Next.js Data Cache.
 * Safe for 25,000+ rows: runs COUNT(*) + top-120 GROUP BY origin instead of loading the table.
 */
export async function getCachedCatalogMeta(): Promise<CatalogMetaDTO> {
  if (catalogMetaCache && Date.now() < catalogMetaCache.expiresAt) {
    return catalogMetaCache.data;
  }
  const sql = getSql();
  if (!sql) return computePreviewCatalogMeta();

  const nonce = catalogVersionNonce;
  const loadMeta = async (): Promise<CatalogMetaDTO> =>
    queryCatalogMetaSummaryFromDb(sql, nonce);

  let data: CatalogMetaDTO;
  try {
    const mod = await import("next/cache");
    if (typeof mod.unstable_cache === "function") {
      const cached = mod.unstable_cache(
        loadMeta,
        ["isu-catalog-meta-v4", String(nonce)],
        { revalidate: 86_400, tags: [CHARACTERS_CACHE_TAG] }
      );
      data = await cached();
    } else {
      data = await loadMeta();
    }
  } catch {
    data = await loadMeta();
  }

  catalogMetaCache = { data, expiresAt: Date.now() + CHARACTER_CACHE_TTL_MS };
  return data;
}

function toCatalogIndexMetaDTO(
  meta: CatalogMetaDTO,
  mode: "live" | "preview",
  snapshotBaseUrl?: string
): CatalogIndexMetaDTO {
  const dto: CatalogIndexMetaDTO = {
    mode,
    version: meta.catalogVersion,
    total: meta.total,
    shardCount: Math.ceil(meta.total / CATALOG_INDEX_SHARD_SIZE),
    shardSize: CATALOG_INDEX_SHARD_SIZE,
    countsByCategory: meta.countsByCategory,
    uniqueSeries: meta.uniqueSeries,
  };
  if (snapshotBaseUrl) {
    dto.snapshotBaseUrl = snapshotBaseUrl;
  }
  return dto;
}

/**
 * Snapshot index metadata for CDN/IndexedDB client search hydration.
 * Cached 30m in RAM + 24h in Next.js Data Cache (invalidated on admin edits).
 */
export async function getCachedCatalogIndexMeta(): Promise<CatalogIndexMetaDTO> {
  const snapshotBaseUrl = getCatalogSnapshotBaseUrl();
  const sql = getSql();
  if (!sql) {
    return toCatalogIndexMetaDTO(
      computePreviewCatalogMeta(),
      "preview",
      snapshotBaseUrl
    );
  }

  if (catalogIndexMetaCache && Date.now() < catalogIndexMetaCache.expiresAt) {
    const cached = catalogIndexMetaCache.data;
    if (snapshotBaseUrl) {
      return { ...cached, snapshotBaseUrl };
    }
    const { snapshotBaseUrl: _omit, ...withoutUrl } = cached;
    void _omit;
    return withoutUrl;
  }

  if (catalogMetaCache && Date.now() < catalogMetaCache.expiresAt) {
    const dto = toCatalogIndexMetaDTO(
      catalogMetaCache.data,
      "live",
      snapshotBaseUrl
    );
    catalogIndexMetaCache = {
      data: dto,
      expiresAt: Date.now() + CHARACTER_CACHE_TTL_MS,
    };
    return dto;
  }

  const nonce = catalogVersionNonce;
  const loadIndexMeta = async (): Promise<CatalogIndexMetaDTO> => {
    const summary = await queryCatalogMetaSummaryFromDb(sql, nonce);
    return toCatalogIndexMetaDTO(summary, "live");
  };

  let baseData: CatalogIndexMetaDTO;
  try {
    const mod = await import("next/cache");
    if (typeof mod.unstable_cache === "function") {
      const cached = mod.unstable_cache(
        loadIndexMeta,
        ["isu-catalog-index-meta-v1", String(nonce)],
        { revalidate: 86_400, tags: [CHARACTERS_CACHE_TAG] }
      );
      baseData = await cached();
    } else {
      baseData = await loadIndexMeta();
    }
  } catch {
    baseData = await loadIndexMeta();
  }

  const dto: CatalogIndexMetaDTO = snapshotBaseUrl
    ? { ...baseData, snapshotBaseUrl }
    : baseData;
  catalogIndexMetaCache = {
    data: dto,
    expiresAt: Date.now() + CHARACTER_CACHE_TTL_MS,
  };
  return dto;
}

type DbCharacterIndexRow = Omit<
  DbCharacterRow,
  "fact_sheet" | "stat_attempts" | "stat_solves"
>;

/**
 * Fetches a single 1,500-row compact search index shard (no fact_sheet, no character_stats JOIN).
 * Cached 30m in RAM + 24h in Next.js Data Cache to stay well under the 2 MB limit and cut Neon egress.
 */
export async function getCachedCatalogIndexShard(
  shardIndex: number
): Promise<CatalogIndexShardDTO> {
  const sql = getSql();
  if (!sql) {
    if (!Number.isInteger(shardIndex) || shardIndex < 0) {
      return { version: "preview-v1", shard: shardIndex, tuples: [] };
    }
    const sorted = [...PREVIEW_CHARACTERS].sort(
      (a, b) =>
        b.previewRating - a.previewRating ||
        a.name.localeCompare(b.name) ||
        a.id.localeCompare(b.id)
    );
    const offset = shardIndex * CATALOG_INDEX_SHARD_SIZE;
    const slice = sorted.slice(offset, offset + CATALOG_INDEX_SHARD_SIZE);
    return {
      version: "preview-v1",
      shard: shardIndex,
      tuples: slice.map(encodeSearchIndexTuple),
    };
  }

  if (!Number.isInteger(shardIndex) || shardIndex < 0) {
    const meta = await getCachedCatalogIndexMeta();
    return { version: meta.version, shard: shardIndex, tuples: [] };
  }

  const memHit = catalogIndexShardCache.get(shardIndex);
  if (memHit && Date.now() < memHit.expiresAt) {
    return memHit.data;
  }

  const meta = await getCachedCatalogIndexMeta();
  if (shardIndex >= meta.shardCount) {
    return { version: meta.version, shard: shardIndex, tuples: [] };
  }

  const nonce = catalogVersionNonce;
  const loadShardTuples = async (): Promise<SearchIndexTuple[]> => {
    const offset = shardIndex * CATALOG_INDEX_SHARD_SIZE;
    const rows = (await sql`
      SELECT id, name, aliases, origin, media_type, category, category_label,
             kanji_mark, traits, crest_tone, rating, image_url
      FROM characters
      ORDER BY rating DESC, name ASC, id ASC
      LIMIT ${CATALOG_INDEX_SHARD_SIZE}
      OFFSET ${offset}
    `) as DbCharacterIndexRow[];
    return rows.map((row) =>
      encodeSearchIndexTuple(mapDbCharacter({ ...row, fact_sheet: "" }))
    );
  };

  let tuples: SearchIndexTuple[];
  try {
    const mod = await import("next/cache");
    if (typeof mod.unstable_cache === "function") {
      const cached = mod.unstable_cache(
        loadShardTuples,
        ["isu-catalog-index-shard-v1", String(shardIndex), String(nonce)],
        { revalidate: 86_400, tags: [CHARACTERS_CACHE_TAG] }
      );
      tuples = await cached();
    } else {
      tuples = await loadShardTuples();
    }
  } catch {
    tuples = await loadShardTuples();
  }

  const dto: CatalogIndexShardDTO = {
    version: meta.version,
    shard: shardIndex,
    tuples,
  };
  catalogIndexShardCache.set(shardIndex, {
    data: dto,
    expiresAt: Date.now() + CHARACTER_CACHE_TTL_MS,
  });
  return dto;
}

/**
 * Caches only the Top 200 highest-rated characters per category (~85 KB compact tuples,
 * 24h cross-lambda cache + 30m RAM). Never loads the full 25k table.
 */
export async function getCachedTopCharacters(
  category: CatalogCategoryKey = "all",
  limit = CATALOG_TOP_CACHE_LIMIT
): Promise<PreviewCharacter[]> {
  const normCat = normalizeCatalogCategoryKey(category);
  const clampedLimit = Math.max(1, Math.min(CATALOG_TOP_CACHE_LIMIT, limit));

  const memHit = topCharactersCache.get(normCat);
  if (memHit && Date.now() < memHit.expiresAt) {
    return memHit.data.slice(0, clampedLimit);
  }

  const sql = getSql();
  if (!sql) {
    const sorted = [...PREVIEW_CHARACTERS]
      .filter(
        (c) =>
          normCat === "all" ||
          normalizeCatalogCategoryKey(c.category) === normCat
      )
      .sort((a, b) => b.previewRating - a.previewRating || a.name.localeCompare(b.name));
    return sorted.slice(0, clampedLimit);
  }

  const loadTopTuples = async (): Promise<CompactCharacterTuple[]> => {
    const catWhere = buildCategoryPredicateSql(
      normCat === "all" ? [] : [normCat]
    );
    const queryText = `
      SELECT c.id, c.name, c.aliases, c.origin, c.media_type, c.category, c.category_label,
             c.kanji_mark, c.traits, LEFT(c.fact_sheet, 180) AS fact_sheet,
             c.crest_tone, c.rating, c.image_url,
             COALESCE(cs.attempts, 0)::int AS stat_attempts,
             COALESCE(cs.solves, 0)::int AS stat_solves
      FROM characters c
      LEFT JOIN character_stats cs ON cs.character_id = c.id
      WHERE ${catWhere}
      ORDER BY c.rating DESC, c.name ASC, c.id ASC
      LIMIT $1
    `;
    let rows: DbCharacterRow[];
    try {
      rows = (await sql.query(queryText, [CATALOG_TOP_CACHE_LIMIT])) as DbCharacterRow[];
    } catch (err) {
      const code =
        err && typeof err === "object" && "code" in err
          ? String((err as { code?: unknown }).code ?? "")
          : "";
      if (code === "42P01") {
        await ensureExtraTables();
        rows = (await sql.query(queryText, [CATALOG_TOP_CACHE_LIMIT])) as DbCharacterRow[];
      } else {
        throw err;
      }
    }
    if (rows.length === 0 && normCat === "all" && !seededChecked) {
      await ensureStarterCharactersSeeded();
      rows = (await sql.query(queryText, [CATALOG_TOP_CACHE_LIMIT])) as DbCharacterRow[];
    }
    return rows.map(encodeCharacterTuple);
  };

  let tuples: CompactCharacterTuple[];
  try {
    const mod = await import("next/cache");
    if (typeof mod.unstable_cache === "function") {
      const cached = mod.unstable_cache(
        loadTopTuples,
        ["isu-catalog-top200-v1", normCat],
        { revalidate: 86_400, tags: [CHARACTERS_CACHE_TAG] }
      );
      tuples = await cached();
    } else {
      tuples = await loadTopTuples();
    }
  } catch {
    tuples = await loadTopTuples();
  }

  const decoded = tuples.map(decodeCharacterTuple);
  topCharactersCache.set(normCat, {
    data: decoded,
    expiresAt: Date.now() + CHARACTER_CACHE_TTL_MS,
  });
  return decoded.slice(0, clampedLimit);
}

/**
 * 25k-scale character query engine: serves unfiltered top-200 pages from cache (0 Neon queries)
 * and pushes search, series, category, random, and deep pagination filters straight into SQL.
 */
export async function queryCharactersFromDb(
  opts: CharacterQueryOptions
): Promise<CharacterQueryResult> {
  const search = opts.search?.trim() ?? "";
  const series = opts.series?.trim() ?? "";
  const normCat = normalizeCatalogCategoryKey(opts.category);
  const allowedCats = Array.isArray(opts.allowedCategories)
    ? Array.from(
        new Set(
          opts.allowedCategories
            .map((c) => normalizeCatalogCategoryKey(c))
            .filter((c): c is Exclude<CatalogCategoryKey, "all"> => c !== "all")
        )
      )
    : [];
  const requestedIds = Array.isArray(opts.ids)
    ? Array.from(new Set(opts.ids.map((s) => s.trim()).filter(Boolean))).slice(0, 60)
    : [];
  const random = Boolean(opts.random);
  const offset = Math.max(0, opts.offset ?? 0);
  const limit = Math.max(1, Math.min(500, opts.limit ?? 60));

  const sql = getSql();
  if (!sql) {
    const meta = computePreviewCatalogMeta();
    const sorted = [...PREVIEW_CHARACTERS].sort(
      (a, b) => b.previewRating - a.previewRating || a.name.localeCompare(b.name)
    );
    const idSet = requestedIds.length > 0 ? new Set(requestedIds) : null;
    const allowedSet = allowedCats.length > 0 ? new Set(allowedCats) : null;
    const matchedRaw = sorted.filter((item) => {
      if (idSet && !idSet.has(item.id)) return false;
      const itemCat = normalizeCatalogCategoryKey(item.category);
      if (allowedSet && !allowedSet.has(itemCat as Exclude<CatalogCategoryKey, "all">)) {
        return false;
      }
      if (normCat !== "all" && itemCat !== normCat) return false;
      return matchesCharacterSearch(item, search, series);
    });
    const filtered = search
      ? sortMatchedCharacters(matchedRaw, search)
      : matchedRaw;
    let characters = filtered.slice(offset, offset + limit);
    if (random && filtered.length > 0) {
      const pool = [...filtered];
      const count = Math.min(limit, pool.length);
      for (let i = 0; i < count; i++) {
        const j = i + Math.floor(Math.random() * (pool.length - i));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }
      characters = pool.slice(0, count);
    }
    return {
      mode: "preview",
      totalInDatabase: meta.total,
      totalMatched: filtered.length,
      characters,
      uniqueSeries: meta.uniqueSeries,
    };
  }

  const meta = await getCachedCatalogMeta();

  // Compute effective category filter intersection
  const effectiveCats: CatalogCategoryKey[] = (() => {
    if (allowedCats.length > 0 && normCat !== "all") {
      return allowedCats.includes(normCat) ? [normCat] : [];
    }
    if (allowedCats.length > 0) return allowedCats;
    if (normCat !== "all") return [normCat];
    return ["all"];
  })();
  const impossibleCategoryFilter = allowedCats.length > 0 && normCat !== "all" && effectiveCats.length === 0;
  if (impossibleCategoryFilter) {
    return {
      mode: "live",
      totalInDatabase: meta.total,
      totalMatched: 0,
      characters: [],
      uniqueSeries: meta.uniqueSeries,
    };
  }

  // Case 1: Specific IDs requested -> narrow WHERE id = ANY(...)
  if (requestedIds.length > 0) {
    const byId = await getCharactersByIds(requestedIds);
    const list = requestedIds
      .map((id) => byId.get(id))
      .filter((c): c is PreviewCharacter => Boolean(c));
    const allowedSet = allowedCats.length > 0 ? new Set(allowedCats) : null;
    const matchedRaw = list.filter((item) => {
      const itemCat = normalizeCatalogCategoryKey(item.category);
      if (allowedSet && !allowedSet.has(itemCat as Exclude<CatalogCategoryKey, "all">)) {
        return false;
      }
      if (normCat !== "all" && itemCat !== normCat) return false;
      return matchesCharacterSearch(item, search, series);
    });
    const filtered = search
      ? sortMatchedCharacters(matchedRaw, search)
      : matchedRaw;
    let characters = filtered.slice(offset, offset + limit);
    if (random && filtered.length > 0) {
      const pool = [...filtered];
      const count = Math.min(limit, pool.length);
      for (let i = 0; i < count; i++) {
        const j = i + Math.floor(Math.random() * (pool.length - i));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }
      characters = pool.slice(0, count);
    }
    return {
      mode: "live",
      totalInDatabase: meta.total,
      totalMatched: filtered.length,
      characters,
      uniqueSeries: meta.uniqueSeries,
    };
  }

  // Case 2: Unfiltered browse within Top 200 -> 0 Neon queries via cached top-200 slice
  const isSingleCatOrAll =
    effectiveCats.length === 1 &&
    (effectiveCats[0] === "all" ||
      effectiveCats[0] === "anime-japan" ||
      effectiveCats[0] === "game-anime" ||
      effectiveCats[0] === "vtuber");
  if (
    !search &&
    !series &&
    !random &&
    isSingleCatOrAll &&
    offset + limit <= CATALOG_TOP_CACHE_LIMIT
  ) {
    const catKey = effectiveCats[0];
    const topChars = await getCachedTopCharacters(catKey, offset + limit);
    const totalMatched =
      catKey === "all" ? meta.total : meta.countsByCategory[catKey];
    return {
      mode: "live",
      totalInDatabase: meta.total,
      totalMatched,
      characters: topChars.slice(offset, offset + limit),
      uniqueSeries: meta.uniqueSeries,
    };
  }

  // Case 3: Push category, series, search, random, or deep offset directly to SQL
  const whereClauses: string[] = [buildCategoryPredicateSql(effectiveCats)];
  const params: unknown[] = [];
  const pushParam = (val: unknown) => {
    params.push(val);
    return `$${params.length}`;
  };

  if (series) {
    const seriesGroups = expandSqlSearchPatterns(series);
    for (const group of seriesGroups) {
      if (group.length > 0) {
        const p = pushParam(group);
        whereClauses.push(`c.origin ILIKE ANY(${p}::text[])`);
      }
    }
  }

  if (search) {
    const searchGroups = expandSqlSearchPatterns(search);
    const haystackSql =
      `(c.name || ' ' || c.origin || ' ' || c.media_type || ' ' || array_to_string(c.aliases, ' ') || ' ' || array_to_string(c.traits, ' '))`;
    for (const group of searchGroups) {
      if (group.length > 0) {
        const p = pushParam(group);
        whereClauses.push(`${haystackSql} ILIKE ANY(${p}::text[])`);
      }
    }
  }

  const whereSql = whereClauses.join(" AND ");
  const selectCols = `
    c.id, c.name, c.aliases, c.origin, c.media_type, c.category, c.category_label,
    c.kanji_mark, c.traits, LEFT(c.fact_sheet, 180) AS fact_sheet,
    c.crest_tone, c.rating, c.image_url,
    COALESCE(cs.attempts, 0)::int AS stat_attempts,
    COALESCE(cs.solves, 0)::int AS stat_solves
  `;

  const runParameterized = async (q: string, p: unknown[]) => {
    try {
      return (await sql.query(q, p)) as DbCharacterRow[];
    } catch (err) {
      const code =
        err && typeof err === "object" && "code" in err
          ? String((err as { code?: unknown }).code ?? "")
          : "";
      if (code === "42P01") {
        await ensureExtraTables();
        return (await sql.query(q, p)) as DbCharacterRow[];
      }
      throw err;
    }
  };

  if (random) {
    const limitParam = pushParam(limit);
    // For unfiltered single random pick on 25k rows, use O(1)-ish random offset instead of sorting 25k rows
    if (!search && !series && effectiveCats.length === 1 && effectiveCats[0] === "all" && limit <= 20 && meta.total > limit) {
      const randOffset = Math.floor(Math.random() * Math.max(1, meta.total - limit));
      const offParam = `$${params.length + 1}`;
      const rows = await runParameterized(
        `SELECT ${selectCols}
         FROM characters c
         LEFT JOIN character_stats cs ON cs.character_id = c.id
         WHERE c.image_url IS NOT NULL
         ORDER BY c.id ASC
         LIMIT ${limitParam} OFFSET ${offParam}`,
        [...params, randOffset]
      );
      if (rows.length > 0) {
        return {
          mode: "live",
          totalInDatabase: meta.total,
          totalMatched: meta.total,
          characters: rows.map(mapDbCharacter),
          uniqueSeries: meta.uniqueSeries,
        };
      }
    }

    const rows = await runParameterized(
      `SELECT ${selectCols}
       FROM characters c
       LEFT JOIN character_stats cs ON cs.character_id = c.id
       WHERE ${whereSql}
       ORDER BY RANDOM()
       LIMIT ${limitParam}`,
      params
    );
    const mapped = rows.map(mapDbCharacter);
    return {
      mode: "live",
      totalInDatabase: meta.total,
      totalMatched: mapped.length,
      characters: mapped,
      uniqueSeries: meta.uniqueSeries,
    };
  }

  // Deep pagination with no search/series: fetch exact page only
  if (!search && !series) {
    const limitParam = pushParam(limit);
    const offsetParam = pushParam(offset);
    const rows = await runParameterized(
      `SELECT ${selectCols}
       FROM characters c
       LEFT JOIN character_stats cs ON cs.character_id = c.id
       WHERE ${whereSql}
       ORDER BY c.rating DESC, c.name ASC, c.id ASC
       LIMIT ${limitParam} OFFSET ${offsetParam}`,
      params
    );
    const totalMatched = effectiveCats.includes("all")
      ? meta.total
      : effectiveCats.reduce(
          (sum, cat) =>
            sum + (cat === "all" ? 0 : meta.countsByCategory[cat]),
          0
        );
    return {
      mode: "live",
      totalInDatabase: meta.total,
      totalMatched,
      characters: rows.map(mapDbCharacter),
      uniqueSeries: meta.uniqueSeries,
    };
  }

  // Text/series search: fetch bounded top candidates via SQL, then apply exact JS relevance ranking
  const candidateLimit = Math.min(200, Math.max(80, offset + limit * 2));
  const limitParam = pushParam(candidateLimit);
  const rows = await runParameterized(
    `SELECT ${selectCols}
     FROM characters c
     LEFT JOIN character_stats cs ON cs.character_id = c.id
     WHERE ${whereSql}
     ORDER BY c.rating DESC, c.name ASC, c.id ASC
     LIMIT ${limitParam}`,
    params
  );

  const mapped = rows.map(mapDbCharacter);
  const verified = mapped.filter((item) =>
    matchesCharacterSearch(item, search, series)
  );
  const ranked = search ? sortMatchedCharacters(verified, search) : verified;

  return {
    mode: "live",
    totalInDatabase: meta.total,
    totalMatched: ranked.length,
    characters: ranked.slice(offset, offset + limit),
    uniqueSeries: meta.uniqueSeries,
  };
}

/**
 * Picks today's deterministic Daily Challenge target in 1 single Neon row (~700 B/day),
 * cached in RAM + Next.js Data Cache for 24 hours.
 */
export async function getDailyTargetCharacter(
  dateKey: string
): Promise<PreviewCharacter | null> {
  const mem = dailyTargetCache.get(dateKey);
  if (mem && Date.now() < mem.expiresAt) {
    return mem.data;
  }

  const sql = getSql();
  if (!sql) {
    const withArt = PREVIEW_CHARACTERS.filter((c) => Boolean(c.imageUrl));
    const pool = (withArt.length >= 10 ? withArt : PREVIEW_CHARACTERS)
      .slice()
      .sort((a, b) => a.id.localeCompare(b.id));
    if (pool.length === 0) return null;
    const idx = fnv1aHash32(`isekai-daily-v1:${dateKey}`) % pool.length;
    return pool[idx] ?? pool[0];
  }

  const loadDailyTarget = async (): Promise<CompactCharacterTuple | null> => {
    const imgCountRows = (await sql`
      SELECT COUNT(*)::int AS total FROM characters WHERE image_url IS NOT NULL
    `) as Array<{ total?: number }>;
    const imgTotal = Number(imgCountRows[0]?.total ?? 0);

    if (imgTotal >= 10) {
      const offset = fnv1aHash32(`isekai-daily-v1:${dateKey}`) % imgTotal;
      const rows = (await sql`
        SELECT id, name, aliases, origin, media_type, category, category_label,
               kanji_mark, traits, LEFT(fact_sheet, 180) AS fact_sheet,
               crest_tone, rating, image_url
        FROM characters
        WHERE image_url IS NOT NULL
        ORDER BY id ASC
        LIMIT 1 OFFSET ${offset}
      `) as DbCharacterRow[];
      return rows[0] ? encodeCharacterTuple(rows[0]) : null;
    }

    const allCountRows = (await sql`
      SELECT COUNT(*)::int AS total FROM characters
    `) as Array<{ total?: number }>;
    let total = Number(allCountRows[0]?.total ?? 0);
    if (total === 0 && !seededChecked) {
      await ensureStarterCharactersSeeded();
      const recount = (await sql`
        SELECT COUNT(*)::int AS total FROM characters
      `) as Array<{ total?: number }>;
      total = Number(recount[0]?.total ?? 0);
    }
    if (total === 0) return null;
    const offset = fnv1aHash32(`isekai-daily-v1:${dateKey}`) % total;
    const rows = (await sql`
      SELECT id, name, aliases, origin, media_type, category, category_label,
             kanji_mark, traits, LEFT(fact_sheet, 180) AS fact_sheet,
             crest_tone, rating, image_url
      FROM characters
      ORDER BY id ASC
      LIMIT 1 OFFSET ${offset}
    `) as DbCharacterRow[];
    return rows[0] ? encodeCharacterTuple(rows[0]) : null;
  };

  let tuple: CompactCharacterTuple | null;
  try {
    const mod = await import("next/cache");
    if (typeof mod.unstable_cache === "function") {
      const cached = mod.unstable_cache(
        loadDailyTarget,
        ["isu-daily-target-v1", dateKey],
        { revalidate: 86_400, tags: [CHARACTERS_CACHE_TAG] }
      );
      tuple = await cached();
    } else {
      tuple = await loadDailyTarget();
    }
  } catch {
    tuple = await loadDailyTarget();
  }

  const decoded = tuple ? decodeCharacterTuple(tuple) : null;
  dailyTargetCache.set(dateKey, {
    data: decoded,
    expiresAt: Date.now() + CHARACTER_CACHE_TTL_MS,
  });
  return decoded;
}

/**
 * Samples a small, bounded subset of characters directly in SQL for game modes
 * (Impostor, Speed Trivia, Draft Battle, Auto-Assign AFK, Tournament rooms) — never loads 25k rows.
 */
export async function sampleGameCharactersFromDb(
  opts: SampleGameCharactersOptions = {}
): Promise<PreviewCharacter[]> {
  const limit = Math.max(1, Math.min(200, opts.limit ?? 60));
  const preferImages = opts.preferImages !== false;
  const customIds = Array.isArray(opts.customIds)
    ? Array.from(new Set(opts.customIds.filter(Boolean)))
    : [];
  const categories = Array.isArray(opts.categories)
    ? Array.from(
        new Set(
          opts.categories
            .map((c) => normalizeCatalogCategoryKey(c))
            .filter((c): c is Exclude<CatalogCategoryKey, "all"> => c !== "all")
        )
      )
    : [];
  const seriesKeywords = Array.isArray(opts.seriesKeywords)
    ? opts.seriesKeywords.map((k) => k.trim()).filter(Boolean)
    : [];

  // Custom Pack: load ONLY the exact selected character IDs
  if (customIds.length >= 12) {
    const map = await getCharactersByIds(customIds);
    const list = customIds
      .map((id) => map.get(id))
      .filter((c): c is PreviewCharacter => Boolean(c));
    return list.slice(0, Math.max(limit, customIds.length));
  }

  const sql = getSql();
  if (!sql) {
    const filtered = PREVIEW_CHARACTERS.filter((c) => {
      if (
        categories.length > 0 &&
        !categories.includes(
          normalizeCatalogCategoryKey(c.category) as Exclude<
            CatalogCategoryKey,
            "all"
          >
        )
      ) {
        return false;
      }
      if (
        seriesKeywords.length > 0 &&
        !seriesKeywords.some((kw) => matchesCharacterSearch(c, "", kw))
      ) {
        return false;
      }
      return true;
    });
    const pool = filtered.length >= 6 ? filtered : PREVIEW_CHARACTERS;
    return pool.slice(0, limit);
  }

  const whereClauses: string[] = [buildCategoryPredicateSql(categories)];
  const params: unknown[] = [];
  const pushParam = (val: unknown) => {
    params.push(val);
    return `$${params.length}`;
  };

  if (seriesKeywords.length > 0) {
    const kwPatterns = new Set<string>();
    for (const kw of seriesKeywords) {
      const expanded = expandSqlSearchPatterns(kw);
      for (const group of expanded) {
        for (const pat of group) kwPatterns.add(pat);
      }
    }
    if (kwPatterns.size > 0) {
      const p = pushParam(Array.from(kwPatterns));
      whereClauses.push(`c.origin ILIKE ANY(${p}::text[])`);
    }
  }

  const limitParam = pushParam(limit);
  const runSample = async (requireImage: boolean) => {
    const clauses = requireImage
      ? [...whereClauses, "c.image_url IS NOT NULL"]
      : whereClauses;
    const rows = (await sql.query(
      `SELECT c.id, c.name, c.aliases, c.origin, c.media_type, c.category, c.category_label,
              c.kanji_mark, c.traits, LEFT(c.fact_sheet, 180) AS fact_sheet,
              c.crest_tone, c.rating, c.image_url
       FROM characters c
       WHERE ${clauses.join(" AND ")}
       ORDER BY RANDOM()
       LIMIT ${limitParam}`,
      params
    )) as DbCharacterRow[];
    return rows.map(mapDbCharacter);
  };

  let sampled = await runSample(preferImages);
  if (sampled.length < Math.min(12, limit) && preferImages) {
    sampled = await runSample(false);
  }
  if (sampled.length < 3 && (categories.length > 0 || seriesKeywords.length > 0)) {
    const fallbackRows = (await sql`
      SELECT id, name, aliases, origin, media_type, category, category_label,
             kanji_mark, traits, LEFT(fact_sheet, 180) AS fact_sheet,
             crest_tone, rating, image_url
      FROM characters
      WHERE image_url IS NOT NULL
      ORDER BY RANDOM()
      LIMIT ${limit}
    `) as DbCharacterRow[];
    sampled = fallbackRows.map(mapDbCharacter);
  }
  return sampled;
}

/**
 * Fetches a compact (~100-180 row) Pokajan deck pool directly in SQL covering the chosen
 * preset franchises plus fallback 4+-member series — avoids loading 25k rows on Pokajan start.
 */
export async function getPokajanPoolFromDb(
  presetId: string
): Promise<PreviewCharacter[]> {
  const sql = getSql();
  if (!sql) return PREVIEW_CHARACTERS;

  const preset =
    POKAJAN_SERIES_PRESETS.find((p) => p.id === presetId) ??
    POKAJAN_SERIES_PRESETS[0];

  const collected = new Map<string, PreviewCharacter>();

  const loadPresetRows = async (): Promise<DbCharacterRow[]> => {
    if (!preset || preset.seriesHints.length === 0) return [];
    const hintPatterns = new Set<string>();
    for (const hint of preset.seriesHints) {
      const expanded = expandSqlSearchPatterns(hint);
      for (const group of expanded) {
        for (const pat of group) hintPatterns.add(pat);
      }
    }
    if (hintPatterns.size === 0) return [];
    const patternArr = Array.from(hintPatterns);
    return (await sql`
      WITH ranked AS (
        SELECT id, name, aliases, origin, media_type, category, category_label,
               kanji_mark, traits, LEFT(fact_sheet, 180) AS fact_sheet,
               crest_tone, rating, image_url,
               ROW_NUMBER() OVER (PARTITION BY LOWER(origin) ORDER BY rating DESC, id ASC) AS rn
        FROM characters
        WHERE origin ILIKE ANY(${patternArr}::text[])
      )
      SELECT id, name, aliases, origin, media_type, category, category_label,
             kanji_mark, traits, fact_sheet, crest_tone, rating, image_url
      FROM ranked
      WHERE rn <= 16
      ORDER BY rating DESC
      LIMIT 160
    `) as DbCharacterRow[];
  };

  const loadRandomSeriesRows = async (): Promise<DbCharacterRow[]> => {
    const now = Date.now();
    let origins: string[];
    if (
      pokajanEligibleOriginsCache &&
      now < pokajanEligibleOriginsCache.expiresAt
    ) {
      origins = pokajanEligibleOriginsCache.origins;
    } else {
      const originRows = (await sql`
        SELECT origin
        FROM characters
        WHERE image_url IS NOT NULL
        GROUP BY origin
        HAVING COUNT(*) >= 4
      `) as Array<{ origin: string }>;
      origins = originRows.map((r) => r.origin).filter(Boolean);
      pokajanEligibleOriginsCache = {
        origins,
        expiresAt: now + POKAJAN_ORIGINS_CACHE_TTL_MS,
      };
    }

    if (origins.length === 0) return [];

    // Pick 10 distinct random origins in JS (Fisher-Yates partial shuffle, avoids ORDER BY RANDOM() full-table scan)
    const poolCopy = origins.slice();
    const takeCount = Math.min(10, poolCopy.length);
    for (let i = 0; i < takeCount; i++) {
      const j = i + Math.floor(Math.random() * (poolCopy.length - i));
      const tmp = poolCopy[i];
      poolCopy[i] = poolCopy[j];
      poolCopy[j] = tmp;
    }
    const pickedOrigins = poolCopy.slice(0, takeCount);

    return (await sql`
      WITH ranked AS (
        SELECT c.id, c.name, c.aliases, c.origin, c.media_type, c.category, c.category_label,
               c.kanji_mark, c.traits, LEFT(c.fact_sheet, 180) AS fact_sheet,
               c.crest_tone, c.rating, c.image_url,
               ROW_NUMBER() OVER (PARTITION BY c.origin ORDER BY c.rating DESC, c.id ASC) AS rn
        FROM characters c
        WHERE c.origin = ANY(${pickedOrigins}::text[])
          AND c.image_url IS NOT NULL
      )
      SELECT id, name, aliases, origin, media_type, category, category_label,
             kanji_mark, traits, fact_sheet, crest_tone, rating, image_url
      FROM ranked
      WHERE rn <= 10
      LIMIT 100
    `) as DbCharacterRow[];
  };

  // Run preset fetch and cached-origin narrow random fetch in parallel
  const [presetRows, randomSeriesRows] = await Promise.all([
    loadPresetRows(),
    loadRandomSeriesRows(),
  ]);

  for (const r of presetRows) {
    collected.set(r.id, mapDbCharacter(r));
  }
  for (const r of randomSeriesRows) {
    if (!collected.has(r.id)) {
      collected.set(r.id, mapDbCharacter(r));
    }
  }

  if (collected.size < 16) {
    const topFallback = await getCachedTopCharacters("all", 200);
    for (const c of topFallback) {
      if (!collected.has(c.id)) collected.set(c.id, c);
    }
  }

  return Array.from(collected.values());
}

/**
 * Resolves a small set of character IDs with 0 Neon queries when the lambda's RAM cache
 * is warm, or falls back to a single narrow `WHERE id = ANY(...)` query when cold.
 */
export async function getCharactersByIds(
  ids: string[]
): Promise<Map<string, PreviewCharacter>> {
  const uniqueIds = Array.from(
    new Set(ids.filter((id): id is string => typeof id === "string" && id.length > 0))
  );
  const result = new Map<string, PreviewCharacter>();
  if (uniqueIds.length === 0) return result;

  const missing: string[] = [];
  const warmMap =
    characterCache && Date.now() < characterCache.expiresAt
      ? characterCache.byId
      : null;
  const topAll = topCharactersCache.get("all");
  const topAllById =
    topAll && Date.now() < topAll.expiresAt
      ? new Map(topAll.data.map((c) => [c.id, c]))
      : null;

  for (const id of uniqueIds) {
    const hit = warmMap?.get(id) ?? topAllById?.get(id);
    if (hit) result.set(id, hit);
    else missing.push(id);
  }

  if (missing.length === 0) return result;

  const sql = getSql();
  if (!sql) {
    for (const c of PREVIEW_CHARACTERS) {
      if (missing.includes(c.id)) result.set(c.id, c);
    }
    return result;
  }

  const rows = (await sql`
    SELECT id, name, aliases, origin, media_type, category, category_label,
           kanji_mark, traits, LEFT(fact_sheet, 180) AS fact_sheet,
           crest_tone, rating, image_url
    FROM characters
    WHERE id = ANY(${missing})
  `) as DbCharacterRow[];

  for (const row of rows) {
    result.set(row.id, mapDbCharacter(row));
  }
  return result;
}

export async function getCachedLeaderboard(): Promise<CachedLeaderboardRow[]> {
  if (leaderboardCache && Date.now() < leaderboardCache.expiresAt) {
    return leaderboardCache.rows;
  }
  const sql = getSql();
  if (!sql) return [];

  const loadLeaderboard = async (): Promise<CachedLeaderboardRow[]> => {
    const raw = (await sql`
      SELECT username_slug, nickname, sigil_id, granted_title, wins, points,
             profile_config->>'_grantedTitleColor' AS granted_title_color,
             profile_config->>'avatarImageUrl' AS avatar_url,
             profile_config->>'bannerImageUrl' AS banner_url,
             profile_config->>'bannerId' AS banner_id
      FROM users
      WHERE points > 0 OR wins > 0
      ORDER BY points DESC, wins DESC, updated_at ASC
      LIMIT 10
    `) as Array<{
      username_slug: string;
      nickname: string;
      sigil_id: string;
      granted_title: string | null;
      granted_title_color: string | null;
      wins: number;
      points: number;
      avatar_url: string | null;
      banner_url: string | null;
      banner_id: string | null;
    }>;

    return raw.map((row, idx) => ({
      rank: idx + 1,
      slug: row.username_slug,
      nickname: row.nickname,
      sigilId: row.sigil_id,
      grantedTitle: row.granted_title ?? "",
      grantedTitleColor:
        sanitizeGrantedTitleColor(row.granted_title_color) ?? "",
      wins: Number(row.wins) || 0,
      points: Number(row.points) || 0,
      avatarImageUrl: row.avatar_url ?? "",
      bannerImageUrl: row.banner_url ?? "",
      bannerId: row.banner_id ?? "",
    }));
  };

  let rows: CachedLeaderboardRow[];
  try {
    const mod = await import("next/cache");
    if (typeof mod.unstable_cache === "function") {
      const cached = mod.unstable_cache(
        loadLeaderboard,
        ["isu-leaderboard-top10-v2"],
        { revalidate: 120, tags: [LEADERBOARD_CACHE_TAG] }
      );
      rows = await cached();
    } else {
      rows = await loadLeaderboard();
    }
  } catch {
    rows = await loadLeaderboard();
  }

  leaderboardCache = {
    rows,
    expiresAt: Date.now() + LEADERBOARD_CACHE_TTL_MS,
  };
  return rows;
}

export async function getCachedTournaments(): Promise<CachedTournamentRow[]> {
  if (tournamentsCache && Date.now() < tournamentsCache.expiresAt) {
    return tournamentsCache.rows;
  }
  const sql = getSql();
  if (!sql) return [];

  const loadTournaments = async (): Promise<CachedTournamentRow[]> => {
    await ensureExtraTables();
    const rows = (await sql`
      SELECT id, title, status, max_players, round_themes, participants, bracket,
             champion_user_id, champion_title, champion_title_color, champion_badge, created_at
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
      round_themes: unknown[];
      participants: unknown[];
      bracket: unknown[];
      champion_user_id: string | null;
      champion_title: string;
      champion_title_color: string | null;
      champion_badge: unknown;
      created_at: string;
    }>;

    return rows.map((r) => ({
      id: r.id,
      title: r.title,
      status: r.status,
      maxPlayers: Number(r.max_players) || 8,
      roundThemes: Array.isArray(r.round_themes) ? r.round_themes : [],
      participants: Array.isArray(r.participants) ? r.participants : [],
      bracket: Array.isArray(r.bracket) ? r.bracket : [],
      championUserId: r.champion_user_id,
      championTitle: r.champion_title,
      championTitleColor:
        sanitizeGrantedTitleColor(r.champion_title_color) ?? "",
      championBadge: sanitizeTournamentChampionBadge(
        r.champion_badge,
        `Juara 1 · ${r.title}`
      ),
      createdAt: r.created_at,
    }));
  };

  let rows: CachedTournamentRow[];
  try {
    const mod = await import("next/cache");
    if (typeof mod.unstable_cache === "function") {
      const cached = mod.unstable_cache(
        loadTournaments,
        ["isu-tournaments-list-v2"],
        { revalidate: 30, tags: [TOURNAMENTS_CACHE_TAG] }
      );
      rows = await cached();
    } else {
      rows = await loadTournaments();
    }
  } catch {
    rows = await loadTournaments();
  }

  tournamentsCache = {
    rows,
    expiresAt: Date.now() + TOURNAMENTS_CACHE_TTL_MS,
  };
  return rows;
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
        { revalidate: 86_400, tags: [CHARACTERS_CACHE_TAG] }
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

export function getDatabaseUrl(
  env: Record<string, string | undefined> = process.env
): string | null {
  const candidates = [
    env.DATABASE_URL,
    env.POSTGRES_URL,
    env.POSTGRES_PRISMA_URL,
    env.POSTGRES_URL_NON_POOLING,
  ];
  for (const candidate of candidates) {
    const trimmed = candidate?.trim();
    if (trimmed) return trimmed;
  }
  return null;
}

export function getBackendEnvStatus(
  env: Record<string, string | undefined> = process.env
) {
  const superAdminIds = (env.SUPER_ADMIN_DISCORD_IDS ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);

  return {
    hasDatabaseUrl: Boolean(getDatabaseUrl(env)),
    hasDiscordAuth: Boolean(
      env.DISCORD_CLIENT_ID?.trim() &&
        env.DISCORD_CLIENT_SECRET?.trim() &&
        env.AUTH_SECRET?.trim()
    ),
    superAdminCount: superAdminIds.length,
  };
}

export function isSuperAdminDiscordId(
  discordId?: string | null,
  env: Record<string, string | undefined> = process.env
): boolean {
  if (!discordId) return false;
  const allowlist = (env.SUPER_ADMIN_DISCORD_IDS ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);
  return allowlist.includes(discordId);
}

export function getSql() {
  const url = getDatabaseUrl();
  if (!url) {
    cachedSqlClient = null;
    return null;
  }
  if (!cachedSqlClient || cachedSqlClient.url !== url) {
    cachedSqlClient = { url, sql: neon(url) };
  }
  return cachedSqlClient.sql;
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

export function normalizeCharacterCategory(
  category: string,
  mediaType?: string | null,
  origin?: string | null
): CategoryId {
  const isVtuber =
    category === "vtuber" ||
    mediaType === "Streamer" ||
    VTUBER_ORIGIN_REGEX.test(origin ?? "");
  if (isVtuber) return "vtuber";
  if (category === "meme-anime" || mediaType === "Meme") return "anime-japan";
  if (category === "game-anime") return "game-anime";
  return "anime-japan";
}

export function mapDbCharacter(row: DbCharacterRow): PreviewCharacter {
  const normalizedCat = normalizeCharacterCategory(
    row.category,
    row.media_type,
    row.origin
  );
  const isVtuber = normalizedCat === "vtuber";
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
    category: normalizedCat,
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
