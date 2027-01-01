import assert from "node:assert/strict";
import test from "node:test";
import {
  PREVIEW_CHARACTERS,
  checkPreviewFuzzyGuess,
} from "./preview-data.ts";

test("fuzzy guess matches exact, alias, swapped order, and small typos", () => {
  const hoshino = PREVIEW_CHARACTERS[0];
  assert.equal(checkPreviewFuzzyGuess("Takanashi Hoshino", hoshino).matched, true);
  assert.equal(checkPreviewFuzzyGuess("Hoshino Takanashi", hoshino).matched, true);
  assert.equal(checkPreviewFuzzyGuess("hoshno", hoshino).matched, true);
  assert.equal(checkPreviewFuzzyGuess("ojisan", hoshino).matched, true);
  assert.equal(checkPreviewFuzzyGuess("Furina", hoshino).matched, false);
  assert.equal(checkPreviewFuzzyGuess("   ", hoshino).matched, false);
});

test("fuzzy guess handles disambiguated series suffixes without leaking series name as match", () => {
  const rem = {
    ...PREVIEW_CHARACTERS[0],
    id: "rem-rezero",
    name: "Rem (Re:ZERO)",
    aliases: [],
  };
  const sakura = {
    ...PREVIEW_CHARACTERS[0],
    id: "sakura-naruto",
    name: "Sakura (Naruto)",
    aliases: [],
  };
  assert.equal(checkPreviewFuzzyGuess("Rem", rem).matched, true);
  assert.equal(checkPreviewFuzzyGuess("Sakura", sakura).matched, true);
  assert.equal(checkPreviewFuzzyGuess("Naruto", sakura).matched, false);
});
