import test from "node:test";
import assert from "node:assert/strict";
import {
  canonicalizeSeriesName,
  matchesCharacterSearch,
  normalizeSearchText,
  sortMatchedCharacters,
} from "./character-search.ts";
import type { PreviewCharacter } from "../data/preview-data.ts";

function makeChar(overrides: Partial<PreviewCharacter>): PreviewCharacter {
  return {
    id: "char-1",
    name: "Pikachu",
    kanjiMark: "電",
    category: "game-anime",
    categoryLabel: "Game Anime Style",
    origin: "Pokémon",
    mediaType: "Game",
    imageUrl: undefined,
    previewRating: 90,
    traits: ["Electric", "Gen I"],
    factSheet: "Electric Mouse Pokemon",
    crestTone: "#F0C457",
    aliases: ["#025"],
    ...overrides,
  };
}

test("normalizeSearchText strips diacritics and punctuation", () => {
  assert.equal(normalizeSearchText("Pokémon"), "pokemon");
  assert.equal(normalizeSearchText("Honkai: Star Rail"), "honkai star rail");
  assert.equal(normalizeSearchText("Re:ZERO -Starting Life-"), "re zero starting life");
  assert.equal(normalizeSearchText("Fate/Grand Order"), "fate grand order");
});

test("canonicalizeSeriesName unifies English/Romaji and season suffixes", () => {
  assert.equal(canonicalizeSeriesName("Shingeki no Kyojin Season 3"), "Attack on Titan");
  assert.equal(canonicalizeSeriesName("Sousou no Frieren"), "Frieren");
  assert.equal(canonicalizeSeriesName("Holo no Graffiti"), "Hololive");
  assert.equal(canonicalizeSeriesName("Bocchi the Rock! 2nd Season"), "Bocchi the Rock!");
});

test("matchesCharacterSearch matches series synonyms, diacritics, and multi-token queries", () => {
  const pikachu = makeChar({});
  assert.equal(matchesCharacterSearch(pikachu, "pokemon"), true);
  assert.equal(matchesCharacterSearch(pikachu, "pokemon electric"), true);

  const mikasa = makeChar({
    id: "aot-1",
    name: "Mikasa Ackerman",
    origin: "Shingeki no Kyojin",
    category: "anime-japan",
    traits: ["Survey Corps"],
  });
  assert.equal(matchesCharacterSearch(mikasa, "attack on titan"), true);
  assert.equal(matchesCharacterSearch(mikasa, "aot"), true);

  const kafka = makeChar({
    id: "hsr-1",
    name: "Kafka",
    origin: "Honkai: Star Rail",
    traits: ["Stellaron Hunter"],
  });
  assert.equal(matchesCharacterSearch(kafka, "honkai star rail"), true);
  assert.equal(matchesCharacterSearch(kafka, "hsr"), true);

  const emilia = makeChar({
    id: "rezero-1",
    name: "Emilia",
    origin: "Re:ZERO -Starting Life in Another World-",
    category: "anime-japan",
  });
  assert.equal(matchesCharacterSearch(emilia, "re zero"), true);
  assert.equal(matchesCharacterSearch(emilia, "", "Re:ZERO"), true);
});

test("sortMatchedCharacters prioritizes exact name and series matches", () => {
  const side = makeChar({ id: "1", name: "Raiden", origin: "Metal Gear", previewRating: 99 });
  const series = makeChar({ id: "2", name: "Furina", origin: "Genshin Impact", previewRating: 95 });
  const sorted = sortMatchedCharacters([side, series], "genshin impact");
  assert.equal(sorted[0].id, "2");
});

test("expandSeriesSynonyms uses word boundaries for short codes (no nge->Avenger false match)", () => {
  const avenger = makeChar({
    id: "avg-1",
    name: "Jeanne Alter",
    origin: "Stranger Avenger Chronicles",
    traits: ["Dark Flame"],
    aliases: [],
  });
  assert.equal(matchesCharacterSearch(avenger, "evangelion"), false);
  assert.equal(canonicalizeSeriesName("SPY×FAMILY"), "Spy x Family");
  assert.equal(canonicalizeSeriesName("Honkai Star Rail"), "Honkai: Star Rail");
});
