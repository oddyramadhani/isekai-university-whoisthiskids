import test from "node:test";
import assert from "node:assert/strict";
import {
  buildPokajanDeck,
  chooseBotDiscard,
  compactPokajanState,
  evaluatePokajanHand,
  findPokajanTenpaiWaits,
  hasPokajanYaku,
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

test("findPokajanTenpaiWaits deduplicates variants while preserving mono-color x2 potentialScore and baseEval parity", () => {
  const hand: PokajanCard[] = [
    makeCard({ uid: "h1", characterId: "hu-tao", name: "Hu Tao", series: "Genshin Impact", color: "mint" }),
    makeCard({ uid: "h2", characterId: "hu-tao", name: "Hu Tao", series: "Genshin Impact", color: "mint" }),
    makeCard({ uid: "x1", characterId: "b1", name: "Hoshino", series: "Blue Archive", color: "gold" }),
    makeCard({ uid: "x2", characterId: "b2", name: "Shiroko", series: "Blue Archive", color: "rose" }),
    makeCard({ uid: "x3", characterId: "h_1", name: "Suisei", series: "Hololive", color: "gold" }),
    makeCard({ uid: "x4", characterId: "h_2", name: "Pekora", series: "Hololive", color: "rose" }),
    makeCard({ uid: "x5", characterId: "f1", name: "Frieren", series: "Frieren", color: "gold" }),
  ];

  // Put gold FIRST and multiple duplicates before mint so variant deduplication must still inspect mint
  const pool: PokajanCard[] = [
    makeCard({ uid: "p1", characterId: "hu-tao", name: "Hu Tao", series: "Genshin Impact", color: "gold" }),
    makeCard({ uid: "p2", characterId: "hu-tao", name: "Hu Tao", series: "Genshin Impact", color: "gold" }),
    makeCard({ uid: "p3", characterId: "hu-tao", name: "Hu Tao", series: "Genshin Impact", color: "rose" }),
    makeCard({ uid: "p4", characterId: "hu-tao", name: "Hu Tao", series: "Genshin Impact", color: "mint" }),
    makeCard({ uid: "p5", characterId: "hu-tao", name: "Hu Tao", series: "Genshin Impact", color: "mint" }),
    makeCard({ uid: "p6", characterId: "f2", name: "Fern", series: "Frieren", color: "gold" }),
    makeCard({ uid: "p7", characterId: "f3", name: "Stark", series: "Frieren", color: "mint" }),
  ];

  const baseEval = evaluatePokajanHand(hand, "hu-tao");
  assert.equal(baseEval.matched, false);

  const infoWithBase = findPokajanTenpaiWaits(hand, pool, "hu-tao", baseEval);
  const infoWithoutBase = findPokajanTenpaiWaits(hand, pool, "hu-tao");
  assert.deepEqual(infoWithBase, infoWithoutBase);
  assert.equal(infoWithBase.isTenpai, true);
  assert.deepEqual(infoWithBase.waitingNames, ["Hu Tao"]);
  // Triple Oshi (150) * mono mint (2) + 3 bonus copies (300) = 600
  assert.equal(infoWithBase.potentialScore, 600);

  // Upgrade wait: 3-card mixed Trio Series can upgrade into 4-card Mono-Color Set Series
  const trioHand: PokajanCard[] = [
    makeCard({ uid: "u1", characterId: "g1", name: "G1", series: "Genshin Impact", color: "mint" }),
    makeCard({ uid: "u2", characterId: "g2", name: "G2", series: "Genshin Impact", color: "mint" }),
    makeCard({ uid: "u3", characterId: "g3", name: "G3", series: "Genshin Impact", color: "mint" }),
    makeCard({ uid: "u4", characterId: "x1", name: "X1", series: "Blue Archive", color: "gold" }),
    makeCard({ uid: "u5", characterId: "x2", name: "X2", series: "Hololive", color: "rose" }),
  ];
  const upgradePool: PokajanCard[] = [
    makeCard({ uid: "up1", characterId: "g4", name: "G4", series: "Genshin Impact", color: "gold" }),
    makeCard({ uid: "up2", characterId: "g4", name: "G4", series: "Genshin Impact", color: "mint" }),
  ];
  const trioBase = evaluatePokajanHand(trioHand, "none");
  assert.equal(trioBase.matched, true);
  const upgradeInfo = findPokajanTenpaiWaits(trioHand, upgradePool, "none", trioBase);
  assert.equal(upgradeInfo.isTenpai, false);
  // 4-member Set Series (200) * mono mint (2) = 400
  assert.equal(upgradeInfo.potentialScore, 400);
});

test("hasPokajanYaku matches evaluatePokajanHand().matched across edge cases and 7/8-card hands", () => {
  const fixedHands: PokajanCard[][] = [
    [],
    [makeCard({ uid: "a", characterId: "c1", series: "S1" })],
    [
      makeCard({ uid: "a", characterId: "c1", series: "S1" }),
      makeCard({ uid: "b", characterId: "c1", series: "S1" }),
    ],
    // Non-matching 7 cards: max 2 per series, max 2 per char
    [
      makeCard({ uid: "1", characterId: "a1", series: "S1" }),
      makeCard({ uid: "2", characterId: "a2", series: "S1" }),
      makeCard({ uid: "3", characterId: "b1", series: "S2" }),
      makeCard({ uid: "4", characterId: "b1", series: "S2" }),
      makeCard({ uid: "5", characterId: "c1", series: "S3" }),
      makeCard({ uid: "6", characterId: "c2", series: "S3" }),
      makeCard({ uid: "7", characterId: "d1", series: "S4" }),
    ],
    // Triple Oshi
    [
      makeCard({ uid: "1", characterId: "a1", series: "S1" }),
      makeCard({ uid: "2", characterId: "a1", series: "S1" }),
      makeCard({ uid: "3", characterId: "a1", series: "S1" }),
    ],
    // Trio Series
    [
      makeCard({ uid: "1", characterId: "a1", series: "S1" }),
      makeCard({ uid: "2", characterId: "a2", series: "S1" }),
      makeCard({ uid: "3", characterId: "a3", series: "S1" }),
    ],
    // Grand Series (7 cards from same series with only 2 distinct chars)
    [
      makeCard({ uid: "1", characterId: "a1", series: "S1" }),
      makeCard({ uid: "2", characterId: "a1", series: "S1" }),
      makeCard({ uid: "3", characterId: "a2", series: "S1" }),
      makeCard({ uid: "4", characterId: "a2", series: "S1" }),
      makeCard({ uid: "5", characterId: "a1", series: "S1" }),
      makeCard({ uid: "6", characterId: "a2", series: "S1" }),
      makeCard({ uid: "7", characterId: "a1", series: "S1" }),
    ],
  ];

  for (const h of fixedHands) {
    assert.equal(
      hasPokajanYaku(h),
      evaluatePokajanHand(h, "a1").matched,
      `Mismatch on fixed hand of length ${h.length}`
    );
  }

  // Deterministic pseudo-random fuzz over 120 7/8-card hands
  let seed = 1337;
  const nextRand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed;
  };
  const colors: PokajanCard["color"][] = ["gold", "mint", "rose"];
  for (let t = 0; t < 120; t++) {
    const len = t % 2 === 0 ? 7 : 8;
    const hand: PokajanCard[] = [];
    for (let i = 0; i < len; i++) {
      const sIdx = nextRand() % 4;
      const cIdx = nextRand() % 4;
      hand.push(
        makeCard({
          uid: `f_${t}_${i}`,
          characterId: `s${sIdx}_c${cIdx}`,
          name: `Char ${sIdx}-${cIdx}`,
          series: `Series ${sIdx}`,
          color: colors[nextRand() % 3],
        })
      );
    }
    assert.equal(
      hasPokajanYaku(hand),
      evaluatePokajanHand(hand, "s0_c0").matched,
      `Mismatch on fuzz hand #${t}`
    );
  }
});
