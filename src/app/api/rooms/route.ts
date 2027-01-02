import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getCurrentUserLight } from "@/lib/auth";
import { getSql } from "@/lib/db";
import {
  extractClientIpHash,
  generateOpaqueToken,
  generateRoomCode,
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

export async function POST(request: NextRequest) {
  const sql = getSql();
  if (!sql) {
    return NextResponse.json(
      { error: "DATABASE_URL belum dikonfigurasi di server." },
      { status: 503 }
    );
  }

  try {
    const [user, body] = await Promise.all([
      getCurrentUserLight(),
      request.json().catch(() => ({})) as Promise<{
        nickname?: string;
        sigilId?: string;
      }>,
    ]);

    const nickname = (
      body.nickname?.trim() ||
      user?.nickname ||
      "Sensei"
    ).slice(0, 20);
    const sigilId =
      body.sigilId && VALID_SIGILS.has(body.sigilId)
        ? body.sigilId
        : (user?.sigilId ?? "torii");

    let code = generateRoomCode();
    for (let attempt = 0; attempt < 5; attempt++) {
      const existing = (await sql`
        SELECT 1 FROM rooms WHERE code = ${code} LIMIT 1
      `) as Array<unknown>;
      if (existing.length === 0) break;
      code = generateRoomCode();
    }

    const playerId = `plr_${crypto.randomUUID()}`;
    const playerToken = generateOpaqueToken();
    const tokenHash = hashSessionToken(playerToken);
    const ipHash = extractClientIpHash(request.headers);

    const defaultSettings = {
      rhythm: "turn-based",
      maxLives: 3,
      turnTimer: 120,
      partyFinish: "full-ranking",
      allowedCategories: [] as string[],
      playerIpHashes: ipHash ? { [playerId]: ipHash } : {},
      playerLastSeen: { [playerId]: Date.now() },
      rankedAwardTimes: [],
    };

    await Promise.all([
      sql`
        INSERT INTO rooms (code, status, host_player_id, state_version, settings)
        VALUES (${code}, 'LOBBY', ${playerId}, 1, ${JSON.stringify(defaultSettings)}::jsonb)
      `,
      // Probabilistic 1-in-5 background purge of rooms idle >24h (cascades to players, assignments & messages)
      crypto.randomInt(0, 5) === 0
        ? sql`DELETE FROM rooms WHERE updated_at < NOW() - INTERVAL '24 hours'`.catch(
            () => {}
          )
        : Promise.resolve(),
    ]);

    const insertHostPlayer = async (uid: string | null) => {
      try {
        await sql`
          INSERT INTO room_players (
            id, room_code, user_id, nickname, sigil_id, session_token_hash, lives_remaining, is_ready, last_seen_at
          )
          VALUES (
            ${playerId}, ${code}, ${uid}, ${nickname}, ${sigilId}, ${tokenHash}, 3, true, NOW()
          )
        `;
      } catch (colErr) {
        if (isPgUndefinedColumn(colErr)) {
          await sql`
            INSERT INTO room_players (
              id, room_code, user_id, nickname, sigil_id, session_token_hash, lives_remaining, is_ready
            )
            VALUES (
              ${playerId}, ${code}, ${uid}, ${nickname}, ${sigilId}, ${tokenHash}, 3, true
            )
          `;
        } else {
          throw colErr;
        }
      }
    };

    try {
      await insertHostPlayer(user?.id ?? null);
    } catch (playerErr) {
      const pgCode =
        playerErr && typeof playerErr === "object" && "code" in playerErr
          ? String((playerErr as { code?: unknown }).code ?? "")
          : "";
      if (pgCode === "23503" && user?.id) {
        await insertHostPlayer(null);
      } else {
        throw playerErr;
      }
    }

    return NextResponse.json({
      code,
      playerId,
      playerToken,
    });
  } catch (err) {
    console.error("[POST /api/rooms]", err);
    const pgCode =
      err && typeof err === "object" && "code" in err
        ? String((err as { code?: unknown }).code ?? "")
        : "";
    const rawMsg =
      err instanceof Error ? err.message.slice(0, 120) : "Unknown error";
    return NextResponse.json(
      {
        error: `Gagal membuat room baru di server.${pgCode ? ` (${pgCode})` : ""}${rawMsg ? ` ${rawMsg}` : ""}`,
      },
      { status: 500 }
    );
  }
}
