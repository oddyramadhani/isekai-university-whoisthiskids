import test from "node:test";
import assert from "node:assert/strict";
import {
  buildProgressiveClues,
  buildSanitizedTriviaDTO,
  createInitialTriviaState,
  handleTriviaPlayerRemoved,
  maskCharacterName,
  stepTriviaAction,
} from "./trivia-mode.ts";
import type { PreviewCharacter } from "../../data/preview-data.ts";

function sampleCatalog(): PreviewCharacter[] {
  return [
    {
      id: "gojo",
      name: "Gojo Satoru",
      aliases: ["Satoru Gojo"],
      origin: "Jujutsu Kaisen",
      mediaType: "Anime",
      category: "anime-japan",
      categoryLabel: "Anime & Kultur Jepang",
      kanjiMark: "五",
      traits: ["Rambut putih", "Limitless"],
      factSheet: "",
      crestTone: "#F0C457",
      previewRating: 98,
      imageUrl: "https://example.com/gojo.png",
    },
    {
      id: "hutao",
      name: "Hu Tao",
      aliases: ["Director Hu"],
      origin: "Genshin Impact",
      mediaType: "Game",
      category: "game-anime",
      categoryLabel: "Game Anime Style",
      kanjiMark: "胡",
      traits: ["Wangsheng", "Tombak Pyro"],
      factSheet: "",
      crestTone: "#F47C87",
      previewRating: 97,
      imageUrl: "https://example.com/hutao.png",
    },
    {
      id: "suisei",
      name: "Hoshimachi Suisei",
      aliases: ["Sui-chan"],
      origin: "Hololive JP",
      mediaType: "Streamer",
      category: "vtuber",
      categoryLabel: "Streamer / VTuber",
      kanjiMark: "彗",
      traits: ["Komet biru", "Jago Tetris"],
      factSheet: "",
      crestTone: "#41DFB3",
      previewRating: 95,
      imageUrl: "https://example.com/suisei.png",
    },
  ];
}

test("maskCharacterName preserves initials and hides remaining letters", () => {
  assert.equal(maskCharacterName("Gojo Satoru"), "G___ S_____");
});

test("Speed Trivia reveals progressive clues without leaking answer and awards stage + first-blood points", () => {
  const t0 = 1_700_000_000_000;
  const init = createInitialTriviaState(
    sampleCatalog(),
    [
      { id: "p1", nickname: "Oddy" },
      { id: "p2", nickname: "Rama" },
    ],
    t0,
    2
  );
  assert.equal(init.ok, true);
  if (!init.ok) return;

  const q1 = init.state.questions[0];

  // At t0 (stage 1), only 1 clue is exposed and secret name is NOT in clues
  const dto1 = buildSanitizedTriviaDTO(init.state, "p1", t0);
  assert.equal(dto1?.clues.length, 1);
  assert.ok(!dto1?.clues.join(" ").includes(q1.name));

  // At t0 + 21s (stage 3), 3 clues are exposed automatically without DB write
  const dto3 = buildSanitizedTriviaDTO(init.state, "p1", t0 + 21_000);
  assert.equal(dto3?.effectiveStage, 3);
  assert.equal(dto3?.clues.length, 3);

  // p1 solves at Stage 1 -> 300 + 50 first blood = 350 pts
  const g1 = stepTriviaAction(
    init.state,
    "p1",
    true,
    "trivia_guess",
    q1.name,
    t0 + 2_000
  );
  assert.equal(g1.ok, true);
  if (!g1.ok) return;
  assert.equal(g1.correct, true);
  assert.equal(g1.pointsAwarded, 350);
  assert.equal(g1.finished, false);
  assert.equal(g1.nextState.currentIndex, 0);

  // p2 solves at Stage 2 -> 220 pts, and since both players solved Q1, advances to Q2!
  const g2 = stepTriviaAction(
    g1.nextState,
    "p2",
    false,
    "trivia_guess",
    q1.name,
    t0 + 12_000
  );
  assert.equal(g2.ok, true);
  if (!g2.ok) return;
  assert.equal(g2.pointsAwarded, 220);
  assert.equal(g2.nextState.currentIndex, 1);
  assert.equal(g2.nextState.previousAnswer?.name, q1.name);

  // Host advances Q2 -> finishes match!
  const skipEnd = stepTriviaAction(
    g2.nextState,
    "p1",
    true,
    "trivia_next",
    undefined,
    t0 + 25_000
  );
  assert.equal(skipEnd.ok, true);
  if (!skipEnd.ok) return;
  assert.equal(skipEnd.finished, true);
});

test("Speed Trivia masks character name inside origin clue, rejects redundant reveal at stage 4, and handles departed player", () => {
  const clues = buildProgressiveClues(
    {
      id: "an-frieren",
      name: "Frieren",
      aliases: ["Frieren the Slayer"],
      origin: "Sousou no Frieren",
      mediaType: "Anime",
      category: "anime-japan",
      categoryLabel: "Anime",
      kanjiMark: "杖",
      traits: ["Elf penyihir", "Frieren magic"],
      rating: 97,
    },
    3
  );
  assert.ok(!clues.join(" ").toLowerCase().includes("frieren"));
  assert.ok(clues[2].includes("F______"));

  const t0 = 1_700_000_000_000;
  const init = createInitialTriviaState(
    sampleCatalog(),
    [
      { id: "p1", nickname: "Oddy" },
      { id: "p2", nickname: "Rama" },
    ],
    t0,
    2
  );
  assert.equal(init.ok, true);
  if (!init.ok) return;

  // At t0 + 40s stage is already 4 -> reveal returns 409
  const badReveal = stepTriviaAction(
    init.state,
    "p1",
    true,
    "trivia_reveal_clue",
    undefined,
    t0 + 40_000
  );
  assert.equal(badReveal.ok, false);

  // p1 solves Q1, then p2 leaves -> auto-advances to Q2
  const g1 = stepTriviaAction(
    init.state,
    "p1",
    true,
    "trivia_guess",
    init.state.questions[0].name,
    t0 + 2_000
  );
  assert.equal(g1.ok, true);
  if (!g1.ok) return;

  const afterLeave = handleTriviaPlayerRemoved(g1.nextState, "p2", t0 + 3_000);
  assert.ok(afterLeave);
  assert.equal(afterLeave?.finished, false);
  assert.equal(afterLeave?.nextState.currentIndex, 1);
});
