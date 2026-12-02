#!/usr/bin/env node
/**
 * Deduplicates db/seed_characters_all.sql against the 24 starter characters
 * and disambiguates any same-name characters from different series as:
 *   "Name (Series)"
 *
 * Outputs:
 *   - Updated db/seed_characters_all.sql (deduplicated + disambiguated)
 *   - Updated db/seed_characters_part1.sql .. part5.sql
 *   - Standalone db/cleanup_duplicates.sql (fast SQL patch if you already ran the old seed)
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");
const DB_DIR = path.join(ROOT_DIR, "db");

// 11 exact starter-vs-AniList duplicate pairs: keep starter ID (preserve Oshi/FKs), upgrade with AniList portrait!
const STARTER_ANILIST_OVERLAPS = {
  "ani-386545": "gi-furina",
  "ani-176754": "an-frieren",
  "ani-127691": "an-gojo",
  "ani-169504": "vt-suisei",
  "ani-257562": "meme-bocchi",
  "ani-206017": "vt-gura",
  "ani-4004": "meme-dio",
  "ani-40": "an-luffy",
  "ani-138100": "meme-anya",
  "ani-245672": "ba-shiroko",
  "ani-233425": "gi-hutao",
};

function shortenOrigin(origin) {
  let s = origin.trim();
  const overrides = [
    [/Re:ZERO/i, "Re:ZERO"],
    [/Fate\/Grand Order/i, "Fate/Grand Order"],
    [/PERSONA5/i, "Persona 5"],
    [/Persona 4/i, "Persona 4"],
    [/Arknights/i, "Arknights"],
    [/Blue Archive/i, "Blue Archive"],
    [/BanG Dream!/i, "BanG Dream!"],
    [/My Hero Academia/i, "My Hero Academia"],
    [/TSUKIMICHI/i, "TSUKIMICHI"],
    [/That Time I Got Reincarnated as a Slime/i, "Tensura"],
    [/Fata Morgana/i, "Fata Morgana"],
    [/NieR:Automata/i, "NieR:Automata"],
    [/Diamond is Unbreakable/i, "JoJo Part 4"],
    [/JoJolion/i, "JoJo Part 8"],
    [/Yu Yu Hakusho/i, "Yu Yu Hakusho"],
    [/Miss Kobayashi's Dragon Maid/i, "Dragon Maid"],
    [/Haven't You Heard\? I'm Sakamoto/i, "Sakamoto Desu ga?"],
    [/Nichijou/i, "Nichijou"],
    [/Tanaka-kun/i, "Tanaka-kun"],
    [/Umineko/i, "Umineko"],
    [/ONE PIECE/i, "One Piece"],
    [/AZUR LANE/i, "Azur Lane"],
  ];
  for (const [rx, label] of overrides) {
    if (rx.test(s)) return label;
  }
  s = s.replace(/\s*\(TV\)\s*$/i, "").replace(/\s*Season\s*\d+\s*$/i, "");
  return s.length > 28 ? `${s.slice(0, 26).trim()}…` : s;
}

function sqlLiteral(val) {
  if (val === null || val === undefined) return "NULL";
  return `'${String(val).replace(/'/g, "''")}'`;
}

function sqlTextArray(arr) {
  if (!Array.isArray(arr) || arr.length === 0) return "ARRAY[]::text[]";
  return `ARRAY[${arr.map((item) => sqlLiteral(item)).join(", ")}]::text[]`;
}

function parseSqlArray(raw) {
  const items = [];
  const rx = /'((?:''|[^'])*)'/g;
  let m;
  while ((m = rx.exec(raw)) !== null) {
    items.push(m[1].replace(/''/g, "'"));
  }
  return items;
}

function parseAllSeedRows(sqlText) {
  const rows = [];
  const lineRx =
    /^\s*\('([^']+)', '((?:''|[^'])*)', ARRAY\[([^\]]*)\]::text\[\], '((?:''|[^'])*)', '([^']+)', '([^']+)', '((?:''|[^'])*)', '((?:''|[^'])*)', ARRAY\[([^\]]*)\]::text\[\], '((?:''|[^'])*)', '([^']+)', (\d+), '((?:''|[^'])*)', '([^']+)', (?:'([^']*)'|NULL)\)[,;]?$/;

  for (const line of sqlText.split(/\r?\n/)) {
    const m = line.match(lineRx);
    if (!m) continue;
    rows.push({
      id: m[1],
      name: m[2].replace(/''/g, "'"),
      aliases: parseSqlArray(m[3]),
      origin: m[4].replace(/''/g, "'"),
      mediaType: m[5],
      category: m[6],
      categoryLabel: m[7].replace(/''/g, "'"),
      kanjiMark: m[8].replace(/''/g, "'"),
      traits: parseSqlArray(m[9]),
      factSheet: m[10].replace(/''/g, "'"),
      crestTone: m[11],
      rating: Number(m[12]),
      imageUrl: m[13].replace(/''/g, "'"),
      source: m[14],
      externalId: m[15] ?? null,
    });
  }
  return rows;
}

function buildSqlBatch(rows, label, preambleLines = []) {
  const lines = [
    `-- Isekai University - Character Seed (${label})`,
    `-- Generated: ${new Date().toISOString()} | Rows: ${rows.length}`,
    `-- Zero duplicates + same-name cross-series disambiguated as "Name (Series)"`,
    "",
    ...preambleLines,
  ];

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

function main() {
  const combinedPath = path.join(DB_DIR, "seed_characters_all.sql");
  const rawSql = fs.readFileSync(combinedPath, "utf8");
  const parsedRows = parseAllSeedRows(rawSql);
  if (parsedRows.length === 0) {
    throw new Error("Could not parse rows from db/seed_characters_all.sql");
  }

  // Extract starter characters from preview-data.ts so we also detect collisions against them
  const previewTs = fs.readFileSync(
    path.join(ROOT_DIR, "src/data/preview-data.ts"),
    "utf8"
  );
  const starterRx =
    /id:\s*"([^"]+)",\s*\r?\n\s*name:\s*"([^"]+)",[\s\S]*?origin:\s*"([^"]+)"/g;
  const starterEntries = [];
  let sm;
  while ((sm = starterRx.exec(previewTs)) !== null) {
    starterEntries.push({ id: sm[1], name: sm[2], origin: sm[3] });
  }

  // Step 1: Collect portrait upgrades for the 11 starter duplicates and drop the 11 duplicate ani-* rows
  const starterImageUpgrades = [];
  const dedupedRows = [];
  const seenId = new Set();
  const seenSamePerson = new Set();

  for (const row of parsedRows) {
    // Strip any previously applied " (Series)" suffix so script is idempotent
    const baseName = row.name.replace(/\s+\([^)]+\)$/, "").trim();
    row.name = baseName;

    if (STARTER_ANILIST_OVERLAPS[row.id]) {
      starterImageUpgrades.push({
        starterId: STARTER_ANILIST_OVERLAPS[row.id],
        duplicateAniId: row.id,
        imageUrl: row.imageUrl,
      });
      continue;
    }

    const personKey = `${baseName.toLowerCase()}::${shortenOrigin(row.origin).toLowerCase()}`;
    if (seenId.has(row.id) || seenSamePerson.has(personKey)) continue;
    seenId.add(row.id);
    seenSamePerson.add(personKey);
    dedupedRows.push(row);
  }

  // Step 2: Detect same exact base name across DIFFERENT series (including starter names!)
  const nameGroups = new Map();
  for (const st of starterEntries) {
    const k = st.name.toLowerCase().trim();
    if (!nameGroups.has(k)) nameGroups.set(k, []);
    nameGroups.get(k).push({ id: st.id, origin: st.origin, isStarter: true });
  }
  for (const row of dedupedRows) {
    const k = row.name.toLowerCase().trim();
    if (!nameGroups.has(k)) nameGroups.set(k, []);
    nameGroups.get(k).push({ id: row.id, origin: row.origin, isStarter: false, row });
  }

  const disambiguatedNames = [];
  const starterRenameSql = [];

  for (const [, group] of nameGroups.entries()) {
    if (group.length <= 1) continue;
    for (const item of group) {
      const shortSeries = shortenOrigin(item.origin);
      if (item.isStarter) {
        const starterObj = starterEntries.find((s) => s.id === item.id);
        const newName = `${starterObj.name} (${shortSeries})`;
        starterRenameSql.push(
          `UPDATE characters SET name = ${sqlLiteral(newName)} WHERE id = ${sqlLiteral(item.id)} AND name NOT LIKE '%(%)';`
        );
        disambiguatedNames.push(`${item.id}: ${newName}`);
      } else {
        const bareName = item.row.name;
        const newName = `${bareName} (${shortSeries})`;
        item.row.name = newName;
        // Keep bare name in aliases so fuzzy match still accepts typing just the character's name
        if (!item.row.aliases.some((a) => a.toLowerCase() === bareName.toLowerCase())) {
          item.row.aliases = [bareName, ...item.row.aliases].slice(0, 8);
        }
        disambiguatedNames.push(`${item.row.id}: ${newName}`);
      }
    }
  }

  // Step 3: Build cleanup preamble (upgrades starter portraits + deletes the 11 duplicate ani-* rows if already imported)
  const preambleLines = [
    "-- Step 1: Upgrade 11 overlapping starter characters with official AniList portraits",
    ...starterImageUpgrades.map(
      (u) =>
        `UPDATE characters SET image_url = ${sqlLiteral(u.imageUrl)} WHERE id = ${sqlLiteral(u.starterId)} AND (image_url IS NULL OR image_url = '');`
    ),
    "",
    "-- Step 2: Remove the 11 duplicate ani-* IDs (only if not referenced by an active room assignment)",
    `DELETE FROM characters WHERE id IN (${Object.keys(STARTER_ANILIST_OVERLAPS)
      .map((id) => sqlLiteral(id))
      .join(", ")}) AND NOT EXISTS (SELECT 1 FROM room_assignments WHERE character_id = characters.id);`,
    "",
    ...(starterRenameSql.length > 0
      ? ["-- Step 3: Disambiguate starter names that collide with another series", ...starterRenameSql, ""]
      : []),
  ];

  // Write standalone fast cleanup SQL (for users who ALREADY ran the old seed_characters_all.sql!)
  const cleanupOnlyLines = [
    "-- Isekai University - Fast Duplicate Cleanup & Cross-Series Disambiguation",
    `-- Generated: ${new Date().toISOString()}`,
    "-- Jalankan file ini di Neon SQL Editor jika kamu SUDAH menjalankan seed sebelumnya.",
    "",
    ...preambleLines,
    "-- Step 4: Rename same-name characters from different series to 'Name (Series)'",
    ...dedupedRows
      .filter((r) => /\([^)]+\)$/.test(r.name))
      .map(
        (r) =>
          `UPDATE characters SET name = ${sqlLiteral(r.name)}, aliases = ${sqlTextArray(r.aliases)} WHERE id = ${sqlLiteral(r.id)};`
      ),
    "",
  ];
  fs.writeFileSync(
    path.join(DB_DIR, "cleanup_duplicates.sql"),
    cleanupOnlyLines.join("\n"),
    "utf8"
  );

  // Rewrite seed_characters_all.sql
  fs.writeFileSync(
    combinedPath,
    buildSqlBatch(dedupedRows, "ALL - Deduplicated & Disambiguated", preambleLines),
    "utf8"
  );

  // Rewrite part1..partN
  const CHUNK_SIZE = 500;
  const totalParts = Math.ceil(dedupedRows.length / CHUNK_SIZE);
  for (let i = 0; i < dedupedRows.length; i += CHUNK_SIZE) {
    const partNum = Math.floor(i / CHUNK_SIZE) + 1;
    const chunk = dedupedRows.slice(i, i + CHUNK_SIZE);
    fs.writeFileSync(
      path.join(DB_DIR, `seed_characters_part${partNum}.sql`),
      buildSqlBatch(
        chunk,
        `Part ${partNum} of ${totalParts}`,
        partNum === 1 ? preambleLines : []
      ),
      "utf8"
    );
  }

  console.log("=== DEDUP & DISAMBIGUATION DONE ===");
  console.log("Final unique rows in seed_characters_all.sql:", dedupedRows.length);
  console.log("Starter overlaps merged & removed:", starterImageUpgrades.length);
  console.log("Cross-series disambiguated rows:", disambiguatedNames.length);
  for (const line of disambiguatedNames.slice(0, 20)) {
    console.log(" ", line);
  }
}

main();
