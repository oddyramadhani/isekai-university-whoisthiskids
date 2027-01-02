import type { PreviewCharacter } from "../../data/preview-data.ts";
import {
  buildPokajanDeck,
  chooseBotDiscard,
  compactPokajanState,
  evaluatePokajanHand,
  findPokajanTenpaiWaits,
  hasPokajanYaku,
  hydratePokajanState,
  type CompactPokajanRoomState,
  type PokajanCard,
  type PokajanRoomState,
  type PokajanTenpaiInfo,
  type PokajanYakuResult,
  type StoredPokajanState,
} from "../pokajan-engine.ts";

export interface PokajanClientDTO {
  presetId: string;
  seriesList: string[];
  bonusCharacter: PokajanRoomState["bonusCharacter"];
  deckCount: number;
  activeSeatIndex: number;
  turnPhase: PokajanRoomState["turnPhase"];
  lastDiscard: PokajanRoomState["lastDiscard"];
  ronEligibleSeatIds: string[];
  lastCallBanner: PokajanRoomState["lastCallBanner"];
  seats: Array<{
    seatId: string;
    nickname: string;
    isBot: boolean;
    coins: number;
    handCount: number;
    discardCount: number;
    discards: PokajanCard[];
  }>;
  myHand: PokajanCard[];
  myEval: PokajanYakuResult | null;
  myTenpai: PokajanTenpaiInfo | null;
  canRon: boolean;
  myRonEval: PokajanYakuResult | null;
}

export function applyPokajanWin(
  pk: PokajanRoomState,
  winnerSeatIdx: number,
  kind: "tsumo" | "ron",
  winEval: PokajanYakuResult,
  discarderSeatIdx?: number
): boolean {
  const winner = pk.seats[winnerSeatIdx];
  if (!winner) return true;

  if (kind === "ron" && discarderSeatIdx !== undefined) {
    const loser = pk.seats[discarderSeatIdx];
    if (loser && pk.lastDiscard) {
      const paid = Math.min(loser.coins, winEval.totalScore);
      loser.coins -= paid;
      winner.coins += paid;
      loser.discards.pop();
      winner.hand.push(pk.lastDiscard.card);
    }
  } else {
    const share = Math.ceil(winEval.totalScore / 3);
    let totalPaid = 0;
    pk.seats.forEach((s, idx) => {
      if (idx === winnerSeatIdx) return;
      const paid = Math.min(s.coins, share);
      s.coins -= paid;
      totalPaid += paid;
    });
    winner.coins += totalPaid;
  }

  const yakuUidSet = new Set(winEval.yakuCardUids);
  pk.lastCallBanner = {
    winnerSeatId: winner.seatId,
    winnerName: winner.nickname,
    yakuName: winEval.yakuName,
    totalScore: winEval.totalScore,
    kind,
    monoColor: winEval.monoColor,
    bonusCount: winEval.bonusCount,
    cards: winner.hand.filter((c) => yakuUidSet.has(c.uid)),
  };

  pk.lastDiscard = null;
  pk.ronEligibleSeatIds = [];

  const anyZero = pk.seats.some((s) => s.coins <= 0);
  if (anyZero || pk.deck.length < 28) {
    pk.turnPhase = "WAIT_DRAW";
    return true;
  }

  for (const seat of pk.seats) {
    seat.hand = pk.deck.splice(0, 7);
    seat.discards = [];
  }
  pk.activeSeatIndex = (winnerSeatIdx + 1) % 4;
  pk.turnPhase = "WAIT_DRAW";
  return false;
}

function resolveNextHumanTurnId(
  pk: PokajanRoomState,
  finished: boolean
): string | null {
  if (finished) return null;
  if (pk.turnPhase === "RON_WINDOW") {
    const waitingHuman = pk.ronEligibleSeatIds.find((id) => {
      const s = pk.seats.find((seat) => seat.seatId === id);
      return Boolean(s && !s.isBot);
    });
    if (waitingHuman) return waitingHuman;
  }
  const activeSeat = pk.seats[pk.activeSeatIndex];
  return activeSeat && !activeSeat.isBot ? activeSeat.seatId : null;
}

export function advancePokajanBots(pk: PokajanRoomState): boolean {
  for (let guard = 0; guard < 24; guard++) {
    if (pk.seats.some((s) => s.coins <= 0)) {
      return true;
    }

    if (pk.turnPhase === "RON_WINDOW") {
      const humanWaiting = pk.ronEligibleSeatIds.some((id) => {
        const s = pk.seats.find((seat) => seat.seatId === id);
        return s && !s.isBot;
      });
      if (humanWaiting) return false;

      const botWinnerId = pk.ronEligibleSeatIds[0];
      const botWinnerIdx = pk.seats.findIndex((s) => s.seatId === botWinnerId);
      const discarderIdx = pk.seats.findIndex(
        (s) => s.seatId === pk.lastDiscard?.seatId
      );
      if (botWinnerIdx >= 0 && pk.lastDiscard) {
        const winEval = evaluatePokajanHand(
          [...pk.seats[botWinnerIdx].hand, pk.lastDiscard.card],
          pk.bonusCharacter.id
        );
        if (winEval.matched) {
          const done = applyPokajanWin(
            pk,
            botWinnerIdx,
            "ron",
            winEval,
            discarderIdx >= 0 ? discarderIdx : undefined
          );
          if (done) return true;
          continue;
        }
      }
      pk.activeSeatIndex =
        ((discarderIdx >= 0 ? discarderIdx : pk.activeSeatIndex) + 1) % 4;
      pk.turnPhase = "WAIT_DRAW";
      pk.ronEligibleSeatIds = [];
      if (pk.deck.length === 0) return true;
      continue;
    }

    if (pk.deck.length === 0) {
      return true;
    }

    const activeSeat = pk.seats[pk.activeSeatIndex];
    if (!activeSeat || !activeSeat.isBot) {
      return false;
    }

    const drawn = pk.deck.pop();
    if (!drawn) return true;
    activeSeat.hand.push(drawn);
    pk.lastCallBanner = null;

    const tsumoEval = evaluatePokajanHand(
      activeSeat.hand,
      pk.bonusCharacter.id
    );
    if (tsumoEval.matched) {
      const done = applyPokajanWin(pk, pk.activeSeatIndex, "tsumo", tsumoEval);
      if (done) return true;
      continue;
    }

    const discard = chooseBotDiscard(activeSeat.hand);
    activeSeat.hand = activeSeat.hand.filter((c) => c.uid !== discard.uid);
    activeSeat.discards.push(discard);
    pk.lastDiscard = { seatId: activeSeat.seatId, card: discard };

    const eligible = pk.seats
      .filter((_, idx) => idx !== pk.activeSeatIndex)
      .filter((s) => hasPokajanYaku([...s.hand, discard]))
      .map((s) => s.seatId);

    if (eligible.length > 0) {
      pk.ronEligibleSeatIds = eligible;
      pk.turnPhase = "RON_WINDOW";
      const humanWaiting = eligible.some((id) => {
        const s = pk.seats.find((seat) => seat.seatId === id);
        return s && !s.isBot;
      });
      if (humanWaiting) return false;
      continue;
    }

    if (pk.deck.length === 0) return true;
    pk.activeSeatIndex = (pk.activeSeatIndex + 1) % 4;
    pk.turnPhase = "WAIT_DRAW";
    pk.ronEligibleSeatIds = [];
  }
  return false;
}

export function createInitialPokajanState(
  allChars: PreviewCharacter[],
  presetId: string,
  players: Array<{ id: string; nickname: string }>
): { ok: true; state: CompactPokajanRoomState } | { ok: false; error: string } {
  if (players.length === 0 || players.length > 4) {
    return {
      ok: false,
      error: "Mode Pokajan membutuhkan 1 sampai 4 pemain.",
    };
  }
  const built = buildPokajanDeck(allChars, presetId);
  if (built.deck.length < 28) {
    return {
      ok: false,
      error: "Katalog karakter belum cukup untuk mode Pokajan.",
    };
  }

  const seats: PokajanRoomState["seats"] = players.map((p) => ({
    seatId: p.id,
    nickname: p.nickname,
    isBot: false,
    coins: 1000,
    hand: built.deck.splice(0, 7),
    discards: [],
  }));
  let botNum = 1;
  while (seats.length < 4) {
    seats.push({
      seatId: `bot_${botNum}`,
      nickname: `Bot ${botNum}`,
      isBot: true,
      coins: 1000,
      hand: built.deck.splice(0, 7),
      discards: [],
    });
    botNum++;
  }

  const pokajanState: PokajanRoomState = {
    presetId,
    seriesList: built.seriesList,
    bonusCharacter: built.bonusCharacter,
    deck: built.deck,
    seats,
    activeSeatIndex: 0,
    turnPhase: "WAIT_DRAW",
    lastDiscard: null,
    ronEligibleSeatIds: [],
    lastCallBanner: null,
  };

  return { ok: true, state: compactPokajanState(pokajanState) };
}

export function stepPokajanAction(
  stored: StoredPokajanState,
  actorId: string,
  actionType: "pokajan_draw" | "pokajan_discard" | "pokajan_call" | "pokajan_pass",
  cardUid?: string
):
  | {
      ok: true;
      nextStored: CompactPokajanRoomState;
      hydrated: PokajanRoomState;
      finished: boolean;
      nextActiveTurnPlayerId: string | null;
    }
  | { ok: false; status: number; error: string } {
  const pk = hydratePokajanState(stored);
  if (!pk) {
    return { ok: false, status: 409, error: "State Pokajan tidak valid." };
  }
  const mySeatIdx = pk.seats.findIndex(
    (s) => !s.isBot && s.seatId === actorId
  );
  if (mySeatIdx < 0) {
    return {
      ok: false,
      status: 403,
      error: "Kamu tidak terdaftar di meja Pokajan.",
    };
  }

  let finished = false;
  if (actionType === "pokajan_draw") {
    if (pk.turnPhase !== "WAIT_DRAW" || pk.activeSeatIndex !== mySeatIdx) {
      return {
        ok: false,
        status: 409,
        error: "Bukan giliran kamu untuk menarik kartu.",
      };
    }
    const drawn = pk.deck.pop();
    if (!drawn) {
      finished = true;
    } else {
      pk.seats[mySeatIdx].hand.push(drawn);
      pk.turnPhase = "WAIT_DISCARD";
      pk.lastCallBanner = null;
    }
  } else if (actionType === "pokajan_discard") {
    if (pk.turnPhase !== "WAIT_DISCARD" || pk.activeSeatIndex !== mySeatIdx) {
      return { ok: false, status: 409, error: "Bukan fase membuang kartu." };
    }
    const seat = pk.seats[mySeatIdx];
    const card = seat.hand.find((c) => c.uid === (cardUid ?? ""));
    if (!card) {
      return {
        ok: false,
        status: 400,
        error: "Kartu tidak ditemukan di tanganmu.",
      };
    }
    seat.hand = seat.hand.filter((c) => c.uid !== card.uid);
    seat.discards.push(card);
    pk.lastDiscard = { seatId: seat.seatId, card };

    const eligible = pk.seats
      .filter((_, idx) => idx !== mySeatIdx)
      .filter((s) => hasPokajanYaku([...s.hand, card]))
      .map((s) => s.seatId);

    if (eligible.length > 0) {
      pk.ronEligibleSeatIds = eligible;
      pk.turnPhase = "RON_WINDOW";
    } else {
      pk.activeSeatIndex = (mySeatIdx + 1) % 4;
      pk.turnPhase = "WAIT_DRAW";
      pk.ronEligibleSeatIds = [];
    }
    finished = advancePokajanBots(pk);
  } else if (actionType === "pokajan_call") {
    if (pk.turnPhase === "WAIT_DISCARD" && pk.activeSeatIndex === mySeatIdx) {
      const winEval = evaluatePokajanHand(
        pk.seats[mySeatIdx].hand,
        pk.bonusCharacter.id
      );
      if (!winEval.matched) {
        return {
          ok: false,
          status: 400,
          error: "Kombinasi kartu belum memenuhi syarat POKAJAN!",
        };
      }
      finished = applyPokajanWin(pk, mySeatIdx, "tsumo", winEval);
      if (!finished) finished = advancePokajanBots(pk);
    } else if (
      pk.turnPhase === "RON_WINDOW" &&
      pk.ronEligibleSeatIds.includes(actorId) &&
      pk.lastDiscard
    ) {
      const winEval = evaluatePokajanHand(
        [...pk.seats[mySeatIdx].hand, pk.lastDiscard.card],
        pk.bonusCharacter.id
      );
      if (!winEval.matched) {
        return { ok: false, status: 400, error: "Kombinasi Ron belum valid." };
      }
      const discarderIdx = pk.seats.findIndex(
        (s) => s.seatId === pk.lastDiscard?.seatId
      );
      finished = applyPokajanWin(
        pk,
        mySeatIdx,
        "ron",
        winEval,
        discarderIdx >= 0 ? discarderIdx : undefined
      );
      if (!finished) finished = advancePokajanBots(pk);
    } else {
      return {
        ok: false,
        status: 409,
        error: "Tidak ada peluang POKAJAN! saat ini.",
      };
    }
  } else if (actionType === "pokajan_pass") {
    if (
      pk.turnPhase !== "RON_WINDOW" ||
      !pk.ronEligibleSeatIds.includes(actorId)
    ) {
      return {
        ok: false,
        status: 409,
        error: "Tidak ada jendela Ron aktif untuk dilewati.",
      };
    }
    pk.ronEligibleSeatIds = pk.ronEligibleSeatIds.filter(
      (id) => id !== actorId
    );
    if (pk.ronEligibleSeatIds.length === 0) {
      const discarderIdx = pk.seats.findIndex(
        (s) => s.seatId === pk.lastDiscard?.seatId
      );
      pk.activeSeatIndex =
        ((discarderIdx >= 0 ? discarderIdx : pk.activeSeatIndex) + 1) % 4;
      pk.turnPhase = "WAIT_DRAW";
    }
    finished = advancePokajanBots(pk);
  }

  const nextActiveTurnPlayerId = resolveNextHumanTurnId(pk, finished);

  return {
    ok: true,
    nextStored: compactPokajanState(pk),
    hydrated: pk,
    finished,
    nextActiveTurnPlayerId,
  };
}

/**
 * Auto-plays an AFK human seat when the room turn timer expires in Pokajan mode:
 * - In RON_WINDOW: auto-passes human Ron waits and advances bots.
 * - In WAIT_DRAW / WAIT_DISCARD: draws if needed, discards weakest card, and advances bots.
 */
export function advancePokajanOnTimeout(stored: StoredPokajanState): {
  nextStored: CompactPokajanRoomState;
  hydrated: PokajanRoomState;
  finished: boolean;
  nextActiveTurnPlayerId: string | null;
  timedOutNickname: string;
} | null {
  const pk = hydratePokajanState(stored);
  if (!pk) return null;

  let timedOutNickname = "Pemain AFK";
  let finished = false;

  if (pk.turnPhase === "RON_WINDOW") {
    const humanIds = pk.ronEligibleSeatIds.filter((id) => {
      const s = pk.seats.find((seat) => seat.seatId === id);
      return s && !s.isBot;
    });
    if (humanIds[0]) {
      timedOutNickname =
        pk.seats.find((s) => s.seatId === humanIds[0])?.nickname ??
        timedOutNickname;
    }
    pk.ronEligibleSeatIds = pk.ronEligibleSeatIds.filter(
      (id) => !humanIds.includes(id)
    );
    if (pk.ronEligibleSeatIds.length === 0) {
      const discarderIdx = pk.seats.findIndex(
        (s) => s.seatId === pk.lastDiscard?.seatId
      );
      pk.activeSeatIndex =
        ((discarderIdx >= 0 ? discarderIdx : pk.activeSeatIndex) + 1) % 4;
      pk.turnPhase = "WAIT_DRAW";
    }
    finished = advancePokajanBots(pk);
  } else {
    const seat = pk.seats[pk.activeSeatIndex];
    if (!seat) return null;
    timedOutNickname = seat.nickname;
    if (pk.turnPhase === "WAIT_DRAW") {
      const drawn = pk.deck.pop();
      if (!drawn) {
        finished = true;
      } else {
        seat.hand.push(drawn);
        pk.turnPhase = "WAIT_DISCARD";
      }
    }
    if (!finished && pk.turnPhase === "WAIT_DISCARD" && seat.hand.length > 0) {
      const discard = chooseBotDiscard(seat.hand);
      seat.hand = seat.hand.filter((c) => c.uid !== discard.uid);
      seat.discards.push(discard);
      pk.lastDiscard = { seatId: seat.seatId, card: discard };

      const eligible = pk.seats
        .filter((_, idx) => idx !== pk.activeSeatIndex)
        .filter((s) => hasPokajanYaku([...s.hand, discard]))
        .map((s) => s.seatId);

      if (eligible.length > 0) {
        pk.ronEligibleSeatIds = eligible;
        pk.turnPhase = "RON_WINDOW";
      } else {
        pk.activeSeatIndex = (pk.activeSeatIndex + 1) % 4;
        pk.turnPhase = "WAIT_DRAW";
        pk.ronEligibleSeatIds = [];
      }
      finished = advancePokajanBots(pk);
    }
  }

  const nextActiveTurnPlayerId = resolveNextHumanTurnId(pk, finished);

  return {
    nextStored: compactPokajanState(pk),
    hydrated: pk,
    finished,
    nextActiveTurnPlayerId,
    timedOutNickname,
  };
}

/**
 * Converts a departed/kicked human seat into a bot and advances bot turns if needed.
 */
export function convertPokajanPlayerToBot(
  stored: StoredPokajanState,
  playerId: string
): {
  nextStored: CompactPokajanRoomState;
  hydrated: PokajanRoomState;
  finished: boolean;
  nextActiveTurnPlayerId: string | null;
} | null {
  const pk = hydratePokajanState(stored);
  if (!pk) return null;
  const seatIdx = pk.seats.findIndex((s) => !s.isBot && s.seatId === playerId);
  if (seatIdx < 0) return null;

  pk.seats[seatIdx].isBot = true;
  if (!pk.seats[seatIdx].nickname.endsWith(" (Bot)")) {
    pk.seats[seatIdx].nickname = `${pk.seats[seatIdx].nickname} (Bot)`.slice(0, 24);
  }

  let finished = false;
  if (pk.turnPhase === "WAIT_DISCARD" && pk.activeSeatIndex === seatIdx) {
    const seat = pk.seats[seatIdx];
    if (seat.hand.length > 0) {
      const discard = chooseBotDiscard(seat.hand);
      seat.hand = seat.hand.filter((c) => c.uid !== discard.uid);
      seat.discards.push(discard);
      pk.lastDiscard = { seatId: seat.seatId, card: discard };
      const eligible = pk.seats
        .filter((_, idx) => idx !== seatIdx)
        .filter((s) => hasPokajanYaku([...s.hand, discard]))
        .map((s) => s.seatId);
      if (eligible.length > 0) {
        pk.ronEligibleSeatIds = eligible;
        pk.turnPhase = "RON_WINDOW";
      } else {
        pk.activeSeatIndex = (seatIdx + 1) % 4;
        pk.turnPhase = "WAIT_DRAW";
        pk.ronEligibleSeatIds = [];
      }
    }
  }

  if (!pk.seats.some((s) => !s.isBot)) {
    finished = true;
  } else {
    finished = advancePokajanBots(pk);
  }

  return {
    nextStored: compactPokajanState(pk),
    hydrated: pk,
    finished,
    nextActiveTurnPlayerId: resolveNextHumanTurnId(pk, finished),
  };
}

export function buildSanitizedPokajanDTO(
  stored: StoredPokajanState | null | undefined,
  myPlayerId: string | undefined,
  isFinished = false
): PokajanClientDTO | null {
  const pk =
    !stored || typeof stored !== "object"
      ? null
      : "v" in stored && stored.v === 2
        ? hydratePokajanState(stored)
        : (stored as PokajanRoomState);
  if (!pk) return null;

  const myPokajanSeat = myPlayerId
    ? pk.seats.find((s) => !s.isBot && s.seatId === myPlayerId) ?? null
    : null;
  const canRon = Boolean(
    !isFinished &&
      myPlayerId &&
      pk.turnPhase === "RON_WINDOW" &&
      pk.ronEligibleSeatIds.includes(myPlayerId) &&
      pk.lastDiscard
  );
  const myEval = myPokajanSeat
    ? evaluatePokajanHand(myPokajanSeat.hand, pk.bonusCharacter.id)
    : null;
  const shouldComputeTenpai = Boolean(
    !isFinished &&
      myPokajanSeat &&
      myPokajanSeat.hand.length > 0 &&
      myPokajanSeat.hand.length <= 7
  );
  const myTenpai: PokajanTenpaiInfo | null = shouldComputeTenpai
    ? findPokajanTenpaiWaits(
        myPokajanSeat!.hand,
        [
          ...pk.deck,
          ...pk.seats.flatMap((s) => [...s.hand, ...s.discards]),
        ],
        pk.bonusCharacter.id,
        myEval ?? undefined
      )
    : null;

  return {
    presetId: pk.presetId,
    seriesList: pk.seriesList,
    bonusCharacter: pk.bonusCharacter,
    deckCount: pk.deck.length,
    activeSeatIndex: pk.activeSeatIndex,
    turnPhase: pk.turnPhase,
    lastDiscard: pk.lastDiscard,
    ronEligibleSeatIds: pk.ronEligibleSeatIds,
    lastCallBanner: pk.lastCallBanner,
    seats: pk.seats.map((s) => ({
      seatId: s.seatId,
      nickname: s.nickname,
      isBot: s.isBot,
      coins: s.coins,
      handCount: s.hand.length,
      discardCount: s.discards.length,
      discards: s.discards.slice(-8),
    })),
    myHand: myPokajanSeat ? myPokajanSeat.hand : [],
    myEval,
    myTenpai,
    canRon,
    myRonEval:
      canRon && myPokajanSeat && pk.lastDiscard
        ? evaluatePokajanHand(
            [...myPokajanSeat.hand, pk.lastDiscard.card],
            pk.bonusCharacter.id
          )
        : null,
  };
}
