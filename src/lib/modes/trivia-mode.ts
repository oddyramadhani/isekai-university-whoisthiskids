import {
  checkPreviewFuzzyGuess,
  type CategoryId,
  type MediaType,
  type PreviewCharacter,
} from "../../data/preview-data.ts";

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

export const TRIVIA_MAX_ATTEMPTS = 4;
export const TRIVIA_STAGE_INTERVAL_MS = 10_000;
export const TRIVIA_ROUND_SKIP_ALLOW_MS = 35_000;

export interface TriviaQuestionItem {
  id: string;
  name: string;
  aliases: string[];
  origin: string;
  mediaType: MediaType;
  category: CategoryId;
  categoryLabel: string;
  kanjiMark: string;
  traits: string[];
  rating: number;
  imageUrl?: string;
}

export interface TriviaPlayerScore {
  playerId: string;
  nickname: string;
  score: number;
  solvedCount: number;
}

export interface TriviaPreviousAnswer {
  roundNumber: number;
  id: string;
  name: string;
  origin: string;
  imageUrl?: string;
  firstSolverName: string | null;
}

export interface TriviaRoomState {
  v: 1;
  totalQuestions: number;
  currentIndex: number;
  questionStartedAtMs: number;
  manualStage: number;
  questions: TriviaQuestionItem[];
  scores: TriviaPlayerScore[];
  attempts: Record<string, number>;
  solvedThisRound: Record<string, { points: number; stage: number }>;
  firstSolverName: string | null;
  previousAnswer: TriviaPreviousAnswer | null;
}

export interface TriviaClientDTO {
  roundNumber: number;
  totalQuestions: number;
  effectiveStage: number;
  questionStartedAtMs: number;
  clues: string[];
  scores: TriviaPlayerScore[];
  solvedPlayerIds: string[];
  mySolved: { points: number; stage: number } | null;
  myAttemptsUsed: number;
  maxAttempts: number;
  firstSolverName: string | null;
  previousAnswer: TriviaPreviousAnswer | null;
  canAnyoneSkip: boolean;
}

export function maskCharacterName(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .map((word) => {
      if (word.length <= 1) return word;
      return word[0] + "_".repeat(Math.min(7, word.length - 1));
    })
    .join(" ");
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function extractBlockedNameTokens(item: TriviaQuestionItem): string[] {
  const tokens = new Set<string>();
  const sources = [
    item.name.replace(/\s*\([^)]+\)\s*$/, ""),
    ...item.aliases,
  ];
  for (const src of sources) {
    for (const part of src.split(/[^a-zA-Z0-9]+/)) {
      const clean = part.trim().toLowerCase();
      if (clean.length >= 4) tokens.add(clean);
    }
  }
  return Array.from(tokens);
}

function maskAnswerInOrigin(origin: string, item: TriviaQuestionItem): string {
  let result = origin;
  const nameTokens = extractBlockedNameTokens(item);
  for (const tok of nameTokens) {
    const rx = new RegExp(`\\b${escapeRegExp(tok)}\\b`, "gi");
    result = result.replace(rx, (matched) => maskCharacterName(matched));
  }
  return result;
}

function sanitizeTraits(item: TriviaQuestionItem): string[] {
  const nameLow = item.name.toLowerCase();
  const origLow = item.origin.toLowerCase();
  const blockedTokens = extractBlockedNameTokens(item);
  return item.traits.filter((t) => {
    const tl = t.toLowerCase();
    if (tl.length < 2 || nameLow.includes(tl) || origLow.includes(tl)) {
      return false;
    }
    return !blockedTokens.some((tok) => tl.includes(tok));
  });
}

export function computeEffectiveTriviaStage(
  st: Pick<TriviaRoomState, "manualStage" | "questionStartedAtMs">,
  nowMs: number
): number {
  const elapsedStage =
    1 +
    Math.floor(
      Math.max(0, nowMs - st.questionStartedAtMs) / TRIVIA_STAGE_INTERVAL_MS
    );
  return Math.min(4, Math.max(1, st.manualStage, elapsedStage));
}

export function buildProgressiveClues(
  q: TriviaQuestionItem,
  stage: number
): string[] {
  const safeTraits = sanitizeTraits(q);
  const clues: string[] = [
    `Fakultas: ${q.categoryLabel} · Media ${q.mediaType} · Rating ${q.rating}`,
  ];
  if (stage >= 2) {
    const t1 = safeTraits[0] ?? "Karakter ikonik di komunitasnya";
    clues.push(`Ciri Utama: ${t1} · Simbol ${q.kanjiMark}`);
  }
  if (stage >= 3) {
    const t2 = safeTraits[1] ? ` · ${safeTraits[1]}` : "";
    const safeOrigin = maskAnswerInOrigin(q.origin, q);
    clues.push(`Asal Series: ${safeOrigin}${t2}`);
  }
  if (stage >= 4) {
    clues.push(`Pola Nama: ${maskCharacterName(q.name)}`);
  }
  return clues;
}

export function createInitialTriviaState(
  catalog: PreviewCharacter[],
  players: Array<{ id: string; nickname: string }>,
  nowMs = Date.now(),
  questionCount = 5
): { ok: true; state: TriviaRoomState } | { ok: false; error: string } {
  if (players.length < 1) {
    return {
      ok: false,
      error: "Minimal butuh 1 pemain untuk memulai mode Speed Trivia.",
    };
  }
  if (catalog.length < 3) {
    return {
      ok: false,
      error: "Katalog karakter belum cukup untuk mode Speed Trivia.",
    };
  }
  const richPool = catalog.filter(
    (c) => Boolean(c.imageUrl) && c.traits.length > 0
  );
  const source = richPool.length >= questionCount ? richPool : catalog;
  const copy = [...source];
  const total = Math.min(questionCount, copy.length);
  for (let i = 0; i < total; i++) {
    const j = i + randomInt(0, copy.length - i);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }

  const questions: TriviaQuestionItem[] = copy.slice(0, total).map((c) => {
    const q: TriviaQuestionItem = {
      id: c.id,
      name: c.name,
      aliases: c.aliases.slice(0, 6),
      origin: c.origin,
      mediaType: c.mediaType,
      category: c.category,
      categoryLabel: c.categoryLabel,
      kanjiMark: c.kanjiMark,
      traits: c.traits.slice(0, 4),
      rating: c.previewRating,
    };
    if (c.imageUrl) q.imageUrl = c.imageUrl;
    return q;
  });

  return {
    ok: true,
    state: {
      v: 1,
      totalQuestions: questions.length,
      currentIndex: 0,
      questionStartedAtMs: nowMs,
      manualStage: 1,
      questions,
      scores: players.map((p) => ({
        playerId: p.id,
        nickname: p.nickname,
        score: 0,
        solvedCount: 0,
      })),
      attempts: {},
      solvedThisRound: {},
      firstSolverName: null,
      previousAnswer: null,
    },
  };
}

function advanceToNextQuestionOrFinish(
  st: TriviaRoomState,
  nowMs: number
): boolean {
  const curr = st.questions[st.currentIndex];
  if (curr) {
    st.previousAnswer = {
      roundNumber: st.currentIndex + 1,
      id: curr.id,
      name: curr.name,
      origin: curr.origin,
      imageUrl: curr.imageUrl,
      firstSolverName: st.firstSolverName,
    };
  }
  if (st.currentIndex + 1 >= st.totalQuestions) {
    return true;
  }
  st.currentIndex += 1;
  st.questionStartedAtMs = nowMs;
  st.manualStage = 1;
  st.attempts = {};
  st.solvedThisRound = {};
  st.firstSolverName = null;
  return false;
}

function toFuzzyTarget(q: TriviaQuestionItem): PreviewCharacter {
  return {
    id: q.id,
    name: q.name,
    aliases: q.aliases,
    origin: q.origin,
    mediaType: q.mediaType,
    category: q.category,
    categoryLabel: q.categoryLabel,
    kanjiMark: q.kanjiMark,
    traits: q.traits,
    factSheet: "",
    crestTone: "#F0C457",
    previewRating: q.rating,
    imageUrl: q.imageUrl,
  };
}

const STAGE_POINTS: Record<number, number> = {
  1: 300,
  2: 220,
  3: 150,
  4: 100,
};

export function stepTriviaAction(
  stored: TriviaRoomState,
  actorId: string,
  isHost: boolean,
  actionType: "trivia_guess" | "trivia_reveal_clue" | "trivia_next",
  guessText?: string,
  nowMs = Date.now()
):
  | {
      ok: true;
      nextState: TriviaRoomState;
      finished: boolean;
      correct?: boolean;
      pointsAwarded?: number;
      solvedCharacter?: TriviaQuestionItem;
    }
  | { ok: false; status: number; error: string } {
  const st: TriviaRoomState = structuredClone(stored);
  const myScoreEntry = st.scores.find((s) => s.playerId === actorId);
  if (!myScoreEntry) {
    return {
      ok: false,
      status: 403,
      error: "Kamu tidak terdaftar di sesi Speed Trivia ini.",
    };
  }
  const currentQ = st.questions[st.currentIndex];
  if (!currentQ) {
    return { ok: false, status: 409, error: "Sesi trivia sudah selesai." };
  }

  if (actionType === "trivia_reveal_clue") {
    const currStage = computeEffectiveTriviaStage(st, nowMs);
    if (currStage >= 4) {
      return {
        ok: false,
        status: 409,
        error: "Semua petunjuk untuk soal ini sudah terbuka.",
      };
    }
    st.manualStage = Math.min(4, currStage + 1);
    return { ok: true, nextState: st, finished: false };
  }

  if (actionType === "trivia_next") {
    const canAnyone =
      nowMs - st.questionStartedAtMs >= TRIVIA_ROUND_SKIP_ALLOW_MS;
    if (!isHost && !canAnyone) {
      return {
        ok: false,
        status: 403,
        error: "Hanya Host (atau setelah 35 detik) yang bisa lanjut ke soal berikutnya.",
      };
    }
    const finished = advanceToNextQuestionOrFinish(st, nowMs);
    return { ok: true, nextState: st, finished };
  }

  if (actionType === "trivia_guess") {
    if (st.solvedThisRound[actorId]) {
      return {
        ok: false,
        status: 409,
        error: "Kamu sudah menjawab benar di soal ini!",
      };
    }
    const used = st.attempts[actorId] ?? 0;
    if (used >= TRIVIA_MAX_ATTEMPTS) {
      return {
        ok: false,
        status: 409,
        error: "Kesempatan menebakmu di soal ini sudah habis.",
      };
    }
    const clean = (guessText ?? "").trim();
    if (clean.length < 2 || clean.length > 80) {
      return {
        ok: false,
        status: 400,
        error: "Masukkan tebakan nama karakter minimal 2 huruf.",
      };
    }

    st.attempts[actorId] = used + 1;
    const isCorrect = checkPreviewFuzzyGuess(
      clean,
      toFuzzyTarget(currentQ)
    ).matched;
    let pointsAwarded = 0;

    if (isCorrect) {
      const effStage = computeEffectiveTriviaStage(st, nowMs);
      const isFirst = st.firstSolverName === null;
      pointsAwarded = (STAGE_POINTS[effStage] ?? 100) + (isFirst ? 50 : 0);
      if (isFirst) {
        st.firstSolverName = myScoreEntry.nickname;
      }
      myScoreEntry.score += pointsAwarded;
      myScoreEntry.solvedCount += 1;
      st.solvedThisRound[actorId] = {
        points: pointsAwarded,
        stage: effStage,
      };
    }

    const allDone = st.scores.every(
      (s) =>
        Boolean(st.solvedThisRound[s.playerId]) ||
        (st.attempts[s.playerId] ?? 0) >= TRIVIA_MAX_ATTEMPTS
    );
    const finished = allDone
      ? advanceToNextQuestionOrFinish(st, nowMs)
      : false;

    return {
      ok: true,
      nextState: st,
      finished,
      correct: isCorrect,
      pointsAwarded,
      solvedCharacter: isCorrect ? currentQ : undefined,
    };
  }

  return { ok: false, status: 400, error: "Aksi Trivia tidak dikenali." };
}

/**
 * Removes a departed/kicked player from active Trivia rounds and auto-advances
 * if all remaining players have finished the current question.
 */
export function handleTriviaPlayerRemoved(
  stored: TriviaRoomState,
  playerId: string,
  nowMs = Date.now()
): { nextState: TriviaRoomState; finished: boolean } | null {
  const st: TriviaRoomState = structuredClone(stored);
  const idx = st.scores.findIndex((s) => s.playerId === playerId);
  if (idx < 0) return null;

  st.scores.splice(idx, 1);
  delete st.attempts[playerId];
  delete st.solvedThisRound[playerId];

  if (st.scores.length === 0) {
    return { nextState: st, finished: true };
  }

  const allDone = st.scores.every(
    (s) =>
      Boolean(st.solvedThisRound[s.playerId]) ||
      (st.attempts[s.playerId] ?? 0) >= TRIVIA_MAX_ATTEMPTS
  );
  const finished = allDone
    ? advanceToNextQuestionOrFinish(st, nowMs)
    : false;
  return { nextState: st, finished };
}

export function buildSanitizedTriviaDTO(
  stored: TriviaRoomState | null | undefined,
  myPlayerId: string | undefined,
  nowMs = Date.now()
): TriviaClientDTO | null {
  if (!stored) return null;
  const q = stored.questions[stored.currentIndex];
  const effectiveStage = computeEffectiveTriviaStage(stored, nowMs);
  const clues = q ? buildProgressiveClues(q, effectiveStage) : [];
  const sortedScores = stored.scores
    .slice()
    .sort((a, b) => b.score - a.score || b.solvedCount - a.solvedCount);

  return {
    roundNumber: Math.min(stored.totalQuestions, stored.currentIndex + 1),
    totalQuestions: stored.totalQuestions,
    effectiveStage,
    questionStartedAtMs: stored.questionStartedAtMs,
    clues,
    scores: sortedScores,
    solvedPlayerIds: Object.keys(stored.solvedThisRound),
    mySolved:
      (myPlayerId && stored.solvedThisRound[myPlayerId]) || null,
    myAttemptsUsed: (myPlayerId && stored.attempts[myPlayerId]) || 0,
    maxAttempts: TRIVIA_MAX_ATTEMPTS,
    firstSolverName: stored.firstSolverName,
    previousAnswer: stored.previousAnswer,
    canAnyoneSkip:
      nowMs - stored.questionStartedAtMs >= TRIVIA_ROUND_SKIP_ALLOW_MS,
  };
}
