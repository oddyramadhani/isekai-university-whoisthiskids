import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getSql } from "@/lib/db";
import { generateOpaqueToken, hashSessionToken } from "@/lib/room-helpers";

const VALID_SIGILS = new Set(["torii", "tsuki", "koe", "wara"]);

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
      settings: { maxLives?: number } | null;
    }>;

    const room = rooms[0];
    if (!room) {
      return NextResponse.json(
        { error: `Room "${code}" tidak ditemukan.` },
        { status: 404 }
      );
    }

    if (room.status !== "LOBBY") {
      return NextResponse.json(
        { error: "Ronde sudah berjalan. Tunggu sampai kembali ke Lobby." },
        { status: 409 }
      );
    }

    const activePlayers = (await sql`
      SELECT id FROM room_players WHERE room_code = ${code} AND kicked_at IS NULL
    `) as Array<{ id: string }>;

    if (activePlayers.length >= 8) {
      return NextResponse.json(
        { error: "Room sudah penuh (maksimal 8 pemain)." },
        { status: 409 }
      );
    }

    const user = await getCurrentUser();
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

    await sql`
      INSERT INTO room_players (
        id, room_code, user_id, nickname, sigil_id, session_token_hash, lives_remaining, is_ready
      )
      VALUES (
        ${playerId}, ${code}, ${user?.id ?? null}, ${nickname}, ${sigilId}, ${tokenHash}, ${lives}, false
      )
    `;

    await sql`
      UPDATE rooms SET state_version = state_version + 1, updated_at = NOW() WHERE code = ${code}
    `;

    return NextResponse.json({
      code,
      playerId,
      playerToken,
    });
  } catch {
    return NextResponse.json(
      { error: "Gagal bergabung ke room." },
      { status: 500 }
    );
  }
}
