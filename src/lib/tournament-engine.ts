import crypto from "node:crypto";
import type { NeonQueryFunction } from "@neondatabase/serverless";
import type { PreviewCharacter } from "../data/preview-data.ts";
import { matchesCharacterSearch } from "./character-search.ts";
import { sampleGameCharactersFromDb } from "./db.ts";
import {
  grantProfileBadgeToConfig,
  sanitizeGrantedTitleColor,
  sanitizeTournamentChampionBadge,
} from "./profile-badges.ts";
import type { RoomCategoryPackId } from "./room-helpers.ts";

export interface TournamentThemePreset {
  id: string;
  label: string;
  description: string;
  categories: RoomCategoryPackId[];
  seriesKeywords: string[];
}

export const TOURNAMENT_THEME_PRESETS: TournamentThemePreset[] = [
  {
    id: "all-star",
    label: "All-Star Akademi",
    description: "Seluruh karakter Anime, Game, dan VTuber",
    categories: [],
    seriesKeywords: [],
  },
  {
    id: "isekai",
    label: "Dunia Isekai & Fantasi",
    description: "Re:ZERO, KonoSuba, Mushoku Tensei, TenSura, Frieren, SAO",
    categories: ["anime-japan"],
    seriesKeywords: [
      "re zero",
      "konosuba",
      "mushoku tensei",
      "tensura",
      "eminence in shadow",
      "sword art online",
      "frieren",
      "overlord",
      "shield hero",
      "no game no life",
    ],
  },
  {
    id: "romance",
    label: "Romance & Slice of Life",
    description: "Kaguya-sama, Oshi no Ko, Bocchi the Rock, Spy x Family, Horimiya",
    categories: ["anime-japan"],
    seriesKeywords: [
      "kaguya sama",
      "oshi no ko",
      "bocchi the rock",
      "spy x family",
      "horimiya",
      "toradora",
      "clannad",
      "dress up darling",
      "quintessential",
      "komi",
    ],
  },
  {
    id: "shonen",
    label: "Action & Shonen",
    description: "Attack on Titan, Jujutsu Kaisen, Demon Slayer, Chainsaw Man, MHA",
    categories: ["anime-japan"],
    seriesKeywords: [
      "attack on titan",
      "jujutsu kaisen",
      "demon slayer",
      "chainsaw man",
      "my hero academia",
      "hunter x hunter",
      "fullmetal alchemist",
      "one piece",
      "naruto",
      "bleach",
    ],
  },
  {
    id: "game-gacha",
    label: "Game & Gacha",
    description: "Genshin Impact, Honkai: Star Rail, Blue Archive, FGO, Arknights",
    categories: ["game-anime"],
    seriesKeywords: [],
  },
  {
    id: "vtuber-stage",
    label: "Panggung VTuber",
    description: "Hololive, HoloID, NIJISANJI, dan Agensi VTuber",
    categories: ["vtuber"],
    seriesKeywords: [],
  },
  {
    id: "pokemon",
    label: "Pokémon Pokédex",
    description: "Khusus karakter dan spesies dari dunia Pokémon",
    categories: ["game-anime"],
    seriesKeywords: ["pokemon"],
  },
];

export interface TournamentParticipant {
  userId: string;
  usernameSlug: string;
  nickname: string;
  sigilId: string;
  checkedIn: boolean;
  joinedAt: string;
}

export interface TournamentRoundTheme {
  roundIndex: number;
  roundName: string;
  themeId: string;
  themeLabel: string;
}

export interface TournamentMatch {
  id: string;
  roundIndex: number;
  matchIndex: number;
  roundName: string;
  themeId: string;
  themeLabel: string;
  player1: TournamentParticipant | null;
  player2: TournamentParticipant | null;
  winnerUserId: string | null;
  roomCode: string | null;
  status: "PENDING" | "READY" | "FINISHED";
}

export function getRoundNamesForSize(maxPlayers: number): string[] {
  if (maxPlayers <= 4) return ["Semifinal", "Grand Final"];
  if (maxPlayers <= 8) return ["Perempat Final", "Semifinal", "Grand Final"];
  return ["Babak 16 Besar", "Perempat Final", "Semifinal", "Grand Final"];
}

export function resolveThemePool(
  allCharacters: PreviewCharacter[],
  themeId: string
): {
  themeLabel: string;
  allowedCategories: RoomCategoryPackId[];
  allowedCharacterIds: string[];
} {
  const preset =
    TOURNAMENT_THEME_PRESETS.find((t) => t.id === themeId) ??
    TOURNAMENT_THEME_PRESETS[0];

  if (preset.seriesKeywords.length > 0) {
    const matched = allCharacters.filter((char) => {
      if (preset.categories.length > 0) {
        const normCat =
          char.category === "meme-anime" ? "anime-japan" : char.category;
        if (!preset.categories.includes(normCat as RoomCategoryPackId)) {
          return false;
        }
      }
      return preset.seriesKeywords.some((kw) =>
        matchesCharacterSearch(char, "", kw)
      );
    });
    if (matched.length >= 12) {
      const shuffled = [...matched];
      for (let i = shuffled.length - 1; i > 0; i--) {
        const j = crypto.randomInt(0, i + 1);
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
      }
      return {
        themeLabel: preset.label,
        allowedCategories: preset.categories,
        allowedCharacterIds: shuffled.slice(0, 60).map((c) => c.id),
      };
    }
  }

  return {
    themeLabel: preset.label,
    allowedCategories: preset.categories,
    allowedCharacterIds: [],
  };
}

function generateTournamentRoomCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let suffix = "";
  for (let i = 0; i < 5; i++) {
    suffix += chars[crypto.randomInt(0, chars.length)];
  }
  return `T${suffix}`;
}

export async function createTournamentMatchRoom(
  sql: NeonQueryFunction<false, false>,
  tournamentId: string,
  match: TournamentMatch,
  allCharacters: PreviewCharacter[]
): Promise<string> {
  const pool = resolveThemePool(allCharacters, match.themeId);
  const code = generateTournamentRoomCode();
  const allowedUsers = [match.player1?.userId, match.player2?.userId].filter(
    (id): id is string => Boolean(id)
  );
  const settings = {
    rhythm: "turn-based",
    maxLives: 3,
    turnTimer: 120,
    partyFinish: "first-winner",
    gameMode: "classic",
    allowedCategories: pool.allowedCategories,
    allowedCharacterIds: pool.allowedCharacterIds,
    tabooMode: false,
    tournamentId,
    tournamentMatchId: match.id,
    tournamentThemeLabel: match.themeLabel,
    tournamentAllowedUserIds: allowedUsers,
  };

  await sql`
    INSERT INTO rooms (code, status, host_player_id, state_version, settings)
    VALUES (${code}, 'LOBBY', '', 1, ${JSON.stringify(settings)}::jsonb)
  `;
  return code;
}

function getBalancedSlotOrder(matchCount: number): number[] {
  if (matchCount <= 1) return [0];
  if (matchCount === 2) return [0, 1];
  if (matchCount === 4) return [0, 2, 1, 3];
  if (matchCount === 8) return [0, 4, 2, 6, 1, 5, 3, 7];
  return Array.from({ length: matchCount }, (_, i) => i);
}

/**
 * Propagates BYEs and empty dead branches across all rounds so partially filled
 * brackets never stall in PENDING.
 */
function propagateBracketByes(
  matches: TournamentMatch[],
  totalRounds: number
): void {
  const byCoord = new Map<string, TournamentMatch>();
  for (const m of matches) {
    byCoord.set(`${m.roundIndex}:${m.matchIndex}`, m);
  }

  for (let r = 0; r < totalRounds; r++) {
    const roundMatches = matches.filter((m) => m.roundIndex === r);
    for (const m of roundMatches) {
      if (m.status === "FINISHED") continue;

      if (m.player1 && m.player2) {
        m.status = "READY";
        continue;
      }

      // Check whether both feeder matches (or round 0 seeding) can no longer supply missing slots
      const leftFeeder =
        r === 0 ? null : byCoord.get(`${r - 1}:${m.matchIndex * 2}`) ?? null;
      const rightFeeder =
        r === 0 ? null : byCoord.get(`${r - 1}:${m.matchIndex * 2 + 1}`) ?? null;

      const p1Dead =
        !m.player1 &&
        (r === 0 || (leftFeeder?.status === "FINISHED" && !leftFeeder.winnerUserId));
      const p2Dead =
        !m.player2 &&
        (r === 0 || (rightFeeder?.status === "FINISHED" && !rightFeeder.winnerUserId));

      if (p1Dead && p2Dead) {
        m.status = "FINISHED";
        m.winnerUserId = null;
      } else if ((m.player1 && p2Dead) || (m.player2 && p1Dead)) {
        const advancer = (m.player1 ?? m.player2)!;
        m.winnerUserId = advancer.userId;
        m.status = "FINISHED";
        if (r + 1 < totalRounds) {
          const next = byCoord.get(`${r + 1}:${Math.floor(m.matchIndex / 2)}`);
          if (next) {
            if (m.matchIndex % 2 === 0) next.player1 = advancer;
            else next.player2 = advancer;
          }
        }
      }
    }
  }
}

export function buildInitialBracket(
  participants: TournamentParticipant[],
  maxPlayers: 4 | 8 | 16,
  roundThemes: TournamentRoundTheme[]
): TournamentMatch[] {
  const roundNames = getRoundNamesForSize(maxPlayers);
  const totalRounds = roundNames.length;
  const seeded = [...participants].slice(0, maxPlayers);
  for (let i = seeded.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [seeded[i], seeded[j]] = [seeded[j], seeded[i]];
  }

  const r0MatchCount = maxPlayers / 2;
  const r0Pairs: Array<
    [TournamentParticipant | null, TournamentParticipant | null]
  > = Array.from({ length: r0MatchCount }, () => [null, null]);
  const slotOrder = getBalancedSlotOrder(r0MatchCount);

  // Fill one slot per match across opposite halves first, then pair remaining players
  seeded.forEach((participant, idx) => {
    const matchIdx = slotOrder[idx % r0MatchCount];
    if (idx < r0MatchCount) {
      r0Pairs[matchIdx][0] = participant;
    } else {
      r0Pairs[matchIdx][1] = participant;
    }
  });

  const matches: TournamentMatch[] = [];
  for (let r = 0; r < totalRounds; r++) {
    const matchCount = maxPlayers / Math.pow(2, r + 1);
    const themeMeta = roundThemes[r] ?? {
      roundIndex: r,
      roundName: roundNames[r],
      themeId: "all-star",
      themeLabel: "All-Star Akademi",
    };
    for (let m = 0; m < matchCount; m++) {
      const p1 = r === 0 ? r0Pairs[m][0] : null;
      const p2 = r === 0 ? r0Pairs[m][1] : null;
      matches.push({
        id: `r${r}-m${m}`,
        roundIndex: r,
        matchIndex: m,
        roundName: roundNames[r],
        themeId: themeMeta.themeId,
        themeLabel: themeMeta.themeLabel,
        player1: p1,
        player2: p2,
        winnerUserId: null,
        roomCode: null,
        status: p1 && p2 ? "READY" : "PENDING",
      });
    }
  }

  propagateBracketByes(matches, totalRounds);
  return matches;
}

export async function advanceTournamentMatchWinner(
  sql: NeonQueryFunction<false, false>,
  tournamentId: string,
  matchId: string,
  winnerUserId: string
): Promise<void> {
  const rows = (await sql`
    SELECT id, title, status, bracket, champion_title, champion_title_color, champion_badge
    FROM tournaments
    WHERE id = ${tournamentId}
    LIMIT 1
  `) as Array<{
    id: string;
    title: string;
    status: string;
    bracket: TournamentMatch[];
    champion_title: string;
    champion_title_color: string | null;
    champion_badge: unknown;
  }>;

  const tournament = rows[0];
  if (!tournament || tournament.status === "FINISHED") return;

  const bracket = Array.isArray(tournament.bracket)
    ? structuredClone(tournament.bracket)
    : [];
  const target = bracket.find((m) => m.id === matchId);
  if (!target || target.status === "FINISHED") return;

  const winnerObj =
    target.player1?.userId === winnerUserId
      ? target.player1
      : target.player2?.userId === winnerUserId
        ? target.player2
        : null;
  if (!winnerObj) return;

  target.winnerUserId = winnerUserId;
  target.status = "FINISHED";

  const maxRound = bracket.reduce((acc, m) => Math.max(acc, m.roundIndex), 0);
  let nextStatus = tournament.status;
  let championId: string | null = null;

  let current = target;
  while (current.roundIndex < maxRound) {
    const nextMatch = bracket.find(
      (m) =>
        m.roundIndex === current.roundIndex + 1 &&
        m.matchIndex === Math.floor(current.matchIndex / 2)
    );
    if (!nextMatch) break;

    if (current.matchIndex % 2 === 0) {
      nextMatch.player1 = winnerObj;
    } else {
      nextMatch.player2 = winnerObj;
    }

    const siblingMatchIndex =
      current.matchIndex % 2 === 0
        ? current.matchIndex + 1
        : current.matchIndex - 1;
    const siblingFeeder = bracket.find(
      (m) =>
        m.roundIndex === current.roundIndex && m.matchIndex === siblingMatchIndex
    );

    if (nextMatch.player1 && nextMatch.player2) {
      if (!nextMatch.roomCode) {
        const preset =
          TOURNAMENT_THEME_PRESETS.find((t) => t.id === nextMatch.themeId) ??
          TOURNAMENT_THEME_PRESETS[0];
        const sampledChars =
          preset.seriesKeywords.length > 0
            ? await sampleGameCharactersFromDb({
                categories: preset.categories,
                seriesKeywords: preset.seriesKeywords,
                limit: 80,
              })
            : [];
        nextMatch.roomCode = await createTournamentMatchRoom(
          sql,
          tournamentId,
          nextMatch,
          sampledChars
        );
      }
      nextMatch.status = "READY";
      break;
    }

    // If sibling branch is already a finished empty BYE, auto-advance winner through nextMatch
    if (siblingFeeder?.status === "FINISHED" && !siblingFeeder.winnerUserId) {
      nextMatch.winnerUserId = winnerUserId;
      nextMatch.status = "FINISHED";
      current = nextMatch;
      continue;
    }

    break;
  }

  const finalMatch = bracket.find((m) => m.roundIndex === maxRound);
  if (finalMatch?.status === "FINISHED" && finalMatch.winnerUserId) {
    nextStatus = "FINISHED";
    championId = finalMatch.winnerUserId;
    const trimmedTitle = tournament.champion_title?.trim();
    const titleColor = sanitizeGrantedTitleColor(
      tournament.champion_title_color
    );
    const champBadge = sanitizeTournamentChampionBadge(
      tournament.champion_badge,
      `Juara 1 · ${tournament.title}`
    );

    const userRows = (await sql`
      SELECT profile_config FROM users WHERE id = ${championId} LIMIT 1
    `) as Array<{ profile_config: Record<string, unknown> | null }>;
    let nextProfileConfig: Record<string, unknown> = userRows[0]?.profile_config
      ? { ...userRows[0].profile_config }
      : {};

    if (trimmedTitle) {
      if (titleColor) {
        nextProfileConfig._grantedTitleColor = titleColor;
      } else {
        delete nextProfileConfig._grantedTitleColor;
      }
    }

    if (champBadge) {
      const updatedCfg = grantProfileBadgeToConfig(nextProfileConfig, {
        id: `trn-${tournament.id}`,
        imageUrl: champBadge.imageUrl,
        description: champBadge.description,
        awardedAt: new Date().toISOString(),
        url: champBadge.url ?? "/tournaments",
        tournamentId: tournament.id,
      });
      if (updatedCfg) nextProfileConfig = updatedCfg;
    }

    if (trimmedTitle) {
      await sql`
        UPDATE users
        SET granted_title = ${trimmedTitle},
            profile_config = ${JSON.stringify(nextProfileConfig)}::jsonb,
            points = points + 100,
            wins = wins + 1,
            updated_at = NOW()
        WHERE id = ${championId}
      `;
    } else {
      await sql`
        UPDATE users
        SET profile_config = ${JSON.stringify(nextProfileConfig)}::jsonb,
            points = points + 100,
            wins = wins + 1,
            updated_at = NOW()
        WHERE id = ${championId}
      `;
    }
  }

  await sql`
    UPDATE tournaments
    SET status = ${nextStatus},
        bracket = ${JSON.stringify(bracket)}::jsonb,
        champion_user_id = COALESCE(${championId}, champion_user_id),
        updated_at = NOW()
    WHERE id = ${tournamentId}
  `;
}

export async function syncTournamentRoomFinished(
  sql: NeonQueryFunction<false, false>,
  tournamentId?: string | null,
  matchId?: string | null,
  roomCode?: string | null
): Promise<void> {
  if (!tournamentId || !matchId || !roomCode) return;
  try {
    const winnerRows = (await sql`
      SELECT user_id
      FROM room_players
      WHERE room_code = ${roomCode}
        AND kicked_at IS NULL
        AND finished_rank = 1
        AND user_id IS NOT NULL
      LIMIT 1
    `) as Array<{ user_id: string }>;
    const winnerUserId = winnerRows[0]?.user_id;
    if (winnerUserId) {
      await advanceTournamentMatchWinner(
        sql,
        tournamentId,
        matchId,
        winnerUserId
      );
    }
  } catch {
    // Non-blocking tournament sync
  }
}
