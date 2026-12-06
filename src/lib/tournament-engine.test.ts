import test from "node:test";
import assert from "node:assert/strict";
import {
  buildInitialBracket,
  getRoundNamesForSize,
  resolveThemePool,
} from "./tournament-engine.ts";
import type { PreviewCharacter } from "../data/preview-data.ts";

function makeChar(id: string, origin: string): PreviewCharacter {
  return {
    id,
    name: `Char ${id}`,
    aliases: [],
    origin,
    mediaType: "Anime",
    category: "anime-japan",
    categoryLabel: "Anime",
    kanjiMark: "異",
    traits: [],
    factSheet: "",
    crestTone: "#F0C457",
    previewRating: 85,
  };
}

test("getRoundNamesForSize returns proper single-elimination round names", () => {
  assert.deepEqual(getRoundNamesForSize(4), ["Semifinal", "Grand Final"]);
  assert.deepEqual(getRoundNamesForSize(8), [
    "Perempat Final",
    "Semifinal",
    "Grand Final",
  ]);
  assert.equal(getRoundNamesForSize(16).length, 4);
});

test("buildInitialBracket seeds players and applies round themes", () => {
  const players = Array.from({ length: 4 }, (_, i) => ({
    userId: `u${i + 1}`,
    usernameSlug: `p${i + 1}`,
    nickname: `Player ${i + 1}`,
    sigilId: "torii",
    checkedIn: true,
    joinedAt: "2026-12-07T00:00:00Z",
  }));
  const bracket = buildInitialBracket(players, 4, [
    {
      roundIndex: 0,
      roundName: "Semifinal",
      themeId: "isekai",
      themeLabel: "Dunia Isekai & Fantasi",
    },
    {
      roundIndex: 1,
      roundName: "Grand Final",
      themeId: "romance",
      themeLabel: "Romance & Slice of Life",
    },
  ]);

  assert.equal(bracket.length, 3);
  const semis = bracket.filter((m) => m.roundIndex === 0);
  assert.equal(semis.length, 2);
  assert.equal(semis[0].status, "READY");
  assert.equal(semis[0].themeId, "isekai");
  const finalMatch = bracket.find((m) => m.roundIndex === 1);
  assert.equal(finalMatch?.themeId, "romance");
  assert.equal(finalMatch?.status, "PENDING");
});

test("resolveThemePool locks custom pack IDs when 12+ theme characters exist", () => {
  const chars = Array.from({ length: 15 }, (_, i) =>
    makeChar(`isk-${i}`, "Re:ZERO -Starting Life in Another World-")
  );
  const pool = resolveThemePool(chars, "isekai");
  assert.equal(pool.allowedCharacterIds.length, 15);
});
