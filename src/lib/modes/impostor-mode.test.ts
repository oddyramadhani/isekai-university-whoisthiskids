import test from "node:test";
import assert from "node:assert/strict";
import {
  buildSanitizedImpostorDTO,
  createInitialImpostorState,
  handleImpostorPlayerRemoved,
  stepImpostorAction,
} from "./impostor-mode.ts";
import type { PreviewCharacter } from "../../data/preview-data.ts";

function sampleCatalog(): PreviewCharacter[] {
  return [
    {
      id: "gojo",
      name: "Gojo Satoru",
      aliases: ["Gojo"],
      origin: "Jujutsu Kaisen",
      mediaType: "Anime",
      category: "anime-japan",
      categoryLabel: "Anime",
      kanjiMark: "五",
      traits: ["Rambut putih", "Penutup mata"],
      factSheet: "",
      crestTone: "#F0C457",
      previewRating: 98,
      imageUrl: "https://example.com/gojo.png",
    },
    {
      id: "megumi",
      name: "Megumi Fushiguro",
      aliases: ["Megumi"],
      origin: "Jujutsu Kaisen",
      mediaType: "Anime",
      category: "anime-japan",
      categoryLabel: "Anime",
      kanjiMark: "伏",
      traits: ["Ten Shadows", "Shikigami"],
      factSheet: "",
      crestTone: "#41DFB3",
      previewRating: 95,
      imageUrl: "https://example.com/megumi.png",
    },
    {
      id: "hutao",
      name: "Hu Tao",
      aliases: ["Hutao"],
      origin: "Genshin Impact",
      mediaType: "Game",
      category: "game-anime",
      categoryLabel: "Game",
      kanjiMark: "胡",
      traits: ["Wangsheng", "Pyro"],
      factSheet: "",
      crestTone: "#F47C87",
      previewRating: 97,
      imageUrl: "https://example.com/hutao.png",
    },
  ];
}

test("Undercover Impostor hides roles while active, blocks name leaks, and resolves votes", () => {
  const init = createInitialImpostorState(sampleCatalog(), [
    { id: "p1", nickname: "Oddy" },
    { id: "p2", nickname: "Rama" },
  ]);
  assert.equal(init.ok, true);
  if (!init.ok) return;

  // 2 humans + 2 bots = 4 seats, 1 impostor
  assert.equal(init.state.seats.length, 4);
  assert.equal(init.state.impostorIds.length, 1);

  // Anti-cheat: active DTO never reveals impostorIds
  const dtoActive = buildSanitizedImpostorDTO(init.state, "p1", false);
  assert.ok(dtoActive?.myCard);
  assert.equal(dtoActive?.reveal, null);

  // Block direct name spoiler in clue
  const p1CardName = dtoActive!.myCard!.name;
  const leakAttempt = stepImpostorAction(init.state, "p1", "impostor_clue", {
    clue: p1CardName,
  });
  assert.equal(leakAttempt.ok, false);

  // Valid clues from both humans auto-fill bot clues and move to VOTE
  const c1 = stepImpostorAction(init.state, "p1", "impostor_clue", {
    clue: "Penyihir dari sekolah teknik",
  });
  assert.equal(c1.ok, true);
  if (!c1.ok) return;
  assert.equal(c1.nextState.phase, "CLUE");

  const c2 = stepImpostorAction(c1.nextState, "p2", "impostor_clue", {
    clue: "Sering bertarung lawan kutukan",
  });
  assert.equal(c2.ok, true);
  if (!c2.ok) return;
  assert.equal(c2.nextState.phase, "VOTE");
  assert.equal(c2.nextState.clues.length, 4);

  // Force deterministic vote eliminating the real impostor -> CIVILIANS win!
  const forcedState = structuredClone(c2.nextState);
  forcedState.impostorIds = ["imp_bot_1"];
  const v1 = stepImpostorAction(forcedState, "p1", "impostor_vote", {
    targetSeatId: "imp_bot_1",
  });
  assert.equal(v1.ok, true);
  if (!v1.ok) return;
  const v2 = stepImpostorAction(v1.nextState, "p2", "impostor_vote", {
    targetSeatId: "imp_bot_1",
  });
  assert.equal(v2.ok, true);
  if (!v2.ok) return;
  // p1 and p2 both voted imp_bot_1 (at least 2 of 4 votes; even if 2 bots vote same person, max tie is 2-2, so let's verify either FINISHED or tie round 2)
  if (v2.finished) {
    assert.equal(v2.nextState.winner, "CIVILIANS");
    const dtoEnd = buildSanitizedImpostorDTO(v2.nextState, "p1", true);
    assert.deepEqual(dtoEnd?.reveal?.impostorIds, ["imp_bot_1"]);
  } else {
    assert.equal(v2.nextState.round, 2);
  }
});

test("Undercover blocks multi-word and short character names embedded in sentences and handles mid-game departure", () => {
  const init = createInitialImpostorState(sampleCatalog(), [
    { id: "p1", nickname: "Oddy" },
    { id: "p2", nickname: "Rama" },
  ]);
  assert.equal(init.ok, true);
  if (!init.ok) return;

  const forced = structuredClone(init.state);
  forced.civilian = {
    id: "hutao",
    name: "Hu Tao",
    aliases: ["Rem"],
    origin: "Genshin Impact",
    mediaType: "Game",
    category: "game-anime",
    kanjiMark: "胡",
    traits: ["Wangsheng"],
  };
  forced.impostorIds = ["imp_bot_1"];

  const leakMulti = stepImpostorAction(forced, "p1", "impostor_clue", {
    clue: "Aku suka banget sama Hu Tao",
  });
  assert.equal(leakMulti.ok, false);

  const leakShort = stepImpostorAction(forced, "p1", "impostor_clue", {
    clue: "Panggilannya Rem di desa",
  });
  assert.equal(leakShort.ok, false);

  // p1 submits valid clue, then p2 leaves -> bots auto-fill and move to VOTE without soft-lock
  const c1 = stepImpostorAction(forced, "p1", "impostor_clue", {
    clue: "Pemilik rumah duka",
  });
  assert.equal(c1.ok, true);
  if (!c1.ok) return;

  const afterLeave = handleImpostorPlayerRemoved(c1.nextState, "p2");
  assert.ok(afterLeave);
  assert.equal(afterLeave?.finished, false);
  assert.equal(afterLeave?.nextState.phase, "VOTE");
});
