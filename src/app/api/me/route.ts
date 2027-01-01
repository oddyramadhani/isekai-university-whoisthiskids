import { NextRequest, NextResponse } from "next/server";
import type { PreviewCharacter } from "@/data/preview-data";
import { getCurrentUser } from "@/lib/auth";
import {
  getBackendEnvStatus,
  getCachedLeaderboard,
  getCharactersByIds,
  getSql,
} from "@/lib/db";
import {
  extractRecentMatches,
  preserveInternalProfileKeys,
  sanitizeProfileConfigPayload,
} from "@/lib/room-helpers";
import { extractUserProgression } from "@/lib/progression";

const VALID_SIGILS = new Set(["torii", "tsuki", "koe", "wara"]);

export async function GET() {
  const env = getBackendEnvStatus();
  const sql = getSql();

  if (!sql) {
    return NextResponse.json({
      mode: "preview",
      env,
      user: null,
      leaderboard: [],
    });
  }

  try {
    const [user, leaderboard] = await Promise.all([
      getCurrentUser(),
      getCachedLeaderboard(),
    ]);

    const oshiIds = Array.isArray(user?.profileConfig?.oshiIds)
      ? (user.profileConfig.oshiIds as unknown[]).filter(
          (id): id is string => typeof id === "string"
        )
      : [];
    const progression = user
      ? extractUserProgression(
          user.profileConfig as Record<string, unknown> | undefined
        )
      : null;
    const topCollectionIds = progression
      ? progression.collectionIds.slice(0, 24)
      : [];

    const neededIds = [...oshiIds, ...topCollectionIds];
    const charById =
      neededIds.length > 0
        ? await getCharactersByIds(neededIds)
        : new Map<string, PreviewCharacter>();

    const oshiCharacters = oshiIds
      .map((id) => charById.get(id))
      .filter((c): c is PreviewCharacter => Boolean(c));
    const collectionCharacters = topCollectionIds
      .map((id) => charById.get(id))
      .filter((c): c is PreviewCharacter => Boolean(c));

    return NextResponse.json(
      {
        mode: "live",
        env,
        user: user
          ? {
              ...user,
              oshiCharacters,
              collectionCharacters,
              progression,
              recentMatches: extractRecentMatches(
                user.profileConfig as Record<string, unknown> | undefined
              ),
            }
          : null,
        leaderboard,
      },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        mode: "live",
        env,
        user: null,
        leaderboard: [],
        error:
          err instanceof Error
            ? err.message
            : "Gagal membaca data dari server.",
      },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  const sql = getSql();
  if (!sql) {
    return NextResponse.json(
      { error: "DATABASE_URL belum dikonfigurasi." },
      { status: 503 }
    );
  }

  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { error: "Login Discord diperlukan untuk menyimpan profil ke database." },
      { status: 401 }
    );
  }

  try {
    const body = (await request.json()) as {
      nickname?: string;
      sigilId?: string;
      profileConfig?: Record<string, unknown>;
    };

    const nextNickname =
      typeof body.nickname === "string" && body.nickname.trim().length > 0
        ? body.nickname.trim().slice(0, 20)
        : user.nickname;

    const nextSigil =
      typeof body.sigilId === "string" && VALID_SIGILS.has(body.sigilId)
        ? body.sigilId
        : user.sigilId;

    const existingProfileMap = user.profileConfig as
      | Record<string, unknown>
      | undefined;
    const existingProg = extractUserProgression(existingProfileMap);
    const nextConfig = body.profileConfig
      ? preserveInternalProfileKeys(
          existingProfileMap,
          sanitizeProfileConfigPayload(
            body.profileConfig,
            existingProg.dailyStreak.bestStreak
          )
        )
      : user.profileConfig;

    await sql`
      UPDATE users
      SET nickname = ${nextNickname},
          sigil_id = ${nextSigil},
          profile_config = ${JSON.stringify(nextConfig)}::jsonb,
          updated_at = NOW()
      WHERE id = ${user.id}
    `;

    const updated = await getCurrentUser();
    const updatedOshiIds = Array.isArray(updated?.profileConfig?.oshiIds)
      ? (updated.profileConfig.oshiIds as unknown[]).filter(
          (id): id is string => typeof id === "string"
        )
      : [];
    const updatedProg = updated
      ? extractUserProgression(
          updated.profileConfig as Record<string, unknown> | undefined
        )
      : null;
    const topIds = updatedProg ? updatedProg.collectionIds.slice(0, 24) : [];
    const neededIds = [...updatedOshiIds, ...topIds];
    const charById =
      neededIds.length > 0
        ? await getCharactersByIds(neededIds)
        : new Map<string, PreviewCharacter>();
    const oshiCharacters = updatedOshiIds
      .map((id) => charById.get(id))
      .filter((c): c is PreviewCharacter => Boolean(c));
    const collectionCharacters = topIds
      .map((id) => charById.get(id))
      .filter((c): c is PreviewCharacter => Boolean(c));
    return NextResponse.json({
      user: updated
        ? {
            ...updated,
            oshiCharacters,
            collectionCharacters,
            progression: updatedProg,
            recentMatches: extractRecentMatches(
              updated.profileConfig as Record<string, unknown> | undefined
            ),
          }
        : null,
    });
  } catch {
    return NextResponse.json(
      { error: "Gagal memperbarui profil." },
      { status: 400 }
    );
  }
}
