import type {
  CategoryId,
  MediaType,
  PreviewCharacter,
} from "../data/preview-data.ts";
import {
  canonicalizeSeriesName,
  expandSeriesSynonyms,
  normalizeSearchText,
} from "./character-search.ts";

export const CATALOG_INDEX_SHARD_SIZE = 1500;

const DEFAULT_CATEGORY_LABELS: Record<CategoryId, string> = {
  "game-anime": "Game Anime Style",
  vtuber: "Streamer / VTuber",
  "meme-anime": "Anime & Kultur Jepang",
  "anime-japan": "Anime & Kultur Jepang",
};

/**
 * Compact wire format for CDN/IndexedDB character search index shards.
 * Omits `fact_sheet` and dynamic `character_stats` so each 1,500-row shard
 * stays well under Next.js's 2 MB Data Cache limit and browser search runs
 * directly against pre-normalized strings without NFD/regex overhead.
 */
export type SearchIndexTuple = [
  id: string,
  name: string,
  aliases: string[],
  origin: string,
  mediaType: MediaType,
  category: CategoryId,
  kanjiMark: string,
  traits: string[],
  crestTone: string,
  rating: number,
  imageUrl: string | null,
  normHaystack: string,
  normOrigin: string,
  customCategoryLabel?: string,
];

export interface CatalogIndexMetaDTO {
  mode: "live" | "preview";
  version: string;
  total: number;
  shardCount: number;
  shardSize: number;
  countsByCategory: {
    "anime-japan": number;
    "game-anime": number;
    vtuber: number;
  };
  uniqueSeries: string[];
  snapshotBaseUrl?: string;
}

export interface CatalogIndexShardDTO {
  version: string;
  shard: number;
  tuples: SearchIndexTuple[];
}

export interface IndexedCharacterRecord {
  char: PreviewCharacter;
  normName: string;
  normOrigin: string;
  normHaystack: string;
}

export interface LocalCatalogQueryOptions {
  search?: string;
  series?: string;
  category?: string;
  allowedCategories?: string[];
  ids?: string[];
  offset?: number;
  limit?: number;
}

export interface LocalCatalogQueryResult {
  totalMatched: number;
  characters: PreviewCharacter[];
}

function normalizeCatKey(raw?: string): CategoryId | "all" {
  if (raw === "game-anime" || raw === "vtuber" || raw === "anime-japan") {
    return raw;
  }
  if (raw === "meme-anime") return "anime-japan";
  return "all";
}

export function buildPreNormalizedSearchFields(input: {
  name: string;
  origin: string;
  mediaType: string;
  aliases: string[];
  traits: string[];
}): { normName: string; normOrigin: string; normHaystack: string } {
  const normName = normalizeSearchText(input.name);
  const rawOrigin = normalizeSearchText(input.origin);
  const canonicalOrigin = normalizeSearchText(
    canonicalizeSeriesName(input.origin)
  );
  const originBase =
    canonicalOrigin && canonicalOrigin !== rawOrigin
      ? `${rawOrigin} ${canonicalOrigin}`
      : rawOrigin;
  const synonyms = expandSeriesSynonyms(originBase);
  const normOrigin = synonyms ? `${originBase} ${synonyms}`.trim() : originBase;

  const extraParts: string[] = [normName, normOrigin];
  const normMedia = normalizeSearchText(input.mediaType);
  if (normMedia) extraParts.push(normMedia);
  for (const alias of input.aliases) {
    const n = normalizeSearchText(alias);
    if (n) extraParts.push(n);
  }
  for (const trait of input.traits) {
    const n = normalizeSearchText(trait);
    if (n) extraParts.push(n);
  }

  return {
    normName,
    normOrigin,
    normHaystack: extraParts.join(" ").trim(),
  };
}

export function encodeSearchIndexTuple(
  char: PreviewCharacter
): SearchIndexTuple {
  const normalizedCat =
    char.category === "meme-anime" ? "anime-japan" : char.category;
  const { normOrigin, normHaystack } = buildPreNormalizedSearchFields({
    name: char.name,
    origin: char.origin,
    mediaType: char.mediaType,
    aliases: char.aliases,
    traits: char.traits,
  });

  const tuple: SearchIndexTuple = [
    char.id,
    char.name,
    char.aliases,
    char.origin,
    char.mediaType,
    normalizedCat,
    char.kanjiMark,
    char.traits,
    char.crestTone,
    char.previewRating,
    char.imageUrl ?? null,
    normHaystack,
    normOrigin,
  ];
  if (char.categoryLabel !== DEFAULT_CATEGORY_LABELS[normalizedCat]) {
    tuple.push(char.categoryLabel);
  }
  return tuple;
}

export function decodeSearchIndexTuple(
  tuple: SearchIndexTuple
): IndexedCharacterRecord {
  const category = tuple[5];
  const name = tuple[1];
  const origin = tuple[3];
  const normHaystack = tuple[11] ?? "";
  const normOrigin = tuple[12] ?? "";
  // Extract pre-normalized name prefix safely without running NFD/regex on 25k rows
  const normName = normalizeSearchText(name);
  const char: PreviewCharacter = {
    id: tuple[0],
    name,
    aliases: Array.isArray(tuple[2]) ? tuple[2] : [],
    origin,
    mediaType: tuple[4],
    category,
    categoryLabel: tuple[13] ?? DEFAULT_CATEGORY_LABELS[category],
    kanjiMark: tuple[6],
    traits: Array.isArray(tuple[7]) ? tuple[7] : [],
    factSheet: `${name} dari ${origin}.`,
    crestTone: tuple[8],
    previewRating: Number(tuple[9]) || 80,
    imageUrl: tuple[10] ?? undefined,
  };
  return {
    char,
    normName,
    normOrigin,
    normHaystack,
  };
}

/**
 * Pure, zero-NFD search/filter/sort over pre-normalized catalog index records.
 * Designed to execute inside a browser Web Worker (or server/unit tests) in <15ms for 25k rows.
 */
export function queryIndexedRecords(
  records: readonly IndexedCharacterRecord[],
  opts: LocalCatalogQueryOptions
): LocalCatalogQueryResult {
  const normSearch = normalizeSearchText(opts.search ?? "");
  const searchTokens = normSearch ? normSearch.split(" ").filter(Boolean) : [];
  const normSeries = normalizeSearchText(opts.series ?? "");
  const seriesTokens = normSeries ? normSeries.split(" ").filter(Boolean) : [];
  const normCat = normalizeCatKey(opts.category);
  const allowedCats = Array.isArray(opts.allowedCategories)
    ? Array.from(
        new Set(
          opts.allowedCategories
            .map((c) => normalizeCatKey(c))
            .filter((c): c is Exclude<CategoryId, "meme-anime"> => c !== "all")
        )
      )
    : [];
  const allowedSet = allowedCats.length > 0 ? new Set(allowedCats) : null;
  const requestedIds = Array.isArray(opts.ids)
    ? opts.ids.map((s) => s.trim()).filter(Boolean)
    : [];
  const idSet = requestedIds.length > 0 ? new Set(requestedIds) : null;

  const offset = Math.max(0, opts.offset ?? 0);
  const limit = Math.max(1, Math.min(500, opts.limit ?? 60));

  const matched: IndexedCharacterRecord[] = [];
  for (let i = 0; i < records.length; i++) {
    const rec = records[i];
    if (idSet && !idSet.has(rec.char.id)) continue;

    const itemCat = normalizeCatKey(rec.char.category);
    if (
      allowedSet &&
      !allowedSet.has(itemCat as Exclude<CategoryId, "meme-anime">)
    ) {
      continue;
    }
    if (normCat !== "all" && itemCat !== normCat) continue;

    if (normSeries) {
      if (!rec.normOrigin.includes(normSeries)) {
        let allSeriesTokens = seriesTokens.length > 0;
        for (let t = 0; t < seriesTokens.length; t++) {
          if (!rec.normOrigin.includes(seriesTokens[t])) {
            allSeriesTokens = false;
            break;
          }
        }
        if (!allSeriesTokens) continue;
      }
    }

    if (normSearch) {
      if (!rec.normHaystack.includes(normSearch)) {
        if (searchTokens.length <= 1) continue;
        let allTokens = true;
        for (let t = 0; t < searchTokens.length; t++) {
          if (!rec.normHaystack.includes(searchTokens[t])) {
            allTokens = false;
            break;
          }
        }
        if (!allTokens) continue;
      }
    }

    matched.push(rec);
  }

  if (normSearch && matched.length > 1) {
    const scoreRecord = (rec: IndexedCharacterRecord): number => {
      if (rec.normName === normSearch) return 400;
      if (
        rec.normOrigin === normSearch ||
        rec.normOrigin.startsWith(`${normSearch} `)
      ) {
        return 350;
      }
      if (rec.normName.startsWith(normSearch)) return 300;
      if (rec.normOrigin.includes(normSearch)) return 260;
      if (rec.normName.includes(normSearch)) return 220;
      return 100;
    };
    matched.sort((a, b) => {
      const diff = scoreRecord(b) - scoreRecord(a);
      if (diff !== 0) return diff;
      return (
        b.char.previewRating - a.char.previewRating ||
        a.char.name.localeCompare(b.char.name)
      );
    });
  }

  return {
    totalMatched: matched.length,
    characters: matched.slice(offset, offset + limit).map((r) => r.char),
  };
}
