import {
  checkPreviewFuzzyGuess,
  normalizeGuessText,
  type CategoryId,
  type MediaType,
  type PreviewCharacter,
} from "../../data/preview-data.ts";
import { canonicalizeSeriesName } from "../character-search.ts";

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

export interface ImpostorCardBrief {
  id: string;
  name: string;
  aliases: string[];
  origin: string;
  mediaType: MediaType;
  category: CategoryId;
  kanjiMark: string;
  traits: string[];
  imageUrl?: string;
}

export interface ImpostorSeat {
  seatId: string;
  nickname: string;
  isBot: boolean;
  alive: boolean;
}

export interface ImpostorClueEntry {
  round: number;
  seatId: string;
  nickname: string;
  text: string;
}

export interface ImpostorRoomState {
  v: 1;
  maxRounds: number;
  round: number;
  phase: "CLUE" | "VOTE" | "FINISHED";
  civilian: ImpostorCardBrief;
  impostor: ImpostorCardBrief;
  impostorIds: string[];
  seats: ImpostorSeat[];
  clues: ImpostorClueEntry[];
  votes: Record<string, string>;
  lastElimination: {
    round: number;
    seatId: string | null;
    nickname: string | null;
    wasImpostor: boolean;
    tie: boolean;
  } | null;
  winner: "CIVILIANS" | "IMPOSTORS" | null;
}

export interface ImpostorClientDTO {
  round: number;
  maxRounds: number;
  phase: "CLUE" | "VOTE" | "FINISHED";
  seats: ImpostorSeat[];
  clues: ImpostorClueEntry[];
  votedSeatIds: string[];
  myVote: string | null;
  mySubmittedClue: boolean;
  myCard: Omit<ImpostorCardBrief, "aliases"> | null;
  lastElimination: ImpostorRoomState["lastElimination"];
  winner: ImpostorRoomState["winner"];
  reveal: {
    civilian: Omit<ImpostorCardBrief, "aliases">;
    impostor: Omit<ImpostorCardBrief, "aliases">;
    impostorIds: string[];
  } | null;
}

function toBrief(c: PreviewCharacter): ImpostorCardBrief {
  const brief: ImpostorCardBrief = {
    id: c.id,
    name: c.name,
    aliases: c.aliases.slice(0, 6),
    origin: c.origin,
    mediaType: c.mediaType,
    category: c.category,
    kanjiMark: c.kanjiMark,
    traits: c.traits.slice(0, 4),
  };
  if (c.imageUrl) brief.imageUrl = c.imageUrl;
  return brief;
}

function stripAliases(b: ImpostorCardBrief): Omit<ImpostorCardBrief, "aliases"> {
  const { aliases: _ignored, ...rest } = b;
  return rest;
}

function briefToFuzzyTarget(b: ImpostorCardBrief): PreviewCharacter {
  return {
    id: b.id,
    name: b.name,
    aliases: b.aliases,
    origin: b.origin,
    mediaType: b.mediaType,
    category: b.category,
    categoryLabel: b.category,
    kanjiMark: b.kanjiMark,
    traits: b.traits,
    factSheet: "",
    crestTone: "#F0C457",
    previewRating: 85,
    imageUrl: b.imageUrl,
  };
}

export function pickUndercoverCharacterPair(
  catalog: PreviewCharacter[]
): { civilian: ImpostorCardBrief; impostor: ImpostorCardBrief } | null {
  if (catalog.length < 2) return null;
  const withArt = catalog.filter((c) => Boolean(c.imageUrl));
  const pool = withArt.length >= 10 ? withArt : catalog;

  const civ = pool[randomInt(0, pool.length)];
  const civSeries = canonicalizeSeriesName(civ.origin);

  const sameSeries = pool.filter(
    (c) => c.id !== civ.id && canonicalizeSeriesName(c.origin) === civSeries
  );
  const sameCategory = pool.filter(
    (c) => c.id !== civ.id && c.category === civ.category
  );
  const fallback = catalog.filter((c) => c.id !== civ.id);

  const candidateList =
    sameSeries.length > 0
      ? sameSeries
      : sameCategory.length > 0
        ? sameCategory
        : fallback;

  if (candidateList.length === 0) return null;
  const imp = candidateList[randomInt(0, candidateList.length)];
  return { civilian: toBrief(civ), impostor: toBrief(imp) };
}

export function createInitialImpostorState(
  catalog: PreviewCharacter[],
  players: Array<{ id: string; nickname: string }>
): { ok: true; state: ImpostorRoomState } | { ok: false; error: string } {
  if (players.length < 1) {
    return {
      ok: false,
      error: "Minimal butuh 1 pemain untuk memulai mode Undercover.",
    };
  }
  const pair = pickUndercoverCharacterPair(catalog);
  if (!pair) {
    return {
      ok: false,
      error: "Katalog karakter belum cukup untuk mode Undercover.",
    };
  }

  const seats: ImpostorSeat[] = players.map((p) => ({
    seatId: p.id,
    nickname: p.nickname,
    isBot: false,
    alive: true,
  }));
  let botIdx = 1;
  while (seats.length < 4) {
    seats.push({
      seatId: `imp_bot_${botIdx}`,
      nickname: `Suspect Bot ${botIdx}`,
      isBot: true,
      alive: true,
    });
    botIdx++;
  }

  const impostorCount = seats.length >= 6 ? 2 : 1;
  const indices = seats.map((_, idx) => idx);
  for (let i = indices.length - 1; i > 0; i--) {
    const j = randomInt(0, i + 1);
    [indices[i], indices[j]] = [indices[j], indices[i]];
  }
  const impostorIds = indices
    .slice(0, impostorCount)
    .map((idx) => seats[idx].seatId);

  return {
    ok: true,
    state: {
      v: 1,
      maxRounds: 3,
      round: 1,
      phase: "CLUE",
      civilian: pair.civilian,
      impostor: pair.impostor,
      impostorIds,
      seats,
      clues: [],
      votes: {},
      lastElimination: null,
      winner: null,
    },
  };
}

function generateBotClue(card: ImpostorCardBrief, round: number): string {
  const blockedNames = [card.name, ...card.aliases]
    .map((n) => normalizeGuessText(n.replace(/\s*\([^)]+\)\s*$/, "")))
    .filter((n) => n.length >= 3);
  const safeTraits = card.traits.filter((t) => {
    const nt = normalizeGuessText(t);
    if (nt.length < 3) return false;
    return !blockedNames.some((bn) => nt.includes(bn) || bn.includes(nt));
  });
  if (safeTraits.length > 0) {
    return safeTraits[(round - 1) % safeTraits.length].slice(0, 48);
  }
  const templates = [
    `Karakter dari dunia ${card.mediaType}`,
    `Punya aura khas simbol ${card.kanjiMark}`,
    `Cukup populer di kalangan fans`,
  ];
  return templates[(round - 1) % templates.length];
}

function doesClueLeakCardName(cleanClue: string, card: ImpostorCardBrief): boolean {
  const target = briefToFuzzyTarget(card);
  if (checkPreviewFuzzyGuess(cleanClue, target).matched) return true;

  const normClue = normalizeGuessText(cleanClue);
  if (!normClue) return false;
  const paddedClue = ` ${normClue} `;

  // Check exact word-boundary appearance of the card's full name, bare name, or aliases (>= 3 chars)
  const rawNames = [
    card.name,
    card.name.replace(/\s*\([^)]+\)\s*$/, ""),
    ...card.aliases,
  ];
  for (const raw of rawNames) {
    const normName = normalizeGuessText(raw);
    if (normName.length >= 3 && paddedClue.includes(` ${normName} `)) {
      return true;
    }
  }

  // Check single words (>= 4 chars) and consecutive 2-word bigrams against fuzzy matcher
  const words = normClue.split(" ").filter(Boolean);
  for (let i = 0; i < words.length; i++) {
    if (words[i].length >= 4 && checkPreviewFuzzyGuess(words[i], target).matched) {
      return true;
    }
    if (i + 1 < words.length) {
      const bigram = `${words[i]} ${words[i + 1]}`;
      if (bigram.length >= 5 && checkPreviewFuzzyGuess(bigram, target).matched) {
        return true;
      }
    }
  }
  return false;
}

function fillBotCluesIfHumansReady(st: ImpostorRoomState): void {
  const roundClueBySeat = new Set(
    st.clues.filter((c) => c.round === st.round).map((c) => c.seatId)
  );
  const aliveHumansReady = st.seats
    .filter((s) => s.alive && !s.isBot)
    .every((s) => roundClueBySeat.has(s.seatId));

  if (!aliveHumansReady) return;

  for (const bot of st.seats.filter((s) => s.alive && s.isBot)) {
    if (!roundClueBySeat.has(bot.seatId)) {
      const card = st.impostorIds.includes(bot.seatId)
        ? st.impostor
        : st.civilian;
      st.clues.push({
        round: st.round,
        seatId: bot.seatId,
        nickname: bot.nickname,
        text: generateBotClue(card, st.round),
      });
    }
  }
  st.phase = "VOTE";
  st.votes = {};
}

function tallyAndAdvanceVotes(st: ImpostorRoomState): boolean {
  const aliveHumansVoted = st.seats
    .filter((s) => s.alive && !s.isBot)
    .every((s) => Boolean(st.votes[s.seatId]));
  if (!aliveHumansVoted) return false;

  const aliveSeats = st.seats.filter((s) => s.alive);
  for (const bot of aliveSeats.filter((s) => s.isBot)) {
    if (!st.votes[bot.seatId]) {
      const botIsImp = st.impostorIds.includes(bot.seatId);
      const candidates = aliveSeats.filter((t) => {
        if (t.seatId === bot.seatId) return false;
        if (botIsImp && st.impostorIds.includes(t.seatId)) return false;
        return true;
      });
      const pool =
        candidates.length > 0
          ? candidates
          : aliveSeats.filter((t) => t.seatId !== bot.seatId);
      if (pool.length > 0) {
        st.votes[bot.seatId] = pool[randomInt(0, pool.length)].seatId;
      }
    }
  }

  const counts = new Map<string, number>();
  for (const targetId of Object.values(st.votes)) {
    counts.set(targetId, (counts.get(targetId) ?? 0) + 1);
  }
  const ranked = Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  const topCount = ranked[0]?.[1] ?? 0;
  const topTied = ranked.filter(([, cnt]) => cnt === topCount);

  if (topCount > 0 && topTied.length === 1) {
    const elimId = topTied[0][0];
    const seat = st.seats.find((s) => s.seatId === elimId);
    if (seat) seat.alive = false;
    const wasImp = st.impostorIds.includes(elimId);
    st.lastElimination = {
      round: st.round,
      seatId: elimId,
      nickname: seat?.nickname ?? "Pemain",
      wasImpostor: wasImp,
      tie: false,
    };
  } else {
    st.lastElimination = {
      round: st.round,
      seatId: null,
      nickname: null,
      wasImpostor: false,
      tie: true,
    };
  }

  const remaining = st.seats.filter((s) => s.alive);
  const aliveImpostors = remaining.filter((s) =>
    st.impostorIds.includes(s.seatId)
  ).length;
  const aliveCivilians = remaining.length - aliveImpostors;
  const anyAliveHuman = remaining.some((s) => !s.isBot);

  if (aliveImpostors === 0) {
    st.winner = "CIVILIANS";
    st.phase = "FINISHED";
    return true;
  }
  if (
    aliveImpostors >= aliveCivilians ||
    st.round >= st.maxRounds ||
    !anyAliveHuman
  ) {
    st.winner = "IMPOSTORS";
    st.phase = "FINISHED";
    return true;
  }

  st.round += 1;
  st.phase = "CLUE";
  st.votes = {};
  return false;
}

export function stepImpostorAction(
  stored: ImpostorRoomState,
  actorId: string,
  actionType: "impostor_clue" | "impostor_vote",
  payload: { clue?: string; targetSeatId?: string }
):
  | { ok: true; nextState: ImpostorRoomState; finished: boolean }
  | { ok: false; status: number; error: string } {
  const st: ImpostorRoomState = structuredClone(stored);
  const mySeat = st.seats.find((s) => !s.isBot && s.seatId === actorId);
  if (!mySeat) {
    return {
      ok: false,
      status: 403,
      error: "Kamu tidak terdaftar di sesi Undercover ini.",
    };
  }
  if (!mySeat.alive) {
    return {
      ok: false,
      status: 409,
      error: "Kamu sudah tereliminasi dan hanya bisa mengamati.",
    };
  }

  if (actionType === "impostor_clue") {
    if (st.phase !== "CLUE") {
      return { ok: false, status: 409, error: "Saat ini bukan fase kirim clue." };
    }
    const alreadySent = st.clues.some(
      (c) => c.round === st.round && c.seatId === actorId
    );
    if (alreadySent) {
      return {
        ok: false,
        status: 409,
        error: "Kamu sudah mengirim clue di ronde ini.",
      };
    }
    const clean = (payload.clue ?? "").trim().replace(/\s+/g, " ");
    if (clean.length < 2 || clean.length > 60) {
      return {
        ok: false,
        status: 400,
        error: "Clue harus berisi 2 sampai 60 karakter.",
      };
    }
    const myCard = st.impostorIds.includes(actorId) ? st.impostor : st.civilian;
    if (doesClueLeakCardName(clean, myCard)) {
      return {
        ok: false,
        status: 400,
        error: "Clue dilarang menyebut nama karaktermu secara langsung!",
      };
    }

    st.clues.push({
      round: st.round,
      seatId: actorId,
      nickname: mySeat.nickname,
      text: clean,
    });
    fillBotCluesIfHumansReady(st);
    return { ok: true, nextState: st, finished: false };
  }

  if (actionType === "impostor_vote") {
    if (st.phase !== "VOTE") {
      return { ok: false, status: 409, error: "Saat ini bukan fase voting." };
    }
    const targetId = (payload.targetSeatId ?? "").trim();
    if (!targetId || targetId === actorId) {
      return {
        ok: false,
        status: 400,
        error: "Pilih pemain lain yang masih aktif untuk divote.",
      };
    }
    const targetSeat = st.seats.find((s) => s.seatId === targetId && s.alive);
    if (!targetSeat) {
      return {
        ok: false,
        status: 400,
        error: "Target vote tidak ditemukan atau sudah gugur.",
      };
    }
    st.votes[actorId] = targetId;
    const finished = tallyAndAdvanceVotes(st);
    return { ok: true, nextState: st, finished };
  }

  return { ok: false, status: 400, error: "Aksi Undercover tidak dikenali." };
}

/**
 * Handles a human player leaving or being kicked mid-game so the room never soft-locks
 * waiting for their clue or vote.
 */
export function handleImpostorPlayerRemoved(
  stored: ImpostorRoomState,
  playerId: string
): { nextState: ImpostorRoomState; finished: boolean } | null {
  const st: ImpostorRoomState = structuredClone(stored);
  const seat = st.seats.find((s) => !s.isBot && s.seatId === playerId);
  if (!seat) return null;

  seat.alive = false;
  delete st.votes[playerId];
  for (const [voter, target] of Object.entries(st.votes)) {
    if (target === playerId) delete st.votes[voter];
  }

  const remaining = st.seats.filter((s) => s.alive);
  const aliveImpostors = remaining.filter((s) =>
    st.impostorIds.includes(s.seatId)
  ).length;
  const aliveCivilians = remaining.length - aliveImpostors;
  const anyAliveHuman = remaining.some((s) => !s.isBot);

  if (aliveImpostors === 0) {
    st.winner = "CIVILIANS";
    st.phase = "FINISHED";
    return { nextState: st, finished: true };
  }
  if (aliveImpostors >= aliveCivilians || !anyAliveHuman) {
    st.winner = "IMPOSTORS";
    st.phase = "FINISHED";
    return { nextState: st, finished: true };
  }

  if (st.phase === "CLUE") {
    fillBotCluesIfHumansReady(st);
    return { nextState: st, finished: false };
  }
  if (st.phase === "VOTE") {
    const finished = tallyAndAdvanceVotes(st);
    return { nextState: st, finished };
  }
  return { nextState: st, finished: st.phase === "FINISHED" };
}

export function buildSanitizedImpostorDTO(
  stored: ImpostorRoomState | null | undefined,
  myPlayerId: string | undefined,
  roomFinished: boolean
): ImpostorClientDTO | null {
  if (!stored) return null;
  const isFinished = roomFinished || stored.phase === "FINISHED";
  const isSeatedHuman = Boolean(
    myPlayerId && stored.seats.some((s) => !s.isBot && s.seatId === myPlayerId)
  );
  const myCard =
    isSeatedHuman && myPlayerId
      ? stripAliases(
          stored.impostorIds.includes(myPlayerId)
            ? stored.impostor
            : stored.civilian
        )
      : null;

  const mySubmittedClue = Boolean(
    myPlayerId &&
      stored.clues.some(
        (c) => c.round === stored.round && c.seatId === myPlayerId
      )
  );

  return {
    round: stored.round,
    maxRounds: stored.maxRounds,
    phase: stored.phase,
    seats: stored.seats,
    clues: stored.clues,
    votedSeatIds: Object.keys(stored.votes),
    myVote: (myPlayerId && stored.votes[myPlayerId]) || null,
    mySubmittedClue,
    myCard,
    lastElimination: stored.lastElimination,
    winner: stored.winner,
    reveal: isFinished
      ? {
          civilian: stripAliases(stored.civilian),
          impostor: stripAliases(stored.impostor),
          impostorIds: stored.impostorIds,
        }
      : null,
  };
}
