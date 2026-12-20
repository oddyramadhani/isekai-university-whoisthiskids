import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  ensureExtraTables,
  getCachedDbCharacters,
  getSql,
  mapDbCharacter,
  recordCharacterOutcome,
  type DbCharacterRow,
} from "@/lib/db";
import { checkPreviewFuzzyGuess, type PreviewCharacter } from "@/data/preview-data";
import {
  evaluateDraftBattle,
  type DraftStanding,
  type RoomGameMode,
} from "@/lib/draft-battle";
import {
  buildPokajanDeck,
  chooseBotDiscard,
  compactPokajanState,
  evaluatePokajanHand,
  hydratePokajanState,
  type PokajanRoomState,
  type PokajanYakuResult,
  type StoredPokajanState,
} from "@/lib/pokajan-engine";
import { applyCharacterSolveToProfileConfig } from "@/lib/progression";
import { syncTournamentRoomFinished } from "@/lib/tournament-engine";
import {
  buildCircularAssignments,
  DEFAULT_TURN_TIMER,
  evaluateRankedReward,
  extractRecentMatches,
  findTabooViolation,
  hashSessionToken,
  MIN_CUSTOM_PACK_SIZE,
  normalizeAllowedCategories,
  normalizeAllowedCharacterIds,
  pickTabooWords,
  prependRecentMatch,
  ROOM_RANKED_WINDOW_MS,
  VALID_TURN_TIMERS,
  type RecentMatchEntry,
  type RoomCategoryPackId,
} from "@/lib/room-helpers";

interface RoomSettings {
  rhythm?: "turn-based" | "free-flow";
  maxLives?: number;
  turnTimer?: number;
  partyFinish?: "first-winner" | "full-ranking";
  allowedCategories?: RoomCategoryPackId[];
  allowedCharacterIds?: string[];
  tabooMode?: boolean;
  tabooWords?: string[];
  gameMode?: RoomGameMode;
  pokajanPresetId?: string;
  pokajan?: StoredPokajanState;
  responderPlayerId?: string | null;
  draftPools?: Record<string, string[]>;
  draftPicks?: Record<string, string[]>;
  draftStandings?: DraftStanding[];
  tournamentId?: string | null;
  tournamentMatchId?: string | null;
  tournamentThemeLabel?: string | null;
  tournamentAllowedUserIds?: string[];
  assignmentMap?: Record<string, string>;
  playingStartedAt?: string | null;
  playerIpHashes?: Record<string, string>;
  playerLastSeen?: Record<string, number>;
  rankedAwardTimes?: number[];
  callouts?: Record<string, { text: string; at: number }>;
  playerHints?: Record<string, string>;
}

interface DbPlayerRow {
  id: string;
  user_id: string | null;
  nickname: string;
  session_token_hash: string;
  lives_remaining: number;
  is_ready: boolean;
  has_assigned: boolean;
  finished_rank: number | null;
}

const VALID_VOTES = new Set(["Ya", "Tidak", "Mendekati", "Tidak Tahu"]);
const VALID_CALLOUTS = new Set(["Sus", "Hampir!", "Waduh", "GG"]);

function applyPokajanWin(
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

  const anyZero = pk.seats.some((s) => s.coins <= 0);
  if (anyZero || pk.deck.length < 28) {
    return true;
  }

  // Re-deal fresh 7-card hands for the next round
  for (const seat of pk.seats) {
    seat.hand = pk.deck.splice(0, 7);
    seat.discards = [];
  }
  pk.activeSeatIndex = (winnerSeatIdx + 1) % 4;
  pk.turnPhase = "WAIT_DRAW";
  pk.lastDiscard = null;
  pk.ronEligibleSeatIds = [];
  return false;
}

function advancePokajanBots(pk: PokajanRoomState): boolean {
  for (let guard = 0; guard < 24; guard++) {
    if (pk.deck.length === 0 || pk.seats.some((s) => s.coins <= 0)) {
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
      continue;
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
      .filter((s, idx) => idx !== pk.activeSeatIndex)
      .filter(
        (s) =>
          evaluatePokajanHand([...s.hand, discard], pk.bonusCharacter.id)
            .matched
      )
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

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  const sql = getSql();
  if (!sql) {
    return NextResponse.json(
      { error: "DATABASE_URL belum dikonfigurasi." },
      { status: 503 }
    );
  }

  const { code: rawCode } = await context.params;
  const code = decodeURIComponent(rawCode).toUpperCase().trim();
  const playerToken = request.headers.get("x-player-token")?.trim() ?? "";

  if (!playerToken) {
    return NextResponse.json(
      { error: "Token sesi pemain tidak ditemukan." },
      { status: 401 }
    );
  }

  try {
    const [rawRooms, rawPlayers, body] = await Promise.all([
      sql`
        SELECT code, status, host_player_id, settings, active_turn_player_id
        FROM rooms
        WHERE code = ${code}
        LIMIT 1
      `,
      sql`
        SELECT id, user_id, nickname, session_token_hash, lives_remaining,
               is_ready, has_assigned, finished_rank
        FROM room_players
        WHERE room_code = ${code} AND kicked_at IS NULL
        ORDER BY joined_at ASC
      `,
      request.json() as Promise<{ type: string; [key: string]: unknown }>,
    ]);

    const rooms = rawRooms as Array<{
      code: string;
      status: "LOBBY" | "ASSIGNING" | "PLAYING" | "FINISHED";
      host_player_id: string;
      settings: RoomSettings | null;
      active_turn_player_id: string | null;
    }>;
    const players = rawPlayers as DbPlayerRow[];

    const room = rooms[0];
    if (!room) {
      return NextResponse.json(
        { error: "Room tidak ditemukan." },
        { status: 404 }
      );
    }

    const tokenHash = hashSessionToken(playerToken);
    const me = players.find((p) => p.session_token_hash === tokenHash);
    if (!me) {
      return NextResponse.json(
        { error: "Kamu tidak terdaftar atau telah dikeluarkan dari room ini." },
        { status: 403 }
      );
    }

    const isHost = me.id === room.host_player_id;
    const settings: RoomSettings = room.settings ?? {};
    const rhythmMode = settings.rhythm ?? "turn-based";

    const getNextPlayableId = (
      currentId: string | null,
      maxLivesVal: number,
      excludeId?: string
    ): string | null => {
      const playable = players.filter((p) => {
        if (excludeId && p.id === excludeId) return false;
        if (settings.gameMode === "reverse" && p.id === settings.responderPlayerId) {
          return false;
        }
        if (p.finished_rank !== null) return false;
        if (p.lives_remaining < 0) return false;
        if (maxLivesVal > 0 && p.lives_remaining <= 0) return false;
        return true;
      });
      if (playable.length === 0) return null;
      const idx = playable.findIndex((p) => p.id === currentId);
      if (idx === -1) return playable[0].id;
      return playable[(idx + 1) % playable.length].id;
    };

    const bumpVersion = async () => {
      await sql`
        UPDATE rooms
        SET state_version = state_version + 1, updated_at = NOW()
        WHERE code = ${code}
      `;
    };

    const recordUserMatchHistory = async (
      userId: string | null,
      entry: Omit<RecentMatchEntry, "id" | "playedAt">
    ) => {
      if (!userId) return;
      try {
        const rows = (await sql`
          SELECT profile_config FROM users WHERE id = ${userId} LIMIT 1
        `) as Array<{ profile_config: Record<string, unknown> | null }>;
        const existing = extractRecentMatches(rows[0]?.profile_config);
        const nextList = prependRecentMatch(existing, {
          ...entry,
          id: `m_${crypto.randomUUID().slice(0, 12)}`,
          playedAt: new Date().toISOString(),
        });
        const patch = JSON.stringify({ _recentMatches: nextList });
        await sql`
          UPDATE users
          SET profile_config = COALESCE(profile_config, '{}'::jsonb) || ${patch}::jsonb,
              updated_at = NOW()
          WHERE id = ${userId}
        `;
      } catch {
        // Non-fatal: never block match completion if history write hiccups
      }
    };

    const isValidTurnTimer = (val: unknown): val is number =>
      (VALID_TURN_TIMERS as readonly number[]).includes(Number(val));

    switch (body.type) {
      case "update_settings": {
        if (!isHost || room.status !== "LOBBY") {
          return NextResponse.json(
            { error: "Hanya Host di Lobby yang bisa mengubah pengaturan." },
            { status: 403 }
          );
        }
        const rhythm =
          body.rhythm === "free-flow" ? "free-flow" : "turn-based";
        const maxLives = [0, 1, 3, 5].includes(Number(body.maxLives))
          ? Number(body.maxLives)
          : 3;
        const turnTimer = isValidTurnTimer(body.turnTimer)
          ? Number(body.turnTimer)
          : DEFAULT_TURN_TIMER;
        const partyFinish =
          body.partyFinish === "first-winner" ? "first-winner" : "full-ranking";
        const allowedCategories = normalizeAllowedCategories(
          body.allowedCategories
        );
        const allowedCharacterIds = normalizeAllowedCharacterIds(
          body.allowedCharacterIds
        );
        if (
          allowedCharacterIds.length > 0 &&
          allowedCharacterIds.length < MIN_CUSTOM_PACK_SIZE
        ) {
          return NextResponse.json(
            {
              error: `Custom Pack butuh minimal ${MIN_CUSTOM_PACK_SIZE} karakter.`,
            },
            { status: 400 }
          );
        }
        const tabooMode = Boolean(body.tabooMode);
        const gameMode: RoomGameMode = settings.tournamentId
          ? "classic"
          : body.gameMode === "reverse" ||
              body.gameMode === "draft" ||
              body.gameMode === "pokajan"
            ? body.gameMode
            : "classic";
        const pokajanPresetId =
          typeof body.pokajanPresetId === "string"
            ? body.pokajanPresetId
            : typeof settings.pokajanPresetId === "string"
              ? settings.pokajanPresetId
              : "gacha";

        const nextSettings: RoomSettings = {
          ...settings,
          rhythm,
          maxLives,
          turnTimer,
          partyFinish,
          gameMode,
          pokajanPresetId,
          allowedCategories: settings.tournamentId
            ? normalizeAllowedCategories(settings.allowedCategories)
            : allowedCategories,
          allowedCharacterIds: settings.tournamentId
            ? normalizeAllowedCharacterIds(settings.allowedCharacterIds)
            : allowedCharacterIds,
          tabooMode,
        };

        await Promise.all([
          sql`
            UPDATE rooms
            SET settings = ${JSON.stringify(nextSettings)}::jsonb,
                state_version = state_version + 1,
                updated_at = NOW()
            WHERE code = ${code}
          `,
          sql`
            UPDATE room_players
            SET lives_remaining = ${maxLives}
            WHERE room_code = ${code} AND kicked_at IS NULL
          `,
        ]);
        return NextResponse.json({ ok: true });
      }

      case "toggle_ready": {
        if (room.status !== "LOBBY") {
          return NextResponse.json({ ok: true });
        }
        await Promise.all([
          sql`
            UPDATE room_players SET is_ready = ${!me.is_ready} WHERE id = ${me.id}
          `,
          bumpVersion(),
        ]);
        return NextResponse.json({ ok: true });
      }

      case "start_assign": {
        if (!isHost || room.status !== "LOBBY") {
          return NextResponse.json(
            { error: "Hanya Host yang bisa memulai fase pilih kartu." },
            { status: 403 }
          );
        }

        const assignmentMap = buildCircularAssignments(
          players.map((p) => p.id)
        );
        const incoming =
          body.settings && typeof body.settings === "object"
            ? (body.settings as Record<string, unknown>)
            : null;
        const earlyMode: RoomGameMode = settings.tournamentId
          ? "classic"
          : incoming?.gameMode === "reverse" ||
              incoming?.gameMode === "draft" ||
              incoming?.gameMode === "pokajan"
            ? incoming.gameMode
            : settings.gameMode === "reverse" ||
                settings.gameMode === "draft" ||
                settings.gameMode === "pokajan"
              ? settings.gameMode
              : "classic";
        if (earlyMode !== "pokajan" && players.length < 2) {
          return NextResponse.json(
            { error: "Minimal butuh 2 pemain di room untuk memulai." },
            { status: 400 }
          );
        }
        if (earlyMode === "pokajan" && players.length > 4) {
          return NextResponse.json(
            { error: "Mode Pokajan maksimal 4 pemain." },
            { status: 400 }
          );
        }
        const rhythm =
          incoming?.rhythm === "free-flow"
            ? "free-flow"
            : incoming?.rhythm === "turn-based"
              ? "turn-based"
              : settings.rhythm ?? "turn-based";
        const maxLives =
          incoming && [0, 1, 3, 5].includes(Number(incoming.maxLives))
            ? Number(incoming.maxLives)
            : Number(settings.maxLives ?? 3);
        const turnTimer =
          incoming && isValidTurnTimer(incoming.turnTimer)
            ? Number(incoming.turnTimer)
            : Number(settings.turnTimer ?? DEFAULT_TURN_TIMER);
        const partyFinish =
          incoming?.partyFinish === "first-winner"
            ? "first-winner"
            : incoming?.partyFinish === "full-ranking"
              ? "full-ranking"
              : settings.partyFinish ?? "full-ranking";
        const allowedCategories = incoming && "allowedCategories" in incoming
          ? normalizeAllowedCategories(incoming.allowedCategories)
          : normalizeAllowedCategories(settings.allowedCategories);
        const allowedCharacterIds =
          incoming && "allowedCharacterIds" in incoming
            ? normalizeAllowedCharacterIds(incoming.allowedCharacterIds)
            : normalizeAllowedCharacterIds(settings.allowedCharacterIds);
        if (
          allowedCharacterIds.length > 0 &&
          allowedCharacterIds.length < MIN_CUSTOM_PACK_SIZE
        ) {
          return NextResponse.json(
            {
              error: `Custom Pack butuh minimal ${MIN_CUSTOM_PACK_SIZE} karakter.`,
            },
            { status: 400 }
          );
        }
        const tabooMode =
          incoming && "tabooMode" in incoming
            ? Boolean(incoming.tabooMode)
            : Boolean(settings.tabooMode);
        const gameMode: RoomGameMode = earlyMode;
        const pokajanPresetId =
          typeof incoming?.pokajanPresetId === "string"
            ? incoming.pokajanPresetId
            : typeof settings.pokajanPresetId === "string"
              ? settings.pokajanPresetId
              : "gacha";
        const effectiveCategories = settings.tournamentId
          ? normalizeAllowedCategories(settings.allowedCategories)
          : allowedCategories;
        const effectiveCustomPack = settings.tournamentId
          ? normalizeAllowedCharacterIds(settings.allowedCharacterIds)
          : allowedCharacterIds;

        let responderPlayerId: string | null = null;
        let finalAssignmentMap = assignmentMap;
        const draftPools: Record<string, string[]> = {};

        if (gameMode === "reverse") {
          const randIdx = crypto.randomInt(0, players.length);
          responderPlayerId = players[randIdx].id;
          const firstGuesser = players.find((p) => p.id !== responderPlayerId);
          finalAssignmentMap = firstGuesser
            ? { [responderPlayerId]: firstGuesser.id }
            : {};
        } else if (gameMode === "pokajan") {
          const allChars = await getCachedDbCharacters();
          const built = buildPokajanDeck(allChars, pokajanPresetId);
          if (built.deck.length < 28) {
            return NextResponse.json(
              { error: "Katalog karakter belum cukup untuk mode Pokajan." },
              { status: 400 }
            );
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
            presetId: pokajanPresetId,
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

          const pokajanSettings: RoomSettings = {
            ...settings,
            rhythm,
            maxLives,
            turnTimer,
            partyFinish,
            gameMode: "pokajan",
            pokajanPresetId,
            pokajan: compactPokajanState(pokajanState),
            allowedCategories: effectiveCategories,
            allowedCharacterIds: effectiveCustomPack,
            tabooMode: false,
            tabooWords: [],
            callouts: {},
            playerHints: {},
            assignmentMap: {},
          };

          await Promise.all([
            sql`DELETE FROM room_assignments WHERE room_code = ${code}`,
            sql`DELETE FROM room_messages WHERE room_code = ${code}`,
            sql`
              UPDATE room_players
              SET has_assigned = TRUE, finished_rank = NULL, lives_remaining = ${maxLives}
              WHERE room_code = ${code} AND kicked_at IS NULL
            `,
            sql`
              UPDATE rooms
              SET status = 'PLAYING',
                  settings = ${JSON.stringify(pokajanSettings)}::jsonb,
                  active_turn_player_id = ${players[0].id},
                  state_version = state_version + 1,
                  updated_at = NOW()
              WHERE code = ${code}
            `,
          ]);
          return NextResponse.json({ ok: true });
        } else if (gameMode === "draft") {
          const dbCats = effectiveCategories.includes("anime-japan")
            ? [...effectiveCategories, "meme-anime"]
            : effectiveCategories;
          const needed = Math.max(27, players.length * 9);
          const poolRows = (
            effectiveCustomPack.length >= MIN_CUSTOM_PACK_SIZE
              ? await sql`
                  SELECT id FROM characters
                  WHERE id = ANY(${effectiveCustomPack})
                  ORDER BY RANDOM()
                  LIMIT ${needed}
                `
              : dbCats.length > 0
                ? await sql`
                    SELECT id FROM characters
                    WHERE category = ANY(${dbCats})
                    ORDER BY RANDOM()
                    LIMIT ${needed}
                  `
                : await sql`
                    SELECT id FROM characters ORDER BY RANDOM() LIMIT ${needed}
                  `
          ) as Array<{ id: string }>;
          const allIds = poolRows.map((r) => r.id);
          if (allIds.length < 3) {
            return NextResponse.json(
              { error: "Katalog karakter belum cukup untuk Draft Battle." },
              { status: 400 }
            );
          }
          players.forEach((pl, idx) => {
            const slice: string[] = [];
            for (let k = 0; k < Math.min(9, allIds.length); k++) {
              const candidate = allIds[(idx * 9 + k) % allIds.length];
              if (!slice.includes(candidate)) slice.push(candidate);
            }
            draftPools[pl.id] = slice;
          });
          finalAssignmentMap = {};
        }

        const nextSettings: RoomSettings = {
          ...settings,
          rhythm,
          maxLives,
          turnTimer,
          partyFinish,
          gameMode,
          responderPlayerId,
          draftPools,
          draftPicks: {},
          draftStandings: [],
          allowedCategories: effectiveCategories,
          allowedCharacterIds: effectiveCustomPack,
          tabooMode,
          tabooWords: [],
          callouts: {},
          playerHints: {},
          assignmentMap: finalAssignmentMap,
        };

        await Promise.all([
          sql`DELETE FROM room_assignments WHERE room_code = ${code}`,
          sql`DELETE FROM room_messages WHERE room_code = ${code}`,
          gameMode === "reverse" && responderPlayerId
            ? sql`
                UPDATE room_players
                SET has_assigned = (id != ${responderPlayerId}),
                    finished_rank = NULL,
                    lives_remaining = ${maxLives}
                WHERE room_code = ${code} AND kicked_at IS NULL
              `
            : sql`
                UPDATE room_players
                SET has_assigned = FALSE, finished_rank = NULL, lives_remaining = ${maxLives}
                WHERE room_code = ${code} AND kicked_at IS NULL
              `,
          sql`
            UPDATE rooms
            SET status = 'ASSIGNING',
                settings = ${JSON.stringify(nextSettings)}::jsonb,
                active_turn_player_id = NULL,
                state_version = state_version + 1,
                updated_at = NOW()
            WHERE code = ${code}
          `,
        ]);
        return NextResponse.json({ ok: true });
      }

      case "assign_character": {
        if (room.status !== "ASSIGNING") {
          return NextResponse.json(
            { error: "Fase pilih kartu sudah selesai." },
            { status: 409 }
          );
        }
        const characterId =
          typeof body.characterId === "string" ? body.characterId.trim() : "";
        const targetId = settings.assignmentMap?.[me.id];
        if (!characterId || !targetId) {
          return NextResponse.json(
            { error: "Target atau karakter tidak valid." },
            { status: 400 }
          );
        }

        const validChar = (await sql`
          SELECT id, category FROM characters WHERE id = ${characterId} LIMIT 1
        `) as Array<{ id: string; category: string }>;
        if (validChar.length === 0) {
          return NextResponse.json(
            { error: "Karakter tidak ditemukan di database." },
            { status: 404 }
          );
        }
        const customPackIds = normalizeAllowedCharacterIds(
          settings.allowedCharacterIds
        );
        if (
          customPackIds.length >= MIN_CUSTOM_PACK_SIZE &&
          !customPackIds.includes(characterId)
        ) {
          return NextResponse.json(
            { error: "Karakter ini tidak termasuk dalam Custom Pack room." },
            { status: 400 }
          );
        }

        const allowedPacks = normalizeAllowedCategories(
          settings.allowedCategories
        );
        const charCat =
          validChar[0].category === "meme-anime"
            ? "anime-japan"
            : validChar[0].category;
        if (
          customPackIds.length < MIN_CUSTOM_PACK_SIZE &&
          allowedPacks.length > 0 &&
          !allowedPacks.includes(charCat as RoomCategoryPackId)
        ) {
          return NextResponse.json(
            { error: "Karakter ini di luar paket kategori yang dipilih Host." },
            { status: 400 }
          );
        }

        if (settings.gameMode === "reverse") {
          if (me.id !== settings.responderPlayerId) {
            return NextResponse.json(
              { error: "Hanya Pemegang Kartu Rahasia yang memilih karakter di Reverse Mode." },
              { status: 403 }
            );
          }
          for (const guesser of players.filter((p) => p.id !== me.id)) {
            const assignId = `asg_${crypto.randomUUID()}`;
            await sql`
              INSERT INTO room_assignments (id, room_code, assigner_player_id, target_player_id, character_id)
              VALUES (${assignId}, ${code}, ${me.id}, ${guesser.id}, ${characterId})
              ON CONFLICT (room_code, target_player_id)
              DO UPDATE SET character_id = EXCLUDED.character_id, assigner_player_id = EXCLUDED.assigner_player_id
            `;
          }
          await sql`
            UPDATE room_players SET has_assigned = TRUE WHERE room_code = ${code} AND kicked_at IS NULL
          `;
          const firstGuesser = players.find((p) => p.id !== me.id) ?? players[0];
          const nextSettings: RoomSettings = {
            ...settings,
            playingStartedAt: new Date().toISOString(),
            tabooWords: settings.tabooMode ? pickTabooWords(3) : [],
          };
          await sql`
            UPDATE rooms
            SET status = 'PLAYING',
                settings = ${JSON.stringify(nextSettings)}::jsonb,
                active_turn_player_id = ${firstGuesser.id},
                turn_started_at = NOW(),
                state_version = state_version + 1,
                updated_at = NOW()
            WHERE code = ${code}
          `;
          return NextResponse.json({ ok: true });
        }

        const assignId = `asg_${crypto.randomUUID()}`;
        await sql`
          INSERT INTO room_assignments (id, room_code, assigner_player_id, target_player_id, character_id)
          VALUES (${assignId}, ${code}, ${me.id}, ${targetId}, ${characterId})
          ON CONFLICT (room_code, target_player_id)
          DO UPDATE SET character_id = EXCLUDED.character_id, assigner_player_id = EXCLUDED.assigner_player_id
        `;
        await sql`
          UPDATE room_players SET has_assigned = TRUE WHERE id = ${me.id}
        `;

        const pendingRows = (await sql`
          SELECT COUNT(*)::int AS pending
          FROM room_players
          WHERE room_code = ${code} AND kicked_at IS NULL AND has_assigned = FALSE
        `) as Array<{ pending: number }>;

        if ((pendingRows[0]?.pending ?? 1) === 0) {
          const nextSettings: RoomSettings = {
            ...settings,
            playingStartedAt: new Date().toISOString(),
            tabooWords: settings.tabooMode ? pickTabooWords(3) : [],
          };
          await sql`
            UPDATE rooms
            SET status = 'PLAYING',
                settings = ${JSON.stringify(nextSettings)}::jsonb,
                active_turn_player_id = ${players[0].id},
                turn_started_at = NOW(),
                state_version = state_version + 1,
                updated_at = NOW()
            WHERE code = ${code}
          `;
        } else {
          await bumpVersion();
        }
        return NextResponse.json({ ok: true });
      }

      case "submit_draft": {
        if (room.status !== "ASSIGNING" || settings.gameMode !== "draft") {
          return NextResponse.json(
            { error: "Fase Draft Battle tidak aktif." },
            { status: 409 }
          );
        }
        const rawPicks = Array.isArray(body.characterIds)
          ? body.characterIds.filter((id): id is string => typeof id === "string")
          : [];
        const uniquePicks = Array.from(new Set(rawPicks)).slice(0, 3);
        const myPool = settings.draftPools?.[me.id] ?? [];
        if (
          uniquePicks.length !== 3 ||
          !uniquePicks.every((id) => myPool.includes(id))
        ) {
          return NextResponse.json(
            { error: "Pilih tepat 3 karakter dari pool Draft kamu." },
            { status: 400 }
          );
        }

        const nextDraftPicks = {
          ...(settings.draftPicks ?? {}),
          [me.id]: uniquePicks,
        };
        await sql`
          UPDATE room_players SET has_assigned = TRUE WHERE id = ${me.id}
        `;

        const allDone = players.every(
          (p) => p.id === me.id || p.has_assigned || nextDraftPicks[p.id]?.length === 3
        );

        if (!allDone) {
          const midSettings: RoomSettings = {
            ...settings,
            draftPicks: nextDraftPicks,
          };
          await sql`
            UPDATE rooms
            SET settings = ${JSON.stringify(midSettings)}::jsonb,
                state_version = state_version + 1,
                updated_at = NOW()
            WHERE code = ${code}
          `;
          return NextResponse.json({ ok: true });
        }

        const allPickedIds = Array.from(
          new Set(Object.values(nextDraftPicks).flat())
        );
        const charRows = (await sql`
          SELECT id, name, aliases, origin, media_type, category, category_label,
                 kanji_mark, traits, fact_sheet, crest_tone, rating, image_url
          FROM characters
          WHERE id = ANY(${allPickedIds})
        `) as DbCharacterRow[];
        const charById = new Map(
          charRows.map((r) => [r.id, mapDbCharacter(r)])
        );

        const entries = players.map((pl) => ({
          playerId: pl.id,
          nickname: pl.nickname,
          cards: (nextDraftPicks[pl.id] ?? [])
            .map((id) => charById.get(id))
            .filter((c): c is PreviewCharacter => Boolean(c)),
        }));
        const standings = evaluateDraftBattle(entries);

        for (const st of standings) {
          await sql`
            UPDATE room_players SET finished_rank = ${st.rank} WHERE id = ${st.playerId}
          `;
          const lead = st.cards[0];
          if (lead) {
            const asgId = `asg_${crypto.randomUUID()}`;
            await sql`
              INSERT INTO room_assignments (id, room_code, assigner_player_id, target_player_id, character_id)
              VALUES (${asgId}, ${code}, ${st.playerId}, ${st.playerId}, ${lead.id})
              ON CONFLICT (room_code, target_player_id) DO NOTHING
            `;
            const plRow = players.find((x) => x.id === st.playerId);
            await recordUserMatchHistory(plRow?.user_id ?? null, {
              roomCode: code,
              characterName: `${lead.name} · Draft`,
              characterOrigin: `${st.totalScore} Skor Taktis`,
              characterImageUrl: lead.imageUrl,
              rank: st.rank,
              points: 0,
              outcome: st.rank === 1 ? "won" : "eliminated",
            });
          }
        }

        const finishedSettings: RoomSettings = {
          ...settings,
          draftPicks: nextDraftPicks,
          draftStandings: standings,
        };
        await sql`
          UPDATE rooms
          SET status = 'FINISHED',
              settings = ${JSON.stringify(finishedSettings)}::jsonb,
              state_version = state_version + 1,
              updated_at = NOW()
          WHERE code = ${code}
        `;
        await syncTournamentRoomFinished(
          sql,
          settings.tournamentId,
          settings.tournamentMatchId,
          code
        );
        return NextResponse.json({ ok: true, standings });
      }

      case "auto_assign_afk": {
        if (!isHost || room.status !== "ASSIGNING") {
          return NextResponse.json(
            { error: "Hanya Host di fase pilih kartu yang bisa Auto-Assign." },
            { status: 403 }
          );
        }
        const unassigned = players.filter((p) => !p.has_assigned);
        const customPackIds = normalizeAllowedCharacterIds(
          settings.allowedCharacterIds
        );
        const allowedPacks = normalizeAllowedCategories(
          settings.allowedCategories
        );
        const dbCategories = allowedPacks.includes("anime-japan")
          ? [...allowedPacks, "meme-anime"]
          : allowedPacks;
        const charRows = (
          customPackIds.length >= MIN_CUSTOM_PACK_SIZE
            ? await sql`
                SELECT id FROM characters
                WHERE id = ANY(${customPackIds})
                ORDER BY RANDOM()
                LIMIT 20
              `
            : dbCategories.length > 0
              ? await sql`
                  SELECT id FROM characters
                  WHERE category = ANY(${dbCategories})
                  ORDER BY RANDOM()
                  LIMIT 20
                `
              : await sql`
                  SELECT id FROM characters ORDER BY RANDOM() LIMIT 20
                `
        ) as Array<{ id: string }>;

        if (charRows.length === 0) {
          return NextResponse.json(
            { error: "Katalog karakter kosong." },
            { status: 500 }
          );
        }

        if (settings.gameMode === "draft") {
          const nextDraftPicks: Record<string, string[]> = {
            ...(settings.draftPicks ?? {}),
          };
          for (const pl of players) {
            if (!nextDraftPicks[pl.id] || nextDraftPicks[pl.id].length < 3) {
              nextDraftPicks[pl.id] = (
                settings.draftPools?.[pl.id] ?? charRows.map((r) => r.id)
              ).slice(0, 3);
            }
          }
          const allPickedIds = Array.from(
            new Set(Object.values(nextDraftPicks).flat())
          );
          const fullRows = (await sql`
            SELECT id, name, aliases, origin, media_type, category, category_label,
                   kanji_mark, traits, fact_sheet, crest_tone, rating, image_url
            FROM characters
            WHERE id = ANY(${allPickedIds})
          `) as DbCharacterRow[];
          const charById = new Map(
            fullRows.map((r) => [r.id, mapDbCharacter(r)])
          );
          const standings = evaluateDraftBattle(
            players.map((pl) => ({
              playerId: pl.id,
              nickname: pl.nickname,
              cards: (nextDraftPicks[pl.id] ?? [])
                .map((id) => charById.get(id))
                .filter((c): c is PreviewCharacter => Boolean(c)),
            }))
          );
          for (const st of standings) {
            await sql`
              UPDATE room_players SET has_assigned = TRUE, finished_rank = ${st.rank} WHERE id = ${st.playerId}
            `;
          }
          const finSettings: RoomSettings = {
            ...settings,
            draftPicks: nextDraftPicks,
            draftStandings: standings,
          };
          await sql`
            UPDATE rooms
            SET status = 'FINISHED',
                settings = ${JSON.stringify(finSettings)}::jsonb,
                state_version = state_version + 1,
                updated_at = NOW()
            WHERE code = ${code}
          `;
          return NextResponse.json({ ok: true });
        }

        if (settings.gameMode === "reverse" && settings.responderPlayerId) {
          const randomChar = charRows[0].id;
          for (const guesser of players.filter(
            (p) => p.id !== settings.responderPlayerId
          )) {
            const assignId = `asg_${crypto.randomUUID()}`;
            await sql`
              INSERT INTO room_assignments (id, room_code, assigner_player_id, target_player_id, character_id)
              VALUES (${assignId}, ${code}, ${settings.responderPlayerId}, ${guesser.id}, ${randomChar})
              ON CONFLICT (room_code, target_player_id) DO NOTHING
            `;
          }
          await sql`
            UPDATE room_players SET has_assigned = TRUE WHERE room_code = ${code} AND kicked_at IS NULL
          `;
          const firstGuesser =
            players.find((p) => p.id !== settings.responderPlayerId) ?? players[0];
          const nextSettings: RoomSettings = {
            ...settings,
            playingStartedAt: new Date().toISOString(),
            tabooWords: settings.tabooMode ? pickTabooWords(3) : [],
          };
          await sql`
            UPDATE rooms
            SET status = 'PLAYING',
                settings = ${JSON.stringify(nextSettings)}::jsonb,
                active_turn_player_id = ${firstGuesser.id},
                turn_started_at = NOW(),
                state_version = state_version + 1,
                updated_at = NOW()
            WHERE code = ${code}
          `;
          return NextResponse.json({ ok: true });
        }

        for (let i = 0; i < unassigned.length; i++) {
          const assigner = unassigned[i];
          const targetId = settings.assignmentMap?.[assigner.id];
          if (!targetId) continue;
          const randomChar = charRows[i % charRows.length].id;
          const assignId = `asg_${crypto.randomUUID()}`;
          await sql`
            INSERT INTO room_assignments (id, room_code, assigner_player_id, target_player_id, character_id)
            VALUES (${assignId}, ${code}, ${assigner.id}, ${targetId}, ${randomChar})
            ON CONFLICT (room_code, target_player_id) DO NOTHING
          `;
          await sql`
            UPDATE room_players SET has_assigned = TRUE WHERE id = ${assigner.id}
          `;
        }

        const nextSettings: RoomSettings = {
          ...settings,
          playingStartedAt: new Date().toISOString(),
          tabooWords: settings.tabooMode ? pickTabooWords(3) : [],
        };
        await sql`
          UPDATE rooms
          SET status = 'PLAYING',
              settings = ${JSON.stringify(nextSettings)}::jsonb,
              active_turn_player_id = ${players[0].id},
              turn_started_at = NOW(),
              state_version = state_version + 1,
              updated_at = NOW()
          WHERE code = ${code}
        `;
        return NextResponse.json({ ok: true });
      }

      case "ask_question": {
        if (room.status !== "PLAYING") {
          return NextResponse.json(
            { error: "Ronde belum aktif." },
            { status: 409 }
          );
        }
        if (
          settings.gameMode === "reverse" &&
          me.id === settings.responderPlayerId
        ) {
          return NextResponse.json(
            {
              error:
                "Kamu adalah Pemegang Kartu Rahasia. Jawab pertanyaan penebak memakai tombol Ya, Tidak, atau Mendekati.",
            },
            { status: 403 }
          );
        }
        const maxLives = Number(settings.maxLives ?? 3);
        if (
          me.finished_rank !== null ||
          me.lives_remaining < 0 ||
          (maxLives > 0 && me.lives_remaining <= 0)
        ) {
          return NextResponse.json(
            { error: "Ronde untukmu sudah selesai." },
            { status: 403 }
          );
        }
        if (
          rhythmMode === "turn-based" &&
          room.active_turn_player_id &&
          room.active_turn_player_id !== me.id
        ) {
          const activeName =
            players.find((p) => p.id === room.active_turn_player_id)?.nickname ??
            "pemain aktif";
          return NextResponse.json(
            {
              error: `Belum giliranmu untuk chat. Tunggu giliran ${activeName}.`,
            },
            { status: 403 }
          );
        }
        const text =
          typeof body.text === "string" ? body.text.trim().slice(0, 200) : "";
        if (!text) {
          return NextResponse.json(
            { error: "Pertanyaan tidak boleh kosong." },
            { status: 400 }
          );
        }

        // Taboo Mode enforcement: mentioning a forbidden word forfeits the turn
        if (
          settings.tabooMode &&
          Array.isArray(settings.tabooWords) &&
          settings.tabooWords.length > 0
        ) {
          const violatedWord = findTabooViolation(text, settings.tabooWords);
          if (violatedWord) {
            const msgId = `msg_${crypto.randomUUID()}`;
            const nextId =
              rhythmMode === "turn-based"
                ? getNextPlayableId(me.id, maxLives)
                : null;
            await Promise.all([
              sql`
                INSERT INTO room_messages (id, room_code, sender_player_id, kind, body)
                VALUES (
                  ${msgId},
                  ${code},
                  ${me.id},
                  'system',
                  ${`${me.nickname} menyebut Kata Terlarang "${violatedWord}" dan kehilangan giliran!`}
                )
              `,
              nextId
                ? sql`
                    UPDATE rooms
                    SET active_turn_player_id = ${nextId},
                        turn_started_at = NOW(),
                        state_version = state_version + 1,
                        updated_at = NOW()
                    WHERE code = ${code}
                  `
                : bumpVersion(),
            ]);
            return NextResponse.json({
              ok: false,
              tabooViolation: violatedWord,
              error: `Kamu menyebut Kata Terlarang "${violatedWord}"! Giliranmu hangus.`,
            });
          }
        }

        const msgId = `msg_${crypto.randomUUID()}`;
        await Promise.all([
          sql`
            INSERT INTO room_messages (id, room_code, sender_player_id, kind, body, votes)
            VALUES (${msgId}, ${code}, ${me.id}, 'question', ${text}, '{}'::jsonb)
          `,
          sql`
            UPDATE rooms
            SET active_turn_player_id = ${
              rhythmMode === "turn-based"
                ? room.active_turn_player_id ?? me.id
                : me.id
            },
                turn_started_at = NOW(),
                state_version = state_version + 1,
                updated_at = NOW()
            WHERE code = ${code}
          `,
        ]);
        return NextResponse.json({ ok: true });
      }

      case "vote_message": {
        if (room.status !== "PLAYING") {
          return NextResponse.json({ ok: true });
        }
        const messageId =
          typeof body.messageId === "string" ? body.messageId : "";
        const vote = typeof body.vote === "string" ? body.vote : "";
        if (!messageId || !VALID_VOTES.has(vote)) {
          return NextResponse.json(
            { error: "Pilihan respon tidak valid." },
            { status: 400 }
          );
        }

        const msgRows = (await sql`
          SELECT id, sender_player_id, votes
          FROM room_messages
          WHERE id = ${messageId} AND room_code = ${code}
          LIMIT 1
        `) as Array<{
          id: string;
          sender_player_id: string;
          votes: Record<string, string> | null;
        }>;
        const msg = msgRows[0];
        if (!msg) {
          return NextResponse.json(
            { error: "Pertanyaan tidak ditemukan." },
            { status: 404 }
          );
        }
        if (msg.sender_player_id === me.id) {
          return NextResponse.json(
            { error: "Tidak bisa menjawab pertanyaanmu sendiri." },
            { status: 400 }
          );
        }
        if (
          settings.gameMode === "reverse" &&
          settings.responderPlayerId &&
          me.id !== settings.responderPlayerId
        ) {
          return NextResponse.json(
            { error: "Di Reverse Mode, hanya Pemegang Kartu yang menjawab pertanyaan." },
            { status: 403 }
          );
        }

        const nextVotes = { ...(msg.votes ?? {}), [me.id]: vote };
        const otherPlayersCount =
          settings.gameMode === "reverse"
            ? 1
            : Math.max(1, players.length - 1);
        const allOthersVoted =
          Object.keys(nextVotes).length >= otherPlayersCount;
        const maxLives = Number(settings.maxLives ?? 3);
        const shouldAdvanceTurn =
          rhythmMode === "turn-based" &&
          msg.sender_player_id === room.active_turn_player_id &&
          allOthersVoted;
        const nextTurnId = shouldAdvanceTurn
          ? getNextPlayableId(room.active_turn_player_id, maxLives)
          : null;

        await Promise.all([
          sql`
            UPDATE room_messages
            SET votes = ${JSON.stringify(nextVotes)}::jsonb
            WHERE id = ${msg.id}
          `,
          nextTurnId
            ? sql`
                UPDATE rooms
                SET active_turn_player_id = ${nextTurnId},
                    turn_started_at = NOW(),
                    state_version = state_version + 1,
                    updated_at = NOW()
                WHERE code = ${code}
              `
            : bumpVersion(),
        ]);
        return NextResponse.json({ ok: true });
      }

      case "submit_guess": {
        if (room.status !== "PLAYING") {
          return NextResponse.json(
            { error: "Ronde tidak sedang berlangsung." },
            { status: 409 }
          );
        }
        if (
          settings.gameMode === "reverse" &&
          me.id === settings.responderPlayerId
        ) {
          return NextResponse.json(
            { error: "Pemegang Kartu tidak menebak di Reverse Mode." },
            { status: 403 }
          );
        }
        const maxLives = Number(settings.maxLives ?? 3);
        if (me.finished_rank !== null) {
          return NextResponse.json(
            { error: "Kamu sudah berhasil menebak di ronde ini." },
            { status: 400 }
          );
        }
        if (me.lives_remaining < 0 || (maxLives > 0 && me.lives_remaining <= 0)) {
          return NextResponse.json(
            { error: "Nyawa tebakanmu sudah habis atau kamu sudah menyerah di ronde ini." },
            { status: 400 }
          );
        }

        const guessText =
          typeof body.guess === "string" ? body.guess.trim().slice(0, 80) : "";
        if (!guessText) {
          return NextResponse.json(
            { error: "Ketik nama karakter yang ingin ditebak." },
            { status: 400 }
          );
        }

        const secretRows = (await sql`
          SELECT ra.assigner_player_id,
                 c.id, c.name, c.aliases, c.origin, c.media_type, c.category, c.category_label,
                 c.kanji_mark, c.traits, c.fact_sheet, c.crest_tone, c.rating, c.image_url
          FROM room_assignments ra
          JOIN characters c ON c.id = ra.character_id
          WHERE ra.room_code = ${code} AND ra.target_player_id = ${me.id}
          LIMIT 1
        `) as Array<DbCharacterRow & { assigner_player_id: string }>;

        const secretRow = secretRows[0];
        if (!secretRow) {
          return NextResponse.json(
            { error: "Kartu rahasia belum di-assign." },
            { status: 404 }
          );
        }

        const secretChar = mapDbCharacter(secretRow);
        const match = checkPreviewFuzzyGuess(guessText, secretChar);

        if (match.matched) {
          const currentMaxRank = players.reduce(
            (acc, p) => Math.max(acc, p.finished_rank ?? 0),
            0
          );
          const nextRank = currentMaxRank + 1;
          await sql`
            UPDATE room_players SET finished_rank = ${nextRank} WHERE id = ${me.id}
          `;

          // Server-authoritative Anti-GB Leaderboard reward evaluation
          const nowMs = Date.now();
          const lastAwardRows = me.user_id
            ? await sql`
                SELECT (profile_config->>'_lastRankedAwardAt')::bigint AS last_award
                FROM users
                WHERE id = ${me.user_id}
                LIMIT 1
              `
            : [];

          const rawLastAward = (
            lastAwardRows as Array<{ last_award: string | number | null }>
          )[0]?.last_award;
          const lastUserAwardAtMs =
            rawLastAward !== null && rawLastAward !== undefined
              ? Number(rawLastAward)
              : null;

          const verifiedOpponents = players.filter(
            (p) => p.id !== me.id && Boolean(p.user_id) && p.user_id !== me.user_id
          );
          const assignerPlayer =
            players.find((p) => p.id === secretRow.assigner_player_id) ?? null;
          const ipMap =
            settings.playerIpHashes && typeof settings.playerIpHashes === "object"
              ? settings.playerIpHashes
              : {};
          const playingStartedAtMs = settings.playingStartedAt
            ? Date.parse(settings.playingStartedAt)
            : null;
          const recentRoomAwardTimestamps = Array.isArray(
            settings.rankedAwardTimes
          )
            ? settings.rankedAwardTimes
                .map((n) => Number(n))
                .filter((n) => Number.isFinite(n))
            : [];

          const reward = evaluateRankedReward({
            winnerUserId: me.user_id,
            winnerRank: nextRank,
            totalPlayers: players.length,
            verifiedOpponentUserIds: verifiedOpponents.map((p) => p.user_id!),
            assignerUserId: assignerPlayer?.user_id ?? null,
            winnerIpHash: ipMap[me.id] ?? null,
            verifiedOpponentIpHashes: verifiedOpponents.map(
              (p) => ipMap[p.id] ?? null
            ),
            playingStartedAtMs:
              playingStartedAtMs && Number.isFinite(playingStartedAtMs)
                ? playingStartedAtMs
                : null,
            nowMs,
            recentRoomAwardTimestamps,
            lastUserAwardAtMs:
              lastUserAwardAtMs && Number.isFinite(lastUserAwardAtMs)
                ? lastUserAwardAtMs
                : null,
          });

          let updatedSettings: RoomSettings = settings;
          if (reward.points > 0 && me.user_id) {
            const winDelta = reward.addWin ? 1 : 0;
            const awardPatch = JSON.stringify({ _lastRankedAwardAt: nowMs });
            await sql`
              UPDATE users
              SET wins = wins + ${winDelta},
                  points = points + ${reward.points},
                  profile_config = COALESCE(profile_config, '{}'::jsonb) || ${awardPatch}::jsonb,
                  updated_at = NOW()
              WHERE id = ${me.user_id}
            `;
            const prunedTimes = [
              ...recentRoomAwardTimestamps.filter(
                (ts) => nowMs - ts < ROOM_RANKED_WINDOW_MS
              ),
              nowMs,
            ];
            updatedSettings = {
              ...settings,
              rankedAwardTimes: prunedTimes,
            };
          }

          const msgId = `msg_${crypto.randomUUID()}`;
          const scoreTag =
            reward.points > 0
              ? ` · +${reward.points} pt`
              : reward.reason
                ? ` · ${reward.reason}`
                : "";
          await sql`
            INSERT INTO room_messages (id, room_code, sender_player_id, kind, body)
            VALUES (
              ${msgId},
              ${code},
              ${me.id},
              'system',
              ${`${me.nickname} berhasil membuka segel identitasnya (Juara #${nextRank}${scoreTag})!`}
            )
          `;

          const remainingPlayable = players.filter((p) => {
            if (p.id === me.id) return false;
            if (settings.gameMode === "reverse" && p.id === settings.responderPlayerId) {
              return false;
            }
            if (p.finished_rank !== null) return false;
            if (p.lives_remaining < 0) return false;
            if (maxLives > 0 && p.lives_remaining <= 0) return false;
            return true;
          });

          const shouldFinish =
            settings.gameMode === "reverse" ||
            settings.partyFinish === "first-winner" ||
            remainingPlayable.length === 0;

          if (shouldFinish) {
            await sql`
              UPDATE rooms
              SET status = 'FINISHED',
                  settings = ${JSON.stringify(updatedSettings)}::jsonb,
                  state_version = state_version + 1,
                  updated_at = NOW()
              WHERE code = ${code}
            `;
            await syncTournamentRoomFinished(
              sql,
              settings.tournamentId,
              settings.tournamentMatchId,
              code
            );
          } else {
            await sql`
              UPDATE rooms
              SET active_turn_player_id = ${remainingPlayable[0].id},
                  settings = ${JSON.stringify(updatedSettings)}::jsonb,
                  turn_started_at = NOW(),
                  state_version = state_version + 1,
                  updated_at = NOW()
              WHERE code = ${code}
            `;
          }

          const solveSec =
            playingStartedAtMs && Number.isFinite(playingStartedAtMs)
              ? Math.round((nowMs - playingStartedAtMs) / 1000)
              : 0;
          await recordCharacterOutcome(secretChar.id, "solved", solveSec);

          if (me.user_id) {
            try {
              const uRows = (await sql`
                SELECT profile_config FROM users WHERE id = ${me.user_id} LIMIT 1
              `) as Array<{ profile_config: Record<string, unknown> | null }>;
              const flawless =
                maxLives === 0 || me.lives_remaining >= maxLives;
              const nextProgCfg = applyCharacterSolveToProfileConfig(
                uRows[0]?.profile_config ?? undefined,
                secretChar,
                { flawlessWin: flawless }
              );
              await sql`
                UPDATE users
                SET profile_config = ${JSON.stringify(nextProgCfg)}::jsonb,
                    updated_at = NOW()
                WHERE id = ${me.user_id}
              `;
            } catch {
              // Non-blocking progression write
            }
          }

          await recordUserMatchHistory(me.user_id, {
            roomCode: code,
            characterName: secretChar.name,
            characterOrigin: secretChar.origin,
            characterImageUrl: secretChar.imageUrl,
            rank: nextRank,
            points: reward.points,
            outcome: "won",
          });

          return NextResponse.json({
            matched: true,
            finishedRank: nextRank,
            awardedPoints: reward.points,
            unrankedReason: reward.reason,
            revealedCharacter: secretChar,
          });
        }

        // Wrong guess
        const nextLives =
          maxLives > 0 ? Math.max(0, me.lives_remaining - 1) : me.lives_remaining;
        await sql`
          UPDATE room_players SET lives_remaining = ${nextLives} WHERE id = ${me.id}
        `;

        if (maxLives > 0 && nextLives === 0) {
          await recordCharacterOutcome(secretChar.id, "wrong");
          await recordUserMatchHistory(me.user_id, {
            roomCode: code,
            characterName: secretChar.name,
            characterOrigin: secretChar.origin,
            characterImageUrl: secretChar.imageUrl,
            rank: null,
            points: 0,
            outcome: "eliminated",
          });
        }

        const msgId = `msg_${crypto.randomUUID()}`;
        await sql`
          INSERT INTO room_messages (id, room_code, sender_player_id, kind, body)
          VALUES (${msgId}, ${code}, ${me.id}, 'guess', ${`Menebak: "${guessText}" (Belum tepat)`})
        `;

        const stillPlayable = players.filter((p) => {
          if (settings.gameMode === "reverse" && p.id === settings.responderPlayerId) {
            return false;
          }
          const pLives = p.id === me.id ? nextLives : p.lives_remaining;
          if (p.finished_rank !== null) return false;
          if (pLives < 0) return false;
          if (maxLives > 0 && pLives <= 0) return false;
          return true;
        });

        if (stillPlayable.length === 0) {
          if (
            settings.gameMode === "reverse" &&
            settings.responderPlayerId &&
            !players.some((p) => p.finished_rank === 1)
          ) {
            await sql`
              UPDATE room_players SET finished_rank = 1 WHERE id = ${settings.responderPlayerId}
            `;
          }
          await sql`
            UPDATE rooms
            SET status = 'FINISHED', state_version = state_version + 1, updated_at = NOW()
            WHERE code = ${code}
          `;
          await syncTournamentRoomFinished(
            sql,
            settings.tournamentId,
            settings.tournamentMatchId,
            code
          );
        } else if (
          rhythmMode === "turn-based" &&
          room.active_turn_player_id === me.id
        ) {
          const currIdx = stillPlayable.findIndex((p) => p.id === me.id);
          const nextTurnPlayer =
            currIdx === -1
              ? stillPlayable[0]
              : stillPlayable[(currIdx + 1) % stillPlayable.length];
          await sql`
            UPDATE rooms
            SET active_turn_player_id = ${nextTurnPlayer.id},
                turn_started_at = NOW(),
                state_version = state_version + 1,
                updated_at = NOW()
            WHERE code = ${code}
          `;
        } else {
          await bumpVersion();
        }

        return NextResponse.json({
          matched: false,
          livesRemaining: nextLives,
        });
      }

      case "skip_turn": {
        const isActiveTurnPlayer = room.active_turn_player_id === me.id;
        if ((!isHost && !isActiveTurnPlayer) || room.status !== "PLAYING") {
          return NextResponse.json(
            { error: "Hanya Host atau pemain yang sedang bergilir yang bisa mengakhiri giliran." },
            { status: 403 }
          );
        }
        const maxLives = Number(settings.maxLives ?? 3);
        const nextPlayerId = getNextPlayableId(
          room.active_turn_player_id,
          maxLives
        );
        if (!nextPlayerId) {
          return NextResponse.json({ ok: true });
        }

        await sql`
          UPDATE rooms
          SET active_turn_player_id = ${nextPlayerId},
              turn_started_at = NOW(),
              state_version = state_version + 1,
              updated_at = NOW()
          WHERE code = ${code}
        `;
        return NextResponse.json({ ok: true });
      }

      case "kick_player": {
        if (!isHost) {
          return NextResponse.json(
            { error: "Hanya Host yang bisa mengeluarkan pemain." },
            { status: 403 }
          );
        }
        const targetId =
          typeof body.targetPlayerId === "string" ? body.targetPlayerId : "";
        if (!targetId || targetId === me.id) {
          return NextResponse.json(
            { error: "Target kick tidak valid." },
            { status: 400 }
          );
        }
        await sql`
          UPDATE room_players
          SET kicked_at = NOW()
          WHERE id = ${targetId} AND room_code = ${code}
        `;

        const remaining = players.filter((p) => p.id !== targetId);
        if (room.status === "PLAYING" && remaining.length < 2) {
          await sql`
            UPDATE rooms
            SET status = 'FINISHED', state_version = state_version + 1, updated_at = NOW()
            WHERE code = ${code}
          `;
        } else if (
          room.status === "PLAYING" &&
          room.active_turn_player_id === targetId
        ) {
          const maxLives = Number(settings.maxLives ?? 3);
          const nextId = getNextPlayableId(targetId, maxLives, targetId);
          await sql`
            UPDATE rooms
            SET active_turn_player_id = ${nextId},
                turn_started_at = NOW(),
                state_version = state_version + 1,
                updated_at = NOW()
            WHERE code = ${code}
          `;
        } else {
          await bumpVersion();
        }
        return NextResponse.json({ ok: true });
      }

      case "forfeit": {
        if (room.status !== "PLAYING") {
          return NextResponse.json(
            { error: "Forfeit hanya tersedia saat ronde berlangsung." },
            { status: 409 }
          );
        }
        const maxLives = Number(settings.maxLives ?? 3);
        if (
          me.finished_rank !== null ||
          me.lives_remaining < 0 ||
          (maxLives > 0 && me.lives_remaining <= 0)
        ) {
          return NextResponse.json(
            { error: "Ronde untukmu sudah selesai." },
            { status: 400 }
          );
        }

        await sql`
          UPDATE room_players SET lives_remaining = -1 WHERE id = ${me.id}
        `;

        const msgId = `msg_${crypto.randomUUID()}`;
        const secretRows = (await sql`
          SELECT c.id, c.name, c.aliases, c.origin, c.media_type, c.category, c.category_label,
                 c.kanji_mark, c.traits, c.fact_sheet, c.crest_tone, c.rating, c.image_url
          FROM room_assignments ra
          JOIN characters c ON c.id = ra.character_id
          WHERE ra.room_code = ${code} AND ra.target_player_id = ${me.id}
          LIMIT 1
        `) as DbCharacterRow[];

        await sql`
          INSERT INTO room_messages (id, room_code, sender_player_id, kind, body)
          VALUES (${msgId}, ${code}, ${me.id}, 'system', ${`${me.nickname} menyerah dari ronde ini.`})
        `;

        const stillPlayable = players.filter((p) => {
          if (p.id === me.id) return false;
          if (settings.gameMode === "reverse" && p.id === settings.responderPlayerId) {
            return false;
          }
          if (p.finished_rank !== null) return false;
          if (p.lives_remaining < 0) return false;
          if (maxLives > 0 && p.lives_remaining <= 0) return false;
          return true;
        });

        if (stillPlayable.length === 0) {
          if (
            settings.gameMode === "reverse" &&
            settings.responderPlayerId &&
            !players.some((p) => p.finished_rank === 1)
          ) {
            await sql`
              UPDATE room_players SET finished_rank = 1 WHERE id = ${settings.responderPlayerId}
            `;
          }
          await sql`
            UPDATE rooms
            SET status = 'FINISHED', state_version = state_version + 1, updated_at = NOW()
            WHERE code = ${code}
          `;
          await syncTournamentRoomFinished(
            sql,
            settings.tournamentId,
            settings.tournamentMatchId,
            code
          );
        } else if (room.active_turn_player_id === me.id) {
          const nextId = getNextPlayableId(me.id, maxLives, me.id);
          await sql`
            UPDATE rooms
            SET active_turn_player_id = ${nextId},
                turn_started_at = NOW(),
                state_version = state_version + 1,
                updated_at = NOW()
            WHERE code = ${code}
          `;
        } else {
          await bumpVersion();
        }

        const forfeitedChar = secretRows[0]
          ? mapDbCharacter(secretRows[0])
          : null;

        if (forfeitedChar) {
          await recordCharacterOutcome(forfeitedChar.id, "forfeit");
          await recordUserMatchHistory(me.user_id, {
            roomCode: code,
            characterName: forfeitedChar.name,
            characterOrigin: forfeitedChar.origin,
            characterImageUrl: forfeitedChar.imageUrl,
            rank: null,
            points: 0,
            outcome: "forfeit",
          });
        }

        return NextResponse.json({
          ok: true,
          forfeited: true,
          revealedCharacter: forfeitedChar,
        });
      }

      case "cancel_game": {
        if (!isHost) {
          return NextResponse.json(
            { error: "Hanya Host yang bisa membatalkan game." },
            { status: 403 }
          );
        }
        if (room.status !== "ASSIGNING" && room.status !== "PLAYING") {
          return NextResponse.json(
            { error: "Game belum dimulai atau sudah selesai." },
            { status: 409 }
          );
        }
        const maxLives = Number(settings.maxLives ?? 3);
        const cleanSettings: RoomSettings = { ...settings };
        delete cleanSettings.playingStartedAt;
        await Promise.all([
          sql`DELETE FROM room_assignments WHERE room_code = ${code}`,
          sql`DELETE FROM room_messages WHERE room_code = ${code}`,
          sql`
            UPDATE room_players
            SET has_assigned = FALSE, finished_rank = NULL, lives_remaining = ${maxLives}
            WHERE room_code = ${code} AND kicked_at IS NULL
          `,
          sql`
            UPDATE rooms
            SET status = 'LOBBY',
                settings = ${JSON.stringify(cleanSettings)}::jsonb,
                active_turn_player_id = NULL,
                state_version = state_version + 1,
                updated_at = NOW()
            WHERE code = ${code}
          `,
        ]);
        return NextResponse.json({ ok: true, cancelled: true });
      }

      case "leave_room": {
        await sql`
          UPDATE room_players
          SET kicked_at = NOW()
          WHERE id = ${me.id} AND room_code = ${code}
        `;

        const remaining = players.filter((p) => p.id !== me.id);
        const nextHostId =
          isHost && remaining.length > 0
            ? remaining[0].id
            : room.host_player_id;
        const maxLives = Number(settings.maxLives ?? 3);

        if (room.status === "PLAYING") {
          const msgId = `msg_${crypto.randomUUID()}`;
          await sql`
            INSERT INTO room_messages (id, room_code, sender_player_id, kind, body)
            VALUES (${msgId}, ${code}, ${me.id}, 'system', ${`${me.nickname} keluar dari room.`})
          `;

          const remainingPlayable = remaining.filter((p) => {
            if (p.finished_rank !== null) return false;
            if (p.lives_remaining < 0) return false;
            if (maxLives > 0 && p.lives_remaining <= 0) return false;
            return true;
          });

          if (remaining.length < 2 || remainingPlayable.length === 0) {
            await sql`
              UPDATE rooms
              SET status = 'FINISHED',
                  host_player_id = ${nextHostId},
                  state_version = state_version + 1,
                  updated_at = NOW()
              WHERE code = ${code}
            `;
          } else if (room.active_turn_player_id === me.id) {
            const nextId = getNextPlayableId(me.id, maxLives, me.id);
            await sql`
              UPDATE rooms
              SET host_player_id = ${nextHostId},
                  active_turn_player_id = ${nextId},
                  turn_started_at = NOW(),
                  state_version = state_version + 1,
                  updated_at = NOW()
              WHERE code = ${code}
            `;
          } else {
            await sql`
              UPDATE rooms
              SET host_player_id = ${nextHostId},
                  state_version = state_version + 1,
                  updated_at = NOW()
              WHERE code = ${code}
            `;
          }
        } else if (room.status === "ASSIGNING" && remaining.length < 2) {
          await Promise.all([
            sql`DELETE FROM room_assignments WHERE room_code = ${code}`,
            sql`
              UPDATE room_players
              SET has_assigned = FALSE, finished_rank = NULL, lives_remaining = ${maxLives}
              WHERE room_code = ${code} AND kicked_at IS NULL
            `,
            sql`
              UPDATE rooms
              SET status = 'LOBBY',
                  host_player_id = ${nextHostId},
                  active_turn_player_id = NULL,
                  state_version = state_version + 1,
                  updated_at = NOW()
              WHERE code = ${code}
            `,
          ]);
        } else {
          await sql`
            UPDATE rooms
            SET host_player_id = ${nextHostId},
                state_version = state_version + 1,
                updated_at = NOW()
            WHERE code = ${code}
          `;
        }

        return NextResponse.json({ ok: true, left: true });
      }

      case "send_chat": {
        const text =
          typeof body.text === "string" ? body.text.trim().slice(0, 160) : "";
        if (!text) {
          return NextResponse.json(
            { error: "Pesan chat tidak boleh kosong." },
            { status: 400 }
          );
        }
        await ensureExtraTables();
        const msgId = `msg_${crypto.randomUUID()}`;
        await Promise.all([
          sql`
            INSERT INTO room_messages (id, room_code, sender_player_id, kind, body, votes)
            VALUES (${msgId}, ${code}, ${me.id}, 'chat', ${text}, '{}'::jsonb)
          `,
          bumpVersion(),
        ]);
        return NextResponse.json({ ok: true });
      }

      case "send_callout": {
        if (room.status !== "PLAYING") {
          return NextResponse.json({ ok: true });
        }
        const callout =
          typeof body.callout === "string" ? body.callout.trim() : "";
        if (!VALID_CALLOUTS.has(callout)) {
          return NextResponse.json(
            { error: "Reaksi tidak dikenali." },
            { status: 400 }
          );
        }
        const nowMs = Date.now();
        await sql`
          UPDATE rooms
          SET settings = jsonb_set(
                jsonb_set(
                  COALESCE(settings, '{}'::jsonb),
                  '{callouts}',
                  COALESCE(settings->'callouts', '{}'::jsonb),
                  true
                ),
                ARRAY['callouts', ${me.id}],
                ${JSON.stringify({ text: callout, at: nowMs })}::jsonb,
                true
              ),
              state_version = state_version + 1,
              updated_at = NOW()
          WHERE code = ${code}
        `;
        return NextResponse.json({ ok: true });
      }

      case "use_hint": {
        if (room.status !== "PLAYING") {
          return NextResponse.json(
            { error: "Hint hanya tersedia saat ronde berlangsung." },
            { status: 409 }
          );
        }
        if (
          settings.gameMode === "reverse" &&
          me.id === settings.responderPlayerId
        ) {
          return NextResponse.json(
            { error: "Pemegang Kartu tidak memerlukan hint." },
            { status: 403 }
          );
        }
        const existingHint = settings.playerHints?.[me.id];
        if (existingHint) {
          return NextResponse.json({ ok: true, hint: existingHint });
        }
        const secretRows = (await sql`
          SELECT c.name, c.origin, c.media_type, c.category_label, c.traits
          FROM room_assignments ra
          JOIN characters c ON c.id = ra.character_id
          WHERE ra.room_code = ${code} AND ra.target_player_id = ${me.id}
          LIMIT 1
        `) as Array<{
          name: string;
          origin: string;
          media_type: string;
          category_label: string;
          traits: string[];
        }>;
        const secret = secretRows[0];
        if (!secret) {
          return NextResponse.json(
            { error: "Kartu rahasia belum tersedia." },
            { status: 404 }
          );
        }
        const nameLower = secret.name.toLowerCase();
        const originLower = secret.origin.toLowerCase();
        const safeTraits = (Array.isArray(secret.traits) ? secret.traits : []).filter(
          (t) => {
            const tl = t.toLowerCase();
            return (
              tl.length >= 2 &&
              !nameLower.includes(tl) &&
              !originLower.includes(tl)
            );
          }
        );
        const pickedTrait =
          safeTraits[0] ?? `${secret.category_label} (${secret.media_type})`;
        const hintText = `Ciri: ${pickedTrait}`;

        await sql`
          UPDATE rooms
          SET settings = jsonb_set(
                jsonb_set(
                  COALESCE(settings, '{}'::jsonb),
                  '{playerHints}',
                  COALESCE(settings->'playerHints', '{}'::jsonb),
                  true
                ),
                ARRAY['playerHints', ${me.id}],
                to_jsonb(${hintText}::text),
                true
              ),
              state_version = state_version + 1,
              updated_at = NOW()
          WHERE code = ${code}
        `;
        return NextResponse.json({ ok: true, hint: hintText });
      }

      case "pokajan_draw":
      case "pokajan_discard":
      case "pokajan_call":
      case "pokajan_pass": {
        if (room.status !== "PLAYING" || settings.gameMode !== "pokajan" || !settings.pokajan) {
          return NextResponse.json(
            { error: "Room tidak sedang dalam mode Pokajan." },
            { status: 409 }
          );
        }
        const hydratedPk = hydratePokajanState(settings.pokajan);
        if (!hydratedPk) {
          return NextResponse.json(
            { error: "State Pokajan tidak valid." },
            { status: 409 }
          );
        }
        const pk: PokajanRoomState = structuredClone(hydratedPk);
        const mySeatIdx = pk.seats.findIndex(
          (s) => !s.isBot && s.seatId === me.id
        );
        if (mySeatIdx < 0) {
          return NextResponse.json(
            { error: "Kamu tidak terdaftar di meja Pokajan." },
            { status: 403 }
          );
        }

        let finished = false;
        if (body.type === "pokajan_draw") {
          if (pk.turnPhase !== "WAIT_DRAW" || pk.activeSeatIndex !== mySeatIdx) {
            return NextResponse.json(
              { error: "Bukan giliran kamu untuk menarik kartu." },
              { status: 409 }
            );
          }
          const drawn = pk.deck.pop();
          if (!drawn) {
            finished = true;
          } else {
            pk.seats[mySeatIdx].hand.push(drawn);
            pk.turnPhase = "WAIT_DISCARD";
            pk.lastCallBanner = null;
          }
        } else if (body.type === "pokajan_discard") {
          if (pk.turnPhase !== "WAIT_DISCARD" || pk.activeSeatIndex !== mySeatIdx) {
            return NextResponse.json(
              { error: "Bukan fase membuang kartu." },
              { status: 409 }
            );
          }
          const cardUid =
            typeof body.cardUid === "string" ? body.cardUid.trim() : "";
          const seat = pk.seats[mySeatIdx];
          const card = seat.hand.find((c) => c.uid === cardUid);
          if (!card) {
            return NextResponse.json(
              { error: "Kartu tidak ditemukan di tanganmu." },
              { status: 400 }
            );
          }
          seat.hand = seat.hand.filter((c) => c.uid !== cardUid);
          seat.discards.push(card);
          pk.lastDiscard = { seatId: seat.seatId, card };

          const eligible = pk.seats
            .filter((_, idx) => idx !== mySeatIdx)
            .filter(
              (s) =>
                evaluatePokajanHand([...s.hand, card], pk.bonusCharacter.id)
                  .matched
            )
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
        } else if (body.type === "pokajan_call") {
          if (pk.turnPhase === "WAIT_DISCARD" && pk.activeSeatIndex === mySeatIdx) {
            const winEval = evaluatePokajanHand(
              pk.seats[mySeatIdx].hand,
              pk.bonusCharacter.id
            );
            if (!winEval.matched) {
              return NextResponse.json(
                { error: "Kombinasi kartu belum memenuhi syarat POKAJAN!" },
                { status: 400 }
              );
            }
            finished = applyPokajanWin(pk, mySeatIdx, "tsumo", winEval);
            if (!finished) {
              finished = advancePokajanBots(pk);
            }
          } else if (
            pk.turnPhase === "RON_WINDOW" &&
            pk.ronEligibleSeatIds.includes(me.id) &&
            pk.lastDiscard
          ) {
            const winEval = evaluatePokajanHand(
              [...pk.seats[mySeatIdx].hand, pk.lastDiscard.card],
              pk.bonusCharacter.id
            );
            if (!winEval.matched) {
              return NextResponse.json(
                { error: "Kombinasi Ron belum valid." },
                { status: 400 }
              );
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
            if (!finished) {
              finished = advancePokajanBots(pk);
            }
          } else {
            return NextResponse.json(
              { error: "Tidak ada peluang POKAJAN! saat ini." },
              { status: 409 }
            );
          }
        } else if (body.type === "pokajan_pass") {
          if (
            pk.turnPhase !== "RON_WINDOW" ||
            !pk.ronEligibleSeatIds.includes(me.id)
          ) {
            return NextResponse.json({ ok: true });
          }
          pk.ronEligibleSeatIds = pk.ronEligibleSeatIds.filter(
            (id) => id !== me.id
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

        const nextSettings: RoomSettings = {
          ...settings,
          pokajan: compactPokajanState(pk),
        };
        const activeSeat = pk.seats[pk.activeSeatIndex];
        const nextActiveTurnPlayerId =
          !finished && activeSeat && !activeSeat.isBot
            ? activeSeat.seatId
            : null;

        if (finished) {
          const rankedHumans = pk.seats
            .filter((s) => !s.isBot)
            .slice()
            .sort((a, b) => b.coins - a.coins);
          await Promise.all([
            ...rankedHumans.map((h, idx) =>
              sql`
                UPDATE room_players
                SET finished_rank = ${idx + 1}
                WHERE id = ${h.seatId}
              `
            ),
            sql`
              UPDATE rooms
              SET status = 'FINISHED',
                  settings = ${JSON.stringify(nextSettings)}::jsonb,
                  active_turn_player_id = NULL,
                  state_version = state_version + 1,
                  updated_at = NOW()
              WHERE code = ${code}
            `,
          ]);
        } else {
          await sql`
            UPDATE rooms
            SET settings = ${JSON.stringify(nextSettings)}::jsonb,
                active_turn_player_id = ${nextActiveTurnPlayerId},
                state_version = state_version + 1,
                updated_at = NOW()
            WHERE code = ${code}
          `;
        }
        return NextResponse.json({ ok: true });
      }

      case "rematch": {
        if (!isHost) {
          return NextResponse.json(
            { error: "Hanya Host yang bisa memulai ulang ke Lobby." },
            { status: 403 }
          );
        }
        const maxLives = Number(settings.maxLives ?? 3);
        await Promise.all([
          sql`DELETE FROM room_assignments WHERE room_code = ${code}`,
          sql`DELETE FROM room_messages WHERE room_code = ${code}`,
          sql`
            UPDATE room_players
            SET has_assigned = FALSE, finished_rank = NULL, lives_remaining = ${maxLives}
            WHERE room_code = ${code} AND kicked_at IS NULL
          `,
          sql`
            UPDATE rooms
            SET status = 'LOBBY',
                active_turn_player_id = NULL,
                state_version = state_version + 1,
                updated_at = NOW()
            WHERE code = ${code}
          `,
        ]);
        return NextResponse.json({ ok: true });
      }

      default:
        return NextResponse.json(
          { error: "Aksi room tidak dikenali." },
          { status: 400 }
        );
    }
  } catch {
    return NextResponse.json(
      { error: "Gagal memproses aksi room." },
      { status: 500 }
    );
  }
}
