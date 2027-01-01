import type { PreviewCharacter } from "../data/preview-data.ts";
import { canonicalizeSeriesName } from "./character-search.ts";

export type RoomGameMode =
  | "classic"
  | "reverse"
  | "draft"
  | "pokajan"
  | "impostor"
  | "trivia";

export function isValidRoomGameMode(val: unknown): val is RoomGameMode {
  return (
    val === "classic" ||
    val === "reverse" ||
    val === "draft" ||
    val === "pokajan" ||
    val === "impostor" ||
    val === "trivia"
  );
}

export interface DraftPlayerEntry {
  playerId: string;
  nickname: string;
  cards: PreviewCharacter[];
}

export interface DraftStanding {
  playerId: string;
  nickname: string;
  cards: PreviewCharacter[];
  baseScore: number;
  synergyBonus: number;
  synergyLabel: string;
  counterBonus: number;
  totalScore: number;
  rank: number;
}

function normalizeBattleCat(cat: PreviewCharacter["category"]): "anime" | "game" | "vtuber" {
  if (cat === "vtuber") return "vtuber";
  if (cat === "game-anime") return "game";
  return "anime";
}

/**
 * Tactical triangle: Anime > VTuber > Game > Anime
 */
export function doesCategoryCounter(
  attacker: PreviewCharacter["category"],
  defender: PreviewCharacter["category"]
): boolean {
  const a = normalizeBattleCat(attacker);
  const d = normalizeBattleCat(defender);
  return (
    (a === "anime" && d === "vtuber") ||
    (a === "vtuber" && d === "game") ||
    (a === "game" && d === "anime")
  );
}

export function evaluateDraftBattle(entries: DraftPlayerEntry[]): DraftStanding[] {
  const scored = entries.map((entry) => {
    const baseScore = entry.cards.reduce(
      (sum, c) => sum + (Number(c.previewRating) || 80),
      0
    );

    const cats = new Set(entry.cards.map((c) => normalizeBattleCat(c.category)));
    const seriesCounts = new Map<string, number>();
    for (const c of entry.cards) {
      const s = canonicalizeSeriesName(c.origin);
      seriesCounts.set(s, (seriesCounts.get(s) ?? 0) + 1);
    }
    const hasSameSeriesPair = Array.from(seriesCounts.values()).some(
      (cnt) => cnt >= 2
    );

    let synergyBonus = 0;
    const labels: string[] = [];
    if (entry.cards.length === 3 && cats.size === 3) {
      synergyBonus += 12;
      labels.push("Tri-Fakultas +12");
    } else if (entry.cards.length === 3 && cats.size === 1) {
      synergyBonus += 8;
      labels.push("Mono-Kategori +8");
    }
    if (hasSameSeriesPair) {
      synergyBonus += 10;
      labels.push("Ikatan Series +10");
    }

    let counterBonus = 0;
    const myLead = entry.cards[0];
    if (myLead) {
      for (const opp of entries) {
        if (opp.playerId === entry.playerId) continue;
        const oppLead = opp.cards[0];
        if (oppLead && doesCategoryCounter(myLead.category, oppLead.category)) {
          counterBonus += 6;
        }
      }
    }

    return {
      playerId: entry.playerId,
      nickname: entry.nickname,
      cards: entry.cards,
      baseScore,
      synergyBonus,
      synergyLabel: labels.length > 0 ? labels.join(" · ") : "Tanpa Sinergi",
      counterBonus,
      totalScore: baseScore + synergyBonus + counterBonus,
      rank: 1,
    };
  });

  scored.sort(
    (a, b) =>
      b.totalScore - a.totalScore ||
      b.baseScore - a.baseScore ||
      b.counterBonus - a.counterBonus ||
      b.synergyBonus - a.synergyBonus
  );
  return scored.map((item, idx) => ({
    ...item,
    rank: idx + 1,
  }));
}
