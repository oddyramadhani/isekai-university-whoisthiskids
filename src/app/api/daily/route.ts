import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import {
  getCharactersByIds,
  getDailyTargetCharacter,
  getSql,
  invalidateLeaderboardCache,
  queryCharactersFromDb,
  recordCharacterOutcome,
} from "@/lib/db";
import {
  applyCharacterSolveToProfileConfig,
  applyDailyGuessToState,
  buildDailyHints,
  compareDailyGuess,
  DAILY_MAX_GUESSES,
  DAILY_REWARD_POINTS,
  extractDailyChallengeState,
  getWibDateKey,
  STREAK_BANNERS,
} from "@/lib/progression";
import { checkPreviewFuzzyGuess } from "@/data/preview-data";

export async function GET(request: NextRequest) {
  try {
    const todayDate = getWibDateKey();
    const [target, user] = await Promise.all([
      getDailyTargetCharacter(todayDate),
      getCurrentUser(),
    ]);
    if (!target) {
      return NextResponse.json(
        { error: "Katalog karakter belum tersedia." },
        { status: 503 }
      );
    }

    const guestParam = request.nextUrl.searchParams.get("guesses") ?? "";
    const guestIds = guestParam
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, DAILY_MAX_GUESSES);

    const state = user
      ? extractDailyChallengeState(
          user.profileConfig as Record<string, unknown> | undefined,
          todayDate
        )
      : {
          currentStreak: 0,
          bestStreak: 0,
          totalSolved: 0,
          lastPlayedDate: "",
          lastSolvedDate: "",
          todayDate,
          todayGuessIds: guestIds,
          todaySolved: guestIds.includes(target.id),
        };

    const byId =
      state.todayGuessIds.length > 0
        ? await getCharactersByIds(state.todayGuessIds)
        : new Map();
    const comparisons = state.todayGuessIds
      .map((id) => byId.get(id))
      .filter((c): c is NonNullable<typeof c> => Boolean(c))
      .map((guessChar) => compareDailyGuess(guessChar, target));

    const finished =
      state.todaySolved || comparisons.length >= DAILY_MAX_GUESSES;

    return NextResponse.json(
      {
        dateKey: todayDate,
        maxGuesses: DAILY_MAX_GUESSES,
        rewardPoints: DAILY_REWARD_POINTS,
        isLoggedIn: Boolean(user),
        streak: {
          currentStreak: state.currentStreak,
          bestStreak: state.bestStreak,
          totalSolved: state.totalSolved,
        },
        streakBanners: STREAK_BANNERS.map((b) => ({
          ...b,
          unlocked: state.bestStreak >= b.reqStreak,
        })),
        comparisons,
        solved: state.todaySolved,
        finished,
        hints: buildDailyHints(target, comparisons.length, finished),
        revealedAnswer: finished ? target : null,
      },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  } catch {
    return NextResponse.json(
      { error: "Gagal memuat Daily Challenge." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      characterId?: string;
      guessText?: string;
      guestGuessIds?: string[];
    };

    const todayDate = getWibDateKey();
    const [target, user] = await Promise.all([
      getDailyTargetCharacter(todayDate),
      getCurrentUser(),
    ]);
    if (!target) {
      return NextResponse.json(
        { error: "Katalog karakter belum tersedia." },
        { status: 503 }
      );
    }

    let guessedChar = body.characterId
      ? (await getCharactersByIds([body.characterId])).get(body.characterId)
      : undefined;

    if (!guessedChar && typeof body.guessText === "string" && body.guessText.trim()) {
      const text = body.guessText.trim();
      const searchRes = await queryCharactersFromDb({
        search: text,
        limit: 15,
      });
      guessedChar = searchRes.characters.find(
        (c) => checkPreviewFuzzyGuess(text, c).matched
      );
    }

    if (!guessedChar) {
      return NextResponse.json(
        { error: "Pilih karakter dari daftar saran terlebih dahulu." },
        { status: 400 }
      );
    }

    const sql = getSql();

    if (user && sql) {
      const existingConfig =
        (user.profileConfig as Record<string, unknown> | undefined) ?? {};
      const prevState = extractDailyChallengeState(existingConfig, todayDate);

      if (prevState.todaySolved || prevState.todayGuessIds.length >= DAILY_MAX_GUESSES) {
        return NextResponse.json(
          { error: "Daily Challenge hari ini sudah selesai." },
          { status: 409 }
        );
      }
      if (prevState.todayGuessIds.includes(guessedChar.id)) {
        return NextResponse.json(
          { error: "Karakter tersebut sudah kamu tebak hari ini." },
          { status: 400 }
        );
      }

      const isMatch = guessedChar.id === target.id;
      const { next, newlySolvedToday } = applyDailyGuessToState(
        prevState,
        todayDate,
        guessedChar.id,
        isMatch
      );

      let nextProfileConfig: Record<string, unknown> = {
        ...existingConfig,
        _dailyChallenge: next,
      };
      if (newlySolvedToday) {
        nextProfileConfig = applyCharacterSolveToProfileConfig(
          nextProfileConfig,
          target,
          { bestDailyStreak: next.bestStreak }
        );
      }

      const bonusPoints = newlySolvedToday ? DAILY_REWARD_POINTS : 0;
      await sql`
        UPDATE users
        SET points = points + ${bonusPoints},
            profile_config = ${JSON.stringify(nextProfileConfig)}::jsonb,
            updated_at = NOW()
        WHERE id = ${user.id}
      `;

      if (bonusPoints > 0) {
        await invalidateLeaderboardCache();
      }

      if (isMatch) {
        await recordCharacterOutcome(target.id, "solved");
      } else if (next.todayGuessIds.length >= DAILY_MAX_GUESSES) {
        await recordCharacterOutcome(target.id, "wrong");
      }

      const resolvedById = await getCharactersByIds(next.todayGuessIds);
      resolvedById.set(guessedChar.id, guessedChar);
      const comparisons = next.todayGuessIds
        .map((id) => resolvedById.get(id))
        .filter((c): c is NonNullable<typeof c> => Boolean(c))
        .map((c) => compareDailyGuess(c, target));
      const finished = next.todaySolved || comparisons.length >= DAILY_MAX_GUESSES;

      return NextResponse.json({
        dateKey: todayDate,
        maxGuesses: DAILY_MAX_GUESSES,
        rewardPoints: DAILY_REWARD_POINTS,
        awardedPoints: bonusPoints,
        isLoggedIn: true,
        streak: {
          currentStreak: next.currentStreak,
          bestStreak: next.bestStreak,
          totalSolved: next.totalSolved,
        },
        streakBanners: STREAK_BANNERS.map((b) => ({
          ...b,
          unlocked: next.bestStreak >= b.reqStreak,
        })),
        comparisons,
        solved: next.todaySolved,
        finished,
        hints: buildDailyHints(target, comparisons.length, finished),
        revealedAnswer: finished ? target : null,
      });
    }

    // Guest mode (stored client-side in localStorage, validated server-side)
    const rawGuestIds = Array.isArray(body.guestGuessIds)
      ? body.guestGuessIds
          .filter((id): id is string => typeof id === "string" && id.length > 0)
          .slice(0, DAILY_MAX_GUESSES)
      : [];
    const guestCharMap = await getCharactersByIds([
      ...rawGuestIds,
      guessedChar.id,
    ]);
    guestCharMap.set(guessedChar.id, guessedChar);
    const prevGuestIds = rawGuestIds.filter((id) => guestCharMap.has(id));
    if (
      prevGuestIds.includes(target.id) ||
      prevGuestIds.length >= DAILY_MAX_GUESSES
    ) {
      return NextResponse.json(
        { error: "Daily Challenge hari ini sudah selesai." },
        { status: 409 }
      );
    }
    if (prevGuestIds.includes(guessedChar.id)) {
      return NextResponse.json(
        { error: "Karakter tersebut sudah kamu tebak hari ini." },
        { status: 400 }
      );
    }

    const nextIds = [...prevGuestIds, guessedChar.id];
    const solved = nextIds.includes(target.id);
    if (solved) {
      await recordCharacterOutcome(target.id, "solved");
    } else if (nextIds.length >= DAILY_MAX_GUESSES) {
      await recordCharacterOutcome(target.id, "wrong");
    }

    const comparisons = nextIds
      .map((id) => guestCharMap.get(id))
      .filter((c): c is NonNullable<typeof c> => Boolean(c))
      .map((c) => compareDailyGuess(c, target));
    const finished = solved || comparisons.length >= DAILY_MAX_GUESSES;

    return NextResponse.json({
      dateKey: todayDate,
      maxGuesses: DAILY_MAX_GUESSES,
      rewardPoints: DAILY_REWARD_POINTS,
      awardedPoints: 0,
      isLoggedIn: false,
      guestGuessIds: nextIds,
      streak: { currentStreak: solved ? 1 : 0, bestStreak: solved ? 1 : 0, totalSolved: solved ? 1 : 0 },
      streakBanners: STREAK_BANNERS.map((b) => ({ ...b, unlocked: false })),
      comparisons,
      solved,
      finished,
      hints: buildDailyHints(target, comparisons.length, finished),
      revealedAnswer: finished ? target : null,
    });
  } catch {
    return NextResponse.json(
      { error: "Gagal memproses tebakan Daily Challenge." },
      { status: 500 }
    );
  }
}
