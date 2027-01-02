import crypto from "node:crypto";
import { after, NextRequest, NextResponse } from "next/server";
import {
  ensureExtraTables,
  getCharactersByIds,
  getPokajanPoolFromDb,
  getSql,
  invalidateLeaderboardCache,
  invalidateTournamentCache,
  normalizeCharacterCategory,
  recordCharacterOutcome,
  sampleGameCharactersFromDb,
} from "@/lib/db";
import { checkPreviewFuzzyGuess, type PreviewCharacter } from "@/data/preview-data";
import {
  evaluateDraftBattle,
  isValidRoomGameMode,
  type DraftStanding,
  type RoomGameMode,
} from "@/lib/draft-battle";
import type { StoredPokajanState } from "@/lib/pokajan-engine";
import {
  buildSanitizedPokajanDTO,
  convertPokajanPlayerToBot,
  createInitialPokajanState,
  stepPokajanAction,
} from "@/lib/modes/pokajan-mode";
import {
  buildSanitizedImpostorDTO,
  createInitialImpostorState,
  handleImpostorPlayerRemoved,
  stepImpostorAction,
  type ImpostorRoomState,
} from "@/lib/modes/impostor-mode";
import {
  buildSanitizedTriviaDTO,
  computeEffectiveTriviaStage,
  createInitialTriviaState,
  handleTriviaPlayerRemoved,
  stepTriviaAction,
  TRIVIA_ROUND_SKIP_ALLOW_MS,
  type TriviaRoomState,
} from "@/lib/modes/trivia-mode";
import { applyCharacterSolveToProfileConfig } from "@/lib/progression";
import { syncTournamentRoomFinished } from "@/lib/tournament-engine";
import {
  awardLobbyWinners,
  buildCircularAssignments,
  computeVoteTurnAdvance,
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
  impostor?: ImpostorRoomState;
  trivia?: TriviaRoomState;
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
  lobbyWins?: Record<string, number>;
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
// Toggle to false when re-enabling Pokajan mode in lobby/start flow.
const POKAJAN_DISABLED: boolean = true;

function isPgUndefinedColumn(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const code = "code" in err ? String((err as { code?: unknown }).code ?? "") : "";
  if (code === "42703") return true;
  const cause = "cause" in err ? (err as { cause?: unknown }).cause : null;
  if (cause && typeof cause === "object" && "code" in cause) {
    return String((cause as { code?: unknown }).code ?? "") === "42703";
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

    const toIsoSafe = (val: unknown): string | null => {
      if (!val) return null;
      if (val instanceof Date) return val.toISOString();
      if (typeof val === "string") return val;
      return null;
    };

    const bumpVersion = async (): Promise<number | null> => {
      const rows = (await sql`
        UPDATE rooms
        SET state_version = state_version + 1, updated_at = NOW()
        WHERE code = ${code}
        RETURNING state_version
      `) as Array<{ state_version: number }>;
      return rows[0]?.state_version ?? null;
    };

    const insertRoomMessageWithSync = async (params: {
      id: string;
      senderId: string;
      kind: "question" | "guess" | "system" | "chat";
      body: string;
      votesJson?: string;
    }): Promise<{
      id: string;
      senderPlayerId: string;
      senderName: string;
      kind: "question" | "guess" | "system" | "chat";
      body: string;
      votes: Record<string, string>;
      createdAt: string;
      syncAt: string | null;
    }> => {
      const votesParam = params.votesJson ?? "{}";
      let createdAt = new Date().toISOString();
      let syncAt: string | null = null;
      try {
        const ins = (await sql`
          INSERT INTO room_messages (id, room_code, sender_player_id, kind, body, votes)
          VALUES (${params.id}, ${code}, ${params.senderId}, ${params.kind}, ${params.body}, ${votesParam}::jsonb)
          RETURNING created_at,
                    to_char(COALESCE(updated_at, created_at) AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS sync_at
        `) as Array<{ created_at: unknown; sync_at: string | null }>;
        createdAt = toIsoSafe(ins[0]?.created_at) ?? createdAt;
        syncAt = ins[0]?.sync_at ?? null;
      } catch (err) {
        if (isPgUndefinedColumn(err)) {
          const ins = (await sql`
            INSERT INTO room_messages (id, room_code, sender_player_id, kind, body, votes)
            VALUES (${params.id}, ${code}, ${params.senderId}, ${params.kind}, ${params.body}, ${votesParam}::jsonb)
            RETURNING created_at
          `) as Array<{ created_at: unknown }>;
          createdAt = toIsoSafe(ins[0]?.created_at) ?? createdAt;
        } else {
          throw err;
        }
      }
      return {
        id: params.id,
        senderPlayerId: params.senderId,
        senderName:
          players.find((p) => p.id === params.senderId)?.nickname ?? "Sistem",
        kind: params.kind,
        body: params.body,
        votes: {},
        createdAt,
        syncAt,
      };
    };

    const scheduleAfter = (task: () => Promise<void>) => {
      after(async () => {
        try {
          await task();
        } catch (bgErr) {
          console.error("[POST /api/rooms/[code]/action after]", bgErr);
        }
      });
    };

    const syncTournamentAndInvalidate = async () => {
      if (!settings.tournamentId || !settings.tournamentMatchId) return;
      await syncTournamentRoomFinished(
        sql,
        settings.tournamentId,
        settings.tournamentMatchId,
        code
      );
      await Promise.all([
        invalidateTournamentCache(),
        invalidateLeaderboardCache(),
      ]);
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

    const clearRoundSettings = (src: RoomSettings): RoomSettings => {
      const cleaned: RoomSettings = { ...src };
      delete cleaned.playingStartedAt;
      delete cleaned.pokajan;
      delete cleaned.impostor;
      delete cleaned.trivia;
      delete cleaned.responderPlayerId;
      delete cleaned.draftPools;
      delete cleaned.draftPicks;
      delete cleaned.draftStandings;
      delete cleaned.assignmentMap;
      delete cleaned.tabooWords;
      delete cleaned.callouts;
      delete cleaned.playerHints;
      return cleaned;
    };

    const isDeductionMode =
      !settings.gameMode ||
      settings.gameMode === "classic" ||
      settings.gameMode === "reverse";

    const applyPartyPlayerRemoval = async (
      removedPlayerId: string,
      nextHostId: string
    ): Promise<boolean> => {
      if (settings.gameMode === "pokajan" && settings.pokajan) {
        const pkStep = convertPokajanPlayerToBot(
          settings.pokajan,
          removedPlayerId
        );
        if (!pkStep) return false;
        const pkTopSeat = pkStep.finished
          ? pkStep.hydrated.seats.slice().sort((a, b) => b.coins - a.coins)[0]
          : null;
        const nextSettings: RoomSettings = {
          ...settings,
          pokajan: pkStep.nextStored,
          ...(pkStep.finished && pkTopSeat && !pkTopSeat.isBot
            ? {
                lobbyWins: awardLobbyWinners(settings.lobbyWins, [
                  pkTopSeat.seatId,
                ]),
              }
            : {}),
        };
        if (pkStep.finished) {
          const rankedHumans = pkStep.hydrated.seats
            .filter((s) => !s.isBot)
            .slice()
            .sort((a, b) => b.coins - a.coins);
          await Promise.all([
            ...rankedHumans.map(
              (h, idx) =>
                sql`UPDATE room_players SET finished_rank = ${idx + 1} WHERE id = ${h.seatId}`
            ),
            sql`
              UPDATE rooms
              SET status = 'FINISHED',
                  host_player_id = ${nextHostId},
                  settings = ${JSON.stringify(nextSettings)}::jsonb,
                  active_turn_player_id = NULL,
                  turn_started_at = NULL,
                  state_version = state_version + 1,
                  updated_at = NOW()
              WHERE code = ${code}
            `,
          ]);
        } else {
          await sql`
            UPDATE rooms
            SET host_player_id = ${nextHostId},
                settings = ${JSON.stringify(nextSettings)}::jsonb,
                active_turn_player_id = ${pkStep.nextActiveTurnPlayerId},
                turn_started_at = ${pkStep.nextActiveTurnPlayerId ? new Date().toISOString() : null},
                state_version = state_version + 1,
                updated_at = NOW()
            WHERE code = ${code}
          `;
        }
        return true;
      }

      if (settings.gameMode === "impostor" && settings.impostor) {
        const impStep = handleImpostorPlayerRemoved(
          settings.impostor,
          removedPlayerId
        );
        if (!impStep) return false;
        const impWon = impStep.nextState.winner === "IMPOSTORS";
        const remainingHumansForWins = impStep.nextState.seats.filter(
          (s) => !s.isBot && s.seatId !== removedPlayerId
        );
        const impWinnerIds = impStep.finished
          ? remainingHumansForWins
              .filter((hs) => {
                const isImp = impStep.nextState.impostorIds.includes(hs.seatId);
                return (impWon && isImp) || (!impWon && !isImp);
              })
              .map((hs) => hs.seatId)
          : [];
        const nextSettings: RoomSettings = {
          ...settings,
          impostor: impStep.nextState,
          ...(impWinnerIds.length > 0
            ? { lobbyWins: awardLobbyWinners(settings.lobbyWins, impWinnerIds) }
            : {}),
        };
        if (impStep.finished) {
          const remainingHumans = remainingHumansForWins;
          await Promise.all([
            ...remainingHumans.map((hs) => {
              const isImp = impStep.nextState.impostorIds.includes(hs.seatId);
              const rank = (impWon && isImp) || (!impWon && !isImp) ? 1 : 2;
              return sql`UPDATE room_players SET finished_rank = ${rank} WHERE id = ${hs.seatId}`;
            }),
            sql`
              UPDATE rooms
              SET status = 'FINISHED',
                  host_player_id = ${nextHostId},
                  settings = ${JSON.stringify(nextSettings)}::jsonb,
                  active_turn_player_id = NULL,
                  turn_started_at = NULL,
                  state_version = state_version + 1,
                  updated_at = NOW()
              WHERE code = ${code}
            `,
          ]);
        } else {
          await sql`
            UPDATE rooms
            SET host_player_id = ${nextHostId},
                settings = ${JSON.stringify(nextSettings)}::jsonb,
                state_version = state_version + 1,
                updated_at = NOW()
            WHERE code = ${code}
          `;
        }
        return true;
      }

      if (settings.gameMode === "trivia" && settings.trivia) {
        const trvStep = handleTriviaPlayerRemoved(
          settings.trivia,
          removedPlayerId
        );
        if (!trvStep) return false;
        const trvRanked = trvStep.finished
          ? trvStep.nextState.scores
              .slice()
              .sort((a, b) => b.score - a.score || b.solvedCount - a.solvedCount)
          : [];
        const nextSettings: RoomSettings = {
          ...settings,
          trivia: trvStep.nextState,
          ...(trvRanked[0]
            ? {
                lobbyWins: awardLobbyWinners(settings.lobbyWins, [
                  trvRanked[0].playerId,
                ]),
              }
            : {}),
        };
        if (trvStep.finished) {
          const ranked = trvRanked;
          await Promise.all([
            ...ranked.map(
              (sc, idx) =>
                sql`UPDATE room_players SET finished_rank = ${idx + 1} WHERE id = ${sc.playerId}`
            ),
            sql`
              UPDATE rooms
              SET status = 'FINISHED',
                  host_player_id = ${nextHostId},
                  settings = ${JSON.stringify(nextSettings)}::jsonb,
                  active_turn_player_id = NULL,
                  turn_started_at = NULL,
                  state_version = state_version + 1,
                  updated_at = NOW()
              WHERE code = ${code}
            `,
          ]);
        } else {
          await sql`
            UPDATE rooms
            SET host_player_id = ${nextHostId},
                settings = ${JSON.stringify(nextSettings)}::jsonb,
                state_version = state_version + 1,
                updated_at = NOW()
            WHERE code = ${code}
          `;
        }
        return true;
      }

      return false;
    };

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
          : isValidRoomGameMode(body.gameMode) &&
              !(POKAJAN_DISABLED && body.gameMode === "pokajan")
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
          : isValidRoomGameMode(incoming?.gameMode)
            ? incoming.gameMode
            : isValidRoomGameMode(settings.gameMode)
              ? settings.gameMode
              : "classic";
        if (POKAJAN_DISABLED && earlyMode === "pokajan") {
          return NextResponse.json(
            { error: "Mode Pokajan sedang disembunyikan sementara." },
            { status: 400 }
          );
        }
        const allowsSoloStart =
          earlyMode === "pokajan" || earlyMode === "trivia";
        if (!allowsSoloStart && players.length < 2) {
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
        } else if (
          gameMode === "pokajan" ||
          gameMode === "impostor" ||
          gameMode === "trivia"
        ) {
          let modePatch: Partial<RoomSettings> = {};
          let initialActivePlayerId: string | null = null;

          if (gameMode === "pokajan") {
            const pokajanPool = await getPokajanPoolFromDb(pokajanPresetId);
            const pkInit = createInitialPokajanState(
              pokajanPool,
              pokajanPresetId,
              players
            );
            if (!pkInit.ok) {
              return NextResponse.json({ error: pkInit.error }, { status: 400 });
            }
            modePatch = { pokajan: pkInit.state };
            initialActivePlayerId = players[0].id;
          } else if (gameMode === "impostor") {
            const modePool = await sampleGameCharactersFromDb({
              categories: effectiveCategories,
              customIds: effectiveCustomPack,
              limit: 60,
            });
            const impInit = createInitialImpostorState(modePool, players);
            if (!impInit.ok) {
              return NextResponse.json(
                { error: impInit.error },
                { status: 400 }
              );
            }
            modePatch = { impostor: impInit.state };
          } else if (gameMode === "trivia") {
            const modePool = await sampleGameCharactersFromDb({
              categories: effectiveCategories,
              customIds: effectiveCustomPack,
              limit: 30,
            });
            const trvInit = createInitialTriviaState(modePool, players);
            if (!trvInit.ok) {
              return NextResponse.json(
                { error: trvInit.error },
                { status: 400 }
              );
            }
            modePatch = { trivia: trvInit.state };
          }

          const partySettings: RoomSettings = {
            ...clearRoundSettings(settings),
            rhythm,
            maxLives,
            turnTimer,
            partyFinish,
            gameMode,
            pokajanPresetId,
            ...modePatch,
            playingStartedAt: new Date().toISOString(),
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
                  settings = ${JSON.stringify(partySettings)}::jsonb,
                  active_turn_player_id = ${initialActivePlayerId},
                  turn_started_at = ${initialActivePlayerId ? new Date().toISOString() : null},
                  state_version = state_version + 1,
                  updated_at = NOW()
              WHERE code = ${code}
            `,
          ]);
          return NextResponse.json({ ok: true });
        } else if (gameMode === "draft") {
          const needed = Math.max(27, players.length * 9);
          const sampled = await sampleGameCharactersFromDb({
            categories: effectiveCategories,
            customIds: effectiveCustomPack,
            limit: needed,
          });
          const allIds = sampled.map((c) => c.id);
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
          ...clearRoundSettings(settings),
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

        const validCharMap = await getCharactersByIds([characterId]);
        const validChar = validCharMap.get(characterId);
        if (!validChar) {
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
        const charCat = normalizeCharacterCategory(
          validChar.category,
          validChar.mediaType,
          validChar.origin
        );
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
            WHERE code = ${code} AND status = 'ASSIGNING'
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

        const pickPatch = JSON.stringify(uniquePicks);
        const [updatedDraftRows] = await Promise.all([
          sql`
            UPDATE rooms
            SET settings = jsonb_set(
                  jsonb_set(
                    COALESCE(settings, '{}'::jsonb),
                    '{draftPicks}',
                    COALESCE(settings->'draftPicks', '{}'::jsonb),
                    true
                  ),
                  ARRAY['draftPicks', ${me.id}],
                  ${pickPatch}::jsonb,
                  true
                ),
                state_version = state_version + 1,
                updated_at = NOW()
            WHERE code = ${code} AND status = 'ASSIGNING'
            RETURNING settings->'draftPicks' AS draft_picks
          `,
          sql`
            UPDATE room_players SET has_assigned = TRUE WHERE id = ${me.id}
          `,
        ]);

        const nextDraftPicks =
          (
            updatedDraftRows as Array<{
              draft_picks: Record<string, string[]> | null;
            }>
          )[0]?.draft_picks ?? {
            ...(settings.draftPicks ?? {}),
            [me.id]: uniquePicks,
          };

        const allDone = players.every(
          (p) => nextDraftPicks[p.id]?.length === 3
        );

        if (!allDone) {
          return NextResponse.json({ ok: true });
        }

        const allPickedIds = Array.from(
          new Set(Object.values(nextDraftPicks).flat())
        );
        const charById = await getCharactersByIds(allPickedIds);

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

        const draftWinnerIds = standings
          .filter((s) => s.rank === 1)
          .map((s) => s.playerId);
        const finishedSettings: RoomSettings = {
          ...settings,
          draftPicks: nextDraftPicks,
          draftStandings: standings,
          lobbyWins: awardLobbyWinners(settings.lobbyWins, draftWinnerIds),
        };
        await sql`
          UPDATE rooms
          SET status = 'FINISHED',
              settings = ${JSON.stringify(finishedSettings)}::jsonb,
              state_version = state_version + 1,
              updated_at = NOW()
          WHERE code = ${code} AND status = 'ASSIGNING'
        `;
        await syncTournamentAndInvalidate();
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
        const sampledChars = await sampleGameCharactersFromDb({
          categories: allowedPacks,
          customIds: customPackIds,
          limit: 20,
        });
        const charRows = sampledChars.map((c) => ({ id: c.id }));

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
          const charById = await getCharactersByIds(allPickedIds);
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
          const autoDraftWinnerIds = standings
            .filter((s) => s.rank === 1)
            .map((s) => s.playerId);
          const finSettings: RoomSettings = {
            ...settings,
            draftPicks: nextDraftPicks,
            draftStandings: standings,
            lobbyWins: awardLobbyWinners(settings.lobbyWins, autoDraftWinnerIds),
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
        if (room.status !== "PLAYING" || !isDeductionMode) {
          return NextResponse.json(
            { error: "Ronde deduksi tidak sedang aktif." },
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
            const [createdMessage, updatedRoom] = await Promise.all([
              insertRoomMessageWithSync({
                id: msgId,
                senderId: me.id,
                kind: "system",
                body: `${me.nickname} menyebut Kata Terlarang "${violatedWord}" dan kehilangan giliran!`,
              }),
              nextId
                ? (sql`
                    UPDATE rooms
                    SET active_turn_player_id = ${nextId},
                        turn_started_at = NOW(),
                        state_version = state_version + 1,
                        updated_at = NOW()
                    WHERE code = ${code}
                    RETURNING state_version, active_turn_player_id, turn_started_at
                  ` as unknown as Promise<
                    Array<{
                      state_version: number;
                      active_turn_player_id: string | null;
                      turn_started_at: unknown;
                    }>
                  >)
                : bumpVersion().then((sv) =>
                    sv !== null
                      ? [
                          {
                            state_version: sv,
                            active_turn_player_id: room.active_turn_player_id,
                            turn_started_at: null,
                          },
                        ]
                      : []
                  ),
            ]);
            const rRow = updatedRoom[0];
            return NextResponse.json({
              ok: false,
              tabooViolation: violatedWord,
              error: `Kamu menyebut Kata Terlarang "${violatedWord}"! Giliranmu hangus.`,
              stateVersion: rRow?.state_version ?? null,
              activeTurnPlayerId:
                rRow?.active_turn_player_id ??
                (nextId ?? room.active_turn_player_id),
              turnStartedAt: toIsoSafe(rRow?.turn_started_at),
              serverNow: new Date().toISOString(),
              createdMessage,
            });
          }
        }

        const msgId = `msg_${crypto.randomUUID()}`;
        const nextActive =
          rhythmMode === "turn-based"
            ? (room.active_turn_player_id ?? me.id)
            : me.id;
        const [createdMessage, updatedRoomRows] = await Promise.all([
          insertRoomMessageWithSync({
            id: msgId,
            senderId: me.id,
            kind: "question",
            body: text,
          }),
          sql`
            UPDATE rooms
            SET active_turn_player_id = ${nextActive},
                turn_started_at = NOW(),
                state_version = state_version + 1,
                updated_at = NOW()
            WHERE code = ${code}
            RETURNING state_version, active_turn_player_id, turn_started_at
          ` as unknown as Promise<
            Array<{
              state_version: number;
              active_turn_player_id: string | null;
              turn_started_at: unknown;
            }>
          >,
        ]);
        const rRow = updatedRoomRows[0];
        return NextResponse.json({
          ok: true,
          stateVersion: rRow?.state_version ?? null,
          activeTurnPlayerId: rRow?.active_turn_player_id ?? nextActive,
          turnStartedAt: toIsoSafe(rRow?.turn_started_at),
          serverNow: new Date().toISOString(),
          createdMessage,
        });
      }

      case "vote_message": {
        if (room.status !== "PLAYING" || !isDeductionMode) {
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

        type VoteRow = {
          id: string;
          sender_player_id: string;
          body: string;
          kind: "question" | "guess" | "system" | "chat";
          votes: Record<string, string> | null;
          created_at: unknown;
          sync_at?: string | null;
        };

        let voteRows: VoteRow[];
        try {
          voteRows = (await sql`
            UPDATE room_messages
            SET votes = jsonb_set(
                  COALESCE(votes, '{}'::jsonb),
                  ARRAY[${me.id}],
                  to_jsonb(${vote}::text),
                  true
                ),
                updated_at = NOW()
            WHERE id = ${messageId}
              AND room_code = ${code}
              AND sender_player_id <> ${me.id}
            RETURNING id, sender_player_id, body, kind, votes, created_at,
                      to_char(COALESCE(updated_at, created_at) AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS sync_at
          `) as VoteRow[];
        } catch (colErr) {
          if (isPgUndefinedColumn(colErr)) {
            voteRows = (await sql`
              UPDATE room_messages
              SET votes = jsonb_set(
                    COALESCE(votes, '{}'::jsonb),
                    ARRAY[${me.id}],
                    to_jsonb(${vote}::text),
                    true
                  )
              WHERE id = ${messageId}
                AND room_code = ${code}
                AND sender_player_id <> ${me.id}
              RETURNING id, sender_player_id, body, kind, votes, created_at
            `) as VoteRow[];
          } else {
            throw colErr;
          }
        }

        const msg = voteRows[0];
        if (!msg) {
          const checkRows = (await sql`
            SELECT sender_player_id
            FROM room_messages
            WHERE id = ${messageId} AND room_code = ${code}
            LIMIT 1
          `) as Array<{ sender_player_id: string }>;
          if (!checkRows[0]) {
            return NextResponse.json(
              { error: "Pertanyaan tidak ditemukan." },
              { status: 404 }
            );
          }
          return NextResponse.json(
            { error: "Tidak bisa menjawab pertanyaanmu sendiri." },
            { status: 400 }
          );
        }

        const mergedVotes = msg.votes ?? {};
        const maxLives = Number(settings.maxLives ?? 3);
        const shouldAdvanceTurn = computeVoteTurnAdvance({
          rhythmMode,
          gameMode: settings.gameMode,
          totalPlayers: players.length,
          messageSenderId: msg.sender_player_id,
          activeTurnPlayerId: room.active_turn_player_id,
          votes: mergedVotes,
        });
        const nextTurnId = shouldAdvanceTurn
          ? getNextPlayableId(room.active_turn_player_id, maxLives)
          : null;

        let stateVersion: number | null = null;
        let activeTurnPlayerId: string | null = room.active_turn_player_id;
        let turnStartedAt: string | null = null;
        if (nextTurnId) {
          const rRows = (await sql`
            UPDATE rooms
            SET active_turn_player_id = ${nextTurnId},
                turn_started_at = NOW(),
                state_version = state_version + 1,
                updated_at = NOW()
            WHERE code = ${code}
            RETURNING state_version, active_turn_player_id, turn_started_at
          `) as Array<{
            state_version: number;
            active_turn_player_id: string | null;
            turn_started_at: unknown;
          }>;
          stateVersion = rRows[0]?.state_version ?? null;
          activeTurnPlayerId = rRows[0]?.active_turn_player_id ?? nextTurnId;
          turnStartedAt = toIsoSafe(rRows[0]?.turn_started_at);
        } else {
          stateVersion = await bumpVersion();
        }

        return NextResponse.json({
          ok: true,
          stateVersion,
          activeTurnPlayerId,
          turnStartedAt,
          serverNow: new Date().toISOString(),
          updatedMessage: {
            id: msg.id,
            senderPlayerId: msg.sender_player_id,
            senderName:
              players.find((p) => p.id === msg.sender_player_id)?.nickname ??
              "Sistem",
            kind: msg.kind,
            body: msg.body,
            votes: mergedVotes,
            createdAt: toIsoSafe(msg.created_at) ?? new Date().toISOString(),
            syncAt: msg.sync_at ?? null,
          },
        });
      }

      case "submit_guess": {
        if (room.status !== "PLAYING" || !isDeductionMode) {
          return NextResponse.json(
            { error: "Ronde tebak identitas tidak sedang berlangsung." },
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
          SELECT assigner_player_id, character_id
          FROM room_assignments
          WHERE room_code = ${code} AND target_player_id = ${me.id}
          LIMIT 1
        `) as Array<{ assigner_player_id: string; character_id: string }>;

        const secretRow = secretRows[0];
        if (!secretRow) {
          return NextResponse.json(
            { error: "Kartu rahasia belum di-assign." },
            { status: 404 }
          );
        }

        const secretChar = (
          await getCharactersByIds([secretRow.character_id])
        ).get(secretRow.character_id);
        if (!secretChar) {
          return NextResponse.json(
            { error: "Data karakter rahasia tidak ditemukan." },
            { status: 404 }
          );
        }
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
            await invalidateLeaderboardCache();
          }

          const msgId = `msg_${crypto.randomUUID()}`;
          const scoreTag =
            reward.points > 0
              ? ` · +${reward.points} pt`
              : reward.reason
                ? ` · ${reward.reason}`
                : "";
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
            const roundWinnerIds =
              nextRank === 1
                ? [me.id]
                : players
                    .filter((p) => p.finished_rank === 1)
                    .map((p) => p.id);
            updatedSettings = {
              ...updatedSettings,
              lobbyWins: awardLobbyWinners(
                updatedSettings.lobbyWins,
                roundWinnerIds
              ),
            };
          }

          const [createdMessage, updatedRoomRows] = await Promise.all([
            insertRoomMessageWithSync({
              id: msgId,
              senderId: me.id,
              kind: "system",
              body: `${me.nickname} berhasil membuka segel identitasnya (Juara #${nextRank}${scoreTag})!`,
            }),
            shouldFinish
              ? (sql`
                  UPDATE rooms
                  SET status = 'FINISHED',
                      settings = ${JSON.stringify(updatedSettings)}::jsonb,
                      state_version = state_version + 1,
                      updated_at = NOW()
                  WHERE code = ${code}
                  RETURNING state_version, active_turn_player_id, turn_started_at
                ` as unknown as Promise<
                  Array<{
                    state_version: number;
                    active_turn_player_id: string | null;
                    turn_started_at: unknown;
                  }>
                >)
              : (sql`
                  UPDATE rooms
                  SET active_turn_player_id = ${remainingPlayable[0].id},
                      settings = ${JSON.stringify(updatedSettings)}::jsonb,
                      turn_started_at = NOW(),
                      state_version = state_version + 1,
                      updated_at = NOW()
                  WHERE code = ${code}
                  RETURNING state_version, active_turn_player_id, turn_started_at
                ` as unknown as Promise<
                  Array<{
                    state_version: number;
                    active_turn_player_id: string | null;
                    turn_started_at: unknown;
                  }>
                >),
          ]);

          if (shouldFinish) {
            await syncTournamentAndInvalidate();
          }

          const solveSec =
            playingStartedAtMs && Number.isFinite(playingStartedAtMs)
              ? Math.round((nowMs - playingStartedAtMs) / 1000)
              : 0;
          const flawless = maxLives === 0 || me.lives_remaining >= maxLives;
          const capturedUserId = me.user_id;
          scheduleAfter(async () => {
            await Promise.allSettled([
              recordCharacterOutcome(secretChar.id, "solved", solveSec),
              capturedUserId
                ? (async () => {
                    const uRows = (await sql`
                      SELECT profile_config FROM users WHERE id = ${capturedUserId} LIMIT 1
                    `) as Array<{ profile_config: Record<string, unknown> | null }>;
                    const currentCfg = uRows[0]?.profile_config ?? undefined;
                    const nextProgCfg = applyCharacterSolveToProfileConfig(
                      currentCfg,
                      secretChar,
                      { flawlessWin: flawless }
                    );
                    const nextMatches = prependRecentMatch(
                      extractRecentMatches(currentCfg),
                      {
                        id: `m_${crypto.randomUUID().slice(0, 12)}`,
                        roomCode: code,
                        characterName: secretChar.name,
                        characterOrigin: secretChar.origin,
                        characterImageUrl: secretChar.imageUrl,
                        rank: nextRank,
                        points: reward.points,
                        outcome: "won",
                        playedAt: new Date().toISOString(),
                      }
                    );
                    const mergedCfg = {
                      ...nextProgCfg,
                      _recentMatches: nextMatches,
                    };
                    await sql`
                      UPDATE users
                      SET profile_config = ${JSON.stringify(mergedCfg)}::jsonb,
                          updated_at = NOW()
                      WHERE id = ${capturedUserId}
                    `;
                  })()
                : Promise.resolve(),
            ]);
          });

          const rRow = updatedRoomRows[0];
          return NextResponse.json({
            matched: true,
            finishedRank: nextRank,
            awardedPoints: reward.points,
            unrankedReason: reward.reason,
            revealedCharacter: secretChar,
            status: shouldFinish ? "FINISHED" : "PLAYING",
            stateVersion: rRow?.state_version ?? null,
            activeTurnPlayerId:
              rRow?.active_turn_player_id ??
              (shouldFinish ? room.active_turn_player_id : remainingPlayable[0].id),
            turnStartedAt: toIsoSafe(rRow?.turn_started_at),
            serverNow: new Date(nowMs).toISOString(),
            createdMessage,
          });
        }

        // Wrong guess
        const nextLives =
          maxLives > 0 ? Math.max(0, me.lives_remaining - 1) : me.lives_remaining;
        const msgId = `msg_${crypto.randomUUID()}`;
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

        const reverseResponderWon =
          stillPlayable.length === 0 &&
          settings.gameMode === "reverse" &&
          settings.responderPlayerId &&
          !players.some((p) => p.finished_rank === 1);
        const currPlayableIdx = stillPlayable.findIndex((p) => p.id === me.id);
        const nextTurnPlayer =
          stillPlayable.length > 0 &&
          rhythmMode === "turn-based" &&
          room.active_turn_player_id === me.id
            ? currPlayableIdx === -1
              ? stillPlayable[0]
              : stillPlayable[(currPlayableIdx + 1) % stillPlayable.length]
            : null;
        const finSettings =
          stillPlayable.length === 0
            ? {
                ...settings,
                lobbyWins: awardLobbyWinners(
                  settings.lobbyWins,
                  reverseResponderWon && settings.responderPlayerId
                    ? [settings.responderPlayerId]
                    : players.filter((p) => p.finished_rank === 1).map((p) => p.id)
                ),
              }
            : null;

        const [, createdMessage, roomUpdateResult] = await Promise.all([
          sql`
            UPDATE room_players SET lives_remaining = ${nextLives} WHERE id = ${me.id}
          `,
          insertRoomMessageWithSync({
            id: msgId,
            senderId: me.id,
            kind: "guess",
            body: `Menebak: "${guessText}" (Belum tepat)`,
          }),
          stillPlayable.length === 0
            ? (async () => {
                if (reverseResponderWon && settings.responderPlayerId) {
                  await sql`
                    UPDATE room_players SET finished_rank = 1 WHERE id = ${settings.responderPlayerId}
                  `;
                }
                const rows = (await sql`
                  UPDATE rooms
                  SET status = 'FINISHED',
                      settings = ${JSON.stringify(finSettings)}::jsonb,
                      state_version = state_version + 1,
                      updated_at = NOW()
                  WHERE code = ${code}
                  RETURNING state_version, active_turn_player_id, turn_started_at
                `) as Array<{
                  state_version: number;
                  active_turn_player_id: string | null;
                  turn_started_at: unknown;
                }>;
                await syncTournamentAndInvalidate();
                return rows;
              })()
            : nextTurnPlayer
              ? (sql`
                  UPDATE rooms
                  SET active_turn_player_id = ${nextTurnPlayer.id},
                      turn_started_at = NOW(),
                      state_version = state_version + 1,
                      updated_at = NOW()
                  WHERE code = ${code}
                  RETURNING state_version, active_turn_player_id, turn_started_at
                ` as unknown as Promise<
                  Array<{
                    state_version: number;
                    active_turn_player_id: string | null;
                    turn_started_at: unknown;
                  }>
                >)
              : bumpVersion().then((sv) =>
                  sv !== null
                    ? [
                        {
                          state_version: sv,
                          active_turn_player_id: room.active_turn_player_id,
                          turn_started_at: null,
                        },
                      ]
                    : []
                ),
        ]);

        if (maxLives > 0 && nextLives === 0) {
          scheduleAfter(async () => {
            await Promise.allSettled([
              recordCharacterOutcome(secretChar.id, "wrong"),
              recordUserMatchHistory(me.user_id, {
                roomCode: code,
                characterName: secretChar.name,
                characterOrigin: secretChar.origin,
                characterImageUrl: secretChar.imageUrl,
                rank: null,
                points: 0,
                outcome: "eliminated",
              }),
            ]);
          });
        }

        const rRow = roomUpdateResult[0];
        return NextResponse.json({
          matched: false,
          livesRemaining: nextLives,
          status: stillPlayable.length === 0 ? "FINISHED" : "PLAYING",
          stateVersion: rRow?.state_version ?? null,
          activeTurnPlayerId:
            rRow?.active_turn_player_id ??
            (nextTurnPlayer?.id ?? room.active_turn_player_id),
          turnStartedAt: toIsoSafe(rRow?.turn_started_at),
          serverNow: new Date().toISOString(),
          createdMessage,
        });
      }

      case "skip_turn": {
        const isActiveTurnPlayer = room.active_turn_player_id === me.id;
        if (
          (!isHost && !isActiveTurnPlayer) ||
          room.status !== "PLAYING" ||
          !isDeductionMode
        ) {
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

        const rRows = (await sql`
          UPDATE rooms
          SET active_turn_player_id = ${nextPlayerId},
              turn_started_at = NOW(),
              state_version = state_version + 1,
              updated_at = NOW()
          WHERE code = ${code}
          RETURNING state_version, active_turn_player_id, turn_started_at
        `) as Array<{
          state_version: number;
          active_turn_player_id: string | null;
          turn_started_at: unknown;
        }>;
        const rRow = rRows[0];
        return NextResponse.json({
          ok: true,
          stateVersion: rRow?.state_version ?? null,
          activeTurnPlayerId: rRow?.active_turn_player_id ?? nextPlayerId,
          turnStartedAt: toIsoSafe(rRow?.turn_started_at),
          serverNow: new Date().toISOString(),
        });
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
        const maxLives = Number(settings.maxLives ?? 3);

        if (room.status === "ASSIGNING") {
          const cleanSettings = clearRoundSettings(settings);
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
                  settings = ${JSON.stringify(cleanSettings)}::jsonb,
                  active_turn_player_id = NULL,
                  turn_started_at = NULL,
                  state_version = state_version + 1,
                  updated_at = NOW()
              WHERE code = ${code}
            `,
          ]);
        } else if (room.status === "PLAYING") {
          const handledParty = await applyPartyPlayerRemoval(
            targetId,
            room.host_player_id
          );
          if (handledParty) {
            return NextResponse.json({ ok: true });
          }

          const mustFinish =
            (settings.gameMode === "reverse" &&
              targetId === settings.responderPlayerId) ||
            remaining.length < 2;
          if (mustFinish) {
            const kickWinnerIds = remaining
              .filter((p) => p.finished_rank === 1)
              .map((p) => p.id);
            const finSettings: RoomSettings = {
              ...settings,
              lobbyWins: awardLobbyWinners(settings.lobbyWins, kickWinnerIds),
            };
            await sql`
              UPDATE rooms
              SET status = 'FINISHED',
                  settings = ${JSON.stringify(finSettings)}::jsonb,
                  active_turn_player_id = NULL,
                  turn_started_at = NULL,
                  state_version = state_version + 1,
                  updated_at = NOW()
              WHERE code = ${code}
            `;
            await syncTournamentAndInvalidate();
          } else if (room.active_turn_player_id === targetId) {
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
        } else {
          await bumpVersion();
        }
        return NextResponse.json({ ok: true });
      }

      case "forfeit": {
        if (room.status !== "PLAYING" || !isDeductionMode) {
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
          SELECT character_id
          FROM room_assignments
          WHERE room_code = ${code} AND target_player_id = ${me.id}
          LIMIT 1
        `) as Array<{ character_id: string }>;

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
          const reverseResponderWon =
            settings.gameMode === "reverse" &&
            settings.responderPlayerId &&
            !players.some((p) => p.finished_rank === 1);
          if (reverseResponderWon && settings.responderPlayerId) {
            await sql`
              UPDATE room_players SET finished_rank = 1 WHERE id = ${settings.responderPlayerId}
            `;
          }
          const forfeitWinnerIds =
            reverseResponderWon && settings.responderPlayerId
              ? [settings.responderPlayerId]
              : players.filter((p) => p.finished_rank === 1).map((p) => p.id);
          const finSettings: RoomSettings = {
            ...settings,
            lobbyWins: awardLobbyWinners(settings.lobbyWins, forfeitWinnerIds),
          };
          await sql`
            UPDATE rooms
            SET status = 'FINISHED',
                settings = ${JSON.stringify(finSettings)}::jsonb,
                state_version = state_version + 1,
                updated_at = NOW()
            WHERE code = ${code}
          `;
          await syncTournamentAndInvalidate();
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

        const forfeitedChar = secretRows[0]?.character_id
          ? ((await getCharactersByIds([secretRows[0].character_id])).get(
              secretRows[0].character_id
            ) ?? null)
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
        const cleanSettings = clearRoundSettings(settings);
        await Promise.all([
          sql`DELETE FROM room_assignments WHERE room_code = ${code}`,
          sql`DELETE FROM room_messages WHERE room_code = ${code}`,
          sql`
            UPDATE room_players
            SET has_assigned = FALSE, finished_rank = NULL, is_ready = FALSE, lives_remaining = ${maxLives}
            WHERE room_code = ${code} AND kicked_at IS NULL
          `,
          sql`
            UPDATE rooms
            SET status = 'LOBBY',
                settings = ${JSON.stringify(cleanSettings)}::jsonb,
                active_turn_player_id = NULL,
                turn_started_at = NULL,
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
          remaining.length === 0
            ? ""
            : isHost || !remaining.some((p) => p.id === room.host_player_id)
              ? remaining[0].id
              : room.host_player_id;
        const maxLives = Number(settings.maxLives ?? 3);

        if (room.status === "PLAYING") {
          const msgId = `msg_${crypto.randomUUID()}`;
          await sql`
            INSERT INTO room_messages (id, room_code, sender_player_id, kind, body)
            VALUES (${msgId}, ${code}, ${me.id}, 'system', ${`${me.nickname} keluar dari room.`})
          `;

          const handledParty = await applyPartyPlayerRemoval(me.id, nextHostId);
          if (handledParty) {
            return NextResponse.json({ ok: true, left: true });
          }

          const remainingPlayable = remaining.filter((p) => {
            if (
              settings.gameMode === "reverse" &&
              p.id === settings.responderPlayerId
            ) {
              return false;
            }
            if (p.finished_rank !== null) return false;
            if (p.lives_remaining < 0) return false;
            if (maxLives > 0 && p.lives_remaining <= 0) return false;
            return true;
          });

          const mustFinish =
            (settings.gameMode === "reverse" &&
              me.id === settings.responderPlayerId) ||
            remaining.length < 2 ||
            remainingPlayable.length === 0;

          if (mustFinish) {
            const tournamentWalkoverWinner =
              settings.tournamentId &&
              remaining.length === 1 &&
              !remaining.some((p) => p.finished_rank === 1)
                ? remaining[0].id
                : null;
            if (tournamentWalkoverWinner) {
              await sql`
                UPDATE room_players SET finished_rank = 1 WHERE id = ${tournamentWalkoverWinner}
              `;
            }
            const leaveWinnerIds = tournamentWalkoverWinner
              ? [tournamentWalkoverWinner]
              : remaining
                  .filter((p) => p.finished_rank === 1)
                  .map((p) => p.id);
            const finSettings: RoomSettings = {
              ...settings,
              lobbyWins: awardLobbyWinners(settings.lobbyWins, leaveWinnerIds),
            };
            await sql`
              UPDATE rooms
              SET status = 'FINISHED',
                  host_player_id = ${nextHostId},
                  settings = ${JSON.stringify(finSettings)}::jsonb,
                  active_turn_player_id = NULL,
                  turn_started_at = NULL,
                  state_version = state_version + 1,
                  updated_at = NOW()
              WHERE code = ${code}
            `;
            await syncTournamentAndInvalidate();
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
        } else if (room.status === "ASSIGNING") {
          const cleanSettings = clearRoundSettings(settings);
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
                  settings = ${JSON.stringify(cleanSettings)}::jsonb,
                  active_turn_player_id = NULL,
                  turn_started_at = NULL,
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
        const [createdMessage, stateVersion] = await Promise.all([
          insertRoomMessageWithSync({
            id: msgId,
            senderId: me.id,
            kind: "chat",
            body: text,
          }),
          bumpVersion(),
        ]);
        return NextResponse.json({
          ok: true,
          stateVersion,
          serverNow: new Date().toISOString(),
          createdMessage,
        });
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
        const rRows = (await sql`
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
          RETURNING state_version
        `) as Array<{ state_version: number }>;
        return NextResponse.json({
          ok: true,
          stateVersion: rRows[0]?.state_version ?? null,
          serverNow: new Date(nowMs).toISOString(),
          callout: { playerId: me.id, text: callout, at: nowMs },
        });
      }

      case "use_hint": {
        if (room.status !== "PLAYING" || !isDeductionMode) {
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
          SELECT character_id
          FROM room_assignments
          WHERE room_code = ${code} AND target_player_id = ${me.id}
          LIMIT 1
        `) as Array<{ character_id: string }>;
        const secretChar = secretRows[0]?.character_id
          ? (await getCharactersByIds([secretRows[0].character_id])).get(
              secretRows[0].character_id
            )
          : undefined;
        if (!secretChar) {
          return NextResponse.json(
            { error: "Kartu rahasia belum tersedia." },
            { status: 404 }
          );
        }
        const nameLower = secretChar.name.toLowerCase();
        const originLower = secretChar.origin.toLowerCase();
        const safeTraits = (
          Array.isArray(secretChar.traits) ? secretChar.traits : []
        ).filter((t) => {
          const tl = t.toLowerCase();
          return (
            tl.length >= 2 &&
            !nameLower.includes(tl) &&
            !originLower.includes(tl)
          );
        });
        const pickedTrait =
          safeTraits[0] ?? `${secretChar.categoryLabel} (${secretChar.mediaType})`;
        const hintText = `Ciri: ${pickedTrait}`;

        const rRows = (await sql`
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
          RETURNING state_version
        `) as Array<{ state_version: number }>;
        return NextResponse.json({
          ok: true,
          hint: hintText,
          stateVersion: rRows[0]?.state_version ?? null,
          serverNow: new Date().toISOString(),
        });
      }

      case "pokajan_draw":
      case "pokajan_discard":
      case "pokajan_call":
      case "pokajan_pass": {
        if (
          room.status !== "PLAYING" ||
          settings.gameMode !== "pokajan" ||
          !settings.pokajan
        ) {
          return NextResponse.json(
            { error: "Room tidak sedang dalam mode Pokajan." },
            { status: 409 }
          );
        }
        const cardUid =
          typeof body.cardUid === "string" ? body.cardUid.trim() : undefined;
        const step = stepPokajanAction(
          settings.pokajan,
          me.id,
          body.type,
          cardUid
        );
        if (!step.ok) {
          return NextResponse.json(
            { error: step.error },
            { status: step.status }
          );
        }

        let stateVersion: number | null = null;
        let turnStartedAt: string | null = null;

        if (step.finished) {
          const pkTopSeat = step.hydrated.seats
            .slice()
            .sort((a, b) => b.coins - a.coins)[0];
          const nextSettings: RoomSettings = {
            ...settings,
            pokajan: step.nextStored,
            ...(pkTopSeat && !pkTopSeat.isBot
              ? {
                  lobbyWins: awardLobbyWinners(settings.lobbyWins, [
                    pkTopSeat.seatId,
                  ]),
                }
              : {}),
          };
          const rankedHumans = step.hydrated.seats
            .filter((s) => !s.isBot)
            .slice()
            .sort((a, b) => b.coins - a.coins);
          const [rRows] = await Promise.all([
            sql`
              UPDATE rooms
              SET status = 'FINISHED',
                  settings = ${JSON.stringify(nextSettings)}::jsonb,
                  active_turn_player_id = NULL,
                  turn_started_at = NULL,
                  state_version = state_version + 1,
                  updated_at = NOW()
              WHERE code = ${code}
              RETURNING state_version
            ` as unknown as Promise<Array<{ state_version: number }>>,
            ...rankedHumans.map(
              (h, idx) =>
                sql`
                  UPDATE room_players
                  SET finished_rank = ${idx + 1}
                  WHERE id = ${h.seatId}
                `
            ),
          ]);
          stateVersion = rRows[0]?.state_version ?? null;
          scheduleAfter(async () => {
            await Promise.allSettled(
              rankedHumans.map((h, idx) => {
                const pRow = players.find((p) => p.id === h.seatId);
                return recordUserMatchHistory(pRow?.user_id ?? null, {
                  roomCode: code,
                  characterName: `Pokajan · ${step.hydrated.bonusCharacter.name}`,
                  characterOrigin: `${h.coins} Koin Akhir`,
                  characterImageUrl: step.hydrated.bonusCharacter.imageUrl,
                  rank: idx + 1,
                  points: 0,
                  outcome: idx === 0 ? "won" : "eliminated",
                });
              })
            );
          });
        } else {
          const rRows = (await sql`
            UPDATE rooms
            SET settings = jsonb_set(
                  COALESCE(settings, '{}'::jsonb),
                  '{pokajan}',
                  ${JSON.stringify(step.nextStored)}::jsonb,
                  true
                ),
                active_turn_player_id = ${step.nextActiveTurnPlayerId},
                turn_started_at = NOW(),
                state_version = state_version + 1,
                updated_at = NOW()
            WHERE code = ${code}
            RETURNING state_version, turn_started_at
          `) as Array<{ state_version: number; turn_started_at: unknown }>;
          stateVersion = rRows[0]?.state_version ?? null;
          turnStartedAt = toIsoSafe(rRows[0]?.turn_started_at);
        }

        return NextResponse.json({
          ok: true,
          status: step.finished ? "FINISHED" : "PLAYING",
          stateVersion,
          activeTurnPlayerId: step.finished ? null : step.nextActiveTurnPlayerId,
          turnStartedAt: step.finished ? null : turnStartedAt,
          serverNow: new Date().toISOString(),
          pokajan: buildSanitizedPokajanDTO(
            step.hydrated,
            me.id,
            step.finished
          ),
        });
      }

      case "impostor_clue":
      case "impostor_vote": {
        if (
          room.status !== "PLAYING" ||
          settings.gameMode !== "impostor" ||
          !settings.impostor
        ) {
          return NextResponse.json(
            { error: "Room tidak sedang dalam mode Undercover." },
            { status: 409 }
          );
        }
        const step = stepImpostorAction(settings.impostor, me.id, body.type, {
          clue: typeof body.clue === "string" ? body.clue : undefined,
          targetSeatId:
            typeof body.targetSeatId === "string"
              ? body.targetSeatId
              : undefined,
        });
        if (!step.ok) {
          return NextResponse.json(
            { error: step.error },
            { status: step.status }
          );
        }

        let stateVersion: number | null = null;
        if (step.finished) {
          const impWon = step.nextState.winner === "IMPOSTORS";
          const humanSeats = step.nextState.seats.filter((s) => !s.isBot);
          const impWinnerIds = humanSeats
            .filter((hs) => {
              const isImp = step.nextState.impostorIds.includes(hs.seatId);
              return (impWon && isImp) || (!impWon && !isImp);
            })
            .map((hs) => hs.seatId);
          const nextSettings: RoomSettings = {
            ...settings,
            impostor: step.nextState,
            ...(impWinnerIds.length > 0
              ? {
                  lobbyWins: awardLobbyWinners(
                    settings.lobbyWins,
                    impWinnerIds
                  ),
                }
              : {}),
          };
          const [rRows] = await Promise.all([
            sql`
              UPDATE rooms
              SET status = 'FINISHED',
                  settings = ${JSON.stringify(nextSettings)}::jsonb,
                  active_turn_player_id = NULL,
                  turn_started_at = NULL,
                  state_version = state_version + 1,
                  updated_at = NOW()
              WHERE code = ${code}
              RETURNING state_version
            ` as unknown as Promise<Array<{ state_version: number }>>,
            ...humanSeats.map((hs) => {
              const isImp = step.nextState.impostorIds.includes(hs.seatId);
              const didWin = (impWon && isImp) || (!impWon && !isImp);
              const rank = didWin ? 1 : 2;
              return sql`
                UPDATE room_players
                SET finished_rank = ${rank}
                WHERE id = ${hs.seatId}
              `;
            }),
          ]);
          stateVersion = rRows[0]?.state_version ?? null;
          scheduleAfter(async () => {
            await Promise.allSettled(
              humanSeats.map((hs) => {
                const isImp = step.nextState.impostorIds.includes(hs.seatId);
                const didWin = (impWon && isImp) || (!impWon && !isImp);
                const rank = didWin ? 1 : 2;
                const myCard = isImp
                  ? step.nextState.impostor
                  : step.nextState.civilian;
                const pRow = players.find((p) => p.id === hs.seatId);
                return recordUserMatchHistory(pRow?.user_id ?? null, {
                  roomCode: code,
                  characterName: `${myCard.name} · ${isImp ? "Undercover" : "Civilian"}`,
                  characterOrigin: myCard.origin,
                  characterImageUrl: myCard.imageUrl,
                  rank,
                  points: 0,
                  outcome: didWin ? "won" : "eliminated",
                });
              })
            );
          });
        } else {
          const rRows = (await sql`
            UPDATE rooms
            SET settings = jsonb_set(
                  COALESCE(settings, '{}'::jsonb),
                  '{impostor}',
                  ${JSON.stringify(step.nextState)}::jsonb,
                  true
                ),
                state_version = state_version + 1,
                updated_at = NOW()
            WHERE code = ${code}
            RETURNING state_version
          `) as Array<{ state_version: number }>;
          stateVersion = rRows[0]?.state_version ?? null;
        }

        return NextResponse.json({
          ok: true,
          status: step.finished ? "FINISHED" : "PLAYING",
          stateVersion,
          serverNow: new Date().toISOString(),
          impostor: buildSanitizedImpostorDTO(
            step.nextState,
            me.id,
            step.finished
          ),
        });
      }

      case "trivia_guess":
      case "trivia_reveal_clue":
      case "trivia_next": {
        if (
          room.status !== "PLAYING" ||
          settings.gameMode !== "trivia" ||
          !settings.trivia
        ) {
          return NextResponse.json(
            { error: "Room tidak sedang dalam mode Speed Trivia." },
            { status: 409 }
          );
        }
        const step = stepTriviaAction(
          settings.trivia,
          me.id,
          isHost,
          body.type,
          typeof body.guess === "string" ? body.guess : undefined
        );
        if (!step.ok) {
          return NextResponse.json(
            { error: step.error },
            { status: step.status }
          );
        }

        const nowMs = Date.now();
        let rawStateVersion: number | null = null;
        if (step.finished) {
          const ranked = step.nextState.scores
            .slice()
            .sort(
              (a, b) => b.score - a.score || b.solvedCount - a.solvedCount
            );
          const nextSettings: RoomSettings = {
            ...settings,
            trivia: step.nextState,
            ...(ranked[0]
              ? {
                  lobbyWins: awardLobbyWinners(settings.lobbyWins, [
                    ranked[0].playerId,
                  ]),
                }
              : {}),
          };
          const lastQ =
            step.nextState.questions[step.nextState.questions.length - 1];
          const [rRows] = await Promise.all([
            sql`
              UPDATE rooms
              SET status = 'FINISHED',
                  settings = ${JSON.stringify(nextSettings)}::jsonb,
                  active_turn_player_id = NULL,
                  turn_started_at = NULL,
                  state_version = state_version + 1,
                  updated_at = NOW()
              WHERE code = ${code}
              RETURNING state_version
            ` as unknown as Promise<Array<{ state_version: number }>>,
            ...ranked.map(
              (sc, idx) =>
                sql`
                  UPDATE room_players
                  SET finished_rank = ${idx + 1}
                  WHERE id = ${sc.playerId}
                `
            ),
          ]);
          rawStateVersion = rRows[0]?.state_version ?? null;
          scheduleAfter(async () => {
            await Promise.allSettled([
              step.solvedCharacter
                ? recordCharacterOutcome(step.solvedCharacter.id, "solved", 15)
                : Promise.resolve(),
              ...ranked.map((sc, idx) => {
                const pRow = players.find((p) => p.id === sc.playerId);
                return recordUserMatchHistory(pRow?.user_id ?? null, {
                  roomCode: code,
                  characterName: `Speed Trivia · ${sc.score} Skor`,
                  characterOrigin: `${sc.solvedCount}/${step.nextState.totalQuestions} Terjawab`,
                  characterImageUrl: lastQ?.imageUrl,
                  rank: idx + 1,
                  points: 0,
                  outcome: idx === 0 ? "won" : "eliminated",
                });
              }),
            ]);
          });
        } else {
          const rRows = (await sql`
            UPDATE rooms
            SET settings = jsonb_set(
                  COALESCE(settings, '{}'::jsonb),
                  '{trivia}',
                  ${JSON.stringify(step.nextState)}::jsonb,
                  true
                ),
                state_version = state_version + 1,
                updated_at = NOW()
            WHERE code = ${code}
            RETURNING state_version
          `) as Array<{ state_version: number }>;
          rawStateVersion = rRows[0]?.state_version ?? null;
          if (step.solvedCharacter) {
            const solvedId = step.solvedCharacter.id;
            scheduleAfter(async () => {
              await recordCharacterOutcome(solvedId, "solved", 15);
            });
          }
        }

        const triviaTimePhase =
          !step.finished && step.nextState.questionStartedAtMs > 0
            ? computeEffectiveTriviaStage(step.nextState, nowMs) * 2 +
              (nowMs - step.nextState.questionStartedAtMs >=
              TRIVIA_ROUND_SKIP_ALLOW_MS
                ? 1
                : 0)
            : 0;
        const effectiveStateVersion =
          !step.finished && rawStateVersion !== null
            ? rawStateVersion * 16 + triviaTimePhase
            : rawStateVersion;

        return NextResponse.json({
          ok: true,
          status: step.finished ? "FINISHED" : "PLAYING",
          stateVersion: effectiveStateVersion,
          serverNow: new Date(nowMs).toISOString(),
          correct: step.correct,
          pointsAwarded: step.pointsAwarded,
          trivia: buildSanitizedTriviaDTO(step.nextState, me.id, nowMs),
        });
      }

      case "rematch": {
        if (!isHost) {
          return NextResponse.json(
            { error: "Hanya Host yang bisa memulai ulang ke Lobby." },
            { status: 403 }
          );
        }
        const maxLives = Number(settings.maxLives ?? 3);
        const cleanSettings = clearRoundSettings(settings);
        await Promise.all([
          sql`DELETE FROM room_assignments WHERE room_code = ${code}`,
          sql`DELETE FROM room_messages WHERE room_code = ${code}`,
          sql`
            UPDATE room_players
            SET has_assigned = FALSE, finished_rank = NULL, is_ready = FALSE, lives_remaining = ${maxLives}
            WHERE room_code = ${code} AND kicked_at IS NULL
          `,
          sql`
            UPDATE rooms
            SET status = 'LOBBY',
                settings = ${JSON.stringify(cleanSettings)}::jsonb,
                active_turn_player_id = NULL,
                turn_started_at = NULL,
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
  } catch (err) {
    console.error("[POST /api/rooms/[code]/action]", err);
    return NextResponse.json(
      { error: "Gagal memproses aksi room." },
      { status: 500 }
    );
  }
}
