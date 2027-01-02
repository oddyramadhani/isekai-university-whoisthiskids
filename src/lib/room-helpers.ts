import crypto from "node:crypto";
import { MAX_BIO_BBCODE_LENGTH } from "./safe-bbcode-parser.ts";

function sanitizeHttpsUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 500) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function generateRoomCode(): string {
  let suffix = "";
  for (let i = 0; i < 4; i++) {
    suffix += CODE_ALPHABET[crypto.randomInt(0, CODE_ALPHABET.length)];
  }
  return `ISU-${suffix}`;
}

export function generateOpaqueToken(): string {
  return crypto.randomBytes(24).toString("base64url");
}

export function hashSessionToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

/**
 * Extracts client IP from proxy/Vercel headers and returns a privacy-safe HMAC hash.
 * Never persists raw IP addresses.
 */
export function extractClientIpHash(headers: Headers): string | null {
  const xff = headers.get("x-forwarded-for");
  const raw =
    (xff ? xff.split(",")[0] : null) ??
    headers.get("x-real-ip") ??
    headers.get("cf-connecting-ip") ??
    "";
  const normalized = raw.trim().replace(/^::ffff:/i, "");
  if (!normalized || normalized.length > 64) return null;
  const salt = process.env.AUTH_SECRET?.trim() || "isu-anti-gb-ip-salt";
  return crypto
    .createHmac("sha256", salt)
    .update(normalized)
    .digest("hex")
    .slice(0, 24);
}

export const MIN_RANKED_DURATION_SEC = 45;
export const MAX_ROOM_RANKED_ROUNDS = 2;
export const ROOM_RANKED_WINDOW_MS = 30 * 60 * 1000;
export const USER_AWARD_COOLDOWN_MS = 5 * 60 * 1000;

export interface RankedRewardInput {
  winnerUserId: string | null;
  winnerRank: number;
  totalPlayers: number;
  verifiedOpponentUserIds: string[];
  assignerUserId: string | null;
  winnerIpHash: string | null;
  verifiedOpponentIpHashes: Array<string | null>;
  playingStartedAtMs: number | null;
  nowMs: number;
  recentRoomAwardTimestamps: number[];
  lastUserAwardAtMs: number | null;
}

export interface RankedRewardDecision {
  points: number;
  addWin: boolean;
  reason: string | null;
}

/**
 * Server-authoritative Anti-GB (anti-win-trading) evaluator for Leaderboard rewards.
 */
export function evaluateRankedReward(
  input: RankedRewardInput
): RankedRewardDecision {
  if (!input.winnerUserId) {
    return {
      points: 0,
      addWin: false,
      reason: "Login Discord agar kemenangan berikutnya tercatat ke Leaderboard.",
    };
  }

  const isTopWinner = input.winnerRank === 1;
  const isRunnerUpBonus = input.winnerRank === 2 && input.totalPlayers >= 4;
  if (!isTopWinner && !isRunnerUpBonus) {
    return {
      points: 0,
      addWin: false,
      reason:
        "Hanya Juara #1 (atau Juara #2 di room 4+ pemain) yang mendapat poin musim.",
    };
  }

  if (input.verifiedOpponentUserIds.length === 0) {
    return {
      points: 0,
      addWin: false,
      reason: "Ronde Unranked: belum ada lawan yang login Discord.",
    };
  }

  if (!input.assignerUserId || input.assignerUserId === input.winnerUserId) {
    return {
      points: 0,
      addWin: false,
      reason: "Ronde Unranked: kartumu dipilih oleh akun tamu (belum login Discord).",
    };
  }

  const opponentHashes = input.verifiedOpponentIpHashes.filter(
    (h): h is string => Boolean(h)
  );
  if (
    input.winnerIpHash &&
    opponentHashes.length > 0 &&
    opponentHashes.every((h) => h === input.winnerIpHash)
  ) {
    return {
      points: 0,
      addWin: false,
      reason: "Ronde Unranked: terdeteksi jaringan/IP yang sama dengan lawan.",
    };
  }

  if (
    !input.playingStartedAtMs ||
    input.nowMs - input.playingStartedAtMs < MIN_RANKED_DURATION_SEC * 1000
  ) {
    return {
      points: 0,
      addWin: false,
      reason: `Ronde Unranked: durasi permainan terlalu singkat (minimal ${MIN_RANKED_DURATION_SEC} detik).`,
    };
  }

  const recentAwardsInRoom = input.recentRoomAwardTimestamps.filter(
    (ts) => input.nowMs - ts < ROOM_RANKED_WINDOW_MS
  );
  if (recentAwardsInRoom.length >= MAX_ROOM_RANKED_ROUNDS) {
    return {
      points: 0,
      addWin: false,
      reason:
        "Ronde Unranked: batas skor di room ini tercapai (maks 2 ronde per 30 menit).",
    };
  }

  if (
    input.lastUserAwardAtMs &&
    input.nowMs - input.lastUserAwardAtMs < USER_AWARD_COOLDOWN_MS
  ) {
    return {
      points: 0,
      addWin: false,
      reason: "Ronde Unranked: tunggu jeda 5 menit sebelum ronde berpoin berikutnya.",
    };
  }

  if (isTopWinner) {
    return { points: 100, addWin: true, reason: null };
  }
  return { points: 35, addWin: false, reason: null };
}

export function slugifyUsername(name: string): string {
  return (
    name
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 28) || "sensei"
  );
}

/**
 * Increments per-room lobby win counters for round winners (distinct from career user wins).
 */
export function awardLobbyWinners(
  existing: Record<string, number> | undefined,
  winnerPlayerIds: string[]
): Record<string, number> {
  const next: Record<string, number> = { ...(existing ?? {}) };
  const seen = new Set<string>();
  for (const rawId of winnerPlayerIds) {
    const id = typeof rawId === "string" ? rawId.trim() : "";
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const prevCount = Number(next[id] ?? 0);
    next[id] = (Number.isFinite(prevCount) && prevCount > 0 ? prevCount : 0) + 1;
  }
  return next;
}

/**
 * Generates a random circular derangement mapping each playerId -> targetPlayerId
 * so nobody ever assigns a character to themselves.
 */
export function buildCircularAssignments(
  playerIds: string[]
): Record<string, string> {
  if (playerIds.length < 2) return {};
  const shuffled = [...playerIds];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  const mapping: Record<string, string> = {};
  for (let i = 0; i < shuffled.length; i++) {
    mapping[shuffled[i]] = shuffled[(i + 1) % shuffled.length];
  }
  return mapping;
}

const ALLOWED_LAYOUTS = new Set([
  "banner-hero",
  "oshi-spotlight",
  "compact-card",
]);
const ALLOWED_BANNERS = new Set([
  "midnight-torii",
  "sakura-night",
  "mint-shibuya",
  "crimson-duel",
  "amber-archive",
  "streak-3-aurora",
  "streak-7-celestial",
  "streak-14-eternal",
]);
const STREAK_BANNER_REQ: Record<string, number> = {
  "streak-3-aurora": 3,
  "streak-7-celestial": 7,
  "streak-14-eternal": 14,
};
const SAFE_HEX = /^#[0-9a-fA-F]{6}$/;

/**
 * Preserves all server-managed underscore-prefixed keys (`_recentMatches`, `_dailyChallenge`,
 * `_collectionIds`, `_badges`, `_seriesMastery`, `_lastRankedAwardAt`, etc.) when user updates profile.
 */
export function preserveInternalProfileKeys(
  existingConfig: Record<string, unknown> | undefined,
  sanitizedPublicConfig: Record<string, unknown>
): Record<string, unknown> {
  const merged: Record<string, unknown> = { ...sanitizedPublicConfig };
  if (!existingConfig) return merged;
  for (const [key, val] of Object.entries(existingConfig)) {
    if (key.startsWith("_") && val !== undefined) {
      merged[key] = val;
    }
  }
  return merged;
}

/**
 * Sanitizes user-submitted profile_config before persisting to Neon.tech.
 * Strips customTitle/grantedTitle completely (only SUPER_ADMIN may set granted_title).
 */
export function sanitizeProfileConfigPayload(
  raw: Record<string, unknown>,
  bestStreak = 0
): Record<string, unknown> {
  const layout =
    typeof raw.layout === "string" && ALLOWED_LAYOUTS.has(raw.layout)
      ? raw.layout
      : "banner-hero";
  const requestedBanner =
    typeof raw.bannerId === "string" && ALLOWED_BANNERS.has(raw.bannerId)
      ? raw.bannerId
      : "midnight-torii";
  const reqStreak = STREAK_BANNER_REQ[requestedBanner] ?? 0;
  const bannerId =
    bestStreak >= reqStreak ? requestedBanner : "midnight-torii";
  const accentColor =
    typeof raw.accentColor === "string" && SAFE_HEX.test(raw.accentColor)
      ? raw.accentColor
      : "#F0C457";

  const bannerImageUrl =
    typeof raw.bannerImageUrl === "string"
      ? (sanitizeHttpsUrl(raw.bannerImageUrl) ?? "")
      : "";
  const avatarImageUrl =
    typeof raw.avatarImageUrl === "string"
      ? (sanitizeHttpsUrl(raw.avatarImageUrl) ?? "")
      : "";

  const bioBBCode =
    typeof raw.bioBBCode === "string"
      ? raw.bioBBCode.slice(0, MAX_BIO_BBCODE_LENGTH)
      : "";

  const oshiIds = Array.isArray(raw.oshiIds)
    ? raw.oshiIds
        .filter((v): v is string => typeof v === "string" && v.length <= 64)
        .slice(0, 3)
    : [];

  const tags = Array.isArray(raw.tags)
    ? raw.tags
        .filter((v): v is string => typeof v === "string")
        .map((s) => s.trim().slice(0, 24))
        .filter(Boolean)
        .slice(0, 5)
    : [];

  const validBlockIds = new Set(["bio", "oshi", "tags", "stats"]);
  const blocks = Array.isArray(raw.blocks)
    ? raw.blocks
        .filter(
          (b): b is { id: string; label: string; enabled: boolean } =>
            Boolean(b) &&
            typeof b === "object" &&
            validBlockIds.has(String((b as { id?: unknown }).id))
        )
        .map((b) => ({
          id: b.id,
          label: String(b.label).slice(0, 32),
          enabled: Boolean(b.enabled),
        }))
        .slice(0, 4)
    : undefined;

  return {
    layout,
    bannerId,
    bannerImageUrl,
    avatarImageUrl,
    accentColor,
    bioBBCode,
    oshiIds,
    tags,
    ...(blocks && blocks.length > 0 ? { blocks } : {}),
  };
}

export const VALID_TURN_TIMERS = [0, 120, 150] as const;
export const DEFAULT_TURN_TIMER = 120;
export const VALID_ROOM_CATEGORIES = [
  "anime-japan",
  "game-anime",
  "vtuber",
] as const;
export type RoomCategoryPackId = (typeof VALID_ROOM_CATEGORIES)[number];

export function normalizeAllowedCategories(
  raw: unknown
): RoomCategoryPackId[] {
  if (!Array.isArray(raw)) return [];
  const validSet = new Set<string>(VALID_ROOM_CATEGORIES);
  const unique = Array.from(
    new Set(
      raw.filter((v): v is RoomCategoryPackId => typeof v === "string" && validSet.has(v))
    )
  );
  // All 3 selected is equivalent to unrestricted ("Semua")
  return unique.length >= VALID_ROOM_CATEGORIES.length ? [] : unique;
}

export interface RecentMatchEntry {
  id: string;
  roomCode: string;
  characterName: string;
  characterOrigin: string;
  characterImageUrl?: string;
  rank: number | null;
  points: number;
  outcome: "won" | "forfeit" | "eliminated";
  playedAt: string;
}

export function extractRecentMatches(
  profileConfig: Record<string, unknown> | null | undefined
): RecentMatchEntry[] {
  const raw = profileConfig?._recentMatches;
  if (!Array.isArray(raw)) return [];
  const out: RecentMatchEntry[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const obj = item as Record<string, unknown>;
    const characterName =
      typeof obj.characterName === "string" ? obj.characterName.slice(0, 80) : "";
    if (!characterName) continue;
    const outcome =
      obj.outcome === "won" ||
      obj.outcome === "forfeit" ||
      obj.outcome === "eliminated"
        ? obj.outcome
        : "won";
    out.push({
      id: typeof obj.id === "string" ? obj.id : `m_${out.length}`,
      roomCode:
        typeof obj.roomCode === "string" ? obj.roomCode.slice(0, 16) : "",
      characterName,
      characterOrigin:
        typeof obj.characterOrigin === "string"
          ? obj.characterOrigin.slice(0, 80)
          : "",
      characterImageUrl:
        typeof obj.characterImageUrl === "string"
          ? sanitizeHttpsUrl(obj.characterImageUrl) ?? undefined
          : undefined,
      rank: typeof obj.rank === "number" ? obj.rank : null,
      points: typeof obj.points === "number" ? obj.points : 0,
      outcome,
      playedAt:
        typeof obj.playedAt === "string"
          ? obj.playedAt
          : new Date(0).toISOString(),
    });
    if (out.length >= 10) break;
  }
  return out;
}

export function prependRecentMatch(
  existing: RecentMatchEntry[],
  entry: RecentMatchEntry
): RecentMatchEntry[] {
  return [entry, ...existing.filter((m) => m.id !== entry.id)].slice(0, 10);
}

export const MIN_CUSTOM_PACK_SIZE = 12;
export const MAX_CUSTOM_PACK_SIZE = 60;

export function normalizeAllowedCharacterIds(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const unique = Array.from(
    new Set(
      raw
        .filter((v): v is string => typeof v === "string")
        .map((s) => s.trim())
        .filter((s) => s.length > 0 && s.length <= 64)
    )
  );
  return unique.slice(0, MAX_CUSTOM_PACK_SIZE);
}

export const TABOO_WORD_POOL = [
  "rambut",
  "senjata",
  "perempuan",
  "laki",
  "cewek",
  "cowok",
  "anime",
  "game",
  "vtuber",
  "hololive",
  "genshin",
  "pedang",
  "sihir",
  "sekolah",
  "kacamata",
  "putih",
  "hitam",
  "merah",
  "biru",
  "pink",
  "villain",
  "protagonis",
  "tanduk",
  "telinga",
] as const;

export function pickTabooWords(count = 3): string[] {
  const pool = [...TABOO_WORD_POOL];
  const n = Math.min(count, pool.length);
  for (let i = 0; i < n; i++) {
    const j = i + crypto.randomInt(0, pool.length - i);
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, n);
}

/**
 * Checks whether a question contains any forbidden taboo word (case-insensitive,
 * tolerant of Indonesian prefixes/suffixes like "berambut" or "rambutnya").
 */
export function findTabooViolation(
  text: string,
  tabooWords: string[]
): string | null {
  if (!text || !Array.isArray(tabooWords) || tabooWords.length === 0) {
    return null;
  }
  const tokens = text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean);

  for (const rawWord of tabooWords) {
    const word = rawWord
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .trim();
    if (!word) continue;
    for (const tok of tokens) {
      if (tok === word || tok.includes(word)) {
        return rawWord;
      }
    }
  }
  return null;
}

/**
 * Pure turn-advance predicate evaluated against post-merge atomic `votes` returned by Postgres.
 */
export function computeVoteTurnAdvance(params: {
  rhythmMode: "turn-based" | "free-flow";
  gameMode?: string;
  totalPlayers: number;
  messageSenderId: string;
  activeTurnPlayerId: string | null;
  votes: Record<string, string> | null | undefined;
}): boolean {
  const otherPlayersCount =
    params.gameMode === "reverse" ? 1 : Math.max(1, params.totalPlayers - 1);
  const voteCount = params.votes ? Object.keys(params.votes).length : 0;
  return (
    params.rhythmMode === "turn-based" &&
    params.messageSenderId === params.activeTurnPlayerId &&
    voteCount >= otherPlayersCount
  );
}

/**
 * Mirrors Postgres `jsonb_set(COALESCE(votes, '{}'::jsonb), ARRAY[voterId], to_jsonb(vote::text), true)`
 * for isolated concurrency/unit checks.
 */
export function mergeAtomicVote(
  existingVotes: Record<string, string> | null | undefined,
  voterId: string,
  vote: string
): Record<string, string> {
  return { ...(existingVotes ?? {}), [voterId]: vote };
}
