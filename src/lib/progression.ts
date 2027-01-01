import type { PreviewCharacter } from "../data/preview-data.ts";
import { canonicalizeSeriesName } from "./character-search.ts";

export const DAILY_MAX_GUESSES = 8;
export const DAILY_REWARD_POINTS = 25;

export interface StreakBannerDef {
  id: string;
  label: string;
  reqStreak: number;
  background: string;
}

export const STREAK_BANNERS: StreakBannerDef[] = [
  {
    id: "streak-3-aurora",
    label: "Cobalt Horizon",
    reqStreak: 3,
    background:
      "radial-gradient(circle at 80% 24%, rgba(86,130,212,0.28), transparent 55%), linear-gradient(135deg, #151820 0%, #1F232C 56%, #111318 100%)",
  },
  {
    id: "streak-7-celestial",
    label: "Celestial Crown",
    reqStreak: 7,
    background:
      "radial-gradient(circle at 82% 24%, rgba(207,168,97,0.28), transparent 54%), linear-gradient(135deg, #181B22 0%, #2B2418 56%, #111318 100%)",
  },
  {
    id: "streak-14-eternal",
    label: "Eternal Throne",
    reqStreak: 14,
    background:
      "radial-gradient(circle at 80% 26%, rgba(142,176,236,0.24), transparent 52%), radial-gradient(circle at 18% 80%, rgba(207,168,97,0.22), transparent 55%), linear-gradient(135deg, #111318 0%, #1F232C 54%, #0D1019 100%)",
  },
];

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
  tone: "gold" | "mint" | "rose";
}

export const ACHIEVEMENT_DEFS: AchievementDef[] = [
  {
    id: "first-seal",
    title: "Pembuka Segel",
    description: "Berhasil menebak 1 karakter rahasia",
    tone: "gold",
  },
  {
    id: "flawless-win",
    title: "Tanpa Celah",
    description: "Menang di Room Multiplayer tanpa kehilangan nyawa",
    tone: "mint",
  },
  {
    id: "daily-streak-3",
    title: "Disiplin 3 Hari",
    description: "Mencapai 3 hari beruntun di Daily Challenge",
    tone: "mint",
  },
  {
    id: "daily-streak-7",
    title: "Penjaga Pekanan",
    description: "Mencapai 7 hari beruntun di Daily Challenge",
    tone: "gold",
  },
  {
    id: "collector-10",
    title: "Kolektor 10 Kartu",
    description: "Membuka 10 karakter unik di Koleksi Kartu",
    tone: "mint",
  },
  {
    id: "collector-25",
    title: "Kurator 25 Kartu",
    description: "Membuka 25 karakter unik di Koleksi Kartu",
    tone: "gold",
  },
  {
    id: "anime-scholar",
    title: "Cendekia Anime",
    description: "Menebak 5 karakter kategori Anime",
    tone: "gold",
  },
  {
    id: "game-master",
    title: "Grandmaster Game",
    description: "Menebak 5 karakter kategori Game",
    tone: "mint",
  },
  {
    id: "vtuber-hunter",
    title: "Pakar VTuber",
    description: "Menebak 5 karakter kategori VTuber",
    tone: "rose",
  },
];

/**
 * Returns YYYY-MM-DD in Asia/Jakarta (UTC+7) deterministically.
 */
export function getWibDateKey(now: Date = new Date()): string {
  const wibMs = now.getTime() + 7 * 3600 * 1000;
  return new Date(wibMs).toISOString().slice(0, 10);
}

export function getPreviousWibDateKey(dateKey: string): string {
  const parsed = Date.parse(`${dateKey}T00:00:00.000Z`);
  if (Number.isNaN(parsed)) return "";
  return new Date(parsed - 24 * 3600 * 1000).toISOString().slice(0, 10);
}

function fnv1aHash(str: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/**
 * Deterministically picks the daily character for a given WIB dateKey.
 */
export function pickDailyCharacter(
  characters: PreviewCharacter[],
  dateKey: string
): PreviewCharacter | null {
  if (characters.length === 0) return null;
  const withImages = characters.filter((c) => Boolean(c.imageUrl));
  const pool = (withImages.length >= 10 ? withImages : characters)
    .slice()
    .sort((a, b) => a.id.localeCompare(b.id));
  const index = fnv1aHash(`isekai-daily-v1:${dateKey}`) % pool.length;
  return pool[index] ?? pool[0];
}

export interface DailyGuessComparison {
  guessId: string;
  guessName: string;
  guessOrigin: string;
  guessCanonicalSeries: string;
  guessCategory: PreviewCharacter["category"];
  guessRating: number;
  guessImageUrl?: string;
  guessKanjiMark: string;
  matched: boolean;
  categoryMatch: boolean;
  seriesMatch: boolean;
  exactOriginMatch: boolean;
  /** Relation of SECRET TARGET relative to this guess: "higher" means target rating > guess rating */
  ratingRelation: "higher" | "lower" | "equal";
  sharedTraits: string[];
}

function normalizeDailyCategory(
  cat: PreviewCharacter["category"]
): "anime-japan" | "game-anime" | "vtuber" {
  if (cat === "vtuber") return "vtuber";
  if (cat === "game-anime") return "game-anime";
  return "anime-japan";
}

export function compareDailyGuess(
  guess: PreviewCharacter,
  target: PreviewCharacter
): DailyGuessComparison {
  const guessCanonical = canonicalizeSeriesName(guess.origin);
  const targetCanonical = canonicalizeSeriesName(target.origin);
  const normGuessCat = normalizeDailyCategory(guess.category);
  const normTargetCat = normalizeDailyCategory(target.category);
  const targetTraitsLower = new Set(
    target.traits.map((t) => t.trim().toLowerCase()).filter(Boolean)
  );
  const sharedTraits = guess.traits.filter((t) =>
    targetTraitsLower.has(t.trim().toLowerCase())
  );

  return {
    guessId: guess.id,
    guessName: guess.name,
    guessOrigin: guess.origin,
    guessCanonicalSeries: guessCanonical,
    guessCategory: normGuessCat,
    guessRating: guess.previewRating,
    guessImageUrl: guess.imageUrl,
    guessKanjiMark: guess.kanjiMark,
    matched: guess.id === target.id,
    categoryMatch: normGuessCat === normTargetCat,
    seriesMatch: guessCanonical.toLowerCase() === targetCanonical.toLowerCase(),
    exactOriginMatch:
      guess.origin.trim().toLowerCase() === target.origin.trim().toLowerCase(),
    ratingRelation:
      target.previewRating > guess.previewRating
        ? "higher"
        : target.previewRating < guess.previewRating
          ? "lower"
          : "equal",
    sharedTraits,
  };
}

export interface DailyHintsPayload {
  unlockedCount: number;
  categoryHint: string | null;
  traitHint: string | null;
  initialHint: string | null;
}

export function buildDailyHints(
  target: PreviewCharacter,
  guessCount: number,
  finished: boolean
): DailyHintsPayload {
  const normCat = normalizeDailyCategory(target.category);
  const catLabel =
    normCat === "anime-japan"
      ? "Anime"
      : normCat === "game-anime"
        ? "Game"
        : "VTuber";
  const categoryHint =
    finished || guessCount >= 2 ? `Kategori: ${catLabel} · ${target.mediaType}` : null;
  const nameTokens = target.name
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 4);
  const safeTrait =
    target.traits.find((t) => {
      const tl = t.toLowerCase();
      return !nameTokens.some((tok) => tl.includes(tok));
    }) ??
    target.traits[0] ??
    target.kanjiMark;
  const traitHint =
    finished || guessCount >= 4
      ? `Ciri utama: ${safeTrait} · Simbol ${target.kanjiMark}`
      : null;
  const wordCount = target.name.trim().split(/\s+/).length;
  const initialHint =
    finished || guessCount >= 6
      ? `Inisial nama: "${target.name.trim().charAt(0).toUpperCase()}" · ${wordCount} kata`
      : null;

  return {
    unlockedCount: [categoryHint, traitHint, initialHint].filter(Boolean).length,
    categoryHint,
    traitHint,
    initialHint,
  };
}

export interface DailyChallengeState {
  currentStreak: number;
  bestStreak: number;
  totalSolved: number;
  lastPlayedDate: string;
  lastSolvedDate: string;
  todayDate: string;
  todayGuessIds: string[];
  todaySolved: boolean;
}

export function extractDailyChallengeState(
  profileConfig: Record<string, unknown> | undefined,
  todayDate: string
): DailyChallengeState {
  const raw =
    profileConfig &&
    typeof profileConfig._dailyChallenge === "object" &&
    profileConfig._dailyChallenge !== null
      ? (profileConfig._dailyChallenge as Record<string, unknown>)
      : {};

  const lastSolvedDate =
    typeof raw.lastSolvedDate === "string" ? raw.lastSolvedDate : "";
  const lastPlayedDate =
    typeof raw.lastPlayedDate === "string" ? raw.lastPlayedDate : "";
  const savedStreak = Math.max(0, Number(raw.currentStreak) || 0);
  const bestStreak = Math.max(savedStreak, Number(raw.bestStreak) || 0);
  const totalSolved = Math.max(0, Number(raw.totalSolved) || 0);

  const yesterday = getPreviousWibDateKey(todayDate);
  const streakStillAlive =
    lastSolvedDate === todayDate || lastSolvedDate === yesterday;
  const currentStreak = streakStillAlive ? savedStreak : 0;

  const isSameDay = raw.todayDate === todayDate;
  const todayGuessIds =
    isSameDay && Array.isArray(raw.todayGuessIds)
      ? raw.todayGuessIds
          .filter((id): id is string => typeof id === "string")
          .slice(0, DAILY_MAX_GUESSES)
      : [];
  const todaySolved = isSameDay ? Boolean(raw.todaySolved) : false;

  return {
    currentStreak,
    bestStreak,
    totalSolved,
    lastPlayedDate,
    lastSolvedDate,
    todayDate,
    todayGuessIds,
    todaySolved,
  };
}

export function applyDailyGuessToState(
  prev: DailyChallengeState,
  todayDate: string,
  guessId: string,
  isMatch: boolean
): { next: DailyChallengeState; newlySolvedToday: boolean } {
  const normalized =
    prev.todayDate === todayDate
      ? prev
      : {
          ...prev,
          todayDate,
          todayGuessIds: [],
          todaySolved: false,
        };

  if (
    normalized.todaySolved ||
    normalized.todayGuessIds.length >= DAILY_MAX_GUESSES
  ) {
    return { next: normalized, newlySolvedToday: false };
  }

  const nextGuesses = normalized.todayGuessIds.includes(guessId)
    ? normalized.todayGuessIds
    : [...normalized.todayGuessIds, guessId].slice(0, DAILY_MAX_GUESSES);

  if (isMatch) {
    const yesterday = getPreviousWibDateKey(todayDate);
    const nextStreak =
      normalized.lastSolvedDate === todayDate
        ? normalized.currentStreak
        : normalized.lastSolvedDate === yesterday
          ? normalized.currentStreak + 1
          : 1;
    const nextBest = Math.max(normalized.bestStreak, nextStreak);
    return {
      newlySolvedToday: true,
      next: {
        currentStreak: nextStreak,
        bestStreak: nextBest,
        totalSolved: normalized.totalSolved + 1,
        lastPlayedDate: todayDate,
        lastSolvedDate: todayDate,
        todayDate,
        todayGuessIds: nextGuesses,
        todaySolved: true,
      },
    };
  }

  const exhausted = nextGuesses.length >= DAILY_MAX_GUESSES;
  return {
    newlySolvedToday: false,
    next: {
      ...normalized,
      currentStreak: exhausted ? 0 : normalized.currentStreak,
      lastPlayedDate: todayDate,
      todayGuessIds: nextGuesses,
      todaySolved: false,
    },
  };
}

export interface SeriesMasteryEntry {
  series: string;
  count: number;
  tier: "Perunggu" | "Perak" | "Emas";
}

export interface UserProgressionSummary {
  collectionIds: string[];
  collectionTotal: number;
  badges: string[];
  seriesMastery: SeriesMasteryEntry[];
  dailyStreak: {
    currentStreak: number;
    bestStreak: number;
    totalSolved: number;
    todaySolved: boolean;
  };
}

export function computeMasteryTier(
  count: number
): "Perunggu" | "Perak" | "Emas" {
  if (count >= 10) return "Emas";
  if (count >= 5) return "Perak";
  return "Perunggu";
}

export function evaluateUnlockedBadges(params: {
  existingBadges: string[];
  collectionCount: number;
  bestDailyStreak: number;
  flawlessWin?: boolean;
  categorySolves: Record<string, number>;
}): string[] {
  const set = new Set(params.existingBadges);
  if (params.collectionCount >= 1) set.add("first-seal");
  if (params.flawlessWin) set.add("flawless-win");
  if (params.bestDailyStreak >= 3) set.add("daily-streak-3");
  if (params.bestDailyStreak >= 7) set.add("daily-streak-7");
  if (params.collectionCount >= 10) set.add("collector-10");
  if (params.collectionCount >= 25) set.add("collector-25");
  if ((params.categorySolves["anime-japan"] ?? 0) >= 5) set.add("anime-scholar");
  if ((params.categorySolves["game-anime"] ?? 0) >= 5) set.add("game-master");
  if ((params.categorySolves["vtuber"] ?? 0) >= 5) set.add("vtuber-hunter");
  return ACHIEVEMENT_DEFS.map((b) => b.id).filter((id) => set.has(id));
}

export function applyCharacterSolveToProfileConfig(
  existingConfig: Record<string, unknown> | undefined,
  character: PreviewCharacter,
  opts?: { flawlessWin?: boolean; bestDailyStreak?: number }
): Record<string, unknown> {
  const base = existingConfig ? { ...existingConfig } : {};
  const prevCollection = Array.isArray(base._collectionIds)
    ? base._collectionIds.filter((id): id is string => typeof id === "string")
    : [];
  const nextCollection = [
    character.id,
    ...prevCollection.filter((id) => id !== character.id),
  ].slice(0, 300);

  const prevMastery =
    typeof base._seriesMastery === "object" && base._seriesMastery !== null
      ? { ...(base._seriesMastery as Record<string, number>) }
      : {};
  const seriesKey = canonicalizeSeriesName(character.origin);
  prevMastery[seriesKey] = (Number(prevMastery[seriesKey]) || 0) + 1;

  const prevCatSolves =
    typeof base._categorySolves === "object" && base._categorySolves !== null
      ? { ...(base._categorySolves as Record<string, number>) }
      : {};
  const catKey =
    character.category === "vtuber"
      ? "vtuber"
      : character.category === "game-anime"
        ? "game-anime"
        : "anime-japan";
  prevCatSolves[catKey] = (Number(prevCatSolves[catKey]) || 0) + 1;

  const prevBadges = Array.isArray(base._badges)
    ? base._badges.filter((id): id is string => typeof id === "string")
    : [];

  const daily = extractDailyChallengeState(base, getWibDateKey());
  const bestStreak = Math.max(
    daily.bestStreak,
    opts?.bestDailyStreak ?? 0
  );

  const nextBadges = evaluateUnlockedBadges({
    existingBadges: prevBadges,
    collectionCount: nextCollection.length,
    bestDailyStreak: bestStreak,
    flawlessWin: opts?.flawlessWin,
    categorySolves: prevCatSolves,
  });

  return {
    ...base,
    _collectionIds: nextCollection,
    _seriesMastery: prevMastery,
    _categorySolves: prevCatSolves,
    _badges: nextBadges,
  };
}

export function extractUserProgression(
  profileConfig: Record<string, unknown> | undefined,
  todayDate: string = getWibDateKey()
): UserProgressionSummary {
  const base = profileConfig ?? {};
  const collectionIds = Array.isArray(base._collectionIds)
    ? base._collectionIds.filter((id): id is string => typeof id === "string")
    : [];
  const badges = Array.isArray(base._badges)
    ? base._badges.filter((id): id is string => typeof id === "string")
    : [];
  const rawMastery =
    typeof base._seriesMastery === "object" && base._seriesMastery !== null
      ? (base._seriesMastery as Record<string, unknown>)
      : {};
  const seriesMastery: SeriesMasteryEntry[] = Object.entries(rawMastery)
    .map(([series, cnt]) => ({
      series,
      count: Math.max(0, Number(cnt) || 0),
      tier: computeMasteryTier(Math.max(0, Number(cnt) || 0)),
    }))
    .filter((entry) => entry.count > 0)
    .sort((a, b) => b.count - a.count || a.series.localeCompare(b.series))
    .slice(0, 12);

  const daily = extractDailyChallengeState(base, todayDate);

  return {
    collectionIds,
    collectionTotal: collectionIds.length,
    badges,
    seriesMastery,
    dailyStreak: {
      currentStreak: daily.currentStreak,
      bestStreak: daily.bestStreak,
      totalSolved: daily.totalSolved,
      todaySolved: daily.todaySolved,
    },
  };
}
