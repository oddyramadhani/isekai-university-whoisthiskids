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

test("resolveThemePool ignores non-matching categories or trait-only keyword mentions", () => {
  const vtuberWithPokemonTrait: PreviewCharacter = {
    ...makeChar("vt-1", "Hololive ID"),
    category: "vtuber",
    mediaType: "Streamer",
    traits: ["Suka main Pokemon"],
  };
  const realPokemon = Array.from({ length: 12 }, (_, i) => ({
    ...makeChar(`pk-${i}`, "Pokémon"),
    category: "game-anime" as const,
    mediaType: "Game" as const,
  }));
  const pool = resolveThemePool([vtuberWithPokemonTrait, ...realPokemon], "pokemon");
  assert.equal(pool.allowedCharacterIds.length, 12);
  assert.ok(!pool.allowedCharacterIds.includes("vt-1"));
});

test("buildInitialBracket propagates multi-round BYEs cleanly for partial 2/3/5-player brackets", () => {
  const makePlayers = (count: number) =>
    Array.from({ length: count }, (_, i) => ({
      userId: `u${i + 1}`,
      usernameSlug: `p${i + 1}`,
      nickname: `Player ${i + 1}`,
      sigilId: "torii",
      checkedIn: true,
      joinedAt: "2026-12-07T00:00:00Z",
    }));

  // 2 players in 4-player bracket -> both get R0 BYEs, Grand Final immediately READY!
  const b2in4 = buildInitialBracket(makePlayers(2), 4, []);
  const final2in4 = b2in4.find((m) => m.roundIndex === 1);
  assert.equal(final2in4?.status, "READY");
  assert.ok(final2in4?.player1 && final2in4?.player2);

  // 2 players in 8-player bracket -> opposite halves propagate all the way to Grand Final READY!
  const b2in8 = buildInitialBracket(makePlayers(2), 8, []);
  const final2in8 = b2in8.find((m) => m.roundIndex === 2);
  assert.equal(final2in8?.status, "READY");
  assert.ok(final2in8?.player1 && final2in8?.player2);

  // 3 players in 8-player bracket -> 1 READY match in R0 + 1 BYE player in Grand Final (never stuck!)
  const b3in8 = buildInitialBracket(makePlayers(3), 8, []);
  const readyMatches3in8 = b3in8.filter((m) => m.status === "READY");
  assert.equal(readyMatches3in8.length, 1);
  const final3in8 = b3in8.find((m) => m.roundIndex === 2);
  assert.ok(Boolean(final3in8?.player1) !== Boolean(final3in8?.player2));

  // 5 players in 8-player bracket -> 1 READY R0 match + 1 READY R1 match (no stalled empty branches)
  const b5in8 = buildInitialBracket(makePlayers(5), 8, []);
  const r0Ready = b5in8.filter((m) => m.roundIndex === 0 && m.status === "READY");
  const r1Ready = b5in8.filter((m) => m.roundIndex === 1 && m.status === "READY");
  assert.equal(r0Ready.length, 1);
  assert.equal(r1Ready.length, 1);
});
