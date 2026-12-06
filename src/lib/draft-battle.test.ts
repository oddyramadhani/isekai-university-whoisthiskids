import test from "node:test";
import assert from "node:assert/strict";
import { doesCategoryCounter, evaluateDraftBattle } from "./draft-battle.ts";
import type { PreviewCharacter } from "../data/preview-data.ts";

function makeCard(
  id: string,
  category: PreviewCharacter["category"],
  origin: string,
  previewRating: number
): PreviewCharacter {
  return {
    id,
    name: id,
    aliases: [],
    origin,
    mediaType: "Anime",
    category,
    categoryLabel: category,
    kanjiMark: "星",
    traits: [],
    factSheet: "",
    crestTone: "#F0C457",
    previewRating,
  };
}

test("doesCategoryCounter follows Anime > VTuber > Game > Anime triangle", () => {
  assert.equal(doesCategoryCounter("anime-japan", "vtuber"), true);
  assert.equal(doesCategoryCounter("vtuber", "game-anime"), true);
  assert.equal(doesCategoryCounter("game-anime", "anime-japan"), true);
  assert.equal(doesCategoryCounter("anime-japan", "game-anime"), false);
});

test("evaluateDraftBattle computes base rating, synergy, counter bonus, and rank", () => {
  const p1 = {
    playerId: "p1",
    nickname: "Sensei",
    cards: [
      makeCard("a1", "anime-japan", "Frieren", 90),
      makeCard("g1", "game-anime", "Genshin Impact", 90),
      makeCard("v1", "vtuber", "Hololive", 90),
    ],
  };
  const p2 = {
    playerId: "p2",
    nickname: "Rival",
    cards: [
      makeCard("v2", "vtuber", "NIJISANJI", 88),
      makeCard("v3", "vtuber", "Hololive", 88),
      makeCard("v4", "vtuber", "Hololive", 88),
    ],
  };
  const standings = evaluateDraftBattle([p1, p2]);
  assert.equal(standings[0].playerId, "p1");
  assert.equal(standings[0].rank, 1);
  // p1 gets 270 base + 12 Tri-Fakultas + 6 counter (Anime > VTuber lead) = 288
  assert.equal(standings[0].totalScore, 288);
  // p2 gets 264 base + 8 Mono-Kategori + 10 Ikatan Series = 282
  assert.equal(standings[1].totalScore, 282);
});
