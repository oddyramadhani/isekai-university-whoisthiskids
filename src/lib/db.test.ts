import test from "node:test";
import assert from "node:assert/strict";
import {
  CATALOG_CACHE_CHUNK_SIZE,
  computeCharacterDifficulty,
  decodeCharacterTuple,
  encodeCharacterTuple,
  expandSqlSearchPatterns,
  getBackendEnvStatus,
  getCachedCatalogIndexMeta,
  getCachedCatalogIndexShard,
  getCachedCatalogMeta,
  getCachedTopCharacters,
  getCharactersByIds,
  getDailyTargetCharacter,
  getDatabaseUrl,
  getPokajanPoolFromDb,
  getSql,
  invalidateCharacterCache,
  isSuperAdminDiscordId,
  mapDbCharacter,
  normalizeCharacterCategory,
  queryCharactersFromDb,
  requireSql,
  sampleGameCharactersFromDb,
  type DbCharacterRow,
} from "./db.ts";
import {
  CATALOG_INDEX_SHARD_SIZE,
  decodeSearchIndexTuple,
} from "./catalog-index.ts";
import { PREVIEW_CHARACTERS } from "../data/preview-data.ts";
import { pickDailyCharacter } from "./progression.ts";

test("getDatabaseUrl prefers Neon DATABASE_URL and falls back to Vercel Postgres vars", () => {
  assert.equal(getDatabaseUrl({}), null);
  assert.equal(getDatabaseUrl({ DATABASE_URL: "   ", POSTGRES_URL: "" }), null);
  assert.equal(
    getDatabaseUrl({
      DATABASE_URL: "  postgresql://neondb_owner:pass@ep-cool-host.ap-southeast-1.aws.neon.tech/neondb?sslmode=require  ",
      POSTGRES_URL: "postgresql://fallback.example/db",
    }),
    "postgresql://neondb_owner:pass@ep-cool-host.ap-southeast-1.aws.neon.tech/neondb?sslmode=require"
  );
  assert.equal(
    getDatabaseUrl({
      POSTGRES_URL: "postgresql://neondb_owner:pass@ep-pooler.aws.neon.tech/neondb?sslmode=require",
    }),
    "postgresql://neondb_owner:pass@ep-pooler.aws.neon.tech/neondb?sslmode=require"
  );
  assert.equal(
    getDatabaseUrl({
      POSTGRES_PRISMA_URL: "postgresql://prisma.aws.neon.tech/neondb?sslmode=require",
    }),
    "postgresql://prisma.aws.neon.tech/neondb?sslmode=require"
  );
  assert.equal(
    getDatabaseUrl({
      POSTGRES_URL_NON_POOLING: "postgresql://direct.aws.neon.tech/neondb?sslmode=require",
    }),
    "postgresql://direct.aws.neon.tech/neondb?sslmode=require"
  );
});

test("getBackendEnvStatus and isSuperAdminDiscordId parse env safely", () => {
  const emptyStatus = getBackendEnvStatus({});
  assert.deepEqual(emptyStatus, {
    hasDatabaseUrl: false,
    hasDiscordAuth: false,
    superAdminCount: 0,
  });

  const configuredEnv = {
    DATABASE_URL: "postgresql://user:pass@ep-test.aws.neon.tech/neondb?sslmode=require",
    DISCORD_CLIENT_ID: "123456",
    DISCORD_CLIENT_SECRET: "secret",
    AUTH_SECRET: "auth-secret-value",
    SUPER_ADMIN_DISCORD_IDS: " 111 , 222 , ",
  };
  assert.deepEqual(getBackendEnvStatus(configuredEnv), {
    hasDatabaseUrl: true,
    hasDiscordAuth: true,
    superAdminCount: 2,
  });
  assert.equal(isSuperAdminDiscordId("111", configuredEnv), true);
  assert.equal(isSuperAdminDiscordId("222", configuredEnv), true);
  assert.equal(isSuperAdminDiscordId("333", configuredEnv), false);
  assert.equal(isSuperAdminDiscordId(null, configuredEnv), false);
});

test("getSql returns null and requireSql throws when no DB URL is configured", () => {
  const saved = {
    DATABASE_URL: process.env.DATABASE_URL,
    POSTGRES_URL: process.env.POSTGRES_URL,
    POSTGRES_PRISMA_URL: process.env.POSTGRES_PRISMA_URL,
    POSTGRES_URL_NON_POOLING: process.env.POSTGRES_URL_NON_POOLING,
  };
  try {
    delete process.env.DATABASE_URL;
    delete process.env.POSTGRES_URL;
    delete process.env.POSTGRES_PRISMA_URL;
    delete process.env.POSTGRES_URL_NON_POOLING;

    assert.equal(getSql(), null);
    assert.throws(() => requireSql(), /DATABASE_URL is not configured/);
  } finally {
    for (const [key, val] of Object.entries(saved)) {
      if (val === undefined) delete process.env[key];
      else process.env[key] = val;
    }
  }
});

test("computeCharacterDifficulty classifies tiers and clamps invalid counts", () => {
  assert.deepEqual(computeCharacterDifficulty(0, 0), {
    tier: "Baru",
    attempts: 0,
    solves: 0,
    solveRate: 0,
  });
  assert.deepEqual(computeCharacterDifficulty(2, 2), {
    tier: "Baru",
    attempts: 2,
    solves: 2,
    solveRate: 100,
  });
  assert.equal(computeCharacterDifficulty(10, 8).tier, "Mudah");
  assert.equal(computeCharacterDifficulty(10, 5).tier, "Sedang");
  assert.equal(computeCharacterDifficulty(10, 3).tier, "Sulit");
  assert.equal(computeCharacterDifficulty(10, 1).tier, "Legendaris");
  assert.deepEqual(computeCharacterDifficulty(5, 99), {
    tier: "Mudah",
    attempts: 5,
    solves: 5,
    solveRate: 100,
  });
});

test("normalizeCharacterCategory and mapDbCharacter normalize VTuber and meme-anime rows", () => {
  assert.equal(
    normalizeCharacterCategory("anime-japan", "Anime", "Holo no Graffiti"),
    "vtuber"
  );
  assert.equal(
    normalizeCharacterCategory("meme-anime", "Meme", "Bocchi the Rock!"),
    "anime-japan"
  );
  assert.equal(
    normalizeCharacterCategory("game-anime", "Game", "Blue Archive"),
    "game-anime"
  );

  const vtuberRow: DbCharacterRow = {
    id: "ani-169504",
    name: "Hoshimachi Suisei",
    aliases: ["Suisei"],
    origin: "Holo no Graffiti",
    media_type: "Anime",
    category: "anime-japan",
    category_label: "Anime & Kultur Jepang",
    kanji_mark: "星",
    traits: ["Idol"],
    fact_sheet: "Comet idol",
    crest_tone: "#41DFB3",
    rating: 98,
    image_url: "https://example.com/suisei.jpg",
    stat_attempts: 10,
    stat_solves: 7,
  };
  const mappedVtuber = mapDbCharacter(vtuberRow);
  assert.equal(mappedVtuber.category, "vtuber");
  assert.equal(mappedVtuber.mediaType, "Streamer");
  assert.equal(mappedVtuber.categoryLabel, "Streamer / VTuber");
  assert.equal(mappedVtuber.difficulty?.tier, "Mudah");

  const memeRow: DbCharacterRow = {
    id: "ani-257562",
    name: "Hitori Gotou",
    aliases: ["Bocchi"],
    origin: "Bocchi the Rock!",
    media_type: "Meme",
    category: "meme-anime",
    category_label: "Meme Anime",
    kanji_mark: "後",
    traits: ["Guitar"],
    fact_sheet: "Shy guitarist",
    crest_tone: "#F28FB0",
    rating: 97,
    image_url: null,
  };
  const mappedMeme = mapDbCharacter(memeRow);
  assert.equal(mappedMeme.category, "anime-japan");
  assert.equal(mappedMeme.mediaType, "Anime");
  assert.equal(mappedMeme.categoryLabel, "Anime & Kultur Jepang");
  assert.equal(mappedMeme.imageUrl, undefined);
});

test("encodeCharacterTuple and decodeCharacterTuple round-trip and stay well below Next.js 2 MB cache limit per shard", () => {
  const sampleRow: DbCharacterRow = {
    id: "ani-127691",
    name: "Gojo Satoru",
    aliases: ["Satoru Gojo", "Gojo", "Six Eyes", "The Strongest"],
    origin: "Jujutsu Kaisen",
    media_type: "Anime",
    category: "anime-japan",
    category_label: "Anime & Kultur Jepang",
    kanji_mark: "五",
    traits: ["Jujutsu Sorcerer", "Anime", "Jujutsu Kaisen"],
    fact_sheet:
      "Special Grade Jujutsu Sorcerer and teacher at Tokyo Jujutsu High wielding Limitless and Six Eyes.",
    crest_tone: "#F0C457",
    rating: 98,
    image_url:
      "https://s4.anilist.co/file/anilistcdn/character/large/b127691-9zqh1xpIubn7.png",
    stat_attempts: 12,
    stat_solves: 9,
  };

  const tuple = encodeCharacterTuple(sampleRow);
  assert.equal(tuple.length, 14); // standard category label omitted for compact storage
  const decoded = decodeCharacterTuple(tuple);
  assert.deepEqual(decoded, mapDbCharacter(sampleRow));

  // Verify a full shard of CATALOG_CACHE_CHUNK_SIZE realistic rows stays well under 1.5 MB (< 2 MB Next.js limit)
  const fullShard = Array.from({ length: CATALOG_CACHE_CHUNK_SIZE }, (_, i) =>
    encodeCharacterTuple({
      ...sampleRow,
      id: `ani-${100000 + i}`,
      fact_sheet: sampleRow.fact_sheet.padEnd(180, "x").slice(0, 180),
    })
  );
  const shardBytes = Buffer.byteLength(JSON.stringify(fullShard), "utf8");
  assert.ok(
    shardBytes < 1_500_000,
    `Expected ${CATALOG_CACHE_CHUNK_SIZE}-row shard to be < 1.5 MB, got ${shardBytes} bytes`
  );
});

test("getCharactersByIds falls back cleanly to PREVIEW_CHARACTERS when DB is unset and invalidateCharacterCache resolves safely", async () => {
  const saved = {
    DATABASE_URL: process.env.DATABASE_URL,
    POSTGRES_URL: process.env.POSTGRES_URL,
    POSTGRES_PRISMA_URL: process.env.POSTGRES_PRISMA_URL,
    POSTGRES_URL_NON_POOLING: process.env.POSTGRES_URL_NON_POOLING,
  };
  try {
    delete process.env.DATABASE_URL;
    delete process.env.POSTGRES_URL;
    delete process.env.POSTGRES_PRISMA_URL;
    delete process.env.POSTGRES_URL_NON_POOLING;

    await invalidateCharacterCache();
    const map = await getCharactersByIds(["ba-hoshino", "missing-id"]);
    assert.equal(map.size, 1);
    assert.equal(map.get("ba-hoshino")?.id, "ba-hoshino");
  } finally {
    for (const [key, val] of Object.entries(saved)) {
      if (val === undefined) delete process.env[key];
      else process.env[key] = val;
    }
  }
});

test("expandSqlSearchPatterns expands franchise abbreviations, diacritics, and multi-word tokens", () => {
  assert.deepEqual(expandSqlSearchPatterns("   "), []);

  const hsr = expandSqlSearchPatterns("hsr");
  assert.equal(hsr.length, 1);
  assert.ok(hsr[0].includes("%honkai%star%rail%"));
  assert.ok(hsr[0].includes("%hsr%"));

  const reZero = expandSqlSearchPatterns("Re:ZERO");
  assert.equal(reZero.length, 1);
  assert.ok(reZero[0].includes("%re%zero%"));
  assert.ok(reZero[0].includes("%starting%life%in%another%world%"));

  const pokemon = expandSqlSearchPatterns("pokemon");
  assert.equal(pokemon.length, 1);
  assert.ok(pokemon[0].includes("%pok_mon%"));

  const multi = expandSqlSearchPatterns("gojo satoru");
  assert.equal(multi.length, 2);
  assert.ok(multi[0].includes("%gojo%"));
  assert.ok(multi[1].includes("%satoru%"));
});

test("25k-scale helpers fall back cleanly to PREVIEW_CHARACTERS when DB is unset", async () => {
  const saved = {
    DATABASE_URL: process.env.DATABASE_URL,
    POSTGRES_URL: process.env.POSTGRES_URL,
    POSTGRES_PRISMA_URL: process.env.POSTGRES_PRISMA_URL,
    POSTGRES_URL_NON_POOLING: process.env.POSTGRES_URL_NON_POOLING,
  };
  try {
    delete process.env.DATABASE_URL;
    delete process.env.POSTGRES_URL;
    delete process.env.POSTGRES_PRISMA_URL;
    delete process.env.POSTGRES_URL_NON_POOLING;

    await invalidateCharacterCache();

    const meta = await getCachedCatalogMeta();
    assert.equal(meta.catalogVersion, "preview-v1");
    assert.equal(meta.total, PREVIEW_CHARACTERS.length);
    assert.ok(meta.uniqueSeries.length > 0);
    assert.equal(
      meta.countsByCategory["anime-japan"] +
        meta.countsByCategory["game-anime"] +
        meta.countsByCategory.vtuber,
      PREVIEW_CHARACTERS.length
    );

    const topGame = await getCachedTopCharacters("game-anime", 5);
    assert.ok(topGame.length > 0 && topGame.length <= 5);
    assert.ok(topGame.every((c) => c.category === "game-anime"));

    const searchRes = await queryCharactersFromDb({
      search: "hoshino",
      limit: 10,
    });
    assert.equal(searchRes.mode, "preview");
    assert.ok(searchRes.characters.some((c) => c.id === "ba-hoshino"));

    const dailyA = await getDailyTargetCharacter("2026-05-01");
    const dailyB = await getDailyTargetCharacter("2026-05-01");
    const expectedDaily = pickDailyCharacter(PREVIEW_CHARACTERS, "2026-05-01");
    assert.ok(dailyA);
    assert.equal(dailyA?.id, dailyB?.id);
    assert.equal(dailyA?.id, expectedDaily?.id);

    const sampled = await sampleGameCharactersFromDb({
      categories: ["vtuber"],
      limit: 10,
    });
    assert.ok(sampled.length > 0);

    const pokajanPool = await getPokajanPoolFromDb("gacha");
    assert.ok(pokajanPool.length >= 16);
  } finally {
    for (const [key, val] of Object.entries(saved)) {
      if (val === undefined) delete process.env[key];
      else process.env[key] = val;
    }
  }
});

test("catalog index meta and shard helpers work cleanly in preview mode", async () => {
  const saved = {
    DATABASE_URL: process.env.DATABASE_URL,
    POSTGRES_URL: process.env.POSTGRES_URL,
    POSTGRES_PRISMA_URL: process.env.POSTGRES_PRISMA_URL,
    POSTGRES_URL_NON_POOLING: process.env.POSTGRES_URL_NON_POOLING,
    CATALOG_SNAPSHOT_PUBLIC_URL: process.env.CATALOG_SNAPSHOT_PUBLIC_URL,
  };
  try {
    delete process.env.DATABASE_URL;
    delete process.env.POSTGRES_URL;
    delete process.env.POSTGRES_PRISMA_URL;
    delete process.env.POSTGRES_URL_NON_POOLING;
    delete process.env.CATALOG_SNAPSHOT_PUBLIC_URL;

    await invalidateCharacterCache();

    const indexMeta = await getCachedCatalogIndexMeta();
    assert.equal(indexMeta.mode, "preview");
    assert.equal(indexMeta.version, "preview-v1");
    assert.equal(indexMeta.total, PREVIEW_CHARACTERS.length);
    assert.equal(indexMeta.shardSize, CATALOG_INDEX_SHARD_SIZE);
    assert.equal(
      indexMeta.shardCount,
      Math.ceil(PREVIEW_CHARACTERS.length / CATALOG_INDEX_SHARD_SIZE)
    );
    assert.equal(indexMeta.snapshotBaseUrl, undefined);

    process.env.CATALOG_SNAPSHOT_PUBLIC_URL = "  https://cdn.example.com/catalog///  ";
    const indexMetaWithUrl = await getCachedCatalogIndexMeta();
    assert.equal(indexMetaWithUrl.snapshotBaseUrl, "https://cdn.example.com/catalog");

    const shard0 = await getCachedCatalogIndexShard(0);
    assert.equal(shard0.version, "preview-v1");
    assert.equal(shard0.shard, 0);
    assert.equal(
      shard0.tuples.length,
      Math.min(PREVIEW_CHARACTERS.length, CATALOG_INDEX_SHARD_SIZE)
    );

    const expectedOrder = [...PREVIEW_CHARACTERS]
      .sort(
        (a, b) =>
          b.previewRating - a.previewRating ||
          a.name.localeCompare(b.name) ||
          a.id.localeCompare(b.id)
      )
      .slice(0, CATALOG_INDEX_SHARD_SIZE)
      .map((c) => c.id);
    const decodedIds = shard0.tuples.map((t) => decodeSearchIndexTuple(t).char.id);
    assert.deepEqual(decodedIds, expectedOrder);

    const emptyShard = await getCachedCatalogIndexShard(99);
    assert.equal(emptyShard.version, "preview-v1");
    assert.equal(emptyShard.shard, 99);
    assert.deepEqual(emptyShard.tuples, []);
  } finally {
    for (const [key, val] of Object.entries(saved)) {
      if (val === undefined) delete process.env[key];
      else process.env[key] = val;
    }
  }
});
