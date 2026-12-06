import PreviewApp, {
  type LiveLeaderboardRow,
  type LiveUserDTO,
} from "@/components/PreviewApp";
import { getCurrentUser } from "@/lib/auth";
import { getCachedDbCharacters, getSql } from "@/lib/db";
import { extractRecentMatches } from "@/lib/room-helpers";
import { extractUserProgression } from "@/lib/progression";
import type { PreviewCharacter } from "@/data/preview-data";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const sql = getSql();
  if (!sql) {
    return <PreviewApp initialBackendMode="preview" />;
  }

  let initialLiveUser: LiveUserDTO | null = null;
  let initialLiveLeaderboard: LiveLeaderboardRow[] = [];
  let initialLiveCatalog: PreviewCharacter[] = [];
  let initialTotalCharacters = 0;

  try {
    const [user, chars, rawLeaderboard] = await Promise.all([
      getCurrentUser(),
      getCachedDbCharacters(),
      sql`
        SELECT username_slug, nickname, sigil_id, granted_title, wins, points,
               profile_config->>'avatarImageUrl' AS avatar_url,
               profile_config->>'bannerImageUrl' AS banner_url,
               profile_config->>'bannerId' AS banner_id
        FROM users
        WHERE points > 0 OR wins > 0
        ORDER BY points DESC, wins DESC, updated_at ASC
        LIMIT 10
      `,
    ]);

    initialTotalCharacters = chars.length;

    const oshiIds = Array.isArray(user?.profileConfig?.oshiIds)
      ? (user.profileConfig.oshiIds as unknown[]).filter(
          (id): id is string => typeof id === "string"
        )
      : [];
    const byId = new Map(chars.map((c) => [c.id, c]));
    const oshiCharacters = oshiIds
      .map((id) => byId.get(id))
      .filter((c): c is PreviewCharacter => Boolean(c));

    const progression = user
      ? extractUserProgression(
          user.profileConfig as Record<string, unknown> | undefined
        )
      : null;
    const collectionCharacters = progression
      ? progression.collectionIds
          .slice(0, 24)
          .map((id) => byId.get(id))
          .filter((c): c is PreviewCharacter => Boolean(c))
      : [];

    initialLiveUser = user
      ? {
          id: user.id,
          discordId: user.discordId,
          usernameSlug: user.usernameSlug,
          nickname: user.nickname,
          sigilId: user.sigilId,
          role: user.role,
          grantedTitle: user.grantedTitle,
          profileConfig: user.profileConfig,
          wins: user.wins,
          points: user.points,
          oshiCharacters,
          collectionCharacters,
          progression,
          recentMatches: extractRecentMatches(
            user.profileConfig as Record<string, unknown> | undefined
          ),
        }
      : null;

    // Partial Fisher-Yates: pick 30 random characters with portraits so Home hero card is fresh every visit
    const portraitPool = chars.filter((c) => Boolean(c.imageUrl));
    const sourcePool = portraitPool.length >= 30 ? portraitPool : chars;
    const poolCopy = [...sourcePool];
    const sampleCount = Math.min(30, poolCopy.length);
    for (let i = 0; i < sampleCount; i++) {
      const j = i + Math.floor(Math.random() * (poolCopy.length - i));
      [poolCopy[i], poolCopy[j]] = [poolCopy[j], poolCopy[i]];
    }
    initialLiveCatalog = poolCopy.slice(0, sampleCount);

    const leaderboardRows = rawLeaderboard as Array<{
      username_slug: string;
      nickname: string;
      sigil_id: string;
      granted_title: string | null;
      wins: number;
      points: number;
      avatar_url: string | null;
      banner_url: string | null;
      banner_id: string | null;
    }>;

    initialLiveLeaderboard = leaderboardRows.map((row, idx) => ({
      rank: idx + 1,
      slug: row.username_slug,
      nickname: row.nickname,
      sigilId: row.sigil_id,
      grantedTitle: row.granted_title ?? "",
      wins: Number(row.wins) || 0,
      points: Number(row.points) || 0,
      avatarImageUrl: row.avatar_url ?? "",
      bannerImageUrl: row.banner_url ?? "",
      bannerId: row.banner_id ?? "",
    }));
  } catch (err) {
    console.error("[HomePage SSR]", err);
  }

  return (
    <PreviewApp
      initialBackendMode="live"
      initialLiveUser={initialLiveUser}
      initialLiveLeaderboard={initialLiveLeaderboard}
      initialLiveCatalog={initialLiveCatalog}
      initialTotalCharacters={initialTotalCharacters}
    />
  );
}
