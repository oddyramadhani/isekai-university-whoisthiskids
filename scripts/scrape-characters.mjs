#!/usr/bin/env node
/**
 * Isekai University - Character Harvester & Neon.tech SQL Generator
 *
 * Fetches 2,000+ popular anime, game anime-style, VTuber, and meme characters
 * using the official public AniList GraphQL API (SFW/verified portraits only,
 * sorted by popularity/favourites, skipping extras without official images),
 * plus targeted game/VTuber/meme enrichment.
 *
 * Outputs:
 *   - db/seed_characters_part1.sql ... partN.sql (chunked <= 500 rows/file for easy Neon SQL Editor paste)
 *   - db/seed_characters_all.sql (single combined file for psql / CLI)
 *   - Optional direct push to Neon.tech when --push is passed with DATABASE_URL set.
 *
 * Usage:
 *   node scripts/scrape-characters.mjs
 *   node scripts/scrape-characters.mjs --target=2200
 *   node scripts/scrape-characters.mjs --push   (requires DATABASE_URL env var)
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");
const DB_DIR = path.join(ROOT_DIR, "db");

const args = process.argv.slice(2);
const targetArg = args.find((a) => a.startsWith("--target="));
const TARGET_ANILIST_COUNT = targetArg
  ? Math.max(100, Number.parseInt(targetArg.split("=")[1], 10) || 2100)
  : 2100;
const SHOULD_PUSH = args.includes("--push");

const ANILIST_ENDPOINT = "https://graphql.anilist.co";
const PER_PAGE = 50;
const REQUEST_DELAY_MS = 950; // Polite pacing well under AniList's 90 req/min limit

const TOP_CHARACTERS_QUERY = `
query ($page: Int, $perPage: Int) {
  Page(page: $page, perPage: $perPage) {
    pageInfo {
      hasNextPage
      currentPage
    }
    characters(sort: [FAVOURITES_DESC]) {
      id
      name {
        full
        native
        alternative
      }
      image {
        large
      }
      description(asHtml: false)
      favourites
      media(sort: [POPULARITY_DESC], perPage: 3) {
        edges {
          characterRole
          node {
            isAdult
            type
            title {
              romaji
              english
            }
          }
        }
      }
    }
  }
}
`;

const MEDIA_CHARACTERS_QUERY = `
query ($search: String) {
  Media(search: $search, sort: [POPULARITY_DESC]) {
    isAdult
    title {
      romaji
      english
    }
    characters(sort: [ROLE, FAVOURITES_DESC], perPage: 25) {
      edges {
        role
        node {
          id
          name {
            full
            native
            alternative
          }
          image {
            large
          }
          description(asHtml: false)
          favourites
        }
      }
    }
  }
}
`;

// Franchises whose characters belong in "Game Anime Style"
const GAME_FRANCHISE_PATTERNS = [
  /genshin/i,
  /blue archive/i,
  /honkai/i,
  /star rail/i,
  /arknights/i,
  /wuthering waves/i,
  /zenless zone zero/i,
  /fate\/grand order/i,
  /fate\/stay night/i,
  /fate\/zero/i,
  /fate\/extra/i,
  /fate\/apocrypha/i,
  /tsukihime/i,
  /persona\s*[2345]/i,
  /shin megami tensei/i,
  /uma\s*musume/i,
  /umamusume/i,
  /azur lane/i,
  /nikke/i,
  /touhou/i,
  /danganronpa/i,
  /nier/i,
  /steins;gate/i,
  /final fantasy/i,
  /fire emblem/i,
  /xenoblade/i,
  /pok[eé]mon/i,
  /granblue fantasy/i,
  /princess connect/i,
  /bang dream/i,
  /project sekai/i,
  /vocaloid/i,
  /hatsune miku/i,
  /idolm@ster/i,
  /idolmaster/i,
  /love live/i,
  /devil may cry/i,
  /kingdom hearts/i,
  /guilty gear/i,
  /blazblue/i,
  /street fighter/i,
  /tekken/i,
  /zelda/i,
  /sonic/i,
  /undertale/i,
  /omori/i,
  /doki doki literature/i,
  /ace attorney/i,
  /gyakuten saiban/i,
  /cyberpunk/i,
  /league of legends/i,
  /arcane/i,
  /clannad/i,
  /higurashi/i,
  /umineko/i,
  /grisaia/i,
  /nekopara/i,
  /girls' frontline/i,
  /girls frontline/i,
  /punishing.*gray raven/i,
  /reverse:\s*1999/i,
  /limbus company/i,
  /library of ruina/i,
  /kancolle/i,
  /kantai collection/i,
  /tales of /i,
  /trails of /i,
  /atelier /i,
  /disgaea/i,
  /bayonetta/i,
  /metal gear/i,
  /resident evil/i,
  /castlevania/i,
  /persona/i,
];

const VTUBER_PATTERNS = [
  /hololive/i,
  /holo no graffiti/i,
  /nijisanji/i,
  /vshojo/i,
  /kizuna ai/i,
  /vtuber/i,
  /virtual youtuber/i,
  /phase connect/i,
];

const MEME_NAME_PATTERNS = [
  /speedwagon/i,
  /astolfo/i,
  /yamcha/i,
  /dio brando/i,
  /anya forger/i,
  /hitori gotou/i,
  /aqua/i,
  /chika fujiwara/i,
  /joseph joestar/i,
  /saitama/i,
  /reigen arataka/i,
  /kazuma satou/i,
  /megumin/i,
  /shoko komi/i,
  /nokotan/i,
  /shikanoko/i,
  /frieren/i,
  /gojo satoru/i,
];

// Targeted AniList franchise searches to ensure Game Anime Style & VTuber categories are deeply populated
const TARGETED_FRANCHISES = [
  { search: "Blue Archive The Animation", forceCategory: "game-anime" },
  { search: "Arknights: Prelude to Dawn", forceCategory: "game-anime" },
  { search: "Fate/Grand Order: Zettai Majuu Sensen Babylonia", forceCategory: "game-anime" },
  { search: "Persona 5 the Animation", forceCategory: "game-anime" },
  { search: "Persona 4 the Animation", forceCategory: "game-anime" },
  { search: "Uma Musume: Pretty Derby", forceCategory: "game-anime" },
  { search: "Azur Lane", forceCategory: "game-anime" },
  { search: "NieR:Automata Ver1.1a", forceCategory: "game-anime" },
  { search: "Princess Connect! Re:Dive", forceCategory: "game-anime" },
  { search: "Granblue Fantasy The Animation", forceCategory: "game-anime" },
  { search: "Danganronpa: Kibou no Gakuen to Zetsubou no Koukousei", forceCategory: "game-anime" },
  { search: "Steins;Gate", forceCategory: "game-anime" },
  { search: "Cyberpunk: Edgerunners", forceCategory: "game-anime" },
  { search: "BanG Dream! It's MyGO!!!!!", forceCategory: "game-anime" },
  { search: "Girls' Frontline", forceCategory: "game-anime" },
  { search: "Holo no Graffiti", forceCategory: "vtuber" },
  { search: "Shikanoko Nokonoko Koshitantan", forceCategory: "meme-anime" },
  { search: "Bocchi the Rock!", forceCategory: "meme-anime" },
  { search: "Kono Subarashii Sekai ni Shukufuku wo!", forceCategory: "meme-anime" },
  { search: "JoJo no Kimyou na Bouken", forceCategory: "meme-anime" },
];

const CHARACTER_SEARCH_QUERY = `
query ($search: String) {
  Page(page: 1, perPage: 3) {
    characters(search: $search, sort: [FAVOURITES_DESC]) {
      id
      name {
        full
        native
        alternative
      }
      image {
        large
      }
      description(asHtml: false)
      favourites
      media(sort: [POPULARITY_DESC], perPage: 2) {
        nodes {
          isAdult
          title {
            romaji
            english
          }
        }
      }
    }
  }
}
`;

// Targeted iconic Game Anime Style, VTuber, and Meme characters fetched LIVE from AniList
const TARGETED_CHARACTER_SEARCHES = [
  // Game Anime Style (Genshin, HSR, Blue Archive, WuWa, Vocaloid, Touhou)
  { search: "Raiden Shogun", originFallback: "Genshin Impact", category: "game-anime" },
  { search: "Hu Tao", originFallback: "Genshin Impact", category: "game-anime" },
  { search: "Zhongli", originFallback: "Genshin Impact", category: "game-anime" },
  { search: "Furina", originFallback: "Genshin Impact", category: "game-anime" },
  { search: "Nahida", originFallback: "Genshin Impact", category: "game-anime" },
  { search: "Kaedehara Kazuha", originFallback: "Genshin Impact", category: "game-anime" },
  { search: "Wanderer", originFallback: "Genshin Impact", category: "game-anime" },
  { search: "Arlecchino", originFallback: "Genshin Impact", category: "game-anime" },
  { search: "Hatsune Miku", originFallback: "Vocaloid", category: "game-anime" },
  { search: "Reimu Hakurei", originFallback: "Touhou Project", category: "game-anime" },
  { search: "Marisa Kirisame", originFallback: "Touhou Project", category: "game-anime" },
  { search: "Sakuya Izayoi", originFallback: "Touhou Project", category: "game-anime" },
  { search: "Remilia Scarlet", originFallback: "Touhou Project", category: "game-anime" },
  { search: "Flandre Scarlet", originFallback: "Touhou Project", category: "game-anime" },
  { search: "Saber", originFallback: "Fate/stay night", category: "game-anime" },
  { search: "Rin Tohsaka", originFallback: "Fate/stay night", category: "game-anime" },
  { search: "Gilgamesh", originFallback: "Fate/stay night", category: "game-anime" },
  { search: "2B", originFallback: "NieR:Automata", category: "game-anime" },
  { search: "Joker", originFallback: "Persona 5", category: "game-anime" },
  // VTubers indexed on AniList (Hololive / Kizuna AI / etc.)
  { search: "Hoshimachi Suisei", originFallback: "Hololive", category: "vtuber" },
  { search: "Usada Pekora", originFallback: "Hololive", category: "vtuber" },
  { search: "Gawr Gura", originFallback: "Hololive EN", category: "vtuber" },
  { search: "Shirakami Fubuki", originFallback: "Hololive", category: "vtuber" },
  { search: "Minato Aqua", originFallback: "Hololive", category: "vtuber" },
  { search: "Houshou Marine", originFallback: "Hololive", category: "vtuber" },
  { search: "Sakura Miko", originFallback: "Hololive", category: "vtuber" },
  { search: "Inugami Korone", originFallback: "Hololive", category: "vtuber" },
  { search: "Mori Calliope", originFallback: "Hololive EN", category: "vtuber" },
  { search: "Kizuna AI", originFallback: "Kizuna AI", category: "vtuber" },
  { search: "Tokino Sora", originFallback: "Hololive", category: "vtuber" },
  { search: "Nakiri Ayame", originFallback: "Hololive", category: "vtuber" },
  { search: "Oozora Subaru", originFallback: "Hololive", category: "vtuber" },
  { search: "Ookami Mio", originFallback: "Hololive", category: "vtuber" },
  { search: "Nekomata Okayu", originFallback: "Hololive", category: "vtuber" },
  { search: "Tsunomaki Watame", originFallback: "Hololive", category: "vtuber" },
  { search: "Tokoyami Towa", originFallback: "Hololive", category: "vtuber" },
];

const CREST_TONES = {
  "game-anime": ["#68B5F0", "#41DFB3", "#B39DF2", "#F0C457"],
  vtuber: ["#41DFB3", "#68B5F0", "#F28FB0"],
  "meme-anime": ["#F26D7D", "#F0C457", "#F28FB0"],
  "anime-japan": ["#F0C457", "#F28FB0", "#68B5F0", "#41DFB3", "#B39DF2", "#F26D7D"],
};

const CATEGORY_META = {
  "game-anime": { mediaType: "Game", label: "Game Anime Style" },
  vtuber: { mediaType: "Streamer", label: "Streamer / VTuber" },
  "meme-anime": { mediaType: "Meme", label: "Meme Anime" },
  "anime-japan": { mediaType: "Anime", label: "Anime & Kultur Jepang" },
};

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isValidOfficialPortrait(url) {
  if (!url || typeof url !== "string") return false;
  if (!url.startsWith("https://")) return false;
  // Skip AniList placeholder silhouette images
  if (/default\.(jpg|png|jpeg|webp)$/i.test(url)) return false;
  return true;
}

function cleanDescription(raw) {
  if (!raw || typeof raw !== "string") return "";
  return raw
    .replace(/~!([\s\S]*?)!~/g, "") // Strip spoilers
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1") // Strip markdown links
    .replace(/<[^>]+>/g, "") // Strip stray HTML
    .replace(/[_*#~`>]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function extractTraits(desc, origin, mediaType) {
  const traits = [];
  if (desc) {
    const heightMatch = desc.match(/Height:\s*([^\n.,;]{2,20})/i);
    if (heightMatch) traits.push(`Tinggi ${heightMatch[1].trim()}`);
    const ageMatch = desc.match(/Age:\s*([^\n.,;]{1,16})/i);
    if (ageMatch) traits.push(`Usia ${ageMatch[1].trim()}`);
    const affiliationMatch = desc.match(
      /(?:Affiliation|Occupation|School|Guild|Squad|Clan):\s*([^\n.,;]{2,26})/i
    );
    if (affiliationMatch) traits.push(affiliationMatch[1].trim());
  }
  if (traits.length < 2) traits.push(mediaType);
  if (traits.length < 3 && origin) traits.push(origin.slice(0, 26));
  return traits.slice(0, 3);
}

function classifyCharacter(name, origin, forceCategory = null) {
  if (forceCategory && CATEGORY_META[forceCategory]) {
    return forceCategory;
  }
  const combined = `${name} ${origin}`;
  if (VTUBER_PATTERNS.some((rx) => rx.test(combined))) return "vtuber";
  if (GAME_FRANCHISE_PATTERNS.some((rx) => rx.test(origin))) return "game-anime";
  if (MEME_NAME_PATTERNS.some((rx) => rx.test(name))) return "meme-anime";
  return "anime-japan";
}

function favouritesToRating(favs) {
  const n = Number(favs) || 0;
  if (n >= 50000) return 99;
  if (n >= 25000) return 98;
  if (n >= 15000) return 96;
  if (n >= 8000) return 94;
  if (n >= 4000) return 92;
  if (n >= 2000) return 90;
  if (n >= 1000) return 87;
  if (n >= 500) return 84;
  if (n >= 200) return 81;
  if (n >= 100) return 78;
  return Math.max(68, Math.min(77, 68 + Math.floor(n / 12)));
}

function buildKanjiMark(nativeName, fullName) {
  const cleanNative = (nativeName || "").replace(/\s+/g, "").trim();
  if (cleanNative) return Array.from(cleanNative)[0];
  const cleanFull = (fullName || "X").trim();
  return cleanFull.charAt(0).toUpperCase();
}

function pickTone(category, numericId) {
  const palette = CREST_TONES[category] || CREST_TONES["anime-japan"];
  return palette[Math.abs(numericId) % palette.length];
}

function mapAniListNode(node, originTitle, forceCategory = null) {
  const fullName = node?.name?.full?.trim();
  const imageUrl = node?.image?.large?.trim();
  if (!fullName || !isValidOfficialPortrait(imageUrl)) return null;

  const origin = (originTitle || "Anime / Pop Culture").trim().slice(0, 80);
  const category = classifyCharacter(fullName, origin, forceCategory);
  const meta = CATEGORY_META[category];

  const altAliases = Array.isArray(node.name?.alternative)
    ? node.name.alternative
        .map((s) => String(s).trim())
        .filter((s) => s.length >= 2 && s.length <= 40)
    : [];

  // Add first/last name tokens as aliases for forgiving fuzzy matching
  const nameParts = fullName
    .split(/\s+/)
    .map((p) => p.replace(/[^a-zA-Z0-9'-]/g, ""))
    .filter((p) => p.length >= 3);

  const aliases = Array.from(new Set([...altAliases, ...nameParts])).slice(0, 8);

  const cleanedDesc = cleanDescription(node.description);
  const factSheet = cleanedDesc
    ? cleanedDesc.slice(0, 230) + (cleanedDesc.length > 230 ? "..." : "")
    : `${fullName} adalah karakter populer dari ${origin}.`;

  return {
    id: `ani-${node.id}`,
    name: fullName.slice(0, 80),
    aliases,
    origin,
    mediaType: meta.mediaType,
    category,
    categoryLabel: meta.label,
    kanjiMark: buildKanjiMark(node.name?.native, fullName),
    traits: extractTraits(cleanedDesc, origin, meta.mediaType),
    factSheet,
    crestTone: pickTone(category, Number(node.id) || 0),
    rating: favouritesToRating(node.favourites),
    imageUrl,
    source: "anilist",
    externalId: String(node.id),
  };
}

async function fetchAniList(query, variables, attempt = 1) {
  const res = await fetch(ANILIST_ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({ query, variables }),
  });

  if (res.status === 429) {
    const retryAfter = Number(res.headers.get("retry-after") || 30);
    const waitMs = Math.min(65_000, (retryAfter + 2) * 1000);
    console.warn(`  [Rate limit 429] Waiting ${Math.round(waitMs / 1000)}s...`);
    await sleep(waitMs);
    if (attempt <= 4) return fetchAniList(query, variables, attempt + 1);
  }

  if (!res.ok) {
    if (attempt <= 3) {
      await sleep(2500 * attempt);
      return fetchAniList(query, variables, attempt + 1);
    }
    throw new Error(`AniList HTTP ${res.status}`);
  }

  const json = await res.json();
  if (json.errors?.length && !json.data) {
    throw new Error(json.errors[0].message || "AniList GraphQL error");
  }
  return json.data;
}

function sqlLiteral(val) {
  if (val === null || val === undefined) return "NULL";
  return `'${String(val).replace(/'/g, "''")}'`;
}

function sqlTextArray(arr) {
  if (!Array.isArray(arr) || arr.length === 0) return "ARRAY[]::text[]";
  return `ARRAY[${arr.map((item) => sqlLiteral(item)).join(", ")}]::text[]`;
}

function buildSqlBatch(rows, label) {
  const lines = [
    `-- Isekai University - Character Seed (${label})`,
    `-- Generated: ${new Date().toISOString()} | Rows: ${rows.length}`,
    `-- Safe to re-run: uses ON CONFLICT (id) DO UPDATE`,
    "",
  ];

  // Group into multi-row INSERT statements of 50 rows each for ultra-fast Neon execution
  const BATCH_SIZE = 50;
  for (let i = 0; i < rows.length; i += BATCH_SIZE) {
    const slice = rows.slice(i, i + BATCH_SIZE);
    lines.push(
      "INSERT INTO characters (id, name, aliases, origin, media_type, category, category_label, kanji_mark, traits, fact_sheet, crest_tone, rating, image_url, source, external_id) VALUES"
    );
    const valueLines = slice.map((c, idx) => {
      const comma = idx === slice.length - 1 ? "" : ",";
      return `  (${sqlLiteral(c.id)}, ${sqlLiteral(c.name)}, ${sqlTextArray(c.aliases)}, ${sqlLiteral(c.origin)}, ${sqlLiteral(c.mediaType)}, ${sqlLiteral(c.category)}, ${sqlLiteral(c.categoryLabel)}, ${sqlLiteral(c.kanjiMark)}, ${sqlTextArray(c.traits)}, ${sqlLiteral(c.factSheet)}, ${sqlLiteral(c.crestTone)}, ${Number(c.rating) || 80}, ${sqlLiteral(c.imageUrl)}, ${sqlLiteral(c.source || "anilist")}, ${sqlLiteral(c.externalId || null)})${comma}`;
    });
    lines.push(...valueLines);
    lines.push("ON CONFLICT (id) DO UPDATE SET");
    lines.push("  name = EXCLUDED.name,");
    lines.push("  aliases = EXCLUDED.aliases,");
    lines.push("  origin = EXCLUDED.origin,");
    lines.push("  media_type = EXCLUDED.media_type,");
    lines.push("  category = EXCLUDED.category,");
    lines.push("  category_label = EXCLUDED.category_label,");
    lines.push("  traits = EXCLUDED.traits,");
    lines.push("  fact_sheet = EXCLUDED.fact_sheet,");
    lines.push("  rating = EXCLUDED.rating,");
    lines.push("  image_url = EXCLUDED.image_url;");
    lines.push("");
  }

  return lines.join("\n");
}

async function main() {
  console.log(
    `[Harvester] Target: ${TARGET_ANILIST_COUNT} popular characters from AniList + targeted Game/VTuber/Meme franchises...`
  );

  const collected = new Map();
  const seenNameOrigin = new Set();

  function addRow(row) {
    if (!row) return false;
    const dedupKey = `${row.name.toLowerCase()}::${row.origin.toLowerCase()}`;
    if (collected.has(row.id) || seenNameOrigin.has(dedupKey)) return false;
    collected.set(row.id, row);
    seenNameOrigin.add(dedupKey);
    return true;
  }

  // Phase 1: Pull targeted Game Anime Style, VTuber, and Meme franchises first
  console.log(
    `[Phase 1] Pulling ${TARGETED_FRANCHISES.length} targeted Game / VTuber / Meme franchises...`
  );
  for (const target of TARGETED_FRANCHISES) {
    try {
      const data = await fetchAniList(MEDIA_CHARACTERS_QUERY, {
        search: target.search,
      });
      const media = data?.Media;
      if (media && !media.isAdult) {
        const title = media.title?.english || media.title?.romaji || target.search;
        const edges = media.characters?.edges || [];
        let added = 0;
        for (const edge of edges) {
          // Only MAIN or SUPPORTING with official portrait (skip background extras)
          if (edge.role === "BACKGROUND") continue;
          const mapped = mapAniListNode(edge.node, title, target.forceCategory);
          if (addRow(mapped)) added++;
        }
        console.log(`  + ${title}: ${added} karakter (${target.forceCategory})`);
      }
    } catch (err) {
      console.warn(`  ! Skip "${target.search}": ${err.message}`);
    }
    await sleep(REQUEST_DELAY_MS);
  }

  // Phase 2: Pull Top Most-Favorited Characters across AniList until target reached
  console.log(
    `[Phase 2] Pulling Top Most-Favorited characters globally from AniList...`
  );
  let page = 1;
  const maxPages = Math.ceil((TARGET_ANILIST_COUNT * 1.25) / PER_PAGE);
  let hasNext = true;

  while (hasNext && collected.size < TARGET_ANILIST_COUNT && page <= maxPages) {
    try {
      const data = await fetchAniList(TOP_CHARACTERS_QUERY, {
        page,
        perPage: PER_PAGE,
      });
      const pageData = data?.Page;
      hasNext = Boolean(pageData?.pageInfo?.hasNextPage);
      const chars = pageData?.characters || [];
      let addedThisPage = 0;

      for (const ch of chars) {
        if (collected.size >= TARGET_ANILIST_COUNT) break;
        const edges = ch.media?.edges || [];
        // Find primary non-adult media where character is MAIN or SUPPORTING (skip BACKGROUND extras)
        const bestEdge =
          edges.find(
            (e) =>
              e?.node &&
              !e.node.isAdult &&
              (e.characterRole === "MAIN" || e.characterRole === "SUPPORTING")
          ) || edges.find((e) => e?.node && !e.node.isAdult);

        if (!bestEdge?.node) continue;
        // Skip adult-only entries
        if (bestEdge.node.isAdult) continue;

        const originTitle =
          bestEdge.node.title?.english ||
          bestEdge.node.title?.romaji ||
          "Anime Populer";
        const mapped = mapAniListNode(ch, originTitle, null);
        if (addRow(mapped)) addedThisPage++;
      }

      if (page % 5 === 0 || page === 1 || collected.size >= TARGET_ANILIST_COUNT) {
        console.log(
          `  Page ${page}: +${addedThisPage} baru (total terkumpul: ${collected.size}/${TARGET_ANILIST_COUNT})`
        );
      }
    } catch (err) {
      console.warn(`  ! Page ${page} error: ${err.message}`);
    }
    page++;
    await sleep(REQUEST_DELAY_MS);
  }

  // Phase 3: Pull targeted iconic Game & VTuber characters live from AniList
  console.log(
    `[Phase 3] Pulling ${TARGETED_CHARACTER_SEARCHES.length} iconic Game / VTuber characters live from AniList...`
  );
  let phase3Added = 0;
  for (const item of TARGETED_CHARACTER_SEARCHES) {
    try {
      const data = await fetchAniList(CHARACTER_SEARCH_QUERY, {
        search: item.search,
      });
      const hit = (data?.Page?.characters || []).find((c) =>
        isValidOfficialPortrait(c?.image?.large)
      );
      if (hit) {
        const mediaNode = (hit.media?.nodes || []).find((m) => m && !m.isAdult);
        const origin =
          mediaNode?.title?.english ||
          mediaNode?.title?.romaji ||
          item.originFallback;
        const mapped = mapAniListNode(hit, origin, item.category);
        if (addRow(mapped)) phase3Added++;
      }
    } catch {
      // skip transient misses
    }
    await sleep(REQUEST_DELAY_MS);
  }
  console.log(`  + Phase 3 live hits: ${phase3Added}`);

  const allRows = Array.from(collected.values()).sort(
    (a, b) => b.rating - a.rating || a.name.localeCompare(b.name)
  );

  // Category breakdown
  const stats = {};
  for (const r of allRows) {
    stats[r.category] = (stats[r.category] || 0) + 1;
  }

  fs.mkdirSync(DB_DIR, { recursive: true });

  // Write single combined SQL file
  const combinedPath = path.join(DB_DIR, "seed_characters_all.sql");
  fs.writeFileSync(combinedPath, buildSqlBatch(allRows, "ALL"), "utf8");

  // Write chunked files (500 rows each) so user can easily paste/upload in Neon SQL Editor
  const CHUNK_SIZE = 500;
  const partPaths = [];
  for (let i = 0; i < allRows.length; i += CHUNK_SIZE) {
    const partNum = Math.floor(i / CHUNK_SIZE) + 1;
    const chunk = allRows.slice(i, i + CHUNK_SIZE);
    const partPath = path.join(DB_DIR, `seed_characters_part${partNum}.sql`);
    fs.writeFileSync(
      partPath,
      buildSqlBatch(chunk, `Part ${partNum} of ${Math.ceil(allRows.length / CHUNK_SIZE)}`),
      "utf8"
    );
    partPaths.push(partPath);
  }

  console.log("\n=== SELESAI ===");
  console.log(`Total karakter terverifikasi: ${allRows.length}`);
  console.log("Distribusi kategori:", stats);
  console.log(`File gabungan : ${combinedPath}`);
  console.log(`File pecahan  : ${partPaths.length} file (masing-masing maks ${CHUNK_SIZE} baris)`);

  // Optional direct push to Neon.tech when --push is passed
  if (SHOULD_PUSH) {
    const dbUrl =
      process.env.DATABASE_URL?.trim() || process.env.POSTGRES_URL?.trim();
    if (!dbUrl) {
      console.error("ERROR: --push membutuhkan environment variable DATABASE_URL (atau POSTGRES_URL).");
      process.exit(1);
    }
    const { neon } = await import("@neondatabase/serverless");
    const sql = neon(dbUrl);
    console.log(`\n[Push] Mengirim ${allRows.length} karakter langsung ke Neon.tech...`);
    let pushed = 0;
    const CONCURRENCY = 10;
    for (let i = 0; i < allRows.length; i += CONCURRENCY) {
      const slice = allRows.slice(i, i + CONCURRENCY);
      await Promise.all(
        slice.map((c) =>
          sql`
            INSERT INTO characters (
              id, name, aliases, origin, media_type, category, category_label,
              kanji_mark, traits, fact_sheet, crest_tone, rating, image_url, source, external_id
            )
            VALUES (
              ${c.id}, ${c.name}, ${c.aliases}, ${c.origin}, ${c.mediaType}, ${c.category},
              ${c.categoryLabel}, ${c.kanjiMark}, ${c.traits}, ${c.factSheet}, ${c.crestTone},
              ${c.rating}, ${c.imageUrl}, ${c.source}, ${c.externalId}
            )
            ON CONFLICT (id) DO UPDATE SET
              name = EXCLUDED.name,
              aliases = EXCLUDED.aliases,
              origin = EXCLUDED.origin,
              media_type = EXCLUDED.media_type,
              category = EXCLUDED.category,
              category_label = EXCLUDED.category_label,
              traits = EXCLUDED.traits,
              fact_sheet = EXCLUDED.fact_sheet,
              rating = EXCLUDED.rating,
              image_url = EXCLUDED.image_url
          `
        )
      );
      pushed += slice.length;
      if (pushed % 200 === 0 || pushed === allRows.length) {
        console.log(`  Tersimpan ke Neon: ${pushed}/${allRows.length}`);
      }
    }
    console.log("[Push] Semua karakter berhasil masuk ke Neon.tech!");
  }
}

main().catch((err) => {
  console.error("[Harvester Fatal]", err);
  process.exit(1);
});
