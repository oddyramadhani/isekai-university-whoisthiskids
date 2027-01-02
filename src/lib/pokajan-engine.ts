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

function colorBitOf(color: PokajanCardColor): number {
  return color === "gold" ? 1 : color === "mint" ? 2 : 4;
}

interface SubsetMeta {
  mask: number;
  colorMask: number;
  bonusCount: number;
  indices: number[];
}

/**
 * Fast boolean check equivalent to evaluatePokajanHand(hand, anyBonus).matched
 * for standard 7- or 8-card Pokajan hands (zero subset enumeration or sorting).
 */
export function hasPokajanYaku(hand: PokajanCard[]): boolean {
  if (hand.length < 3) return false;
  const charCounts = new Map<string, number>();
  const seriesCounts = new Map<string, number>();
  const seriesChars = new Map<string, Set<string>>();

  for (let i = 0; i < hand.length; i++) {
    const c = hand[i];
    const nextChar = (charCounts.get(c.characterId) ?? 0) + 1;
    if (nextChar >= 3) return true;
    charCounts.set(c.characterId, nextChar);

    const nextSeries = (seriesCounts.get(c.series) ?? 0) + 1;
    if (nextSeries >= 7) return true;
    seriesCounts.set(c.series, nextSeries);

    let chars = seriesChars.get(c.series);
    if (!chars) {
      chars = new Set<string>();
      seriesChars.set(c.series, chars);
    }
    chars.add(c.characterId);
    if (chars.size >= 3) return true;
  }

  return false;
}

/**
 * Evaluates a Pokajan hand (7 or 8 cards) and returns the highest-scoring valid Yaku.
 * Uses integer bitmasks for disjointness/distinct-character checks and tracks only the
 * winning candidate (no intermediate candidate array or full sort).
 */
export function evaluatePokajanHand(
  hand: PokajanCard[],
  bonusCharacterId: string
): PokajanYakuResult {
  const n = hand.length;
  if (n < 3) {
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

  const colorBits = new Array<number>(n);
  const bonusFlags = new Array<number>(n);
  const charBits = new Array<number>(n);
  const charCodeById = new Map<string, number>();
  const bySeries = new Map<string, number[]>();
  const byChar = new Map<string, number[]>();
  let nextCharCode = 0;

  for (let i = 0; i < n; i++) {
    const c = hand[i];
    colorBits[i] = colorBitOf(c.color);
    bonusFlags[i] = c.characterId === bonusCharacterId ? 1 : 0;
    let code = charCodeById.get(c.characterId);
    if (code === undefined) {
      code = nextCharCode++;
      charCodeById.set(c.characterId, code);
    }
    charBits[i] = 1 << code;

    let sList = bySeries.get(c.series);
    if (!sList) {
      sList = [];
      bySeries.set(c.series, sList);
    }
    sList.push(i);

    let cList = byChar.get(c.characterId);
    if (!cList) {
      cList = [];
      byChar.set(c.characterId, cList);
    }
    cList.push(i);
  }

  let bestMatched = false;
  let bestName = "";
  let bestBase = 0;
  let bestMono = false;
  let bestBonus = 0;
  let bestTotal = 0;
  let bestIndices: number[] = [];

  const considerCandidate = (
    yakuName: string,
    baseScore: number,
    colorMask: number,
    bonusCount: number,
    indicesA: number[],
    lenA: number,
    indicesB?: number[],
    lenB = 0
  ) => {
    const monoColor = (colorMask & (colorMask - 1)) === 0;
    const totalScore = baseScore * (monoColor ? 2 : 1) + bonusCount * 100;
    const candLen = lenA + lenB;
    if (
      !bestMatched ||
      totalScore > bestTotal ||
      (totalScore === bestTotal &&
        (baseScore > bestBase ||
          (baseScore === bestBase && candLen > bestIndices.length)))
    ) {
      bestMatched = true;
      bestName = yakuName;
      bestBase = baseScore;
      bestMono = monoColor;
      bestBonus = bonusCount;
      bestTotal = totalScore;
      if (indicesB) {
        bestIndices = [...indicesA, ...indicesB];
      } else {
        bestIndices = indicesA.slice(0, lenA);
      }
    }
  };

  const buf: number[] = [];
  const walkCombinations = (
    items: number[],
    k: number,
    maxRawResults: number,
    requireDistinctChar: boolean,
    onSubset: (
      cardMask: number,
      colorMask: number,
      bonusCount: number,
      subsetLen: number
    ) => void
  ) => {
    if (k <= 0 || k > items.length) return;
    if (requireDistinctChar) {
      let prunedRawCount = 0;
      const walkDistinct = (
        start: number,
        depth: number,
        cardMask: number,
        colorMask: number,
        bonusCount: number,
        usedCharMask: number
      ) => {
        if (prunedRawCount >= maxRawResults) return;
        if (depth === k) {
          prunedRawCount++;
          onSubset(cardMask, colorMask, bonusCount, k);
          return;
        }
        const need = k - depth;
        const limit = items.length - need;
        for (let i = start; i <= limit; i++) {
          const idx = items[i];
          const cBit = charBits[idx];
          if ((usedCharMask & cBit) !== 0) continue;
          buf[depth] = idx;
          walkDistinct(
            i + 1,
            depth + 1,
            cardMask | (1 << idx),
            colorMask | colorBits[idx],
            bonusCount + bonusFlags[idx],
            usedCharMask | cBit
          );
          if (prunedRawCount >= maxRawResults) return;
        }
      };
      walkDistinct(0, 0, 0, 0, 0, 0);
      return;
    }

    let rawCount = 0;
    const walk = (
      start: number,
      depth: number,
      cardMask: number,
      colorMask: number,
      bonusCount: number
    ) => {
      if (rawCount >= maxRawResults) return;
      if (depth === k) {
        rawCount++;
        onSubset(cardMask, colorMask, bonusCount, k);
        return;
      }
      const need = k - depth;
      const limit = items.length - need;
      for (let i = start; i <= limit; i++) {
        const idx = items[i];
        buf[depth] = idx;
        walk(
          i + 1,
          depth + 1,
          cardMask | (1 << idx),
          colorMask | colorBits[idx],
          bonusCount + bonusFlags[idx]
        );
        if (rawCount >= maxRawResults) return;
      }
    };
    walk(0, 0, 0, 0, 0);
  };

  // 1. Series-based Yaku (early-skip groups with < 3 cards)
  const quadSets: SubsetMeta[] = [];
  const threeSets: SubsetMeta[] = [];
  for (const [seriesName, list] of bySeries.entries()) {
    if (list.length < 3) continue;
    if (list.length >= 7) {
      const label = `Grand Series: ${seriesName}`;
      walkCombinations(list, 7, 32, false, (_, colorMask, bonusCount, len) => {
        considerCandidate(label, 500, colorMask, bonusCount, buf, len);
      });
    }
    if (list.length >= 4) {
      const label = `Set Series: ${seriesName}`;
      walkCombinations(
        list,
        4,
        128,
        true,
        (cardMask, colorMask, bonusCount, len) => {
          quadSets.push({
            mask: cardMask,
            colorMask,
            bonusCount,
            indices: buf.slice(0, len),
          });
          considerCandidate(label, 200, colorMask, bonusCount, buf, len);
        }
      );
    }
    const trioLabel = `Trio Series: ${seriesName}`;
    walkCombinations(
      list,
      3,
      128,
      true,
      (cardMask, colorMask, bonusCount, len) => {
        threeSets.push({
          mask: cardMask,
          colorMask,
          bonusCount,
          indices: buf.slice(0, len),
        });
        considerCandidate(trioLabel, 120, colorMask, bonusCount, buf, len);
      }
    );
  }

  // 2. Triple Oshi (3 identical characters, early-skip groups with < 3 cards)
  const tripleSets: SubsetMeta[] = [];
  for (const list of byChar.values()) {
    if (list.length < 3) continue;
    const label = `Triple Oshi: ${hand[list[0]].name}`;
    walkCombinations(
      list,
      3,
      32,
      false,
      (cardMask, colorMask, bonusCount, len) => {
        tripleSets.push({
          mask: cardMask,
          colorMask,
          bonusCount,
          indices: buf.slice(0, len),
        });
        considerCandidate(label, 150, colorMask, bonusCount, buf, len);
      }
    );
  }

  // 3. Disjoint combos using bitmask intersection
  const allTrios =
    tripleSets.length > 0 && threeSets.length > 0
      ? [...tripleSets, ...threeSets]
      : tripleSets.length > 0
        ? tripleSets
        : threeSets;

  for (let i = 0; i < quadSets.length; i++) {
    const q = quadSets[i];
    for (let j = 0; j < allTrios.length; j++) {
      const t = allTrios[j];
      if ((q.mask & t.mask) === 0) {
        considerCandidate(
          "Grand Series Combo",
          500,
          q.colorMask | t.colorMask,
          q.bonusCount + t.bonusCount,
          q.indices,
          q.indices.length,
          t.indices,
          t.indices.length
        );
      }
    }
  }

  for (let i = 0; i < allTrios.length; i++) {
    const a = allTrios[i];
    for (let j = i + 1; j < allTrios.length; j++) {
      const b = allTrios[j];
      if ((a.mask & b.mask) === 0) {
        considerCandidate(
          "Duo Set Combo",
          350,
          a.colorMask | b.colorMask,
          a.bonusCount + b.bonusCount,
          a.indices,
          a.indices.length,
          b.indices,
          b.indices.length
        );
      }
    }
  }

  if (!bestMatched) {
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

  return {
    matched: true,
    yakuName: bestName,
    yakuCardUids: bestIndices.map((idx) => hand[idx].uid),
    baseScore: bestBase,
    monoColor: bestMono,
    bonusCount: bestBonus,
    totalScore: bestTotal,
  };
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
 * or upgrading into a higher-tier combo. Deduplicates probes per characterId and checks
 * unique color variants only for qualifying characters (preserving exact mono-color x2 potentialScore).
 */
export function findPokajanTenpaiWaits(
  hand: PokajanCard[],
  tablePool: PokajanCard[],
  bonusCharacterId: string,
  baseEval?: PokajanYakuResult
): PokajanTenpaiInfo {
  if (hand.length === 0 || hand.length > 7) {
    return { isTenpai: false, waitingNames: [], potentialScore: 0 };
  }
  const effectiveBase =
    baseEval ?? evaluatePokajanHand(hand, bonusCharacterId);

  const uniqueVariantsByChar = new Map<
    string,
    { colorMask: number; samples: PokajanCard[] }
  >();
  for (let i = 0; i < tablePool.length; i++) {
    const c = tablePool[i];
    const cBit = colorBitOf(c.color);
    let entry = uniqueVariantsByChar.get(c.characterId);
    if (!entry) {
      entry = { colorMask: cBit, samples: [c] };
      uniqueVariantsByChar.set(c.characterId, entry);
    } else if ((entry.colorMask & cBit) === 0) {
      entry.colorMask |= cBit;
      entry.samples.push(c);
    }
  }

  const waitingNames: string[] = [];
  let potentialScore = 0;
  const probeHand = new Array<PokajanCard>(hand.length + 1);
  for (let i = 0; i < hand.length; i++) {
    probeHand[i] = hand[i];
  }
  const lastIdx = hand.length;

  for (const { samples } of uniqueVariantsByChar.values()) {
    const first = samples[0];
    probeHand[lastIdx] = { ...first, uid: "__tenpai_probe__" };
    const firstEval = evaluatePokajanHand(probeHand, bonusCharacterId);
    const firstQualifies = !effectiveBase.matched
      ? firstEval.matched
      : firstEval.baseScore > effectiveBase.baseScore;

    // When hand is not yet matched, qualification is color-independent so non-matching chars can skip remaining colors.
    if (!effectiveBase.matched && !firstQualifies) continue;

    let charMatched = firstQualifies;
    if (firstQualifies && firstEval.totalScore > potentialScore) {
      potentialScore = firstEval.totalScore;
    }

    for (let v = 1; v < samples.length; v++) {
      probeHand[lastIdx] = { ...samples[v], uid: "__tenpai_probe__" };
      const variantEval = evaluatePokajanHand(probeHand, bonusCharacterId);
      const variantQualifies = !effectiveBase.matched
        ? variantEval.matched
        : variantEval.baseScore > effectiveBase.baseScore;
      if (variantQualifies) {
        charMatched = true;
        if (variantEval.totalScore > potentialScore) {
          potentialScore = variantEval.totalScore;
        }
      }
    }

    if (charMatched) {
      waitingNames.push(first.name);
    }
  }

  return {
    isTenpai: !effectiveBase.matched && waitingNames.length > 0,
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
    return structuredClone(stored as PokajanRoomState);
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
