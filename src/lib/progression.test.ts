import test from "node:test";
import assert from "node:assert/strict";
import {
  applyCharacterSolveToProfileConfig,
  applyDailyGuessToState,
  buildDailyHints,
  compareDailyGuess,
  extractDailyChallengeState,
  getPreviousWibDateKey,
  getWibDateKey,
  pickDailyCharacter,
} from "./progression.ts";
import type { PreviewCharacter } from "../data/preview-data.ts";

function sampleChar(overrides: Partial<PreviewCharacter>): PreviewCharacter {
  return {
    id: "c1",
    name: "Furina",
    aliases: ["Focalors"],
    origin: "Genshin Impact",
    mediaType: "Game",
    category: "game-anime",
    categoryLabel: "Game Anime Style",
    kanjiMark: "水",
    traits: ["Hydro", "Archon"],
    factSheet: "Hydro Archon of Fontaine",
    crestTone: "#68B5F0",
    previewRating: 96,
    imageUrl: "https://example.com/furina.jpg",
    ...overrides,
  };
}

test("getWibDateKey and getPreviousWibDateKey compute UTC+7 dates accurately", () => {
  const key = getWibDateKey(new Date("2026-12-06T20:00:00.000Z")); // 03:00 WIB on Dec 7
  assert.equal(key, "2026-12-07");
  assert.equal(getPreviousWibDateKey("2026-12-07"), "2026-12-06");
});

test("pickDailyCharacter is deterministic for same dateKey", () => {
  const pool = [
    sampleChar({ id: "a" }),
    sampleChar({ id: "b" }),
    sampleChar({ id: "c" }),
  ];
  const first = pickDailyCharacter(pool, "2026-12-07");
  const second = pickDailyCharacter([...pool].reverse(), "2026-12-07");
  assert.equal(first?.id, second?.id);
});

test("compareDailyGuess reports rating direction, canonical series, and shared traits", () => {
  const target = sampleChar({ id: "t1", previewRating: 95, traits: ["Hydro", "Sword"] });
  const guess = sampleChar({ id: "g1", previewRating: 88, traits: ["Hydro", "Polearm"] });
  const cmp = compareDailyGuess(guess, target);
  assert.equal(cmp.matched, false);
  assert.equal(cmp.seriesMatch, true);
  assert.equal(cmp.ratingRelation, "higher");
  assert.deepEqual(cmp.sharedTraits, ["Hydro"]);
});

test("applyDailyGuessToState increments consecutive daily streak and resets on miss", () => {
  const day1 = extractDailyChallengeState({}, "2026-12-06");
  const r1 = applyDailyGuessToState(day1, "2026-12-06", "c1", true);
  assert.equal(r1.newlySolvedToday, true);
  assert.equal(r1.next.currentStreak, 1);

  const day2Init = extractDailyChallengeState({ _dailyChallenge: r1.next }, "2026-12-07");
  assert.equal(day2Init.currentStreak, 1);
  const r2 = applyDailyGuessToState(day2Init, "2026-12-07", "c2", true);
  assert.equal(r2.next.currentStreak, 2);
  assert.equal(r2.next.bestStreak, 2);

  // Skip Dec 8 -> check Dec 9 resets active streak while keeping bestStreak
  const day4Init = extractDailyChallengeState({ _dailyChallenge: r2.next }, "2026-12-09");
  assert.equal(day4Init.currentStreak, 0);
  assert.equal(day4Init.bestStreak, 2);
});

test("applyCharacterSolveToProfileConfig tracks unique collection, mastery, and badges", () => {
  let cfg: Record<string, unknown> = {};
  cfg = applyCharacterSolveToProfileConfig(cfg, sampleChar({ id: "g1" }), {
    flawlessWin: true,
    bestDailyStreak: 3,
  });
  assert.deepEqual(cfg._collectionIds, ["g1"]);
  assert.ok((cfg._badges as string[]).includes("first-seal"));
  assert.ok((cfg._badges as string[]).includes("flawless-win"));
  assert.ok((cfg._badges as string[]).includes("daily-streak-3"));
  assert.equal((cfg._seriesMastery as Record<string, number>)["Genshin Impact"], 1);
});

test("compareDailyGuess and buildDailyHints normalize meme-anime to anime-japan and avoid name-leaking traits", () => {
  const target = sampleChar({
    id: "meme-1",
    name: "Frieren",
    category: "meme-anime",
    mediaType: "Anime",
    traits: ["Frieren meme", "Elf penyihir"],
  });
  const guess = sampleChar({
    id: "an-1",
    name: "Gojo",
    category: "anime-japan",
    mediaType: "Anime",
  });
  const cmp = compareDailyGuess(guess, target);
  assert.equal(cmp.categoryMatch, true);
  assert.equal(cmp.guessCategory, "anime-japan");

  const hints = buildDailyHints(target, 4, false);
  assert.ok(hints.categoryHint?.includes("Kategori: Anime"));
  assert.ok(hints.traitHint?.includes("Elf penyihir"));
});
