import { neon, type NeonQueryFunction } from "@neondatabase/serverless";
import {
  PREVIEW_CHARACTERS,
  type CategoryId,
  type MediaType,
  type PreviewCharacter,
} from "@/data/preview-data";

let cachedSql: NeonQueryFunction<false, false> | null = null;
let seededChecked = false;
let characterCache: { data: PreviewCharacter[]; expiresAt: number } | null = null;
const CHARACTER_CACHE_TTL_MS = 60_000;

export function invalidateCharacterCache(): void {
  characterCache = null;
}

export async function getCachedDbCharacters(): Promise<PreviewCharacter[]> {
  if (characterCache && Date.now() < characterCache.expiresAt) {
    return characterCache.data;
  }
  const sql = getSql();
  if (!sql) return PREVIEW_CHARACTERS;

  await ensureStarterCharactersSeeded();
  const rows = (await sql`
    SELECT id, name, aliases, origin, media_type, category, category_label,
           kanji_mark, traits, fact_sheet, crest_tone, rating, image_url
    FROM characters
    ORDER BY rating DESC, name ASC
  `) as DbCharacterRow[];
  const mapped = rows.map(mapDbCharacter);
  characterCache = {
    data: mapped,
    expiresAt: Date.now() + CHARACTER_CACHE_TTL_MS,
  };
  return mapped;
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
