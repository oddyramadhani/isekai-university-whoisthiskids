import test from "node:test";
import assert from "node:assert/strict";
import {
  CATALOG_INDEX_SHARD_SIZE,
  decodeSearchIndexTuple,
  encodeSearchIndexTuple,
  queryIndexedRecords,
  type CatalogIndexShardDTO,
} from "./catalog-index.ts";
import type { PreviewCharacter } from "../data/preview-data.ts";

function makeChar(overrides: Partial<PreviewCharacter>): PreviewCharacter {
  return {
    id: "char-1",
    name: "Pikachu",
    aliases: [],
    origin: "Pokémon",
    mediaType: "Game",
    category: "game-anime",
    categoryLabel: "Game Anime Style",
    kanjiMark: "電",
    traits: ["Electric", "Gen I"],
    factSheet: "Electric Mouse Pokemon",
    crestTone: "#F0C457",
    previewRating: 90,
    imageUrl: "https://example.com/pikachu.png",
    ...overrides,
  };
}

test("encodeSearchIndexTuple and decodeSearchIndexTuple round-trip cleanly and omit default category label", () => {
  const pikachu = makeChar({ aliases: ["#025", "Mouse Pokemon"] });
  const tuple = encodeSearchIndexTuple(pikachu);
  assert.equal(tuple.length, 13);
  assert.equal(tuple[0], "char-1");
  assert.equal(tuple[5], "game-anime");
  assert.ok(tuple[11].includes("pokemon"));
  assert.ok(tuple[12].includes("pokemon"));

  const decoded = decodeSearchIndexTuple(tuple);
  assert.equal(decoded.char.id, pikachu.id);
  assert.equal(decoded.char.name, pikachu.name);
  assert.deepEqual(decoded.char.aliases, pikachu.aliases);
  assert.equal(decoded.char.origin, pikachu.origin);
  assert.equal(decoded.char.mediaType, pikachu.mediaType);
  assert.equal(decoded.char.category, "game-anime");
  assert.equal(decoded.char.categoryLabel, "Game Anime Style");
  assert.equal(decoded.char.kanjiMark, pikachu.kanjiMark);
  assert.deepEqual(decoded.char.traits, pikachu.traits);
  assert.equal(decoded.char.crestTone, pikachu.crestTone);
  assert.equal(decoded.char.previewRating, pikachu.previewRating);
  assert.equal(decoded.char.imageUrl, pikachu.imageUrl);
  assert.equal(decoded.normName, "pikachu");

  const customLabelChar = makeChar({
    id: "custom-1",
    category: "meme-anime",
    categoryLabel: "Kultur Khusus",
    imageUrl: undefined,
  });
  const customTuple = encodeSearchIndexTuple(customLabelChar);
  assert.equal(customTuple.length, 14);
  assert.equal(customTuple[5], "anime-japan");
  assert.equal(customTuple[10], null);
  assert.equal(customTuple[13], "Kultur Khusus");

  const decodedCustom = decodeSearchIndexTuple(customTuple);
  assert.equal(decodedCustom.char.category, "anime-japan");
  assert.equal(decodedCustom.char.categoryLabel, "Kultur Khusus");
  assert.equal(decodedCustom.char.imageUrl, undefined);
});

test("queryIndexedRecords handles diacritics, franchise synonyms, multi-word, category, series, and ids", () => {
  const chars: PreviewCharacter[] = [
    makeChar({
      id: "poke-1",
      name: "Pikachu",
      origin: "Pokémon",
      category: "game-anime",
      traits: ["Electric", "Mascot"],
      previewRating: 92,
    }),
    makeChar({
      id: "hsr-1",
      name: "Kafka",
      origin: "Honkai: Star Rail",
      category: "game-anime",
      traits: ["Stellaron Hunter", "Lightning"],
      previewRating: 95,
    }),
    makeChar({
      id: "aot-1",
      name: "Mikasa Ackerman",
      origin: "Shingeki no Kyojin",
      mediaType: "Anime",
      category: "anime-japan",
      categoryLabel: "Anime & Kultur Jepang",
      traits: ["Survey Corps", "Scarf"],
      previewRating: 96,
    }),
    makeChar({
      id: "rezero-1",
      name: "Emilia",
      origin: "Re:ZERO -Starting Life in Another World-",
      mediaType: "Anime",
      category: "anime-japan",
      categoryLabel: "Anime & Kultur Jepang",
      traits: ["Half-Elf", "Spirit Arts"],
      previewRating: 94,
    }),
    makeChar({
      id: "vt-1",
      name: "Hoshimachi Suisei",
      aliases: ["Suisei", "Comet"],
      origin: "Hololive",
      mediaType: "Streamer",
      category: "vtuber",
      categoryLabel: "Streamer / VTuber",
      traits: ["Idol", "Singer"],
      previewRating: 98,
    }),
  ];

  const records = chars.map((c) =>
    decodeSearchIndexTuple(encodeSearchIndexTuple(c))
  );

  // Diacritics
  const pokeRes = queryIndexedRecords(records, { search: "pokemon" });
  assert.equal(pokeRes.totalMatched, 1);
  assert.equal(pokeRes.characters[0].id, "poke-1");

  // Franchise synonyms: hsr, aot, Re:ZERO
  const hsrRes = queryIndexedRecords(records, { search: "hsr" });
  assert.equal(hsrRes.totalMatched, 1);
  assert.equal(hsrRes.characters[0].id, "hsr-1");

  const aotRes = queryIndexedRecords(records, { search: "aot" });
  assert.equal(aotRes.totalMatched, 1);
  assert.equal(aotRes.characters[0].id, "aot-1");

  const reZeroSearch = queryIndexedRecords(records, { search: "re zero" });
  assert.equal(reZeroSearch.totalMatched, 1);
  assert.equal(reZeroSearch.characters[0].id, "rezero-1");

  const reZeroSeries = queryIndexedRecords(records, { series: "Re:ZERO" });
  assert.equal(reZeroSeries.totalMatched, 1);
  assert.equal(reZeroSeries.characters[0].id, "rezero-1");

  // Multi-word across name + traits/origin
  const multiRes = queryIndexedRecords(records, {
    search: "pokemon electric",
  });
  assert.equal(multiRes.totalMatched, 1);
  assert.equal(multiRes.characters[0].id, "poke-1");

  const multiAliasRes = queryIndexedRecords(records, {
    search: "comet hololive",
  });
  assert.equal(multiAliasRes.totalMatched, 1);
  assert.equal(multiAliasRes.characters[0].id, "vt-1");

  // Category & allowedCategories
  const vtOnly = queryIndexedRecords(records, { category: "vtuber" });
  assert.equal(vtOnly.totalMatched, 1);
  assert.equal(vtOnly.characters[0].id, "vt-1");

  const memeAliasCat = queryIndexedRecords(records, {
    category: "meme-anime",
  });
  assert.equal(memeAliasCat.totalMatched, 2);
  assert.deepEqual(
    memeAliasCat.characters.map((c) => c.id),
    ["aot-1", "rezero-1"]
  );

  const allowedGameAndVt = queryIndexedRecords(records, {
    allowedCategories: ["game-anime", "vtuber"],
  });
  assert.equal(allowedGameAndVt.totalMatched, 3);

  // Series filter with abbreviation
  const seriesAot = queryIndexedRecords(records, {
    series: "Attack on Titan",
  });
  assert.equal(seriesAot.totalMatched, 1);
  assert.equal(seriesAot.characters[0].id, "aot-1");

  // Specific IDs filter + pagination
  const idRes = queryIndexedRecords(records, {
    ids: ["vt-1", "hsr-1", "missing-id"],
  });
  assert.equal(idRes.totalMatched, 2);
  assert.deepEqual(
    idRes.characters.map((c) => c.id),
    ["hsr-1", "vt-1"]
  );

  const paged = queryIndexedRecords(records, { offset: 1, limit: 2 });
  assert.equal(paged.totalMatched, 5);
  assert.equal(paged.characters.length, 2);
  assert.equal(paged.characters[0].id, "hsr-1");
});

test("queryIndexedRecords ranks exact name, exact origin, prefix, contains, and rating accurately", () => {
  const candidates: PreviewCharacter[] = [
    makeChar({
      id: "trait-only",
      name: "Silver Wolf",
      origin: "Honkai: Star Rail",
      traits: ["Raiden Fan"],
      previewRating: 99,
    }),
    makeChar({
      id: "name-contains",
      name: "Super Raiden Knight",
      origin: "Other World",
      traits: ["Knight"],
      previewRating: 98,
    }),
    makeChar({
      id: "name-prefix",
      name: "Raiden Shogun",
      origin: "Genshin Impact",
      traits: ["Electro"],
      previewRating: 95,
    }),
    makeChar({
      id: "origin-exact",
      name: "Jack",
      origin: "Raiden",
      traits: ["Cyborg"],
      previewRating: 90,
    }),
    makeChar({
      id: "name-exact",
      name: "Raiden",
      origin: "Metal Gear",
      traits: ["Ninja"],
      previewRating: 85,
    }),
  ];

  const records = candidates.map((c) =>
    decodeSearchIndexTuple(encodeSearchIndexTuple(c))
  );
  const ranked = queryIndexedRecords(records, { search: "raiden" });
  assert.deepEqual(
    ranked.characters.map((c) => c.id),
    [
      "name-exact",
      "origin-exact",
      "name-prefix",
      "name-contains",
      "trait-only",
    ]
  );
});

test("1,500-row search index shard stays well under 1.5 MB JSON payload", () => {
  const baseChar = makeChar({
    id: "ani-127691",
    name: "Gojo Satoru",
    aliases: ["Satoru Gojo", "Gojo", "Six Eyes", "The Strongest"],
    origin: "Jujutsu Kaisen",
    mediaType: "Anime",
    category: "anime-japan",
    categoryLabel: "Anime & Kultur Jepang",
    kanjiMark: "五",
    traits: ["Jujutsu Sorcerer", "Anime", "Jujutsu Kaisen"],
    crestTone: "#F0C457",
    previewRating: 98,
    imageUrl:
      "https://s4.anilist.co/file/anilistcdn/character/large/b127691-9zqh1xpIubn7.png",
  });

  const shard: CatalogIndexShardDTO = {
    version: "live-25000-abc123",
    shard: 0,
    tuples: Array.from({ length: CATALOG_INDEX_SHARD_SIZE }, (_, i) =>
      encodeSearchIndexTuple({
        ...baseChar,
        id: `ani-${100000 + i}`,
        name: `${baseChar.name} ${i}`,
      })
    ),
  };

  const shardBytes = Buffer.byteLength(JSON.stringify(shard), "utf8");
  assert.ok(
    shardBytes < 1_500_000,
    `Expected ${CATALOG_INDEX_SHARD_SIZE}-row index shard to be < 1.5 MB, got ${shardBytes} bytes`
  );
});
