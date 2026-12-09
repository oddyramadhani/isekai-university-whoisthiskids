import CharacterCatalogClient from "@/components/CharacterCatalogClient";
import { PREVIEW_CHARACTERS } from "@/data/preview-data";

const INITIAL_LIMIT = 60;

export default function DemoCharactersPage() {
  const list = [...PREVIEW_CHARACTERS].sort(
    (a, b) => b.previewRating - a.previewRating
  );

  const seriesCounts = new Map<string, number>();
  const categoryCounts: Record<string, number> = {
    "anime-japan": 0,
    "game-anime": 0,
    vtuber: 0,
  };

  for (const item of list) {
    seriesCounts.set(item.origin, (seriesCounts.get(item.origin) ?? 0) + 1);
    const key = item.category === "meme-anime" ? "anime-japan" : item.category;
    categoryCounts[key] = (categoryCounts[key] ?? 0) + 1;
  }

  const uniqueSeries = Array.from(seriesCounts.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 24)
    .map(([name]) => name);

  const initialCharacters = list.slice(0, INITIAL_LIMIT);

  return (
    <CharacterCatalogClient
      initialCharacters={initialCharacters}
      initialTotalInDatabase={list.length}
      initialTotalMatched={list.length}
      initialHasMore={list.length > INITIAL_LIMIT}
      initialUniqueSeries={uniqueSeries}
      categoryCounts={categoryCounts}
    />
  );
}
