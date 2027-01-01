import test from "node:test";
import assert from "node:assert/strict";
import {
  buildPokajanDeck,
  chooseBotDiscard,
  compactPokajanState,
  evaluatePokajanHand,
  findPokajanTenpaiWaits,
  hydratePokajanState,
  type PokajanCard,
  type PokajanRoomState,
} from "./pokajan-engine.ts";
import type { PreviewCharacter } from "../data/preview-data.ts";

function makeCard(overrides: Partial<PokajanCard>): PokajanCard {
  return {
    uid: `u_${Math.random()}`,
    characterId: "c1",
    name: "Furina",
    series: "Genshin Impact",
    color: "gold",
    kanjiMark: "水",
    ...overrides,
  };
}

test("buildPokajanDeck creates 64 cards across 4 series", () => {
  const sampleChars: PreviewCharacter[] = [];
  const seriesNames = ["Genshin Impact", "Blue Archive", "Hololive", "Frieren"];
  for (const s of seriesNames) {
    for (let i = 1; i <= 4; i++) {
      sampleChars.push({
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
  const built = buildPokajanDeck(sampleChars, "random");
  assert.equal(built.seriesList.length, 4);
  assert.equal(built.deck.length, 64);
});

test("evaluatePokajanHand detects Triple Oshi with Mono-Color x2 and Bonus Card", () => {
  const hand = [
    makeCard({ uid: "1", characterId: "hu-tao", name: "Hu Tao", color: "mint" }),
    makeCard({ uid: "2", characterId: "hu-tao", name: "Hu Tao", color: "mint" }),
    makeCard({ uid: "3", characterId: "hu-tao", name: "Hu Tao", color: "mint" }),
    makeCard({ uid: "4", characterId: "x1", series: "Frieren", color: "gold" }),
    makeCard({ uid: "5", characterId: "x2", series: "Hololive", color: "rose" }),
    makeCard({ uid: "6", characterId: "x3", series: "Blue Archive", color: "gold" }),
    makeCard({ uid: "7", characterId: "x4", series: "Blue Archive", color: "rose" }),
  ];
  const res = evaluatePokajanHand(hand, "hu-tao");
  assert.equal(res.matched, true);
  assert.equal(res.monoColor, true);
  assert.equal(res.bonusCount, 3);
  // 150 * 2 (mono) + 3 * 100 (bonus) = 600
  assert.equal(res.totalScore, 600);
});

test("evaluatePokajanHand detects 4-member Set Series", () => {
  const hand = [
    makeCard({ uid: "1", characterId: "g1", series: "Genshin Impact", color: "gold" }),
    makeCard({ uid: "2", characterId: "g2", series: "Genshin Impact", color: "mint" }),
    makeCard({ uid: "3", characterId: "g3", series: "Genshin Impact", color: "rose" }),
    makeCard({ uid: "4", characterId: "g4", series: "Genshin Impact", color: "gold" }),
    makeCard({ uid: "5", characterId: "b1", series: "Blue Archive", color: "gold" }),
    makeCard({ uid: "6", characterId: "b2", series: "Hololive", color: "mint" }),
    makeCard({ uid: "7", characterId: "b3", series: "Frieren", color: "rose" }),
  ];
  const res = evaluatePokajanHand(hand, "none");
  assert.equal(res.matched, true);
  assert.equal(res.yakuName, "Set Series: Genshin Impact");
  assert.equal(res.totalScore, 200);
});

test("chooseBotDiscard discards isolated card", () => {
  const isolated = makeCard({ uid: "iso", characterId: "solo", series: "Frieren" });
  const hand = [
    makeCard({ uid: "1", characterId: "g1", series: "Genshin Impact" }),
    makeCard({ uid: "2", characterId: "g1", series: "Genshin Impact" }),
    makeCard({ uid: "3", characterId: "g2", series: "Genshin Impact" }),
    isolated,
  ];
  assert.equal(chooseBotDiscard(hand).uid, "iso");
});

test("compactPokajanState shrinks JSON payload by >70% and hydrates losslessly", () => {
  const sampleChars: PreviewCharacter[] = [];
  const seriesNames = [
    "Genshin Impact",
    "Honkai: Star Rail",
    "Blue Archive",
    "Fate/Grand Order",
  ];
  for (const s of seriesNames) {
    for (let i = 1; i <= 4; i++) {
      sampleChars.push({
        id: `ani-${s.slice(0, 3)}-${i}`,
        name: `${s} Character ${i}`,
        aliases: [],
        origin: s,
        mediaType: "Game",
        category: "game-anime",
        categoryLabel: "Game Anime Style",
        kanjiMark: "星",
        traits: [],
        factSheet: "",
        crestTone: "#F0C457",
        previewRating: 92,
        imageUrl: `https://s4.anilist.co/file/anilistcdn/character/large/b1000${i}-sampleportrait.png`,
      });
    }
  }
  const built = buildPokajanDeck(sampleChars, "gacha");
  const fullState: PokajanRoomState = {
    presetId: "gacha",
    seriesList: built.seriesList,
    bonusCharacter: built.bonusCharacter,
    deck: built.deck.slice(28),
    seats: [0, 1, 2, 3].map((idx) => ({
      seatId: `p_${idx}`,
      nickname: `Player ${idx}`,
      isBot: idx > 0,
      coins: 1000,
      hand: built.deck.slice(idx * 7, (idx + 1) * 7),
      discards: [],
    })),
    activeSeatIndex: 0,
    turnPhase: "WAIT_DRAW",
    lastDiscard: null,
    ronEligibleSeatIds: [],
    lastCallBanner: null,
  };

  const fullBytes = JSON.stringify(fullState).length;
  const compact = compactPokajanState(fullState);
  const compactBytes = JSON.stringify(compact).length;
  assert.ok(
    compactBytes < fullBytes * 0.3,
    `Expected compact (${compactBytes}B) < 30% of full (${fullBytes}B)`
  );
  const hydrated = hydratePokajanState(compact);
  assert.deepEqual(hydrated, fullState);
});

test("evaluatePokajanHand scores 4+3 Grand Series Combo (500 base) and findPokajanTenpaiWaits detects waits", () => {
  const grandHand = [
    makeCard({ uid: "1", characterId: "g1", series: "Genshin Impact", color: "gold" }),
    makeCard({ uid: "2", characterId: "g2", series: "Genshin Impact", color: "mint" }),
    makeCard({ uid: "3", characterId: "g3", series: "Genshin Impact", color: "rose" }),
    makeCard({ uid: "4", characterId: "g4", series: "Genshin Impact", color: "gold" }),
    makeCard({ uid: "5", characterId: "b1", series: "Blue Archive", color: "gold" }),
    makeCard({ uid: "6", characterId: "b2", series: "Blue Archive", color: "mint" }),
    makeCard({ uid: "7", characterId: "b3", series: "Blue Archive", color: "rose" }),
  ];
  const grandRes = evaluatePokajanHand(grandHand, "none");
  assert.equal(grandRes.matched, true);
  assert.equal(grandRes.yakuName, "Grand Series Combo");
  assert.equal(grandRes.totalScore, 500);

  const tenpaiHand = [
    makeCard({ uid: "t1", characterId: "g1", name: "Furina", series: "Genshin Impact" }),
    makeCard({ uid: "t2", characterId: "g2", name: "Hu Tao", series: "Genshin Impact" }),
    makeCard({ uid: "t3", characterId: "b1", name: "Hoshino", series: "Blue Archive" }),
    makeCard({ uid: "t4", characterId: "h1", name: "Suisei", series: "Hololive" }),
    makeCard({ uid: "t5", characterId: "f1", name: "Frieren", series: "Frieren" }),
  ];
  const pool = [
    ...tenpaiHand,
    makeCard({ uid: "p1", characterId: "g3", name: "Raiden Shogun", series: "Genshin Impact" }),
  ];
  const tenpai = findPokajanTenpaiWaits(tenpaiHand, pool, "none");
  assert.equal(tenpai.isTenpai, true);
  assert.ok(tenpai.waitingNames.includes("Raiden Shogun"));
});

test("evaluatePokajanHand picks optimal Mono-Color & Bonus subset even with earlier off-color duplicate", () => {
  // Furina has both gold (earlier in hand) and mint (later); optimal 4-member Set Series is all-mint = 400 + 100 bonus = 500
  const hand = [
    makeCard({ uid: "f-gold", characterId: "furina", name: "Furina", series: "Genshin Impact", color: "gold" }),
    makeCard({ uid: "f-mint", characterId: "furina", name: "Furina", series: "Genshin Impact", color: "mint" }),
    makeCard({ uid: "h-mint", characterId: "hutao", name: "Hu Tao", series: "Genshin Impact", color: "mint" }),
    makeCard({ uid: "r-mint", characterId: "raiden", name: "Raiden", series: "Genshin Impact", color: "mint" }),
    makeCard({ uid: "n-mint", characterId: "nahida", name: "Nahida", series: "Genshin Impact", color: "mint" }),
    makeCard({ uid: "x1", characterId: "b1", name: "Hoshino", series: "Blue Archive", color: "rose" }),
    makeCard({ uid: "x2", characterId: "h1", name: "Suisei", series: "Hololive", color: "gold" }),
  ];
  const res = evaluatePokajanHand(hand, "nahida");
  assert.equal(res.matched, true);
  assert.equal(res.monoColor, true);
  assert.equal(res.bonusCount, 1);
  assert.equal(res.totalScore, 500);
  assert.ok(res.yakuCardUids.includes("f-mint"));
  assert.ok(!res.yakuCardUids.includes("f-gold"));
});

test("buildPokajanDeck fallback never duplicates already-picked characters in small catalogs", () => {
  const sampleChars: PreviewCharacter[] = [];
  // Only 2 series with 4 chars + 8 single-char series = 16 unique chars total
  for (const s of ["Genshin Impact", "Blue Archive"]) {
    for (let i = 1; i <= 4; i++) {
      sampleChars.push({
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
  for (let i = 1; i <= 8; i++) {
    sampleChars.push({
      id: `solo-${i}`,
      name: `Solo ${i}`,
      aliases: [],
      origin: `Indie Series ${i}`,
      mediaType: "Anime",
      category: "anime-japan",
      categoryLabel: "Anime",
      kanjiMark: "異",
      traits: [],
      factSheet: "",
      crestTone: "#F0C457",
      previewRating: 85,
    });
  }

  const built = buildPokajanDeck(sampleChars, "random");
  assert.equal(built.deck.length, 64);
  const countsByChar = new Map<string, number>();
  for (const c of built.deck) {
    countsByChar.set(c.characterId, (countsByChar.get(c.characterId) ?? 0) + 1);
  }
  assert.equal(countsByChar.size, 16);
  for (const cnt of countsByChar.values()) {
    assert.equal(cnt, 4);
  }
});
