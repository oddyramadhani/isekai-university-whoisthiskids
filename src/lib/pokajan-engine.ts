import type { PreviewCharacter } from "../data/preview-data.ts";
import { canonicalizeSeriesName } from "./character-search.ts";

function randomInt(min: number, max: number): number {
  const span = max - min;
  if (span <= 1) return min;
  const gCrypto = globalThis.crypto;
  if (gCrypto && typeof gCrypto.getRandomValues === "function") {
    const buf = new Uint32Array(1);
    gCrypto.getRandomValues(buf);
    return min + (buf[0] % span);
  }
  return min + Math.floor(Math.random() * span);
}

export type PokajanCardColor = "gold" | "mint" | "rose";

export interface PokajanCard {
  uid: string;
  characterId: string;
  name: string;
  series: string;
  color: PokajanCardColor;
  kanjiMark: string;
  imageUrl?: string;
}

export interface PokajanSeriesPreset {
  id: string;
  label: string;
  seriesHints: string[];
}

export const POKAJAN_SERIES_PRESETS: PokajanSeriesPreset[] = [
  {
    id: "gacha",
    label: "Gacha All-Star",
    seriesHints: [
      "Genshin Impact",
      "Honkai: Star Rail",
      "Blue Archive",
      "Fate/Grand Order",
    ],
  },
  {
    id: "isekai",
    label: "Isekai Quartet",
    seriesHints: ["Re:ZERO", "KonoSuba", "Mushoku Tensei", "TenSura"],
  },
  {
    id: "shonen",
    label: "Shonen Populer",
    seriesHints: [
      "Jujutsu Kaisen",
      "Attack on Titan",
      "Demon Slayer",
      "Chainsaw Man",
    ],
  },
  {
    id: "vtuber",
    label: "Panggung VTuber",
    seriesHints: ["Hololive", "NIJISANJI", "VShojo", "MAHA5"],
  },
  {
    id: "random",
    label: "Acak 4 Series",
    seriesHints: [],
  },
];

export interface PokajanTenpaiInfo {
  isTenpai: boolean;
  waitingNames: string[];
  potentialScore: number;
}

export interface PokajanYakuResult {
  matched: boolean;
  yakuName: string;
  yakuCardUids: string[];
  baseScore: number;
  monoColor: boolean;
  bonusCount: number;
  totalScore: number;
}

export interface PokajanSeatState {
  seatId: string;
  nickname: string;
  isBot: boolean;
  coins: number;
  hand: PokajanCard[];
  discards: PokajanCard[];
}

export interface PokajanRoomState {
  presetId: string;
  seriesList: string[];
  bonusCharacter: {
    id: string;
    name: string;
    series: string;
    imageUrl?: string;
    kanjiMark: string;
  };
  deck: PokajanCard[];
  seats: PokajanSeatState[];
  activeSeatIndex: number;
  turnPhase: "WAIT_DRAW" | "WAIT_DISCARD" | "RON_WINDOW";
  lastDiscard: { seatId: string; card: PokajanCard } | null;
  ronEligibleSeatIds: string[];
  lastCallBanner: {
    winnerSeatId: string;
    winnerName: string;
    yakuName: string;
    totalScore: number;
    kind: "tsumo" | "ron";
    monoColor: boolean;
    bonusCount: number;
    cards: PokajanCard[];
  } | null;
}

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = randomInt(0, i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Picks 4 series (4 distinct characters each = 16 unique characters) and builds
 * a 64-card Pokajan deck across 3 colors (gold, mint, rose) + 1 Bonus card.
 */
export function buildPokajanDeck(
  allCharacters: PreviewCharacter[],
  presetId: string
): {
  seriesList: string[];
  deck: PokajanCard[];
  bonusCharacter: PokajanRoomState["bonusCharacter"];
} {
  const bySeries = new Map<string, PreviewCharacter[]>();
  for (const ch of allCharacters) {
    const s = canonicalizeSeriesName(ch.origin);
    const list = bySeries.get(s) ?? [];
    list.push(ch);
    bySeries.set(s, list);
  }

  // Only series with >= 4 characters can form full 4-member series sets cleanly
  const eligibleSeries = Array.from(bySeries.entries())
    .filter(([, list]) => list.length >= 4)
    .sort((a, b) => b[1].length - a[1].length);

  const preset =
    POKAJAN_SERIES_PRESETS.find((p) => p.id === presetId) ??
    POKAJAN_SERIES_PRESETS[0];

  const chosenSeries: Array<[string, PreviewCharacter[]]> = [];
  const usedSeries = new Set<string>();

  for (const hint of preset.seriesHints) {
    const found = eligibleSeries.find(
      ([sName]) =>
        !usedSeries.has(sName) &&
        sName.toLowerCase().includes(hint.toLowerCase())
    );
    if (found) {
      chosenSeries.push(found);
      usedSeries.add(found[0]);
    }
  }

  const remainingPool = shuffleArray(
    eligibleSeries.filter(([sName]) => !usedSeries.has(sName))
  );
  while (chosenSeries.length < 4 && remainingPool.length > 0) {
    const next = remainingPool.shift()!;
    chosenSeries.push(next);
    usedSeries.add(next[0]);
  }

  // Fallback if catalog is very small (e.g., unit tests / minimal seed)
  if (chosenSeries.length < 4) {
    const pickedIds = new Set(
      chosenSeries.flatMap(([, list]) => list.map((c) => c.id))
    );
    const remainingChars = shuffleArray(
      allCharacters.filter((c) => !pickedIds.has(c.id))
    );
    const neededGroups = 4 - chosenSeries.length;
    const chunked: Array<[string, PreviewCharacter[]]> = [];
    for (let i = 0; i < neededGroups; i++) {
      const slice = remainingChars.slice(i * 4, i * 4 + 4);
      if (slice.length > 0) {
        let label = canonicalizeSeriesName(slice[0].origin);
        if (usedSeries.has(label)) {
          label = `All-Star Mix ${i + 1}`;
        }
        usedSeries.add(label);
        chunked.push([label, slice]);
      }
    }
    while (chosenSeries.length < 4 && chunked.length > 0) {
      chosenSeries.push(chunked.shift()!);
    }
  }

  const colors: PokajanCardColor[] = ["gold", "mint", "rose"];
  const rawDeck: PokajanCard[] = [];
  const pickedCharacters: Array<{ series: string; char: PreviewCharacter }> = [];

  for (const [seriesName, pool] of chosenSeries.slice(0, 4)) {
    const withArt = pool.filter((c) => Boolean(c.imageUrl));
    const sorted = (withArt.length >= 4 ? withArt : pool)
      .slice()
      .sort((a, b) => b.previewRating - a.previewRating)
      .slice(0, 4);

    for (const ch of sorted) {
      pickedCharacters.push({ series: seriesName, char: ch });
      // 4 copies per character: 1 gold, 1 mint, 1 rose, + 1 extra copy for Triple potential
      const cardColors: PokajanCardColor[] = [
        "gold",
        "mint",
        "rose",
        colors[randomInt(0, colors.length)],
      ];
      cardColors.forEach((col, copyIdx) => {
        rawDeck.push({
          uid: `p${rawDeck.length}_${copyIdx}${randomInt(10, 99)}`,
          characterId: ch.id,
          name: ch.name,
          series: seriesName,
          color: col,
          kanjiMark: ch.kanjiMark,
          imageUrl: ch.imageUrl,
        });
      });
    }
  }

  const bonusPick =
    pickedCharacters[randomInt(0, Math.max(1, pickedCharacters.length))];

  return {
    seriesList: chosenSeries.slice(0, 4).map(([s]) => s),
    deck: shuffleArray(rawDeck),
    bonusCharacter: bonusPick
      ? {
          id: bonusPick.char.id,
          name: bonusPick.char.name,
          series: bonusPick.series,
          imageUrl: bonusPick.char.imageUrl,
          kanjiMark: bonusPick.char.kanjiMark,
        }
      : {
          id: "none",
          name: "Bonus",
          series: "All-Star",
          kanjiMark: "星",
        },
  };
}

function scoreCandidateSet(
  cards: PokajanCard[],
  yakuName: string,
  baseScore: number,
  bonusCharacterId: string
): PokajanYakuResult {
  const firstColor = cards[0]?.color;
  const monoColor = Boolean(
    firstColor && cards.every((c) => c.color === firstColor)
  );
  const bonusCount = cards.filter(
    (c) => c.characterId === bonusCharacterId
  ).length;
  const totalScore =
    baseScore * (monoColor ? 2 : 1) + bonusCount * 100;
  return {
    matched: true,
    yakuName,
    yakuCardUids: cards.map((c) => c.uid),
    baseScore,
    monoColor,
    bonusCount,
    totalScore,
  };
}

function combinations<T>(items: T[], k: number, maxResults = 256): T[][] {
  const out: T[][] = [];
  if (k <= 0 || k > items.length) return out;
  const current: T[] = [];
  const walk = (start: number) => {
    if (out.length >= maxResults) return;
    if (current.length === k) {
      out.push([...current]);
      return;
    }
    const need = k - current.length;
    for (let i = start; i <= items.length - need; i++) {
      current.push(items[i]);
      walk(i + 1);
      current.pop();
      if (out.length >= maxResults) return;
    }
  };
  walk(0);
  return out;
}

/**
 * Evaluates a Pokajan hand (7 or 8 cards) and returns the highest-scoring valid Yaku.
 * Searches all valid subsets so Mono-Color x2, Bonus Card (+100), and disjoint combos
 * are always scored optimally regardless of card order in hand.
 */
export function evaluatePokajanHand(
  hand: PokajanCard[],
  bonusCharacterId: string
): PokajanYakuResult {
  const candidates: PokajanYakuResult[] = [];

  // 1. Group by series
  const bySeries = new Map<string, PokajanCard[]>();
  for (const c of hand) {
    const arr = bySeries.get(c.series) ?? [];
    arr.push(c);
    bySeries.set(c.series, arr);
  }

  // Grand Series (7 cards from the same series)
  for (const [seriesName, list] of bySeries.entries()) {
    if (list.length >= 7) {
      for (const seven of combinations(list, 7, 32)) {
        candidates.push(
          scoreCandidateSet(
            seven,
            `Grand Series: ${seriesName}`,
            500,
            bonusCharacterId
          )
        );
      }
    }
  }

  // Unique-character series sets (4-member = 200, 3-member = 120) across all color/copy combinations
  const quadSets: PokajanCard[][] = [];
  const threeSets: PokajanCard[][] = [];
  for (const [seriesName, list] of bySeries.entries()) {
    if (list.length >= 4) {
      for (const quad of combinations(list, 4, 128)) {
        const distinctChars = new Set(quad.map((c) => c.characterId));
        if (distinctChars.size === 4) {
          quadSets.push(quad);
          candidates.push(
            scoreCandidateSet(
              quad,
              `Set Series: ${seriesName}`,
              200,
              bonusCharacterId
            )
          );
        }
      }
    }
    if (list.length >= 3) {
      for (const trio of combinations(list, 3, 128)) {
        const distinctChars = new Set(trio.map((c) => c.characterId));
        if (distinctChars.size === 3) {
          threeSets.push(trio);
          candidates.push(
            scoreCandidateSet(
              trio,
              `Trio Series: ${seriesName}`,
              120,
              bonusCharacterId
            )
          );
        }
      }
    }
  }

  // 2. Group by exact characterId for Triple Oshi (3 identical characters)
  const byChar = new Map<string, PokajanCard[]>();
  for (const c of hand) {
    const arr = byChar.get(c.characterId) ?? [];
    arr.push(c);
    byChar.set(c.characterId, arr);
  }
  const tripleSets: PokajanCard[][] = [];
  for (const list of byChar.values()) {
    if (list.length >= 3) {
      for (const triple of combinations(list, 3, 32)) {
        tripleSets.push(triple);
        candidates.push(
          scoreCandidateSet(
            triple,
            `Triple Oshi: ${triple[0].name}`,
            150,
            bonusCharacterId
          )
        );
      }
    }
  }

  // 3. Grand Combo (4-member Set Series + disjoint 3-card Trio/Triple = 500 pt) & Duo Set (350 pt)
  const allTrios = [...tripleSets, ...threeSets];
  for (const quad of quadSets) {
    const usedQ = new Set(quad.map((c) => c.uid));
    for (const trio of allTrios) {
      if (trio.every((c) => !usedQ.has(c.uid))) {
        candidates.push(
          scoreCandidateSet(
            [...quad, ...trio],
            "Grand Series Combo",
            500,
            bonusCharacterId
          )
        );
      }
    }
  }
  for (let i = 0; i < allTrios.length; i++) {
    const usedA = new Set(allTrios[i].map((c) => c.uid));
    for (let j = i + 1; j < allTrios.length; j++) {
      if (allTrios[j].every((c) => !usedA.has(c.uid))) {
        candidates.push(
          scoreCandidateSet(
            [...allTrios[i], ...allTrios[j]],
            "Duo Set Combo",
            350,
            bonusCharacterId
          )
        );
      }
    }
  }

  if (candidates.length === 0) {
    return {
      matched: false,
      yakuName: "",
      yakuCardUids: [],
      baseScore: 0,
      monoColor: false,
      bonusCount: 0,
      totalScore: 0,
    };
  }

  candidates.sort(
    (a, b) =>
      b.totalScore - a.totalScore ||
      b.baseScore - a.baseScore ||
      b.yakuCardUids.length - a.yakuCardUids.length
  );
  return candidates[0];
}

/**
 * Picks the least-synergistic card from an 8-card bot hand to discard.
 */
export function chooseBotDiscard(hand: PokajanCard[]): PokajanCard {
  const seriesCounts = new Map<string, number>();
  const charCounts = new Map<string, number>();
  for (const c of hand) {
    seriesCounts.set(c.series, (seriesCounts.get(c.series) ?? 0) + 1);
    charCounts.set(c.characterId, (charCounts.get(c.characterId) ?? 0) + 1);
  }
  let worst = hand[0];
  let worstScore = Infinity;
  for (const c of hand) {
    const score =
      (charCounts.get(c.characterId) ?? 1) * 3 +
      (seriesCounts.get(c.series) ?? 1);
    if (score < worstScore) {
      worstScore = score;
      worst = c;
    }
  }
  return worst;
}

/**
 * Checks whether a 7-card hand is 1 draw/Ron away from completing POKAJAN! (Tenpai)
 * or upgrading into a higher-tier combo.
 */
export function findPokajanTenpaiWaits(
  hand: PokajanCard[],
  tablePool: PokajanCard[],
  bonusCharacterId: string
): PokajanTenpaiInfo {
  if (hand.length === 0 || hand.length > 7) {
    return { isTenpai: false, waitingNames: [], potentialScore: 0 };
  }
  const baseEval = evaluatePokajanHand(hand, bonusCharacterId);
  const byChar = new Map<string, PokajanCard[]>();
  for (const c of tablePool) {
    const list = byChar.get(c.characterId) ?? [];
    list.push(c);
    byChar.set(c.characterId, list);
  }

  const waitingNames: string[] = [];
  let potentialScore = 0;
  for (const variants of byChar.values()) {
    let matchedForChar = false;
    for (const sample of variants) {
      const probe: PokajanCard = { ...sample, uid: "__tenpai_probe__" };
      const nextEval = evaluatePokajanHand([...hand, probe], bonusCharacterId);
      const qualifies = !baseEval.matched
        ? nextEval.matched
        : nextEval.baseScore > baseEval.baseScore;
      if (qualifies) {
        matchedForChar = true;
        if (nextEval.totalScore > potentialScore) {
          potentialScore = nextEval.totalScore;
        }
      }
    }
    if (matchedForChar && variants[0]) {
      waitingNames.push(variants[0].name);
    }
  }

  return {
    isTenpai: !baseEval.matched && waitingNames.length > 0,
    waitingNames: waitingNames.slice(0, 6),
    potentialScore,
  };
}

export type PokajanCardTuple = [uid: string, rosterIdx: number, colorIdx: number];

export interface CompactPokajanRosterItem {
  id: string;
  n: string;
  s: number;
  k: string;
  i?: string;
}

export interface CompactPokajanRoomState {
  v: 2;
  presetId: string;
  seriesList: string[];
  bonusCharacter: PokajanRoomState["bonusCharacter"];
  roster: CompactPokajanRosterItem[];
  deck: PokajanCardTuple[];
  seats: Array<{
    seatId: string;
    nickname: string;
    isBot: boolean;
    coins: number;
    hand: PokajanCardTuple[];
    discards: PokajanCardTuple[];
  }>;
  activeSeatIndex: number;
  turnPhase: PokajanRoomState["turnPhase"];
  lastDiscard: { seatId: string; card: PokajanCardTuple } | null;
  ronEligibleSeatIds: string[];
  lastCallBanner: {
    winnerSeatId: string;
    winnerName: string;
    yakuName: string;
    totalScore: number;
    kind: "tsumo" | "ron";
    monoColor: boolean;
    bonusCount: number;
    cards: PokajanCardTuple[];
  } | null;
}

export type StoredPokajanState = PokajanRoomState | CompactPokajanRoomState;

const COMPACT_COLORS: PokajanCardColor[] = ["gold", "mint", "rose"];

/**
 * Deduplicates 64 card metadata copies into a 16-item roster + 3-element tuples (~80% smaller JSONB).
 */
export function compactPokajanState(
  pk: PokajanRoomState
): CompactPokajanRoomState {
  const seriesIndexMap = new Map<string, number>();
  const seriesList = [...pk.seriesList];
  seriesList.forEach((s, i) => seriesIndexMap.set(s, i));

  const roster: CompactPokajanRosterItem[] = [];
  const rosterIndexMap = new Map<string, number>();

  const encodeCard = (c: PokajanCard): PokajanCardTuple => {
    let rIdx = rosterIndexMap.get(c.characterId);
    if (rIdx === undefined) {
      let sIdx = seriesIndexMap.get(c.series);
      if (sIdx === undefined) {
        sIdx = seriesList.length;
        seriesList.push(c.series);
        seriesIndexMap.set(c.series, sIdx);
      }
      rIdx = roster.length;
      const item: CompactPokajanRosterItem = {
        id: c.characterId,
        n: c.name,
        s: sIdx,
        k: c.kanjiMark,
      };
      if (c.imageUrl) item.i = c.imageUrl;
      roster.push(item);
      rosterIndexMap.set(c.characterId, rIdx);
    }
    const colIdx = Math.max(0, COMPACT_COLORS.indexOf(c.color));
    return [c.uid, rIdx, colIdx];
  };

  return {
    v: 2,
    presetId: pk.presetId,
    seriesList,
    bonusCharacter: pk.bonusCharacter,
    roster,
    deck: pk.deck.map(encodeCard),
    seats: pk.seats.map((s) => ({
      seatId: s.seatId,
      nickname: s.nickname,
      isBot: s.isBot,
      coins: s.coins,
      hand: s.hand.map(encodeCard),
      discards: s.discards.map(encodeCard),
    })),
    activeSeatIndex: pk.activeSeatIndex,
    turnPhase: pk.turnPhase,
    lastDiscard: pk.lastDiscard
      ? { seatId: pk.lastDiscard.seatId, card: encodeCard(pk.lastDiscard.card) }
      : null,
    ronEligibleSeatIds: pk.ronEligibleSeatIds,
    lastCallBanner: pk.lastCallBanner
      ? {
          ...pk.lastCallBanner,
          cards: pk.lastCallBanner.cards.map(encodeCard),
        }
      : null,
  };
}

export function hydratePokajanState(
  stored: StoredPokajanState | null | undefined
): PokajanRoomState | null {
  if (!stored || typeof stored !== "object") return null;
  if (!("v" in stored) || stored.v !== 2) {
    return stored as PokajanRoomState;
  }

  const decodeCard = (t: PokajanCardTuple): PokajanCard => {
    const r = stored.roster[t[1]];
    const color = COMPACT_COLORS[t[2]] ?? "gold";
    if (!r) {
      return {
        uid: t[0],
        characterId: "unknown",
        name: "Unknown",
        series: stored.seriesList[0] ?? "Unknown",
        color,
        kanjiMark: "星",
      };
    }
    const card: PokajanCard = {
      uid: t[0],
      characterId: r.id,
      name: r.n,
      series: stored.seriesList[r.s] ?? "All-Star",
      color,
      kanjiMark: r.k,
    };
    if (r.i) card.imageUrl = r.i;
    return card;
  };

  return {
    presetId: stored.presetId,
    seriesList: stored.seriesList,
    bonusCharacter: stored.bonusCharacter,
    deck: stored.deck.map(decodeCard),
    seats: stored.seats.map((s) => ({
      seatId: s.seatId,
      nickname: s.nickname,
      isBot: s.isBot,
      coins: s.coins,
      hand: s.hand.map(decodeCard),
      discards: s.discards.map(decodeCard),
    })),
    activeSeatIndex: stored.activeSeatIndex,
    turnPhase: stored.turnPhase,
    lastDiscard: stored.lastDiscard
      ? {
          seatId: stored.lastDiscard.seatId,
          card: decodeCard(stored.lastDiscard.card),
        }
      : null,
    ronEligibleSeatIds: stored.ronEligibleSeatIds,
    lastCallBanner: stored.lastCallBanner
      ? {
          ...stored.lastCallBanner,
          cards: stored.lastCallBanner.cards.map(decodeCard),
        }
      : null,
  };
}
