import PreviewApp, {
  type LiveLeaderboardRow,
  type LiveUserDTO,
} from "@/components/PreviewApp";
import { getCurrentUser } from "@/lib/auth";
import {
  getHomeShowcaseData,
  getSql,
  mapDbCharacter,
  type DbCharacterRow,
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
    const [user, showcase, rawLeaderboard] = await Promise.all([
      getCurrentUser(),
      getHomeShowcaseData(),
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

    initialTotalCharacters = showcase.total;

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
      const userCharRows = (await sql`
        SELECT id, name, aliases, origin, media_type, category, category_label,
               kanji_mark, traits, LEFT(fact_sheet, 180) AS fact_sheet,
               crest_tone, rating, image_url
        FROM characters
        WHERE id = ANY(${missingIds})
      `) as DbCharacterRow[];
      for (const r of userCharRows) {
        byId.set(r.id, mapDbCharacter(r));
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

    // Partial Fisher-Yates: pick 30 random characters from the cached 80-portrait showcase pool
    const poolCopy = [...showcase.pool];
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
