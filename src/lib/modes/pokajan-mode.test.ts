import test from "node:test";
import assert from "node:assert/strict";
import {
  advancePokajanOnTimeout,
  buildSanitizedPokajanDTO,
  convertPokajanPlayerToBot,
  createInitialPokajanState,
  stepPokajanAction,
} from "./pokajan-mode.ts";
import {
  compactPokajanState,
  type PokajanCard,
  type PokajanRoomState,
} from "../pokajan-engine.ts";
import type { PreviewCharacter } from "../../data/preview-data.ts";

function makeCard(overrides: Partial<PokajanCard>): PokajanCard {
  return {
    uid: `u_${Math.random().toString(36).slice(2, 8)}`,
    characterId: "c1",
    name: "Furina",
    series: "Genshin Impact",
    color: "gold",
    kanjiMark: "水",
    ...overrides,
  };
}

function sampleCatalog(): PreviewCharacter[] {
  const out: PreviewCharacter[] = [];
  for (const s of ["Genshin Impact", "Blue Archive", "Hololive", "Frieren"]) {
    for (let i = 1; i <= 4; i++) {
      out.push({
        id: `${s}-${i}`,
        name: `${s} Char ${i}`,
        aliases: [],
        origin: s,
        mediaType: "Game",
        category: "game-anime",
        categoryLabel: "Game",
        kanjiMark: "星",
        traits: [],
        factSheet: "",
        crestTone: "#F0C457",
        previewRating: 90,
        imageUrl: "https://example.com/a.jpg",
      });
    }
  }
  return out;
}

test("createInitialPokajanState validates 1..4 players and pads bots to 4 seats", () => {
  assert.equal(createInitialPokajanState(sampleCatalog(), "random", []).ok, false);
  assert.equal(
    createInitialPokajanState(sampleCatalog(), "random", [
      { id: "p1", nickname: "A" },
      { id: "p2", nickname: "B" },
      { id: "p3", nickname: "C" },
      { id: "p4", nickname: "D" },
      { id: "p5", nickname: "E" },
    ]).ok,
    false
  );
  const res = createInitialPokajanState(sampleCatalog(), "random", [
    { id: "p1", nickname: "Oddy" },
  ]);
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.state.seats.length, 4);
  }
});

test("stepPokajanAction rejects invalid pokajan_pass outside RON_WINDOW", () => {
  const init = createInitialPokajanState(sampleCatalog(), "random", [
    { id: "p1", nickname: "Oddy" },
  ]);
  assert.equal(init.ok, true);
  if (!init.ok) return;

  const badPass = stepPokajanAction(init.state, "p1", "pokajan_pass");
  assert.equal(badPass.ok, false);
  if (!badPass.ok) {
    assert.equal(badPass.status, 409);
  }
});

test("last-card discard still opens human RON_WINDOW and Ron win clears stale Ron flags", () => {
  const ronCard = makeCard({
    uid: "win-card",
    characterId: "hu-tao",
    name: "Hu Tao",
    series: "Genshin Impact",
    color: "gold",
  });
  const state: PokajanRoomState = {
    presetId: "gacha",
    seriesList: ["Genshin Impact", "Blue Archive", "Hololive", "Frieren"],
    bonusCharacter: { id: "none", name: "Bonus", series: "All", kanjiMark: "星" },
    deck: [], // 0 cards left in wall after p1 drew the last card
    seats: [
      {
        seatId: "p1",
        nickname: "Oddy",
        isBot: false,
        coins: 1000,
        hand: [
          ronCard,
          makeCard({ uid: "a1", characterId: "x1", series: "Frieren" }),
          makeCard({ uid: "a2", characterId: "x2", series: "Hololive" }),
        ],
        discards: [],
      },
      {
        seatId: "p2",
        nickname: "Rama",
        isBot: false,
        coins: 1000,
        hand: [
          makeCard({ uid: "h1", characterId: "hu-tao", name: "Hu Tao", color: "mint" }),
          makeCard({ uid: "h2", characterId: "hu-tao", name: "Hu Tao", color: "rose" }),
          makeCard({ uid: "b1", characterId: "b1", series: "Blue Archive" }),
        ],
        discards: [],
      },
      { seatId: "bot_1", nickname: "Bot 1", isBot: true, coins: 1000, hand: [], discards: [] },
      { seatId: "bot_2", nickname: "Bot 2", isBot: true, coins: 1000, hand: [], discards: [] },
    ],
    activeSeatIndex: 0,
    turnPhase: "WAIT_DISCARD",
    lastDiscard: null,
    ronEligibleSeatIds: [],
    lastCallBanner: null,
  };

  const disc = stepPokajanAction(compactPokajanState(state), "p1", "pokajan_discard", "win-card");
  assert.equal(disc.ok, true);
  if (!disc.ok) return;
  assert.equal(disc.finished, false);
  assert.equal(disc.hydrated.turnPhase, "RON_WINDOW");
  assert.deepEqual(disc.hydrated.ronEligibleSeatIds, ["p2"]);
  assert.equal(disc.nextActiveTurnPlayerId, "p2");

  const ron = stepPokajanAction(disc.nextStored, "p2", "pokajan_call");
  assert.equal(ron.ok, true);
  if (!ron.ok) return;
  assert.equal(ron.finished, true);
  const dto = buildSanitizedPokajanDTO(ron.nextStored, "p2");
  assert.equal(dto?.canRon, false);
  assert.deepEqual(dto?.ronEligibleSeatIds, []);
});

test("advancePokajanOnTimeout opens RON_WINDOW when AFK discard completes another player's yaku", () => {
  const state: PokajanRoomState = {
    presetId: "gacha",
    seriesList: ["Genshin Impact", "Blue Archive", "Hololive", "Frieren"],
    bonusCharacter: { id: "none", name: "Bonus", series: "All", kanjiMark: "星" },
    deck: [makeCard({ uid: "d1", characterId: "x9", series: "Frieren" })],
    seats: [
      {
        seatId: "p1",
        nickname: "AFK",
        isBot: false,
        coins: 1000,
        hand: [
          makeCard({ uid: "iso-hutao", characterId: "hu-tao", name: "Hu Tao", series: "Genshin Impact" }),
          makeCard({ uid: "s1", characterId: "f1", series: "Frieren" }),
          makeCard({ uid: "s2", characterId: "f1", series: "Frieren" }),
        ],
        discards: [],
      },
      {
        seatId: "p2",
        nickname: "Watcher",
        isBot: false,
        coins: 1000,
        hand: [
          makeCard({ uid: "h1", characterId: "hu-tao", name: "Hu Tao", color: "mint" }),
          makeCard({ uid: "h2", characterId: "hu-tao", name: "Hu Tao", color: "rose" }),
        ],
        discards: [],
      },
      { seatId: "bot_1", nickname: "Bot 1", isBot: true, coins: 1000, hand: [], discards: [] },
      { seatId: "bot_2", nickname: "Bot 2", isBot: true, coins: 1000, hand: [], discards: [] },
    ],
    activeSeatIndex: 0,
    turnPhase: "WAIT_DISCARD",
    lastDiscard: null,
    ronEligibleSeatIds: [],
    lastCallBanner: null,
  };

  const res = advancePokajanOnTimeout(compactPokajanState(state));
  assert.ok(res);
  assert.equal(res?.finished, false);
  assert.equal(res?.hydrated.turnPhase, "RON_WINDOW");
  assert.deepEqual(res?.hydrated.ronEligibleSeatIds, ["p2"]);
  assert.equal(res?.nextActiveTurnPlayerId, "p2");
});

test("convertPokajanPlayerToBot replaces departed human and advances turn to remaining human", () => {
  const init = createInitialPokajanState(sampleCatalog(), "random", [
    { id: "p1", nickname: "Oddy" },
    { id: "p2", nickname: "Rama" },
  ]);
  assert.equal(init.ok, true);
  if (!init.ok) return;

  const converted = convertPokajanPlayerToBot(init.state, "p1");
  assert.ok(converted);
  assert.equal(converted?.hydrated.seats[0].isBot, true);
  if (!converted?.finished) {
    assert.equal(converted?.nextActiveTurnPlayerId, "p2");
  }
});
