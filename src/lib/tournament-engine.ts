import crypto from "node:crypto";
import type { NeonQueryFunction } from "@neondatabase/serverless";
import type { PreviewCharacter } from "../data/preview-data.ts";
import { matchesCharacterSearch } from "./character-search.ts";
import { getCachedDbCharacters } from "./db.ts";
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
    const matched = allCharacters.filter((char) =>
      preset.seriesKeywords.some((kw) => matchesCharacterSearch(char, kw))
    );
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
      const p1 = r === 0 ? seeded[m * 2] ?? null : null;
      const p2 = r === 0 ? seeded[m * 2 + 1] ?? null : null;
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

  // Propagate automatic BYEs in round 0 if bracket is partially filled
  for (const m of matches.filter((x) => x.roundIndex === 0)) {
    if (m.player1 && !m.player2) {
      m.winnerUserId = m.player1.userId;
      m.status = "FINISHED";
      const next = matches.find(
        (nx) =>
          nx.roundIndex === 1 && nx.matchIndex === Math.floor(m.matchIndex / 2)
      );
      if (next) {
        if (m.matchIndex % 2 === 0) next.player1 = m.player1;
        else next.player2 = m.player1;
        if (next.player1 && next.player2) next.status = "READY";
      }
    } else if (!m.player1 && !m.player2) {
      m.status = "FINISHED";
    }
  }

  return matches;
}

export async function advanceTournamentMatchWinner(
  sql: NeonQueryFunction<false, false>,
  tournamentId: string,
  matchId: string,
  winnerUserId: string
): Promise<void> {
  const rows = (await sql`
    SELECT id, status, bracket, champion_title
    FROM tournaments
    WHERE id = ${tournamentId}
    LIMIT 1
  `) as Array<{
    id: string;
    status: string;
    bracket: TournamentMatch[];
    champion_title: string;
  }>;

  const tournament = rows[0];
  if (!tournament || tournament.status === "FINISHED") return;

  const bracket = Array.isArray(tournament.bracket)
    ? [...tournament.bracket]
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

  if (target.roundIndex >= maxRound) {
    nextStatus = "FINISHED";
    championId = winnerUserId;
    if (tournament.champion_title?.trim()) {
      await sql`
        UPDATE users
        SET granted_title = ${tournament.champion_title.trim()},
            points = points + 100,
            wins = wins + 1,
            updated_at = NOW()
        WHERE id = ${winnerUserId}
      `;
    }
  } else {
    const nextMatch = bracket.find(
      (m) =>
        m.roundIndex === target.roundIndex + 1 &&
        m.matchIndex === Math.floor(target.matchIndex / 2)
    );
    if (nextMatch) {
      if (target.matchIndex % 2 === 0) {
        nextMatch.player1 = winnerObj;
      } else {
        nextMatch.player2 = winnerObj;
      }
      if (nextMatch.player1 && nextMatch.player2 && !nextMatch.roomCode) {
        const allChars = await getCachedDbCharacters();
        nextMatch.roomCode = await createTournamentMatchRoom(
          sql,
          tournamentId,
          nextMatch,
          allChars
        );
        nextMatch.status = "READY";
      }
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
