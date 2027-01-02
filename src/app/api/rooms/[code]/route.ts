import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getCurrentUserLight } from "@/lib/auth";
import { getCharactersByIds, getSql } from "@/lib/db";
import {
  awardLobbyWinners,
  DEFAULT_TURN_TIMER,
  hashSessionToken,
  normalizeAllowedCategories,
  normalizeAllowedCharacterIds,
  type RoomCategoryPackId,
} from "@/lib/room-helpers";
import {
  isValidRoomGameMode,
  type DraftStanding,
  type RoomGameMode,
} from "@/lib/draft-battle";
import type { StoredPokajanState } from "@/lib/pokajan-engine";
import {
  advancePokajanOnTimeout,
  buildSanitizedPokajanDTO,
} from "@/lib/modes/pokajan-mode";
import {
  buildSanitizedImpostorDTO,
  type ImpostorRoomState,
} from "@/lib/modes/impostor-mode";
import {
  buildSanitizedTriviaDTO,
  computeEffectiveTriviaStage,
  TRIVIA_ROUND_SKIP_ALLOW_MS,
  type TriviaRoomState,
} from "@/lib/modes/trivia-mode";
import { sanitizeGrantedTitleColor } from "@/lib/profile-badges";
import { sanitizeBannerUrl } from "@/lib/safe-bbcode-parser";
import type { PreviewCharacter } from "@/data/preview-data";

const ONLINE_WINDOW_MS = 35_000;
const HEARTBEAT_WRITE_INTERVAL_MS = 20_000;
const ISO_TIMESTAMP_RE =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/;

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
  assignmentMap?: Record<string, string>;
  playerLastSeen?: Record<string, number>;
  lobbyWins?: Record<string, number>;
  callouts?: Record<string, { text: string; at: number }>;
  playerHints?: Record<string, string>;
}

interface DbPlayerRow {
  id: string;
  user_id: string | null;
  nickname: string;
  sigil_id: string;
  session_token_hash: string;
  lives_remaining: number;
  is_ready: boolean;
  has_assigned: boolean;
  finished_rank: number | null;
  kicked_at: string | null;
  last_seen_at?: string | null;
  username_slug: string | null;
  granted_title: string | null;
  granted_title_color: string | null;
  wins: number | null;
  banner_id: string | null;
  banner_image_url: string | null;
  avatar_image_url: string | null;
  accent_color: string | null;
}

export async function GET(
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
  const rawVersion = request.nextUrl.searchParams.get("v");
  const clientVersion =
    rawVersion !== null && /^\d+$/.test(rawVersion)
      ? Number.parseInt(rawVersion, 10)
      : null;
  const rawAfter = request.nextUrl.searchParams.get("after")?.trim() ?? "";
  const afterMs = rawAfter ? Date.parse(rawAfter) : NaN;
  const validAfterIso =
    rawAfter && Number.isFinite(afterMs)
      ? ISO_TIMESTAMP_RE.test(rawAfter)
        ? rawAfter
        : new Date(afterMs).toISOString()
      : null;

  try {
    // Stage 1: Ultra-lean ~110-byte metadata check (zero settings JSONB transferred on unchanged polls)
    const roomMetas = (await sql`
      SELECT code, status, host_player_id, state_version, active_turn_player_id, turn_started_at,
             COALESCE((settings->>'turnTimer')::int, ${DEFAULT_TURN_TIMER}) AS turn_timer_sec,
             COALESCE(settings->>'rhythm', 'turn-based') AS rhythm_mode,
             COALESCE(settings->>'gameMode', 'classic') AS game_mode_hint,
             settings->>'playingStartedAt' AS playing_started_at,
             COALESCE((settings->'trivia'->>'questionStartedAtMs')::bigint, 0) AS trivia_started_ms,
             COALESCE((settings->'trivia'->>'manualStage')::int, 1) AS trivia_manual_stage
      FROM rooms
      WHERE code = ${code}
      LIMIT 1
    `) as Array<{
      code: string;
      status: "LOBBY" | "ASSIGNING" | "PLAYING" | "FINISHED";
      host_player_id: string;
      state_version: number;
      active_turn_player_id: string | null;
      turn_started_at: string | null;
      turn_timer_sec: number;
      rhythm_mode: string;
      game_mode_hint: string;
      playing_started_at: string | null;
      trivia_started_ms: string | number;
      trivia_manual_stage: number;
    }>;

    const roomMeta = roomMetas[0];
    if (!roomMeta) {
      return NextResponse.json(
        { error: `Room "${code}" tidak ditemukan.` },
        { status: 404 }
      );
    }

    const nowMs = Date.now();
    const turnTimerSec = Number(roomMeta.turn_timer_sec ?? DEFAULT_TURN_TIMER);
    const rhythmMode = roomMeta.rhythm_mode ?? "turn-based";
    const turnStartedMs = roomMeta.turn_started_at
      ? Date.parse(roomMeta.turn_started_at)
      : NaN;
    const isTurnExpired =
      roomMeta.status === "PLAYING" &&
      (rhythmMode === "turn-based" || roomMeta.game_mode_hint === "pokajan") &&
      turnTimerSec > 0 &&
      Number.isFinite(turnStartedMs) &&
      nowMs - turnStartedMs >= turnTimerSec * 1000;
    const isHeartbeatPoll = request.nextUrl.searchParams.get("hb") === "1";
    const isSpectateRequested =
      request.nextUrl.searchParams.get("spectate") === "1";
    const skipMessages = request.nextUrl.searchParams.get("msgs") === "0";
    const isPokajanPlaying =
      roomMeta.status === "PLAYING" && roomMeta.game_mode_hint === "pokajan";
    const tokenHash = playerToken ? hashSessionToken(playerToken) : "";

    const isTriviaActive =
      roomMeta.status === "PLAYING" && roomMeta.game_mode_hint === "trivia";

    // Encode time-derived Trivia clue stage (1..4) and skip unlock (0..1) into the version
    // returned to clients so unchanged 2s polls hit the ~85-byte fast path (~85% egress cut)
    // while stage transitions at 10s/20s/30s/35s automatically trigger a full refresh.
    const triviaStartedMs = Number(roomMeta.trivia_started_ms ?? 0);
    const triviaTimePhase =
      isTriviaActive && triviaStartedMs > 0
        ? computeEffectiveTriviaStage(
            {
              manualStage: Number(roomMeta.trivia_manual_stage ?? 1),
              questionStartedAtMs: triviaStartedMs,
            },
            nowMs
          ) *
            2 +
          (nowMs - triviaStartedMs >= TRIVIA_ROUND_SKIP_ALLOW_MS ? 1 : 0)
        : 0;
    const effectiveStateVersion = isTriviaActive
      ? roomMeta.state_version * 16 + triviaTimePhase
      : roomMeta.state_version;

    // Fast path: if client already holds this exact effectiveStateVersion, skip all heavy JSONB & JOIN queries
    if (
      (playerToken || isSpectateRequested) &&
      clientVersion !== null &&
      effectiveStateVersion === clientVersion &&
      !isTurnExpired
    ) {
      if (isHeartbeatPoll && tokenHash) {
        try {
          await sql`
            UPDATE room_players
            SET last_seen_at = NOW()
            WHERE room_code = ${code}
              AND kicked_at IS NULL
              AND session_token_hash = ${tokenHash}
              AND (last_seen_at IS NULL OR last_seen_at <= NOW() - INTERVAL '20 seconds')
          `;
        } catch (hbErr) {
          if (isPgUndefinedColumn(hbErr)) {
            await sql`
              UPDATE rooms r
              SET settings = jsonb_set(
                jsonb_set(
                  COALESCE(r.settings, '{}'::jsonb),
                  '{playerLastSeen}',
                  COALESCE(r.settings->'playerLastSeen', '{}'::jsonb),
                  true
                ),
                ARRAY['playerLastSeen', rp.id],
                to_jsonb(${nowMs}::bigint),
                true
              )
              FROM room_players rp
              WHERE r.code = ${code}
                AND rp.room_code = r.code
                AND rp.kicked_at IS NULL
                AND rp.session_token_hash = ${tokenHash}
                AND COALESCE((r.settings->'playerLastSeen'->>rp.id)::bigint, 0) <= ${nowMs - HEARTBEAT_WRITE_INTERVAL_MS}
            `;
          } else {
            throw hbErr;
          }
        }
      }
      return NextResponse.json({
        unchanged: true,
        stateVersion: effectiveStateVersion,
        serverNow: new Date(nowMs).toISOString(),
      });
    }

    const needAssignments =
      roomMeta.status !== "LOBBY" &&
      roomMeta.game_mode_hint !== "pokajan" &&
      roomMeta.game_mode_hint !== "impostor" &&
      roomMeta.game_mode_hint !== "trivia";

    const playingStartedMs = roomMeta.playing_started_at
      ? Date.parse(roomMeta.playing_started_at)
      : NaN;
    const canUseDelta =
      validAfterIso !== null &&
      clientVersion !== null &&
      roomMeta.status === "PLAYING" &&
      Number.isFinite(playingStartedMs) &&
      afterMs >= playingStartedMs;

    type DbMessageRow = {
      id: string;
      sender_player_id: string;
      kind: "question" | "guess" | "system" | "chat";
      body: string;
      votes: Record<string, string> | null;
      created_at: string;
      sync_at?: string | null;
    };

    let hasLastSeenCol = true;
    const fetchPlayers = async (): Promise<DbPlayerRow[]> => {
      if (isPokajanPlaying) {
        try {
          return (await sql`
            SELECT rp.id, rp.user_id, rp.nickname, rp.sigil_id, rp.session_token_hash,
                   rp.lives_remaining, rp.is_ready, rp.has_assigned, rp.finished_rank, rp.kicked_at,
                   rp.last_seen_at,
                   NULL::text AS username_slug, NULL::text AS granted_title,
                   NULL::text AS granted_title_color, 0::int AS wins,
                   NULL::text AS banner_id, NULL::text AS banner_image_url,
                   NULL::text AS avatar_image_url, NULL::text AS accent_color
            FROM room_players rp
            WHERE rp.room_code = ${code} AND rp.kicked_at IS NULL
            ORDER BY rp.joined_at ASC
          `) as DbPlayerRow[];
        } catch (err) {
          if (isPgUndefinedColumn(err)) {
            hasLastSeenCol = false;
            return (await sql`
              SELECT rp.id, rp.user_id, rp.nickname, rp.sigil_id, rp.session_token_hash,
                     rp.lives_remaining, rp.is_ready, rp.has_assigned, rp.finished_rank, rp.kicked_at,
                     NULL::text AS username_slug, NULL::text AS granted_title,
                     NULL::text AS granted_title_color, 0::int AS wins,
                     NULL::text AS banner_id, NULL::text AS banner_image_url,
                     NULL::text AS avatar_image_url, NULL::text AS accent_color
              FROM room_players rp
              WHERE rp.room_code = ${code} AND rp.kicked_at IS NULL
              ORDER BY rp.joined_at ASC
            `) as DbPlayerRow[];
          }
          throw err;
        }
      }
      try {
        return (await sql`
          SELECT rp.id, rp.user_id, rp.nickname, rp.sigil_id, rp.session_token_hash,
                 rp.lives_remaining, rp.is_ready, rp.has_assigned, rp.finished_rank, rp.kicked_at,
                 rp.last_seen_at,
                 u.username_slug, u.granted_title,
                 u.profile_config->>'_grantedTitleColor' AS granted_title_color,
                 u.wins,
                 u.profile_config->>'bannerId' AS banner_id,
                 u.profile_config->>'bannerImageUrl' AS banner_image_url,
                 u.profile_config->>'avatarImageUrl' AS avatar_image_url,
                 u.profile_config->>'accentColor' AS accent_color
          FROM room_players rp
          LEFT JOIN users u ON u.id = rp.user_id
          WHERE rp.room_code = ${code} AND rp.kicked_at IS NULL
          ORDER BY rp.joined_at ASC
        `) as DbPlayerRow[];
      } catch (err) {
        if (isPgUndefinedColumn(err)) {
          hasLastSeenCol = false;
          return (await sql`
            SELECT rp.id, rp.user_id, rp.nickname, rp.sigil_id, rp.session_token_hash,
                   rp.lives_remaining, rp.is_ready, rp.has_assigned, rp.finished_rank, rp.kicked_at,
                   u.username_slug, u.granted_title,
                   u.profile_config->>'_grantedTitleColor' AS granted_title_color,
                   u.wins,
                   u.profile_config->>'bannerId' AS banner_id,
                   u.profile_config->>'bannerImageUrl' AS banner_image_url,
                   u.profile_config->>'avatarImageUrl' AS avatar_image_url,
                   u.profile_config->>'accentColor' AS accent_color
            FROM room_players rp
            LEFT JOIN users u ON u.id = rp.user_id
            WHERE rp.room_code = ${code} AND rp.kicked_at IS NULL
            ORDER BY rp.joined_at ASC
          `) as DbPlayerRow[];
        }
        throw err;
      }
    };

    let messagesMode: "full" | "delta" | "skipped" = skipMessages
      ? "skipped"
      : canUseDelta
        ? "delta"
        : "full";
    let hasMessageUpdatedAtCol = true;
    const fetchMessages = async (): Promise<DbMessageRow[]> => {
      if (skipMessages) return [];
      if (canUseDelta && validAfterIso) {
        try {
          return (await sql`
            SELECT id, sender_player_id, kind, body, votes, created_at,
                   to_char(COALESCE(updated_at, created_at) AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS sync_at
            FROM room_messages
            WHERE room_code = ${code}
              AND COALESCE(updated_at, created_at) > ${validAfterIso}::timestamptz
            ORDER BY created_at ASC
            LIMIT 60
          `) as DbMessageRow[];
        } catch (err) {
          if (isPgUndefinedColumn(err)) {
            hasMessageUpdatedAtCol = false;
            messagesMode = "full";
            const legacyRows = (await sql`
              SELECT id, sender_player_id, kind, body, votes, created_at
              FROM room_messages
              WHERE room_code = ${code}
              ORDER BY created_at DESC
              LIMIT 60
            `) as DbMessageRow[];
            return legacyRows.reverse();
          }
          throw err;
        }
      }

      try {
        const rows = (await sql`
          SELECT id, sender_player_id, kind, body, votes, created_at,
                 to_char(COALESCE(updated_at, created_at) AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS sync_at
          FROM room_messages
          WHERE room_code = ${code}
          ORDER BY created_at DESC
          LIMIT 60
        `) as DbMessageRow[];
        return rows.reverse();
      } catch (err) {
        if (isPgUndefinedColumn(err)) {
          hasMessageUpdatedAtCol = false;
          const legacyRows = (await sql`
            SELECT id, sender_player_id, kind, body, votes, created_at
            FROM room_messages
            WHERE room_code = ${code}
            ORDER BY created_at DESC
            LIMIT 60
          `) as DbMessageRow[];
          return legacyRows.reverse();
        }
        throw err;
      }
    };

    const [rawSettingsRows, players, rawAssignments, messages] =
      await Promise.all([
        sql`SELECT settings FROM rooms WHERE code = ${code} LIMIT 1`,
        fetchPlayers(),
        needAssignments
          ? sql`
              SELECT assigner_player_id, target_player_id, character_id
              FROM room_assignments
              WHERE room_code = ${code}
            `
          : Promise.resolve([]),
        fetchMessages(),
      ]);

    const room = {
      ...roomMeta,
      settings:
        (rawSettingsRows as Array<{ settings: RoomSettings | null }>)[0]
          ?.settings ?? null,
    };

    const assignmentRows = rawAssignments as Array<{
      assigner_player_id: string;
      target_player_id: string;
      character_id: string;
    }>;

    const me = tokenHash
      ? players.find((p) => p.session_token_hash === tokenHash) ?? null
      : null;

    let canReconnectDiscord = false;
    if (!me) {
      const authUser = await getCurrentUserLight().catch(() => null);
      canReconnectDiscord = Boolean(
        authUser?.id && players.some((p) => p.user_id === authUser.id)
      );
      if (!isSpectateRequested) {
        return NextResponse.json({
          room: {
            code: room.code,
            status: room.status,
            playerCount: players.length,
          },
          joined: false,
          spectating: false,
          canReconnectDiscord,
        });
      }
    }

    const isSpectator = !me;
    const settings = room.settings ?? {};
    const maxLives = Number(settings.maxLives ?? 3);
    const lastSeenMap: Record<string, number> =
      settings.playerLastSeen && typeof settings.playerLastSeen === "object"
        ? { ...settings.playerLastSeen }
        : {};

    const getPlayerLastSeenMs = (p: DbPlayerRow): number => {
      const rpLastSeenMs = p.last_seen_at ? Date.parse(p.last_seen_at) : 0;
      const legacyMs = Number(lastSeenMap[p.id] ?? 0);
      return Math.max(
        Number.isFinite(rpLastSeenMs) ? rpLastSeenMs : 0,
        Number.isFinite(legacyMs) ? legacyMs : 0
      );
    };

    const prevMySeen = me ? getPlayerLastSeenMs(me) : nowMs;
    if (me && !hasLastSeenCol) {
      lastSeenMap[me.id] = nowMs;
    }

    let activeTurnPlayerId = room.active_turn_player_id;
    let turnStartedAt = room.turn_started_at;
    let stateVersion = room.state_version;
    let timeoutSystemMsg: DbMessageRow | null = null;

    // Server-authoritative turn timer auto-advance (e.g., 120s / 150s)
    if (isTurnExpired && settings.gameMode === "pokajan" && settings.pokajan) {
      const pkStep = advancePokajanOnTimeout(settings.pokajan);
      if (pkStep) {
        const newTurnStartedIso = new Date(nowMs).toISOString();
        const pkTopSeat = pkStep.finished
          ? pkStep.hydrated.seats.slice().sort((a, b) => b.coins - a.coins)[0]
          : null;
        const pkLobbyWins =
          pkStep.finished && pkTopSeat && !pkTopSeat.isBot
            ? awardLobbyWinners(settings.lobbyWins, [pkTopSeat.seatId])
            : settings.lobbyWins;
        const nextSettings: RoomSettings = hasLastSeenCol
          ? {
              ...settings,
              pokajan: pkStep.nextStored,
              ...(pkLobbyWins ? { lobbyWins: pkLobbyWins } : {}),
            }
          : {
              ...settings,
              pokajan: pkStep.nextStored,
              ...(pkLobbyWins ? { lobbyWins: pkLobbyWins } : {}),
              playerLastSeen: lastSeenMap,
            };
        const nextStatus = pkStep.finished ? "FINISHED" : "PLAYING";
        const updatedRows = (await sql`
          UPDATE rooms
          SET status = ${nextStatus},
              active_turn_player_id = ${pkStep.nextActiveTurnPlayerId},
              turn_started_at = ${pkStep.finished ? null : newTurnStartedIso},
              settings = ${JSON.stringify(nextSettings)}::jsonb,
              state_version = state_version + 1,
              updated_at = NOW()
          WHERE code = ${code}
            AND state_version = ${room.state_version}
          RETURNING state_version
        `) as Array<{ state_version: number }>;

        if (updatedRows.length > 0) {
          settings.pokajan = pkStep.nextStored;
          room.status = nextStatus;
          activeTurnPlayerId = pkStep.nextActiveTurnPlayerId;
          turnStartedAt = pkStep.finished ? null : newTurnStartedIso;
          stateVersion = updatedRows[0].state_version;
          if (pkStep.finished) {
            const rankedHumans = pkStep.hydrated.seats
              .filter((s) => !s.isBot)
              .slice()
              .sort((a, b) => b.coins - a.coins);
            await Promise.all(
              rankedHumans.map((h, idx) =>
                sql`
                  UPDATE room_players
                  SET finished_rank = ${idx + 1}
                  WHERE id = ${h.seatId}
                `
              )
            );
          }
        }
      }
    } else if (
      isTurnExpired &&
      activeTurnPlayerId &&
      settings.gameMode !== "impostor" &&
      settings.gameMode !== "trivia"
    ) {
      const playable = players.filter((p) => {
        if (settings.gameMode === "reverse" && p.id === settings.responderPlayerId) {
          return false;
        }
        if (p.finished_rank !== null) return false;
        if (p.lives_remaining < 0) return false;
        if (maxLives > 0 && p.lives_remaining <= 0) return false;
        return true;
      });
      if (playable.length > 0) {
        const currIdx = playable.findIndex((p) => p.id === activeTurnPlayerId);
        const nextPlayer =
          currIdx === -1
            ? playable[0]
            : playable[(currIdx + 1) % playable.length];
        const timedOutName =
          players.find((p) => p.id === activeTurnPlayerId)?.nickname ??
          "Pemain aktif";
        const newTurnStartedIso = new Date(nowMs).toISOString();
        const updatedRows = hasLastSeenCol
          ? ((await sql`
              UPDATE rooms
              SET active_turn_player_id = ${nextPlayer.id},
                  turn_started_at = NOW(),
                  state_version = state_version + 1,
                  updated_at = NOW()
              WHERE code = ${code}
                AND state_version = ${room.state_version}
              RETURNING state_version
            `) as Array<{ state_version: number }>)
          : ((await sql`
              UPDATE rooms
              SET active_turn_player_id = ${nextPlayer.id},
                  turn_started_at = NOW(),
                  settings = ${JSON.stringify({
                    ...settings,
                    playerLastSeen: lastSeenMap,
                  })}::jsonb,
                  state_version = state_version + 1,
                  updated_at = NOW()
              WHERE code = ${code}
                AND state_version = ${room.state_version}
              RETURNING state_version
            `) as Array<{ state_version: number }>);

        if (updatedRows.length > 0) {
          activeTurnPlayerId = nextPlayer.id;
          turnStartedAt = newTurnStartedIso;
          stateVersion = updatedRows[0].state_version;
          const msgId = `msg_${crypto.randomUUID()}`;
          const msgBody = `Waktu giliran ${timedOutName} habis. Giliran lanjut ke ${nextPlayer.nickname}.`;
          let insertedCreatedAt = newTurnStartedIso;
          let insertedSyncAt: string | null = null;
          if (hasMessageUpdatedAtCol) {
            try {
              const ins = (await sql`
                INSERT INTO room_messages (id, room_code, sender_player_id, kind, body)
                VALUES (${msgId}, ${code}, ${activeTurnPlayerId}, 'system', ${msgBody})
                RETURNING created_at,
                          to_char(COALESCE(updated_at, created_at) AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS sync_at
              `) as Array<{ created_at: string; sync_at: string | null }>;
              if (ins[0]?.created_at) insertedCreatedAt = ins[0].created_at;
              insertedSyncAt = ins[0]?.sync_at ?? null;
            } catch (insErr) {
              if (isPgUndefinedColumn(insErr)) {
                hasMessageUpdatedAtCol = false;
                await sql`
                  INSERT INTO room_messages (id, room_code, sender_player_id, kind, body)
                  VALUES (${msgId}, ${code}, ${activeTurnPlayerId}, 'system', ${msgBody})
                `;
              } else {
                throw insErr;
              }
            }
          } else {
            await sql`
              INSERT INTO room_messages (id, room_code, sender_player_id, kind, body)
              VALUES (${msgId}, ${code}, ${activeTurnPlayerId}, 'system', ${msgBody})
            `;
          }
          timeoutSystemMsg = {
            id: msgId,
            sender_player_id: activeTurnPlayerId,
            kind: "system",
            body: msgBody,
            votes: {},
            created_at: insertedCreatedAt,
            sync_at: insertedSyncAt,
          };
        }
      }
    } else if (me && nowMs - prevMySeen >= HEARTBEAT_WRITE_INTERVAL_MS) {
      if (hasLastSeenCol) {
        try {
          await sql`
            UPDATE room_players
            SET last_seen_at = NOW()
            WHERE id = ${me.id}
          `;
        } catch (hbErr) {
          if (isPgUndefinedColumn(hbErr)) {
            await sql`
              UPDATE rooms
              SET settings = jsonb_set(
                jsonb_set(
                  COALESCE(settings, '{}'::jsonb),
                  '{playerLastSeen}',
                  COALESCE(settings->'playerLastSeen', '{}'::jsonb),
                  true
                ),
                ARRAY['playerLastSeen', ${me.id}],
                to_jsonb(${nowMs}::bigint),
                true
              )
              WHERE code = ${code}
            `;
          } else {
            throw hbErr;
          }
        }
      } else {
        // Legacy fallback when room_players.last_seen_at is not migrated yet
        await sql`
          UPDATE rooms
          SET settings = jsonb_set(
            jsonb_set(
              COALESCE(settings, '{}'::jsonb),
              '{playerLastSeen}',
              COALESCE(settings->'playerLastSeen', '{}'::jsonb),
              true
            ),
            ARRAY['playerLastSeen', ${me.id}],
            to_jsonb(${nowMs}::bigint),
            true
          )
          WHERE code = ${code}
        `;
      }
    }

    // Server-side anti-cheat guard:
    // - Players NEVER see their own secret card while still active.
    // - Spectators NEVER see ANY active player's secret card (anti-voice-spoiler);
    //   cards flip open for spectators only when a player solves, forfeits, runs out of lives, or round finishes.
    const gameMode: RoomGameMode = isValidRoomGameMode(settings.gameMode)
      ? settings.gameMode
      : "classic";
    const isMeResponder = Boolean(
      gameMode === "reverse" && me && settings.responderPlayerId === me.id
    );

    const hasForfeited = me ? me.lives_remaining < 0 : false;
    const canRevealSelf = me
      ? room.status === "FINISHED" ||
        isMeResponder ||
        me.finished_rank !== null ||
        hasForfeited ||
        (maxLives > 0 && me.lives_remaining <= 0)
      : false;

    const draftPoolIds =
      me &&
      gameMode === "draft" &&
      room.status === "ASSIGNING" &&
      Array.isArray(settings.draftPools?.[me.id])
        ? settings.draftPools![me.id]
        : [];
    const neededCharIds = [
      ...assignmentRows.map((r) => r.character_id),
      ...draftPoolIds,
    ];
    const resolvedCharsById =
      neededCharIds.length > 0
        ? await getCharactersByIds(neededCharIds)
        : new Map<string, PreviewCharacter>();

    const assignmentByTarget = new Map<
      string,
      { assignerId: string; character: PreviewCharacter }
    >();
    for (const row of assignmentRows) {
      const char = resolvedCharsById.get(row.character_id);
      if (char) {
        assignmentByTarget.set(row.target_player_id, {
          assignerId: row.assigner_player_id,
          character: char,
        });
      }
    }

    const sanitizedPlayers = players.map((p) => {
      const assigned = assignmentByTarget.get(p.id);
      const isMe = Boolean(me && p.id === me.id);
      const playerFinished =
        room.status === "FINISHED" ||
        p.finished_rank !== null ||
        p.lives_remaining < 0 ||
        (maxLives > 0 && p.lives_remaining <= 0);
      const showCard = isSpectator
        ? playerFinished
        : gameMode === "reverse"
          ? isMeResponder || room.status === "FINISHED" || (isMe && canRevealSelf)
          : !isMe || canRevealSelf;
      const assigner = assigned
        ? players.find((pl) => pl.id === assigned.assignerId)?.nickname ?? null
        : null;
      const rawBannerUrl =
        typeof p.banner_image_url === "string" ? p.banner_image_url : "";
      const rawAvatarUrl =
        typeof p.avatar_image_url === "string" ? p.avatar_image_url : "";
      const rawAccent =
        typeof p.accent_color === "string" &&
        /^#[0-9a-fA-F]{6}$/.test(p.accent_color)
          ? p.accent_color
          : "#41DFB3";
      const lastSeenMs = isMe ? nowMs : getPlayerLastSeenMs(p);
      const isOnline =
        isMe || (lastSeenMs > 0 && nowMs - lastSeenMs <= ONLINE_WINDOW_MS);

      return {
        id: p.id,
        nickname: p.nickname,
        sigilId: p.sigil_id,
        hasDiscord: Boolean(p.user_id),
        usernameSlug: p.username_slug ?? null,
        grantedTitle: p.granted_title ?? "",
        grantedTitleColor:
          sanitizeGrantedTitleColor(p.granted_title_color) ?? "",
        wins: Number(p.wins) || 0,
        lobbyWins: Number(settings.lobbyWins?.[p.id] ?? 0),
        bannerId: typeof p.banner_id === "string" ? p.banner_id : "",
        bannerImageUrl: sanitizeBannerUrl(rawBannerUrl),
        avatarImageUrl: sanitizeBannerUrl(rawAvatarUrl),
        accentColor: rawAccent,
        isHost: p.id === room.host_player_id,
        isMe,
        isOnline,
        livesRemaining: p.lives_remaining,
        isReady: p.is_ready,
        hasAssigned: p.has_assigned,
        finishedRank: p.finished_rank,
        assignedBy: showCard ? assigner : null,
        character: showCard && assigned ? assigned.character : null,
      };
    });

    const myTargetPlayerId =
      me && room.status === "ASSIGNING" && settings.assignmentMap
        ? settings.assignmentMap[me.id] ?? null
        : null;

    const myDraftPicks: string[] =
      me && gameMode === "draft" && settings.draftPicks?.[me.id]
        ? settings.draftPicks[me.id]
        : [];
    const myDraftPool: PreviewCharacter[] = draftPoolIds
      .map((id) => resolvedCharsById.get(id))
      .filter((c): c is PreviewCharacter => Boolean(c));

    const reverseSecretCharacter =
      gameMode === "reverse" &&
      (isMeResponder || room.status === "FINISHED" || (!isSpectator && canRevealSelf)) &&
      assignmentRows[0]
        ? (resolvedCharsById.get(assignmentRows[0].character_id) ?? null)
        : null;

    const allMessages = timeoutSystemMsg
      ? [...messages, timeoutSystemMsg]
      : messages;

    let lastMessageSyncAt: string | null =
      skipMessages
        ? validAfterIso
        : hasMessageUpdatedAtCol && messagesMode === "delta"
          ? validAfterIso
          : null;
    if (!skipMessages && hasMessageUpdatedAtCol && room.status === "PLAYING") {
      for (const m of allMessages) {
        if (m.sync_at && (!lastMessageSyncAt || m.sync_at > lastMessageSyncAt)) {
          lastMessageSyncAt = m.sync_at;
        }
      }
    } else if (room.status !== "PLAYING") {
      lastMessageSyncAt = null;
    }

    const normalizedCustomPack = normalizeAllowedCharacterIds(
      settings.allowedCharacterIds
    );
    const activeTabooWords =
      settings.tabooMode &&
      (room.status === "PLAYING" || room.status === "FINISHED") &&
      Array.isArray(settings.tabooWords)
        ? settings.tabooWords.filter((w): w is string => typeof w === "string")
        : [];

    const rawCallouts =
      settings.callouts && typeof settings.callouts === "object"
        ? settings.callouts
        : {};
    const activeCallouts: Record<string, { text: string; at: number }> = {};
    for (const [pid, c] of Object.entries(rawCallouts)) {
      if (
        c &&
        typeof c.text === "string" &&
        typeof c.at === "number" &&
        nowMs - c.at <= 5000
      ) {
        activeCallouts[pid] = { text: c.text, at: c.at };
      }
    }
    const myHint =
      me &&
      settings.playerHints &&
      typeof settings.playerHints === "object" &&
      typeof settings.playerHints[me.id] === "string"
        ? settings.playerHints[me.id]
        : null;

    const sanitizedPokajan =
      gameMode === "pokajan"
        ? buildSanitizedPokajanDTO(
            settings.pokajan,
            me?.id,
            room.status === "FINISHED"
          )
        : null;
    const sanitizedImpostor =
      gameMode === "impostor"
        ? buildSanitizedImpostorDTO(
            settings.impostor,
            me?.id,
            room.status === "FINISHED"
          )
        : null;
    const sanitizedTrivia =
      gameMode === "trivia"
        ? buildSanitizedTriviaDTO(settings.trivia, me?.id, nowMs)
        : null;

    return NextResponse.json({
      joined: Boolean(me),
      spectating: isSpectator,
      canReconnectDiscord,
      serverNow: new Date(nowMs).toISOString(),
      myPlayerId: me?.id,
      isHost: Boolean(me && me.id === room.host_player_id),
      myTargetPlayerId,
      myHint,
      callouts: activeCallouts,
      myDraftPool,
      myDraftPicks,
      reverseSecretCharacter,
      draftStandings:
        gameMode === "draft" && room.status === "FINISHED"
          ? (settings.draftStandings ?? [])
          : [],
      pokajan: sanitizedPokajan,
      impostor: sanitizedImpostor,
      trivia: sanitizedTrivia,
      room: {
        code: room.code,
        status: room.status,
        hostPlayerId: room.host_player_id,
        stateVersion:
          room.status === "PLAYING" && gameMode === "trivia"
            ? stateVersion * 16 + triviaTimePhase
            : stateVersion,
        playerCount: players.length,
        activeTurnPlayerId,
        turnStartedAt,
        settings: {
          rhythm: settings.rhythm ?? "turn-based",
          maxLives,
          turnTimer: Number(settings.turnTimer ?? DEFAULT_TURN_TIMER),
          partyFinish: settings.partyFinish ?? "full-ranking",
          gameMode,
          pokajanPresetId:
            typeof settings.pokajanPresetId === "string"
              ? settings.pokajanPresetId
              : "gacha",
          responderPlayerId: settings.responderPlayerId ?? null,
          tournamentId: settings.tournamentId ?? null,
          tournamentThemeLabel: settings.tournamentThemeLabel ?? null,
          allowedCategories: normalizeAllowedCategories(
            settings.allowedCategories
          ),
          allowedCharacterIds: normalizedCustomPack,
          tabooMode: Boolean(settings.tabooMode),
          tabooWords: activeTabooWords,
        },
      },
      players: sanitizedPlayers,
      messagesMode,
      lastMessageSyncAt,
      messages: allMessages.map((m) => ({
        id: m.id,
        senderPlayerId: m.sender_player_id,
        senderName:
          players.find((p) => p.id === m.sender_player_id)?.nickname ??
          "Sistem",
        kind: m.kind,
        body: m.body,
        votes: m.votes ?? {},
        createdAt: m.created_at,
      })),
    });
  } catch (err) {
    console.error("[GET /api/rooms/[code]]", err);
    return NextResponse.json(
      { error: "Gagal membaca state room." },
      { status: 500 }
    );
  }
}
