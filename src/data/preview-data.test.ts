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
