"use client";

import {
  HOUSE_SIGILS,
  PREVIEW_CHARACTERS,
  PREVIEW_LEADERBOARD,
  type LeaderboardEntry,
  type PreviewCharacter,
} from "@/data/preview-data";
import {
  DEFAULT_PROFILE_CONFIG,
  type UserProfileConfig,
} from "@/components/ProfileStudio";
import type { ProfileImageBadge } from "./profile-badges";

const STORAGE_KEY = "isekai-university-state-v1";

export interface ManagedUserRecord {
  slug: string;
  nickname: string;
  sigilId: string;
  discordConnected: boolean;
  grantedTitle: string;
  wins: number;
  points: number;
}

export interface PersistedAppState {
  nickname: string;
  sigilId: string;
  discordConnected: boolean;
  profileConfig: UserProfileConfig;
  userWins: number;
  userPoints: number;
  grantedTitlesBySlug: Record<string, string>;
  grantedTitleColorsBySlug: Record<string, string>;
  profileBadgesBySlug: Record<string, ProfileImageBadge[]>;
  customCatalog: PreviewCharacter[];
  activeRoom: {
    roomCode: string;
    stage: "landing" | "profile" | "lobby" | "assign" | "play" | "reveal";
    playerMode: "duel" | "party4" | "party8";
    livesLeft: number;
    maxLives: number;
    selectedOpponentId: string;
  };
}

export function slugifyUsername(name: string): string {
  return (
    name
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "sensei"
  );
}

export function getDefaultPersistedState(): PersistedAppState {
  return {
    nickname: "Sensei",
    sigilId: HOUSE_SIGILS[0].id,
    discordConnected: false,
    profileConfig: DEFAULT_PROFILE_CONFIG,
    userWins: 0,
    userPoints: 0,
    grantedTitlesBySlug: {
      sensei: "Sensei Abydos",
      "raka-id": "Juara Musim 0",
      minakobo: "Pawang HoloID",
    },
    grantedTitleColorsBySlug: {
      sensei: "#CFA861",
      "raka-id": "#8EB0EC",
      minakobo: "#E68A95",
    },
    profileBadgesBySlug: {
      "raka-id": [
        {
          id: "demo-trn-s0",
          imageUrl: "/badges/grand-champion.svg",
          description: "Juara 1 · Isekai Open Musim 0",
          awardedAt: "2026-12-20T00:00:00.000Z",
          url: "/tournaments",
        },
        {
          id: "demo-masters-s0",
          imageUrl: "/badges/isekai-masters.svg",
          description: "Finalis · Isekai Masters Exhibition",
          awardedAt: "2026-12-10T00:00:00.000Z",
          url: "/tournaments",
        },
      ],
    },
    customCatalog: [],
    activeRoom: {
      roomCode: "ISU-742",
      stage: "landing",
      playerMode: "party8",
      livesLeft: 3,
      maxLives: 3,
      selectedOpponentId: "vt-kobo",
    },
  };
}

/**
 * Local browser store for reconnect persistence & cross-route state (/ , /admin , /u/[username]).
 * shortcut: persists in localStorage for preview; backend phase moves reads/writes to Neon.tech routes.
 */
export function loadPersistedState(): PersistedAppState {
  if (typeof window === "undefined") return getDefaultPersistedState();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return getDefaultPersistedState();
    const parsed = JSON.parse(raw) as Partial<PersistedAppState>;
    const defaults = getDefaultPersistedState();
    return {
      ...defaults,
      ...parsed,
      profileConfig: {
        ...defaults.profileConfig,
        ...(parsed.profileConfig ?? {}),
      },
      grantedTitlesBySlug: {
        ...defaults.grantedTitlesBySlug,
        ...(parsed.grantedTitlesBySlug ?? {}),
      },
      grantedTitleColorsBySlug: {
        ...defaults.grantedTitleColorsBySlug,
        ...(parsed.grantedTitleColorsBySlug ?? {}),
      },
      profileBadgesBySlug: {
        ...defaults.profileBadgesBySlug,
        ...(parsed.profileBadgesBySlug ?? {}),
      },
      customCatalog: Array.isArray(parsed.customCatalog)
        ? parsed.customCatalog
        : [],
      activeRoom: {
        ...defaults.activeRoom,
        ...(parsed.activeRoom ?? {}),
      },
    };
  } catch {
    return getDefaultPersistedState();
  }
}

export function savePersistedState(state: PersistedAppState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors in restricted browsing modes.
  }
}

export function getCombinedCatalog(
  customCatalog: PreviewCharacter[]
): PreviewCharacter[] {
  const map = new Map<string, PreviewCharacter>();
  for (const item of PREVIEW_CHARACTERS) {
    map.set(item.id, item);
  }
  for (const item of customCatalog) {
    map.set(item.id, item);
  }
  return Array.from(map.values());
}

export function buildRankedLeaderboard(
  state: PersistedAppState
): Array<LeaderboardEntry & { isCurrentUser?: boolean; grantedTitle?: string; slug: string }> {
  const sigil =
    HOUSE_SIGILS.find((s) => s.id === state.sigilId) ?? HOUSE_SIGILS[0];
  const userSlug = slugifyUsername(state.nickname);

  const sampleRows = PREVIEW_LEADERBOARD.map((row) => {
    const cleanName = row.name.replace(/\s*\(Contoh\)$/i, "");
    const slug = slugifyUsername(cleanName);
    return {
      ...row,
      slug,
      grantedTitle: state.grantedTitlesBySlug[slug],
      isCurrentUser: false,
    };
  });

  const all = [
    ...sampleRows,
    {
      rank: 0,
      name: `${state.nickname.trim() || "Sensei"} (Kamu)`,
      faculty: sigil.shortLabel,
      kanji: sigil.kanji,
      wins: state.userWins,
      points: state.userPoints,
      isSample: false,
      isCurrentUser: true,
      slug: userSlug,
      grantedTitle: state.grantedTitlesBySlug[userSlug] ?? state.profileConfig.customTitle,
    },
  ];

  // Sort Discord-scored players by points descending; keep unranked 0-pt guests at bottom
  all.sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (a.isCurrentUser && a.points === 0) return 1;
    if (b.isCurrentUser && b.points === 0) return -1;
    return b.wins - a.wins;
  });

  return all.map((entry, index) => ({
    ...entry,
    rank: entry.points > 0 ? index + 1 : 0,
  }));
}
