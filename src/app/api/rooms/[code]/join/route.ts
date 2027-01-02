import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getCurrentUserLight } from "@/lib/auth";
import { getSql } from "@/lib/db";
import {
  extractClientIpHash,
  generateOpaqueToken,
  hashSessionToken,
} from "@/lib/room-helpers";

const VALID_SIGILS = new Set(["torii", "tsuki", "koe", "wara"]);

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
      { error: "DATABASE_URL belum dikonfigurasi di server." },
      { status: 503 }
    );
  }

  const { code: rawCode } = await context.params;
  const code = decodeURIComponent(rawCode).toUpperCase().trim();

  try {
    const rooms = (await sql`
      SELECT code, status, settings
      FROM rooms
      WHERE code = ${code}
      LIMIT 1
    `) as Array<{
      code: string;
      status: string;
      settings: {
        maxLives?: number;
        playerIpHashes?: Record<string, string>;
        [key: string]: unknown;
      } | null;
    }>;

    const room = rooms[0];
    if (!room) {
      return NextResponse.json(
        { error: `Room "${code}" tidak ditemukan.` },
        { status: 404 }
      );
    }

    const activePlayers = (await sql`
      SELECT id, user_id FROM room_players WHERE room_code = ${code} AND kicked_at IS NULL
    `) as Array<{ id: string; user_id: string | null }>;

    const user = await getCurrentUserLight();
    const existingSeat = user?.id
      ? activePlayers.find((p) => p.user_id === user.id) ?? null
      : null;

    // Seamless Discord Reconnection: if this Discord user is already seated in LOBBY/ASSIGNING/PLAYING,
    // rotate their seat's session token so they reclaim their single seat (prevents 2 seats AND supports device switch!)
    if (existingSeat) {
      const freshToken = generateOpaqueToken();
      const freshHash = hashSessionToken(freshToken);
      const ipHash = extractClientIpHash(request.headers);
      const nowMs = Date.now();

      const updateSeatToken = async () => {
        try {
          await sql`
            UPDATE room_players
            SET session_token_hash = ${freshHash}, last_seen_at = NOW()
            WHERE id = ${existingSeat.id}
          `;
        } catch (colErr) {
          if (isPgUndefinedColumn(colErr)) {
            await Promise.all([
              sql`
                UPDATE room_players
                SET session_token_hash = ${freshHash}
                WHERE id = ${existingSeat.id}
              `,
              sql`
                UPDATE rooms
                SET settings = jsonb_set(
                  jsonb_set(
                    COALESCE(settings, '{}'::jsonb),
                    '{playerLastSeen}',
                    COALESCE(settings->'playerLastSeen', '{}'::jsonb),
                    true
                  ),
                  ARRAY['playerLastSeen', ${existingSeat.id}],
                  to_jsonb(${nowMs}::bigint),
                  true
                )
                WHERE code = ${code}
              `,
            ]);
          } else {
            throw colErr;
          }
        }
      };

      await Promise.all([
        updateSeatToken(),
        ipHash
          ? sql`
              UPDATE rooms
              SET settings = jsonb_set(
                    jsonb_set(
                      COALESCE(settings, '{}'::jsonb),
                      '{playerIpHashes}',
                      COALESCE(settings->'playerIpHashes', '{}'::jsonb),
                      true
                    ),
                    ARRAY['playerIpHashes', ${existingSeat.id}],
                    to_jsonb(${ipHash}::text),
                    true
                  ),
                  state_version = state_version + 1,
                  updated_at = NOW()
              WHERE code = ${code}
            `
          : sql`
              UPDATE rooms
              SET state_version = state_version + 1,
                  updated_at = NOW()
              WHERE code = ${code}
            `,
      ]);

      return NextResponse.json({
        code,
        playerId: existingSeat.id,
        playerToken: freshToken,
        reconnected: true,
      });
    }

    if (room.status !== "LOBBY") {
      return NextResponse.json(
        { error: "Ronde sudah berjalan. Tunggu sampai kembali ke Lobby." },
        { status: 409 }
      );
    }

    const tournamentAllowedUserIds = Array.isArray(
      room.settings?.tournamentAllowedUserIds
    )
      ? (room.settings?.tournamentAllowedUserIds as unknown[]).filter(
          (id): id is string => typeof id === "string"
        )
      : [];
    if (tournamentAllowedUserIds.length > 0) {
      if (!user?.id || !tournamentAllowedUserIds.includes(user.id)) {
        return NextResponse.json(
          {
            error:
              "Room ini khusus 2 peserta match turnamen. Buka halaman Turnamen dan pilih Tonton Live untuk menonton.",
          },
          { status: 403 }
        );
      }
    }

    if (activePlayers.length >= 8) {
      return NextResponse.json(
        { error: "Room sudah penuh (maksimal 8 pemain)." },
        { status: 409 }
      );
    }

    const body = (await request.json().catch(() => ({}))) as {
      nickname?: string;
      sigilId?: string;
    };

    const nickname = (
      body.nickname?.trim() ||
      user?.nickname ||
      `Pemain ${activePlayers.length + 1}`
    ).slice(0, 20);
    const sigilId =
      body.sigilId && VALID_SIGILS.has(body.sigilId)
        ? body.sigilId
        : (user?.sigilId ?? "torii");

    const playerId = `plr_${crypto.randomUUID()}`;
    const playerToken = generateOpaqueToken();
    const tokenHash = hashSessionToken(playerToken);
    const lives = Number(room.settings?.maxLives ?? 3);
    const ipHash = extractClientIpHash(request.headers);
    const nowMs = Date.now();

    let usedLegacyLastSeen = false;
    const insertPlayer = async (uid: string | null) => {
      try {
        await sql`
          INSERT INTO room_players (
            id, room_code, user_id, nickname, sigil_id, session_token_hash, lives_remaining, is_ready, last_seen_at
          )
          VALUES (
            ${playerId}, ${code}, ${uid}, ${nickname}, ${sigilId}, ${tokenHash}, ${lives}, false, NOW()
          )
        `;
      } catch (colErr) {
        if (isPgUndefinedColumn(colErr)) {
          usedLegacyLastSeen = true;
          await sql`
            INSERT INTO room_players (
              id, room_code, user_id, nickname, sigil_id, session_token_hash, lives_remaining, is_ready
            )
            VALUES (
              ${playerId}, ${code}, ${uid}, ${nickname}, ${sigilId}, ${tokenHash}, ${lives}, false
            )
          `;
        } else {
          throw colErr;
        }
      }
    };

    try {
      await insertPlayer(user?.id ?? null);
    } catch (playerErr) {
      const pgCode =
        playerErr && typeof playerErr === "object" && "code" in playerErr
          ? String((playerErr as { code?: unknown }).code ?? "")
          : "";
      if (pgCode === "23503" && user?.id) {
        await insertPlayer(null);
      } else {
        throw playerErr;
      }
    }

    if (usedLegacyLastSeen) {
      if (ipHash) {
        await sql`
          UPDATE rooms
          SET host_player_id = CASE WHEN host_player_id = '' OR host_player_id IS NULL THEN ${playerId} ELSE host_player_id END,
              settings = jsonb_set(
                jsonb_set(
                  jsonb_set(
                    jsonb_set(
                      COALESCE(settings, '{}'::jsonb),
                      '{playerIpHashes}',
                      COALESCE(settings->'playerIpHashes', '{}'::jsonb),
                      true
                    ),
                    ARRAY['playerIpHashes', ${playerId}],
                    to_jsonb(${ipHash}::text),
                    true
                  ),
                  '{playerLastSeen}',
                  COALESCE(settings->'playerLastSeen', '{}'::jsonb),
                  true
                ),
                ARRAY['playerLastSeen', ${playerId}],
                to_jsonb(${nowMs}::bigint),
                true
              ),
              state_version = state_version + 1,
              updated_at = NOW()
          WHERE code = ${code}
        `;
      } else {
        await sql`
          UPDATE rooms
          SET host_player_id = CASE WHEN host_player_id = '' OR host_player_id IS NULL THEN ${playerId} ELSE host_player_id END,
              settings = jsonb_set(
                jsonb_set(
                  COALESCE(settings, '{}'::jsonb),
                  '{playerLastSeen}',
                  COALESCE(settings->'playerLastSeen', '{}'::jsonb),
                  true
                ),
                ARRAY['playerLastSeen', ${playerId}],
                to_jsonb(${nowMs}::bigint),
                true
              ),
              state_version = state_version + 1,
              updated_at = NOW()
          WHERE code = ${code}
        `;
      }
    } else if (ipHash) {
      await sql`
        UPDATE rooms
        SET host_player_id = CASE WHEN host_player_id = '' OR host_player_id IS NULL THEN ${playerId} ELSE host_player_id END,
            settings = jsonb_set(
              jsonb_set(
                COALESCE(settings, '{}'::jsonb),
                '{playerIpHashes}',
                COALESCE(settings->'playerIpHashes', '{}'::jsonb),
                true
              ),
              ARRAY['playerIpHashes', ${playerId}],
              to_jsonb(${ipHash}::text),
              true
            ),
            state_version = state_version + 1,
            updated_at = NOW()
        WHERE code = ${code}
      `;
    } else {
      await sql`
        UPDATE rooms
        SET host_player_id = CASE WHEN host_player_id = '' OR host_player_id IS NULL THEN ${playerId} ELSE host_player_id END,
            state_version = state_version + 1,
            updated_at = NOW()
        WHERE code = ${code}
      `;
    }

    return NextResponse.json({
      code,
      playerId,
      playerToken,
    });
  } catch (err) {
    console.error("[POST /api/rooms/[code]/join]", err);
    return NextResponse.json(
      { error: "Gagal bergabung ke room." },
      { status: 500 }
    );
  }
}
