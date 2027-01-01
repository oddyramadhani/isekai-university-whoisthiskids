import type { Metadata } from "next";
import CharacterCatalogClient from "@/components/CharacterCatalogClient";
import { PREVIEW_CHARACTERS, type PreviewCharacter } from "@/data/preview-data";
import { canonicalizeSeriesName } from "@/lib/character-search";
import {
  getCachedCatalogMeta,
  getCachedTopCharacters,
  getSql,
} from "@/lib/db";

export const revalidate = 300;

export const metadata: Metadata = {
  title: "Daftar Karakter · Isekai University",
  description:
    "Jelajahi seluruh katalog karakter Anime, Game, dan VTuber yang tersedia di Who is this kids??",
};

const INITIAL_LIMIT = 60;

function buildPreviewFallback() {
  const list: PreviewCharacter[] = [...PREVIEW_CHARACTERS].sort(
    (a, b) => b.previewRating - a.previewRating
  );
  const seriesCounts = new Map<string, number>();
  const categoryCounts: Record<string, number> = {
    "anime-japan": 0,
    "game-anime": 0,
    vtuber: 0,
  };

  for (const item of list) {
    const canonSeries = canonicalizeSeriesName(item.origin);
    seriesCounts.set(canonSeries, (seriesCounts.get(canonSeries) ?? 0) + 1);
    const key = item.category === "meme-anime" ? "anime-japan" : item.category;
    categoryCounts[key] = (categoryCounts[key] ?? 0) + 1;
  }

  const uniqueSeries = Array.from(seriesCounts.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 24)
    .map(([name]) => name);

  return {
    initialCharacters: list.slice(0, INITIAL_LIMIT),
    totalInDatabase: list.length,
    uniqueSeries,
    categoryCounts,
  };
}

export default async function CharactersPage() {
  const sql = getSql();
  let initialCharacters: PreviewCharacter[];
  let totalInDatabase: number;
  let uniqueSeries: string[];
  let categoryCounts: Record<string, number>;

  if (sql) {
    try {
      const [meta, topCharacters] = await Promise.all([
        getCachedCatalogMeta(),
        getCachedTopCharacters("all", INITIAL_LIMIT),
      ]);
      initialCharacters = topCharacters;
      totalInDatabase = meta.total;
      uniqueSeries = meta.uniqueSeries;
      categoryCounts = meta.countsByCategory;
    } catch (err) {
      console.error("[CharactersPage SSR]", err);
      const fallback = buildPreviewFallback();
      initialCharacters = fallback.initialCharacters;
      totalInDatabase = fallback.totalInDatabase;
      uniqueSeries = fallback.uniqueSeries;
      categoryCounts = fallback.categoryCounts;
    }
  } else {
    const fallback = buildPreviewFallback();
    initialCharacters = fallback.initialCharacters;
    totalInDatabase = fallback.totalInDatabase;
    uniqueSeries = fallback.uniqueSeries;
    categoryCounts = fallback.categoryCounts;
  }

  return (
    <CharacterCatalogClient
      initialCharacters={initialCharacters}
      initialTotalInDatabase={totalInDatabase}
      initialTotalMatched={totalInDatabase}
      initialHasMore={totalInDatabase > initialCharacters.length}
      initialUniqueSeries={uniqueSeries}
      categoryCounts={categoryCounts}
    />
  );
}
