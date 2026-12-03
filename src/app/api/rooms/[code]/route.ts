import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getSql, mapDbCharacter, type DbCharacterRow } from "@/lib/db";
import { hashSessionToken } from "@/lib/room-helpers";
import { sanitizeBannerUrl } from "@/lib/safe-bbcode-parser";
import type { PreviewCharacter } from "@/data/preview-data";

interface RoomSettings {
  rhythm?: "turn-based" | "free-flow";
  maxLives?: number;
  turnTimer?: number;
  partyFinish?: "first-winner" | "full-ranking";
  assignmentMap?: Record<string, string>;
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
  username_slug: string | null;
  granted_title: string | null;
  wins: number | null;
  profile_config: Record<string, unknown> | null;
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

  try {
    const rooms = (await sql`
      SELECT code, status, host_player_id, state_version, settings, active_turn_player_id, turn_started_at
      FROM rooms
      WHERE code = ${code}
      LIMIT 1
    `) as Array<{
      code: string;
      status: "LOBBY" | "ASSIGNING" | "PLAYING" | "FINISHED";
      host_player_id: string;
      state_version: number;
      settings: RoomSettings | null;
      active_turn_player_id: string | null;
      turn_started_at: string | null;
    }>;

    const room = rooms[0];
    if (!room) {
      return NextResponse.json(
        { error: `Room "${code}" tidak ditemukan.` },
        { status: 404 }
      );
    }

    // Fast path: if client already holds this exact stateVersion, skip all heavy joins & queries
    if (
      playerToken &&
      clientVersion !== null &&
      room.state_version === clientVersion
    ) {
      return NextResponse.json({
        unchanged: true,
        stateVersion: room.state_version,
      });
    }

    const needAssignments = room.status !== "LOBBY";
    const needMessages =
      room.status === "PLAYING" || room.status === "FINISHED";

    const [rawPlayers, rawAssignments, rawMessages] = await Promise.all([
      sql`
        SELECT rp.id, rp.user_id, rp.nickname, rp.sigil_id, rp.session_token_hash,
               rp.lives_remaining, rp.is_ready, rp.has_assigned, rp.finished_rank, rp.kicked_at,
               u.username_slug, u.granted_title, u.wins, u.profile_config
        FROM room_players rp
        LEFT JOIN users u ON u.id = rp.user_id
        WHERE rp.room_code = ${code} AND rp.kicked_at IS NULL
        ORDER BY rp.joined_at ASC
      `,
      needAssignments
        ? sql`
            SELECT ra.assigner_player_id, ra.target_player_id,
                   c.id, c.name, c.aliases, c.origin, c.media_type, c.category, c.category_label,
                   c.kanji_mark, c.traits, c.fact_sheet, c.crest_tone, c.rating, c.image_url
            FROM room_assignments ra
            JOIN characters c ON c.id = ra.character_id
            WHERE ra.room_code = ${code}
          `
        : Promise.resolve([]),
      needMessages
        ? sql`
            SELECT id, sender_player_id, kind, body, votes, created_at
            FROM room_messages
            WHERE room_code = ${code}
            ORDER BY created_at ASC
            LIMIT 100
          `
        : Promise.resolve([]),
    ]);

    const players = rawPlayers as DbPlayerRow[];
    const assignmentRows = rawAssignments as Array<
      DbCharacterRow & {
        assigner_player_id: string;
        target_player_id: string;
      }
    >;
    const messages = rawMessages as Array<{
      id: string;
      sender_player_id: string;
      kind: "question" | "guess" | "system";
      body: string;
      votes: Record<string, string> | null;
      created_at: string;
    }>;

    const tokenHash = playerToken ? hashSessionToken(playerToken) : "";
    const me = tokenHash
      ? players.find((p) => p.session_token_hash === tokenHash) ?? null
      : null;

    if (!me) {
      const authUser = await getCurrentUser().catch(() => null);
      const canReconnectDiscord = Boolean(
        authUser?.id && players.some((p) => p.user_id === authUser.id)
      );
      return NextResponse.json({
        room: {
          code: room.code,
          status: room.status,
          playerCount: players.length,
        },
        joined: false,
        canReconnectDiscord,
      });
    }

    const settings = room.settings ?? {};
    const maxLives = Number(settings.maxLives ?? 3);

    // Server-side anti-cheat guard: NEVER reveal caller's own secret card while still active!
    const hasForfeited = me.lives_remaining < 0;
    const canRevealSelf =
      room.status === "FINISHED" ||
      me.finished_rank !== null ||
      hasForfeited ||
      (maxLives > 0 && me.lives_remaining <= 0);

    const assignmentByTarget = new Map<
      string,
      { assignerId: string; character: PreviewCharacter }
    >();
    for (const row of assignmentRows) {
      assignmentByTarget.set(row.target_player_id, {
        assignerId: row.assigner_player_id,
        character: mapDbCharacter(row),
      });
    }

    const sanitizedPlayers = players.map((p) => {
      const assigned = assignmentByTarget.get(p.id);
      const isMe = p.id === me.id;
      const showCard = !isMe || canRevealSelf;
      const assigner = assigned
        ? players.find((pl) => pl.id === assigned.assignerId)?.nickname ?? null
        : null;
      const cfg =
        p.profile_config && typeof p.profile_config === "object"
          ? p.profile_config
          : null;
      const rawBannerUrl =
        typeof cfg?.bannerImageUrl === "string" ? cfg.bannerImageUrl : "";
      const rawAvatarUrl =
        typeof cfg?.avatarImageUrl === "string" ? cfg.avatarImageUrl : "";
      const rawAccent =
        typeof cfg?.accentColor === "string" &&
        /^#[0-9a-fA-F]{6}$/.test(cfg.accentColor)
          ? cfg.accentColor
          : "#41DFB3";

      return {
        id: p.id,
        nickname: p.nickname,
        sigilId: p.sigil_id,
        hasDiscord: Boolean(p.user_id),
        usernameSlug: p.username_slug ?? null,
        grantedTitle: p.granted_title ?? "",
        wins: Number(p.wins) || 0,
        bannerId: typeof cfg?.bannerId === "string" ? cfg.bannerId : "",
        bannerImageUrl: sanitizeBannerUrl(rawBannerUrl),
        avatarImageUrl: sanitizeBannerUrl(rawAvatarUrl),
        accentColor: rawAccent,
        isHost: p.id === room.host_player_id,
        isMe,
        livesRemaining: p.lives_remaining,
        isReady: p.is_ready,
        hasAssigned: p.has_assigned,
        finishedRank: p.finished_rank,
        assignedBy: showCard ? assigner : null,
        character: showCard && assigned ? assigned.character : null,
      };
    });

    const myTargetPlayerId =
      room.status === "ASSIGNING" && settings.assignmentMap
        ? settings.assignmentMap[me.id] ?? null
        : null;

    return NextResponse.json({
      joined: true,
      myPlayerId: me.id,
      isHost: me.id === room.host_player_id,
      myTargetPlayerId,
      room: {
        code: room.code,
        status: room.status,
        hostPlayerId: room.host_player_id,
        stateVersion: room.state_version,
        activeTurnPlayerId: room.active_turn_player_id,
        turnStartedAt: room.turn_started_at,
        settings: {
          rhythm: settings.rhythm ?? "turn-based",
          maxLives,
          turnTimer: Number(settings.turnTimer ?? 45),
          partyFinish: settings.partyFinish ?? "full-ranking",
        },
      },
      players: sanitizedPlayers,
      messages: messages.map((m) => ({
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
  } catch {
    return NextResponse.json(
      { error: "Gagal membaca state room." },
      { status: 500 }
    );
  }
}
