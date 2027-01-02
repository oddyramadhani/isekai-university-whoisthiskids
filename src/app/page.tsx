import PreviewApp, {
  type LiveLeaderboardRow,
  type LiveUserDTO,
} from "@/components/PreviewApp";
import { getCurrentUser } from "@/lib/auth";
import {
  getCachedLeaderboard,
  getCharactersByIds,
  getHomeShowcaseData,
  getSql,
} from "@/lib/db";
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
    const [user, showcase, cachedLeaderboard] = await Promise.all([
      getCurrentUser(),
      getHomeShowcaseData(),
      getCachedLeaderboard(),
    ]);

    initialTotalCharacters = showcase.total;
    initialLiveLeaderboard = cachedLeaderboard;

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

    const neededUserCharIds = Array.from(
      new Set([...oshiIds, ...topCollectionIds])
    );
    const byId = new Map(showcase.pool.map((c) => [c.id, c]));
    const missingIds = neededUserCharIds.filter((id) => !byId.has(id));
    if (missingIds.length > 0) {
      const resolvedMissing = await getCharactersByIds(missingIds);
      for (const [id, char] of resolvedMissing) {
        byId.set(id, char);
      }
    }

    const oshiCharacters = oshiIds
      .map((id) => byId.get(id))
      .filter((c): c is PreviewCharacter => Boolean(c));

    const collectionCharacters = topCollectionIds
      .map((id) => byId.get(id))
      .filter((c): c is PreviewCharacter => Boolean(c));

    initialLiveUser = user
      ? {
          id: user.id,
          discordId: user.discordId,
          usernameSlug: user.usernameSlug,
          nickname: user.nickname,
          sigilId: user.sigilId,
          role: user.role,
          grantedTitle: user.grantedTitle,
          grantedTitleColor: user.grantedTitleColor,
          profileBadges: user.profileBadges,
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

    // Partial Fisher-Yates: pick 16 random characters from the cached 80-portrait showcase pool (12 slideshow + shuffle variety)
    const poolCopy = [...showcase.pool];
    const sampleCount = Math.min(16, poolCopy.length);
    for (let i = 0; i < sampleCount; i++) {
      const j = i + Math.floor(Math.random() * (poolCopy.length - i));
      [poolCopy[i], poolCopy[j]] = [poolCopy[j], poolCopy[i]];
    }
    initialLiveCatalog = poolCopy.slice(0, sampleCount);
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
