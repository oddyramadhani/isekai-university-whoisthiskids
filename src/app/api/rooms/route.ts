import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getSql } from "@/lib/db";
import {
  extractClientIpHash,
  generateOpaqueToken,
  generateRoomCode,
  hashSessionToken,
} from "@/lib/room-helpers";

const VALID_SIGILS = new Set(["torii", "tsuki", "koe", "wara"]);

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
      getCurrentUser(),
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

    try {
      await sql`
        INSERT INTO room_players (
          id, room_code, user_id, nickname, sigil_id, session_token_hash, lives_remaining, is_ready
        )
        VALUES (
          ${playerId}, ${code}, ${user?.id ?? null}, ${nickname}, ${sigilId}, ${tokenHash}, 3, true
        )
      `;
    } catch (playerErr) {
      const pgCode =
        playerErr && typeof playerErr === "object" && "code" in playerErr
          ? String((playerErr as { code?: unknown }).code ?? "")
          : "";
      if (pgCode === "23503" && user?.id) {
        await sql`
          INSERT INTO room_players (
            id, room_code, user_id, nickname, sigil_id, session_token_hash, lives_remaining, is_ready
          )
          VALUES (
            ${playerId}, ${code}, ${null}, ${nickname}, ${sigilId}, ${tokenHash}, 3, true
          )
        `;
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
