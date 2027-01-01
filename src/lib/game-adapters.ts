import type { PreviewCharacter } from "@/data/preview-data";

export type GameSourceId =
  | "genshin"
  | "hsr"
  | "zzz"
  | "hi3"
  | "uma-musume"
  | "azur-lane"
  | "arknights"
  | "endfield"
  | "blue-archive"
  | "fgo"
  | "wuwa"
  | "pjsk"
  | "pokemon";

export interface GameCandidate extends PreviewCharacter {
  externalId: string;
  role?: string;
}

export const GAME_SOURCES: Array<{
  id: GameSourceId;
  label: string;
  group: "HoYoverse" | "Arknights" | "Anime-Adapted & Gacha";
  provider: string;
  description: string;
  variantLabel?: string;
}> = [
  {
    id: "genshin",
    label: "Genshin Impact",
    group: "HoYoverse",
    provider: "Project Amber / Yatta",
    description: "120+ karakter playable lengkap dengan Gacha Splash Art, Elemen & Region.",
  },
  {
    id: "hsr",
    label: "Honkai: Star Rail",
    group: "HoYoverse",
    provider: "StarRailRes",
    description: "85+ karakter playable lengkap dengan Portrait penuh, Path & Elemen.",
  },
  {
    id: "zzz",
    label: "Zenless Zone Zero",
    group: "HoYoverse",
    provider: "Hakushin Data + Enka",
    description: "60+ Agent New Eridu lengkap dengan Portrait resmi, Elemen & Bio.",
  },
  {
    id: "hi3",
    label: "Honkai Impact 3rd",
    group: "HoYoverse",
    provider: "Honkai Multi-Archive",
    description: "Valkyrie & Flame-Chasers ikonik (Kiana, Mei, Bronya, Elysia, Fu Hua, dll).",
  },
  {
    id: "arknights",
    label: "Arknights",
    group: "Arknights",
    provider: "ArknightsGameData + Aceship",
    description: "300+ Operator Rhodes Island lengkap dengan Portrait resmi & Class.",
    variantLabel: "Sertakan operator bintang 1 sampai 4",
  },
  {
    id: "endfield",
    label: "Arknights: Endfield",
    group: "Arknights",
    provider: "Endfield Wiki.gg API",
    description: "Operator Talos-II (Perlica, Chen Qianyu, Ember, Avywenna, dll) + Portrait.",
  },
  {
    id: "uma-musume",
    label: "Uma Musume: Pretty Derby",
    group: "Anime-Adapted & Gacha",
    provider: "Umapyoi API",
    description: "170+ karakter Uma Musume lengkap (jauh lebih lengkap dari adaptasi anime).",
  },
  {
    id: "azur-lane",
    label: "Azur Lane",
    group: "Anime-Adapted & Gacha",
    provider: "AzurAPI",
    description: "600+ Shipgirl lengkap dengan Full-Art resmi, Faksi & Kelas kapal.",
    variantLabel: "Sertakan rarity Elite, Rare, dan Normal (600+ shipgirl)",
  },
  {
    id: "blue-archive",
    label: "Blue Archive",
    group: "Anime-Adapted & Gacha",
    provider: "SchaleDB",
    description: "200+ murid Kivotos lengkap dengan Portrait resmi, Akademi & Bio.",
    variantLabel: "Sertakan variasi kostum alt / swimsuit",
  },
  {
    id: "fgo",
    label: "Fate/Grand Order",
    group: "Anime-Adapted & Gacha",
    provider: "Atlas Academy API",
    description: "400+ Servant lengkap dengan Saint Graph penuh & Class.",
    variantLabel: "Sertakan variasi kostum alt / swimsuit",
  },
  {
    id: "wuwa",
    label: "Wuthering Waves",
    group: "Anime-Adapted & Gacha",
    provider: "Encore.moe API",
    description: "60+ Resonator lengkap dengan Portrait resmi, Elemen & Rarity.",
  },
  {
    id: "pjsk",
    label: "Project SEKAI",
    group: "Anime-Adapted & Gacha",
    provider: "Sekai Master DB",
    description: "26 karakter Virtual Singer & seluruh 5 unit Colorful Stage + Portrait.",
  },
  {
    id: "pokemon",
    label: "Pokémon Pokédex",
    group: "Anime-Adapted & Gacha",
    provider: "PokéAPI",
    description: "National Pokédex lengkap dengan Official Artwork HD & Region Gen 1–9.",
    variantLabel: "Sertakan seluruh Gen 1 sampai Gen 9 (1.025 Pokémon)",
  },
];

const GI_ELEMENTS: Record<string, { label: string; tone: string }> = {
  Ice: { label: "Cryo", tone: "#68B5F0" },
  Water: { label: "Hydro", tone: "#68B5F0" },
  Fire: { label: "Pyro", tone: "#F26D7D" },
  Electric: { label: "Electro", tone: "#B39DF2" },
  Wind: { label: "Anemo", tone: "#41DFB3" },
  Grass: { label: "Dendro", tone: "#41DFB3" },
  Rock: { label: "Geo", tone: "#F0C457" },
};

const GI_WEAPONS: Record<string, string> = {
  WEAPON_SWORD_ONE_HAND: "Sword",
  WEAPON_CLAYMORE: "Claymore",
  WEAPON_POLE: "Polearm",
  WEAPON_BOW: "Bow",
  WEAPON_CATALYST: "Catalyst",
};

const HSR_PATHS: Record<string, string> = {
  Knight: "Preservation",
  Rogue: "The Hunt",
  Mage: "Erudition",
  Warrior: "Destruction",
  Shaman: "Harmony",
  Warlock: "Nihility",
  Priest: "Abundance",
  Memory: "Remembrance",
};

const HSR_TONES: Record<string, string> = {
  Fire: "#F26D7D",
  Ice: "#68B5F0",
  Thunder: "#B39DF2",
  Wind: "#41DFB3",
  Quantum: "#B39DF2",
  Imaginary: "#F0C457",
  Physical: "#D6DCEB",
};

function titleCase(str: string): string {
  return str
    .toLowerCase()
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function buildNameAliases(name: string, extra: string[] = []): string[] {
  const parts = name
    .replace(/\([^)]*\)/g, "")
    .split(/\s+/)
    .map((p) => p.replace(/[^a-zA-Z0-9'-]/g, ""))
    .filter((p) => p.length >= 3);
  return Array.from(new Set([name, ...extra, ...parts]))
    .filter((s) => s.length >= 2 && s.length <= 40)
    .slice(0, 8);
}

/**
 * Fetches NPCs from a non-Fandom MediaWiki API (e.g. bluearchive.wiki, arknights.wiki.gg, endfield.wiki.gg)
 * using pageimages + intro extracts in a single fast request.
 */
async function fetchMediaWikiCategoryNpcs(opts: {
  apiBase: string;
  categoryTitle: string;
  origin: string;
  idPrefix: string;
  existingNames: Set<string>;
  limit?: number;
  tone?: string;
}): Promise<GameCandidate[]> {
  try {
    const limit = Math.min(100, opts.limit ?? 80);
    const url = `${opts.apiBase}?action=query&generator=categorymembers&gcmtitle=${encodeURIComponent(
      opts.categoryTitle
    )}&gcmlimit=${limit}&gcmnamespace=0&prop=pageimages|extracts&piprop=original|thumbnail&pithumbsize=500&exintro=1&explaintext=1&exsentences=2&format=json`;
    const res = await fetch(url, {
      headers: { "User-Agent": "IsekaiUniversity/1.0" },
    });
    if (!res.ok) return [];
    const json = (await res.json()) as {
      query?: {
        pages?: Record<
          string,
          {
            pageid?: number;
            title?: string;
            extract?: string;
            original?: { source?: string };
            thumbnail?: { source?: string };
          }
        >;
      };
    };

    const out: GameCandidate[] = [];
    for (const p of Object.values(json.query?.pages ?? {})) {
      const name = p.title?.trim();
      if (!name || /^(NPCs?|Characters?|List of)/i.test(name)) continue;
      if (opts.existingNames.has(name.toLowerCase())) continue;

      const img = p.original?.source || p.thumbnail?.source;
      if (!img || !img.startsWith("https://")) continue;

      opts.existingNames.add(name.toLowerCase());
      const slug = name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "")
        .slice(0, 40);
      const extract = (p.extract ?? "").replace(/\s+/g, " ").trim();

      out.push({
        id: `${opts.idPrefix}-npc-${slug || p.pageid}`,
        externalId: `npc-${p.pageid ?? slug}`,
        name,
        aliases: buildNameAliases(name),
        origin: opts.origin,
        mediaType: "Game",
        category: "game-anime",
        categoryLabel: "Game Anime Style",
        kanjiMark: name.charAt(0).toUpperCase(),
        traits: ["NPC", opts.origin.slice(0, 24)],
        factSheet: extract
          ? extract.slice(0, 230) + (extract.length > 230 ? "..." : "")
          : `${name} adalah karakter NPC / cerita dari ${opts.origin}.`,
        crestTone: opts.tone ?? "#68B5F0",
        previewRating: 82,
        imageUrl: img,
        role: "NPC",
      });
    }
    return out;
  } catch {
    return [];
  }
}

/**
 * Supplements playable game rosters with story NPCs & non-playable characters from AniList
 * (deduplicated against already-fetched playable characters).
 */
async function fetchAniListGameNpcs(opts: {
  searchTerms: string[];
  origin: string;
  idPrefix: string;
  existingNames: Set<string>;
  tone?: string;
}): Promise<GameCandidate[]> {
  const query = `
    query ($search: String) {
      Page(page: 1, perPage: 6) {
        media(search: $search, sort: [POPULARITY_DESC]) {
          isAdult
          characters(perPage: 25, sort: [FAVOURITES_DESC]) {
            nodes {
              id
              name { full native alternative }
              image { large }
              description(asHtml: false)
              favourites
            }
          }
        }
      }
    }
  `;

  const out: GameCandidate[] = [];
  const seenIds = new Set<number>();

  for (const term of opts.searchTerms) {
    try {
      const res = await fetch("https://graphql.anilist.co", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({ query, variables: { search: term } }),
      });
      if (!res.ok) continue;
      const json = (await res.json()) as {
        data?: {
          Page?: {
            media?: Array<{
              isAdult?: boolean;
              characters?: {
                nodes?: Array<{
                  id: number;
                  name?: { full?: string; native?: string; alternative?: string[] };
                  image?: { large?: string };
                  description?: string;
                  favourites?: number;
                }>;
              };
            }>;
          };
        };
      };

      for (const m of json.data?.Page?.media ?? []) {
        if (m.isAdult) continue;
        for (const node of m.characters?.nodes ?? []) {
          if (!node.id || seenIds.has(node.id)) continue;
          const name = node.name?.full?.trim();
          const img = node.image?.large;
          if (!name || !img || img.includes("default.jpg")) continue;
          if (opts.existingNames.has(name.toLowerCase())) continue;

          seenIds.add(node.id);
          opts.existingNames.add(name.toLowerCase());

          const desc = (node.description ?? "")
            .replace(/~!([\s\S]*?)!~/g, "")
            .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
            .replace(/<[^>]+>/g, "")
            .replace(/[_*#~`>]/g, "")
            .replace(/\s+/g, " ")
            .trim();
          const fav = Number(node.favourites) || 0;

          out.push({
            id: `${opts.idPrefix}-npc-${node.id}`,
            externalId: `npc-${node.id}`,
            name,
            aliases: buildNameAliases(name, [
              node.name?.native ?? "",
              ...(node.name?.alternative ?? []),
            ]),
            origin: opts.origin,
            mediaType: "Game",
            category: "game-anime",
            categoryLabel: "Game Anime Style",
            kanjiMark: name.charAt(0).toUpperCase(),
            traits: ["NPC / Story", opts.origin.slice(0, 24)],
            factSheet: desc
              ? desc.slice(0, 230) + (desc.length > 230 ? "..." : "")
              : `${name} adalah karakter cerita / NPC dari ${opts.origin}.`,
            crestTone: opts.tone ?? "#F0C457",
            previewRating: fav >= 200 ? 88 : 82,
            imageUrl: img,
            role: "NPC",
          });
        }
      }
    } catch {
      // non-fatal per term
    }
  }
  return out;
}

async function fetchGenshinImpact(includeNpcs: boolean): Promise<{
  label: string;
  characters: GameCandidate[];
}> {
  const res = await fetch("https://gi.yatta.moe/api/v2/en/avatar", {
    headers: { "User-Agent": "IsekaiUniversity/1.0" },
  });
  if (!res.ok) throw new Error(`Genshin API HTTP ${res.status}`);
  const json = (await res.json()) as {
    data?: {
      items?: Record<
        string,
        {
          id: number | string;
          rank?: number;
          name?: string;
          element?: string;
          weaponType?: string;
          region?: string;
          icon?: string;
          beta?: boolean;
        }
      >;
    };
  };

  const items = Object.values(json.data?.items ?? {});
  const seenNames = new Set<string>();
  const list: GameCandidate[] = [];

  for (const item of items) {
    if (!item.name || !item.icon || item.beta) continue;
    let cleanName = item.name.trim();
    if (item.icon.includes("PlayerBoy")) {
      if (!includeNpcs) continue;
      cleanName = "Aether";
    } else if (item.icon.includes("PlayerGirl")) {
      if (!includeNpcs) continue;
      cleanName = "Lumine";
    } else if (cleanName === "Traveler") {
      continue;
    }
    if (seenNames.has(cleanName.toLowerCase())) continue;
    seenNames.add(cleanName.toLowerCase());

    const el = GI_ELEMENTS[item.element ?? ""] ?? {
      label: item.element ?? "Teyvat",
      tone: "#F0C457",
    };
    const weapon = GI_WEAPONS[item.weaponType ?? ""] ?? "Weapon";
    const region = item.region ? titleCase(item.region) : "Teyvat";
    const splashIcon = item.icon.replace(
      "UI_AvatarIcon_",
      "UI_Gacha_AvatarImg_"
    );
    const imageUrl = `https://gi.yatta.moe/assets/UI/${splashIcon}.png`;
    const isFiveStar = Number(item.rank) >= 5;

    list.push({
      id: `gi-${item.id}`,
      externalId: String(item.id),
      name: cleanName,
      aliases: buildNameAliases(
        cleanName,
        cleanName === "Aether" || cleanName === "Lumine" ? ["Traveler"] : []
      ),
      origin: "Genshin Impact",
      mediaType: "Game",
      category: "game-anime",
      categoryLabel: "Game Anime Style",
      kanjiMark: cleanName.charAt(0).toUpperCase(),
      traits: [el.label, weapon, region],
      factSheet: `${cleanName} adalah karakter ${isFiveStar ? "5★" : "4★"} elemen ${el.label} pengguna ${weapon} dari wilayah ${region} di Genshin Impact.`,
      crestTone: el.tone,
      previewRating: isFiveStar ? 93 : 86,
      imageUrl,
      role: isFiveStar ? "5-STAR" : "4-STAR",
    });
  }

  if (includeNpcs) {
    const npcs = await fetchAniListGameNpcs({
      searchTerms: ["Genshin Impact"],
      origin: "Genshin Impact",
      idPrefix: "gi",
      existingNames: seenNames,
      tone: "#F0C457",
    });
    list.push(...npcs);
  }

  list.sort(
    (a, b) => b.previewRating - a.previewRating || a.name.localeCompare(b.name)
  );
  return { label: "Genshin Impact (Project Amber)", characters: list };
}

async function fetchHonkaiStarRail(includeNpcs: boolean): Promise<{
  label: string;
  characters: GameCandidate[];
}> {
  const res = await fetch(
    "https://raw.githubusercontent.com/Mar-7th/StarRailRes/master/index_new/en/characters.json"
  );
  if (!res.ok) throw new Error(`StarRailRes HTTP ${res.status}`);
  const json = (await res.json()) as Record<
    string,
    {
      id: string;
      name?: string;
      tag?: string;
      rarity?: number;
      path?: string;
      element?: string;
      portrait?: string;
    }
  >;

  const seenNames = new Set<string>();
  const list: GameCandidate[] = [];

  for (const item of Object.values(json)) {
    if (!item.name || !item.portrait) continue;
    let cleanName = item.name.trim();
    if (cleanName.includes("{NICKNAME}")) {
      if (!includeNpcs) continue;
      cleanName = item.tag?.includes("boy") ? "Caelus" : "Stelle";
    }
    if (seenNames.has(cleanName.toLowerCase())) continue;
    seenNames.add(cleanName.toLowerCase());

    const pathLabel = HSR_PATHS[item.path ?? ""] ?? item.path ?? "Trailblazer";
    const element = item.element === "Thunder" ? "Lightning" : (item.element ?? "Astral");
    const isFiveStar = Number(item.rarity) >= 5;
    const tone = HSR_TONES[item.element ?? ""] ?? "#68B5F0";

    list.push({
      id: `hsr-${item.id}`,
      externalId: String(item.id),
      name: cleanName,
      aliases: buildNameAliases(cleanName, [
        ...(item.tag ? [item.tag] : []),
        ...(cleanName === "Caelus" || cleanName === "Stelle"
          ? ["Trailblazer"]
          : []),
      ]),
      origin: "Honkai: Star Rail",
      mediaType: "Game",
      category: "game-anime",
      categoryLabel: "Game Anime Style",
      kanjiMark: cleanName.charAt(0).toUpperCase(),
      traits: [element, pathLabel, isFiveStar ? "5★" : "4★"],
      factSheet: `${cleanName} adalah karakter ${isFiveStar ? "5★" : "4★"} elemen ${element} berjalur Path of ${pathLabel} dari Honkai: Star Rail.`,
      crestTone: tone,
      previewRating: isFiveStar ? 93 : 86,
      imageUrl: `https://raw.githubusercontent.com/Mar-7th/StarRailRes/master/${item.portrait}`,
      role: isFiveStar ? "5-STAR" : "4-STAR",
    });
  }

  if (includeNpcs) {
    const npcs = await fetchAniListGameNpcs({
      searchTerms: ["Honkai: Star Rail"],
      origin: "Honkai: Star Rail",
      idPrefix: "hsr",
      existingNames: seenNames,
      tone: "#68B5F0",
    });
    list.push(...npcs);
  }

  list.sort(
    (a, b) => b.previewRating - a.previewRating || a.name.localeCompare(b.name)
  );
  return { label: "Honkai: Star Rail (StarRailRes)", characters: list };
}

async function fetchBlueArchive(
  includeAlts: boolean,
  includeNpcs: boolean
): Promise<{ label: string; characters: GameCandidate[] }> {
  const res = await fetch("https://schaledb.com/data/en/students.json");
  if (!res.ok) throw new Error(`SchaleDB HTTP ${res.status}`);
  const json = (await res.json()) as Record<
    string,
    {
      Id: number;
      Name?: string;
      PersonalName?: string;
      FamilyName?: string;
      School?: string;
      WeaponType?: string;
      StarGrade?: number;
      ProfileIntroduction?: string;
      IsReleased?: boolean[];
    }
  >;

  const seenNames = new Set<string>();
  const list: GameCandidate[] = [];
  for (const st of Object.values(json)) {
    if (!st.Id || !st.Name) continue;
    // Skip unreleased beta entries unless includeNpcs is enabled
    if (!includeNpcs && Array.isArray(st.IsReleased) && !st.IsReleased.some(Boolean)) continue;

    const isAltVariant = /\([^)]+\)/.test(st.Name);
    if (!includeAlts && isAltVariant) continue;

    const displayName =
      !isAltVariant && st.FamilyName && st.PersonalName
        ? `${st.FamilyName} ${st.PersonalName}`.trim()
        : st.Name.trim();
    seenNames.add(displayName.toLowerCase());
    seenNames.add(st.Name.trim().toLowerCase());

    const school = st.School || "Kivotos";
    const weapon = st.WeaponType || "Firearm";
    const bio = (st.ProfileIntroduction ?? "")
      .replace(/\s+/g, " ")
      .trim();
    const factSheet = bio
      ? bio.slice(0, 230) + (bio.length > 230 ? "..." : "")
      : `${displayName} adalah siswi dari akademi ${school} pengguna senjata ${weapon} di Blue Archive.`;

    const star = Number(st.StarGrade) || 3;
    list.push({
      id: `ba-${st.Id}`,
      externalId: String(st.Id),
      name: displayName,
      aliases: buildNameAliases(displayName, [
        st.Name.trim(),
        st.PersonalName ?? "",
      ]),
      origin: "Blue Archive",
      mediaType: "Game",
      category: "game-anime",
      categoryLabel: "Game Anime Style",
      kanjiMark: displayName.charAt(0).toUpperCase(),
      traits: [school, weapon, `${star}★`],
      factSheet,
      crestTone: "#68B5F0",
      previewRating: star >= 3 ? 91 : star === 2 ? 85 : 81,
      imageUrl: `https://schaledb.com/images/student/portrait/${st.Id}.webp`,
      role: `${star}-STAR`,
    });
  }

  if (includeNpcs) {
    const npcs = await fetchMediaWikiCategoryNpcs({
      apiBase: "https://bluearchive.wiki/w/api.php",
      categoryTitle: "Category:NPCs",
      origin: "Blue Archive",
      idPrefix: "ba",
      existingNames: seenNames,
      limit: 100,
      tone: "#68B5F0",
    });
    list.push(...npcs);
  }

  list.sort(
    (a, b) => b.previewRating - a.previewRating || a.name.localeCompare(b.name)
  );
  return { label: "Blue Archive (SchaleDB + Wiki)", characters: list };
}

async function fetchFateGrandOrder(
  includeAlts: boolean,
  includeNpcs: boolean
): Promise<{ label: string; characters: GameCandidate[] }> {
  const res = await fetch(
    "https://api.atlasacademy.io/export/NA/basic_servant.json"
  );
  if (!res.ok) throw new Error(`Atlas Academy HTTP ${res.status}`);
  const rows = (await res.json()) as Array<{
    id: number;
    name?: string;
    type?: string;
    className?: string;
    rarity?: number;
    face?: string;
  }>;

  const list: GameCandidate[] = [];
  for (const s of rows) {
    if (!s.id || !s.name) continue;
    const isPlayable = s.type === "normal" || s.type === "heroine";
    const isNpcServant = s.type === "enemyCollectionDetail";
    if (!isPlayable && !(includeNpcs && isNpcServant)) continue;
    const isAlt = /\([^)]+\)/.test(s.name);
    if (!includeAlts && isAlt) continue;

    const cleanName = s.name.trim();
    const cls = titleCase(s.className ?? "Servant");
    const star = Number(s.rarity) || 3;
    const extraAliases = cleanName.includes("Altria")
      ? [cleanName.replace(/Altria/g, "Artoria"), "Saber"]
      : [];

    list.push({
      id: `fgo-${s.id}`,
      externalId: String(s.id),
      name: cleanName,
      aliases: buildNameAliases(cleanName, extraAliases),
      origin: "Fate/Grand Order",
      mediaType: "Game",
      category: "game-anime",
      categoryLabel: "Game Anime Style",
      kanjiMark: cleanName.charAt(0).toUpperCase(),
      traits: [cls, isNpcServant ? "NPC / Boss" : `${star}★ Servant`, "FGO"],
      factSheet: isNpcServant
        ? `${cleanName} adalah Servant NPC / Boss kelas ${cls} dari Fate/Grand Order.`
        : `${cleanName} adalah Servant kelas ${cls} bintang ${star} dari Fate/Grand Order.`,
      crestTone: star >= 5 ? "#F0C457" : "#B39DF2",
      previewRating: isNpcServant ? 84 : star >= 5 ? 92 : star === 4 ? 86 : 80,
      imageUrl: isNpcServant && s.face
        ? s.face
        : `https://static.atlasacademy.io/NA/CharaGraph/${s.id}/${s.id}a@1.png`,
      role: isNpcServant ? "NPC" : `${star}-STAR`,
    });
  }

  list.sort(
    (a, b) => b.previewRating - a.previewRating || a.name.localeCompare(b.name)
  );
  return { label: "Fate/Grand Order (Atlas Academy)", characters: list };
}

async function fetchArknights(
  includeLowRarity: boolean,
  includeNpcs: boolean
): Promise<{ label: string; characters: GameCandidate[] }> {
  const res = await fetch(
    "https://raw.githubusercontent.com/Kengxxiao/ArknightsGameData_YoStar/main/en_US/gamedata/excel/character_table.json"
  );
  if (!res.ok) throw new Error(`ArknightsData HTTP ${res.status}`);
  const json = (await res.json()) as Record<
    string,
    {
      name?: string;
      profession?: string;
      rarity?: string;
      isNotObtainable?: boolean;
      itemUsage?: string;
      itemDesc?: string;
    }
  >;

  const rarityMap: Record<string, number> = {
    TIER_6: 6,
    TIER_5: 5,
    TIER_4: 4,
    TIER_3: 3,
    TIER_2: 2,
    TIER_1: 1,
  };

  const seenNames = new Set<string>();
  const list: GameCandidate[] = [];
  for (const [key, op] of Object.entries(json)) {
    if (!key.startsWith("char_") || !op.name) continue;
    if (
      op.profession === "TOKEN" ||
      op.profession === "TRAP" ||
      op.isNotObtainable
    ) {
      continue;
    }

    const star = rarityMap[op.rarity ?? ""] ?? 4;
    if (!includeLowRarity && star < 5) continue;

    const cleanName = op.name.trim();
    seenNames.add(cleanName.toLowerCase());
    const prof = titleCase(op.profession ?? "Operator");
    const desc = [op.itemUsage, op.itemDesc]
      .filter(Boolean)
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();

    list.push({
      id: `ak-${key}`,
      externalId: key,
      name: cleanName,
      aliases: buildNameAliases(cleanName),
      origin: "Arknights",
      mediaType: "Game",
      category: "game-anime",
      categoryLabel: "Game Anime Style",
      kanjiMark: cleanName.charAt(0).toUpperCase(),
      traits: [prof, `${star}★ Operator`, "Rhodes Island"],
      factSheet: desc
        ? desc.slice(0, 230) + (desc.length > 230 ? "..." : "")
        : `${cleanName} adalah Operator ${star}★ kelas ${prof} dari Arknights.`,
      crestTone: star >= 6 ? "#F0C457" : "#41DFB3",
      previewRating: star >= 6 ? 92 : star === 5 ? 86 : 80,
      imageUrl: `https://raw.githubusercontent.com/Aceship/Arknight-Images/main/characters/${key}_1.png`,
      role: `${star}-STAR`,
    });
  }

  if (includeNpcs) {
    const npcs = await fetchMediaWikiCategoryNpcs({
      apiBase: "https://arknights.wiki.gg/api.php",
      categoryTitle: "Category:NPCs",
      origin: "Arknights",
      idPrefix: "ak",
      existingNames: seenNames,
      limit: 100,
      tone: "#41DFB3",
    });
    list.push(...npcs);
  }

  list.sort(
    (a, b) => b.previewRating - a.previewRating || a.name.localeCompare(b.name)
  );
  return { label: "Arknights (GameData + Wiki.gg)", characters: list };
}

const ZZZ_ELEMENTS: Record<number, { label: string; tone: string }> = {
  200: { label: "Physical", tone: "#D6DCEB" },
  201: { label: "Fire", tone: "#F26D7D" },
  202: { label: "Ice", tone: "#68B5F0" },
  203: { label: "Electric", tone: "#B39DF2" },
  205: { label: "Ether", tone: "#41DFB3" },
};

const ZZZ_SPECIALTIES: Record<number, string> = {
  1: "Attack",
  2: "Stun",
  3: "Anomaly",
  4: "Support",
  5: "Defense",
  6: "Rupture",
};

async function fetchZenlessZoneZero(includeNpcs: boolean): Promise<{
  label: string;
  characters: GameCandidate[];
}> {
  const res = await fetch(
    "https://raw.githubusercontent.com/Genshin-Optimizer/zzz-hakushin-data/master/character.json",
    { headers: { "User-Agent": "IsekaiUniversity/1.0" } }
  );
  if (!res.ok) throw new Error(`ZZZ Data HTTP ${res.status}`);
  const json = (await res.json()) as Record<
    string,
    {
      code?: string;
      EN?: string;
      JA?: string;
      rank?: number;
      type?: number;
      element?: number;
      icon?: string;
      desc?: string;
    }
  >;

  const seen = new Set<string>();
  const list: GameCandidate[] = [];

  for (const [id, item] of Object.entries(json)) {
    const rawName = (item.EN || item.code || "").trim();
    if (!rawName || !item.icon) continue;
    if (seen.has(rawName.toLowerCase())) continue;
    seen.add(rawName.toLowerCase());

    const el = ZZZ_ELEMENTS[Number(item.element)] ?? {
      label: "New Eridu",
      tone: "#F0C457",
    };
    const spec = ZZZ_SPECIALTIES[Number(item.type)] ?? "Agent";
    const isSRank = Number(item.rank) >= 4;
    const cleanBio = (item.desc ?? "").replace(/\s+/g, " ").trim();
    const factSheet = cleanBio
      ? cleanBio.slice(0, 230) + (cleanBio.length > 230 ? "..." : "")
      : `${rawName} adalah Agent ${isSRank ? "S-Rank" : "A-Rank"} elemen ${el.label} (${spec}) dari Zenless Zone Zero.`;

    list.push({
      id: `zzz-${id}`,
      externalId: id,
      name: rawName,
      aliases: buildNameAliases(rawName, [item.code ?? "", item.JA ?? ""]),
      origin: "Zenless Zone Zero",
      mediaType: "Game",
      category: "game-anime",
      categoryLabel: "Game Anime Style",
      kanjiMark: rawName.charAt(0).toUpperCase(),
      traits: [el.label, spec, isSRank ? "S-Rank" : "A-Rank"],
      factSheet,
      crestTone: el.tone,
      previewRating: isSRank ? 92 : 86,
      imageUrl: `https://enka.network/ui/zzz/${item.icon}.png`,
      role: isSRank ? "S-RANK" : "A-RANK",
    });
  }

  if (includeNpcs) {
    const npcs = await fetchAniListGameNpcs({
      searchTerms: ["Zenless Zone Zero"],
      origin: "Zenless Zone Zero",
      idPrefix: "zzz",
      existingNames: seen,
      tone: "#F0C457",
    });
    list.push(...npcs);
  }

  list.sort(
    (a, b) => b.previewRating - a.previewRating || a.name.localeCompare(b.name)
  );
  return { label: "Zenless Zone Zero (Hakushin + Enka)", characters: list };
}

async function fetchHonkaiImpact3rd(): Promise<{
  label: string;
  characters: GameCandidate[];
}> {
  const query = `
    query ($search: String) {
      Page(page: 1, perPage: 12) {
        media(search: $search, sort: [POPULARITY_DESC]) {
          id
          isAdult
          title { romaji english }
          characters(perPage: 25, sort: [FAVOURITES_DESC]) {
            nodes {
              id
              name { full native alternative }
              image { large }
              description(asHtml: false)
              favourites
            }
          }
        }
      }
    }
  `;

  const searchTerms = ["Honkai Impact", "Houkai 3rd"];
  const seenIds = new Set<number>();
  const seenNames = new Set<string>();
  const list: GameCandidate[] = [];

  for (const term of searchTerms) {
    const res = await fetch("https://graphql.anilist.co", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({ query, variables: { search: term } }),
    });
    if (!res.ok) continue;
    const json = (await res.json()) as {
      data?: {
        Page?: {
          media?: Array<{
            isAdult?: boolean;
            characters?: {
              nodes?: Array<{
                id: number;
                name?: { full?: string; native?: string; alternative?: string[] };
                image?: { large?: string };
                description?: string;
                favourites?: number;
              }>;
            };
          }>;
        };
      };
    };

    for (const m of json.data?.Page?.media ?? []) {
      if (m.isAdult) continue;
      for (const node of m.characters?.nodes ?? []) {
        if (!node.id || seenIds.has(node.id)) continue;
        const name = node.name?.full?.trim();
        const img = node.image?.large;
        if (!name || !img || img.includes("default.jpg")) continue;
        if (seenNames.has(name.toLowerCase())) continue;
        seenIds.add(node.id);
        seenNames.add(name.toLowerCase());

        const fav = Number(node.favourites) || 0;
        const desc = (node.description ?? "")
          .replace(/~!([\s\S]*?)!~/g, "")
          .replace(/__|\*\*|__|[_*`~#]/g, "")
          .replace(/\s+/g, " ")
          .trim();
        const factSheet = desc
          ? desc.slice(0, 230) + (desc.length > 230 ? "..." : "")
          : `${name} adalah Valkyrie / karakter utama dari Honkai Impact 3rd.`;

        list.push({
          id: `hi3-${node.id}`,
          externalId: String(node.id),
          name,
          aliases: buildNameAliases(name, [
            node.name?.native ?? "",
            ...(node.name?.alternative ?? []),
          ]),
          origin: "Honkai Impact 3rd",
          mediaType: "Game",
          category: "game-anime",
          categoryLabel: "Game Anime Style",
          kanjiMark: name.charAt(0).toUpperCase(),
          traits: ["Valkyrie", "HoYoverse", "HI3"],
          factSheet,
          crestTone: "#B39DF2",
          previewRating: fav >= 500 ? 93 : fav >= 100 ? 88 : 83,
          imageUrl: img,
          role: fav >= 200 ? "MAIN" : "VALKYRIE",
        });
      }
    }
  }

  list.sort(
    (a, b) => b.previewRating - a.previewRating || a.name.localeCompare(b.name)
  );
  return { label: "Honkai Impact 3rd (Multi-Archive)", characters: list };
}

async function fetchUmaMusume(): Promise<{
  label: string;
  characters: GameCandidate[];
}> {
  const res = await fetch("https://umapyoi.net/api/v1/character/list", {
    headers: { "User-Agent": "IsekaiUniversity/1.0" },
  });
  if (!res.ok) throw new Error(`Umapyoi API HTTP ${res.status}`);
  const rows = (await res.json()) as Array<{
    id: number;
    game_id?: number;
    name_en?: string;
    name_jp?: string;
    category_label_en?: string;
    color_main?: string;
    height?: number;
    birth_month?: number;
    birth_day?: number;
    thumb_img?: string;
  }>;

  const seen = new Set<string>();
  const list: GameCandidate[] = [];

  for (const u of rows) {
    const cleanName = (u.name_en || "").trim();
    if (!cleanName || !u.thumb_img) continue;
    if (seen.has(cleanName.toLowerCase())) continue;
    seen.add(cleanName.toLowerCase());

    const catLabel = (u.category_label_en || "Umamusume").trim();
    const isMainUma = /uma/i.test(catLabel);
    const tone =
      u.color_main && /^#[0-9a-fA-F]{6}$/.test(u.color_main)
        ? u.color_main
        : "#F28FB0";
    const bday =
      u.birth_month && u.birth_day ? `${u.birth_day}/${u.birth_month}` : null;

    list.push({
      id: `uma-${u.game_id ?? u.id}`,
      externalId: String(u.game_id ?? u.id),
      name: cleanName,
      aliases: buildNameAliases(cleanName, [u.name_jp ?? ""]),
      origin: "Uma Musume: Pretty Derby",
      mediaType: "Game",
      category: "game-anime",
      categoryLabel: "Game Anime Style",
      kanjiMark: cleanName.charAt(0).toUpperCase(),
      traits: [
        catLabel,
        "Tracen Academy",
        bday ? `Lahir ${bday}` : "Pretty Derby",
      ],
      factSheet: `${cleanName}${u.name_jp ? ` (${u.name_jp})` : ""} adalah karakter ${catLabel} dari game & anime Uma Musume: Pretty Derby${u.height ? ` dengan tinggi ${u.height} cm` : ""}.`,
      crestTone: tone,
      previewRating: isMainUma ? 90 : 84,
      imageUrl: u.thumb_img,
      role: isMainUma ? "UMAMUSUME" : catLabel.toUpperCase(),
    });
  }

  list.sort(
    (a, b) => b.previewRating - a.previewRating || a.name.localeCompare(b.name)
  );
  return { label: "Uma Musume: Pretty Derby (Umapyoi)", characters: list };
}

async function fetchAzurLane(
  includeAllRarity: boolean
): Promise<{ label: string; characters: GameCandidate[] }> {
  const res = await fetch(
    "https://raw.githubusercontent.com/AzurAPI/azurapi-js-setup/master/ships.json",
    { headers: { "User-Agent": "IsekaiUniversity/1.0" } }
  );
  if (!res.ok) throw new Error(`AzurAPI HTTP ${res.status}`);
  const ships = (await res.json()) as Array<{
    id?: string;
    names?: { en?: string; jp?: string; code?: string };
    nationality?: string;
    hullType?: string;
    rarity?: string;
    thumbnail?: string;
    skins?: Array<{ image?: string }>;
  }>;

  const highRarity = new Set([
    "Ultra Rare",
    "Decisive",
    "Super Rare",
    "Priority",
  ]);
  const seen = new Set<string>();
  const list: GameCandidate[] = [];

  for (const s of ships) {
    const cleanName = (s.names?.en || s.names?.code || "").trim();
    const imgUrl = s.skins?.[0]?.image || s.thumbnail;
    if (!s.id || !cleanName || !imgUrl) continue;
    const rarity = (s.rarity || "Super Rare").trim();
    if (!includeAllRarity && !highRarity.has(rarity)) continue;
    if (seen.has(cleanName.toLowerCase())) continue;
    seen.add(cleanName.toLowerCase());

    const faction = s.nationality || "Azur Lane";
    const hull = s.hullType || "Shipgirl";
    const isTop = rarity === "Ultra Rare" || rarity === "Decisive";

    list.push({
      id: `al-${s.id.replace(/[^a-zA-Z0-9_-]/g, "")}`,
      externalId: s.id,
      name: cleanName,
      aliases: buildNameAliases(cleanName, [s.names?.jp ?? ""]),
      origin: "Azur Lane",
      mediaType: "Game",
      category: "game-anime",
      categoryLabel: "Game Anime Style",
      kanjiMark: cleanName.charAt(0).toUpperCase(),
      traits: [faction, hull, rarity],
      factSheet: `${cleanName} adalah Shipgirl kelas ${hull} (${rarity}) dari faksi ${faction} di Azur Lane.`,
      crestTone: isTop ? "#F0C457" : "#68B5F0",
      previewRating: isTop ? 93 : rarity === "Super Rare" || rarity === "Priority" ? 89 : 82,
      imageUrl: imgUrl,
      role: rarity.toUpperCase(),
    });
  }

  list.sort(
    (a, b) => b.previewRating - a.previewRating || a.name.localeCompare(b.name)
  );
  return { label: "Azur Lane (AzurAPI)", characters: list };
}

async function fetchArknightsEndfield(includeNpcs: boolean): Promise<{
  label: string;
  characters: GameCandidate[];
}> {
  const base = "https://endfield.wiki.gg/api.php";
  const catRes = await fetch(
    `${base}?action=query&generator=categorymembers&gcmtitle=Category:Operators&gcmlimit=100&gcmnamespace=0&prop=extracts&exintro=1&explaintext=1&exsentences=2&format=json`,
    { headers: { "User-Agent": "IsekaiUniversity/1.0" } }
  );
  if (!catRes.ok) throw new Error(`Endfield Wiki HTTP ${catRes.status}`);
  const catJson = (await catRes.json()) as {
    query?: {
      pages?: Record<
        string,
        { pageid?: number; title?: string; extract?: string }
      >;
    };
  };

  const pages = Object.values(catJson.query?.pages ?? []).filter(
    (p) => p.title && !/^Operators?$/i.test(p.title)
  );

  // Batch-resolve official full-art portraits (File:<Name>.png with File:<Name>_icon.png fallback)
  const imageMap = new Map<string, string>();
  const batchSize = 20;
  for (let i = 0; i < pages.length; i += batchSize) {
    const slice = pages.slice(i, i + batchSize);
    const titles = slice
      .flatMap((p) => [`File:${p.title}.png`, `File:${p.title} icon.png`])
      .join("|");
    const imgRes = await fetch(
      `${base}?action=query&titles=${encodeURIComponent(titles)}&prop=imageinfo&iiprop=url&format=json`,
      { headers: { "User-Agent": "IsekaiUniversity/1.0" } }
    );
    if (!imgRes.ok) continue;
    const imgJson = (await imgRes.json()) as {
      query?: {
        pages?: Record<
          string,
          { title?: string; imageinfo?: Array<{ url?: string }> }
        >;
      };
    };
    for (const ip of Object.values(imgJson.query?.pages ?? {})) {
      const url = ip.imageinfo?.[0]?.url;
      if (!ip.title || !url) continue;
      const cleanTitle = ip.title
        .replace(/^File:/i, "")
        .replace(/\.png$/i, "");
      const isIcon = / icon$/i.test(cleanTitle);
      const baseName = cleanTitle.replace(/ icon$/i, "").toLowerCase();
      if (!isIcon || !imageMap.has(baseName)) {
        imageMap.set(baseName, url);
      }
    }
  }

  const seenNames = new Set<string>();
  const list: GameCandidate[] = [];
  for (const p of pages) {
    const name = p.title?.trim();
    if (!name) continue;
    const imgUrl = imageMap.get(name.toLowerCase());
    if (!imgUrl) continue;
    seenNames.add(name.toLowerCase());

    const extract = (p.extract ?? "").replace(/\s+/g, " ").trim();
    const slug = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");

    list.push({
      id: `ef-${slug}`,
      externalId: String(p.pageid ?? slug),
      name,
      aliases: buildNameAliases(name),
      origin: "Arknights: Endfield",
      mediaType: "Game",
      category: "game-anime",
      categoryLabel: "Game Anime Style",
      kanjiMark: name.charAt(0).toUpperCase(),
      traits: ["Operator", "Endfield Industries", "Talos-II"],
      factSheet: extract
        ? extract.slice(0, 230) + (extract.length > 230 ? "..." : "")
        : `${name} adalah Operator Endfield Industries di planet Talos-II dari Arknights: Endfield.`,
      crestTone: "#F0C457",
      previewRating: 91,
      imageUrl: imgUrl,
      role: "OPERATOR",
    });
  }

  if (includeNpcs) {
    const npcs = await fetchMediaWikiCategoryNpcs({
      apiBase: base,
      categoryTitle: "Category:NPCs",
      origin: "Arknights: Endfield",
      idPrefix: "ef",
      existingNames: seenNames,
      limit: 80,
      tone: "#F0C457",
    });
    list.push(...npcs);
  }

  list.sort((a, b) => a.name.localeCompare(b.name));
  return { label: "Arknights: Endfield (Wiki.gg)", characters: list };
}

const WUWA_TONES: Record<string, string> = {
  Aero: "#41DFB3",
  Fusion: "#F26D7D",
  Glacio: "#68B5F0",
  Electro: "#B39DF2",
  Havoc: "#F28FB0",
  Spectro: "#F0C457",
};

async function fetchWutheringWaves(includeNpcs: boolean): Promise<{
  label: string;
  characters: GameCandidate[];
}> {
  const res = await fetch("https://api.encore.moe/en/character", {
    headers: { "User-Agent": "IsekaiUniversity/1.0" },
  });
  if (!res.ok) throw new Error(`Encore.moe HTTP ${res.status}`);
  const json = (await res.json()) as {
    roleList?: Array<{
      Id: number;
      Name?: string;
      QualityId?: number;
      Element?: { Name?: string };
      RoleHeadIcon?: string;
    }>;
  };

  const seen = new Set<string>();
  const list: GameCandidate[] = [];

  for (const r of json.roleList ?? []) {
    const cleanName = (r.Name || "").trim();
    if (!cleanName || !r.RoleHeadIcon) continue;
    if (seen.has(cleanName.toLowerCase())) continue;
    seen.add(cleanName.toLowerCase());

    const el = r.Element?.Name || "Solaris-3";
    const isFiveStar = Number(r.QualityId) >= 5;

    list.push({
      id: `ww-${r.Id}`,
      externalId: String(r.Id),
      name: cleanName,
      aliases: buildNameAliases(cleanName),
      origin: "Wuthering Waves",
      mediaType: "Game",
      category: "game-anime",
      categoryLabel: "Game Anime Style",
      kanjiMark: cleanName.charAt(0).toUpperCase(),
      traits: [el, isFiveStar ? "5★ Resonator" : "4★ Resonator", "WuWa"],
      factSheet: `${cleanName} adalah Resonator ${isFiveStar ? "5★" : "4★"} atribut ${el} dari Wuthering Waves.`,
      crestTone: WUWA_TONES[el] ?? "#68B5F0",
      previewRating: isFiveStar ? 92 : 86,
      imageUrl: r.RoleHeadIcon,
      role: isFiveStar ? "5-STAR" : "4-STAR",
    });
  }

  if (includeNpcs) {
    const npcs = await fetchAniListGameNpcs({
      searchTerms: ["Wuthering Waves"],
      origin: "Wuthering Waves",
      idPrefix: "ww",
      existingNames: seen,
      tone: "#68B5F0",
    });
    list.push(...npcs);
  }

  list.sort(
    (a, b) => b.previewRating - a.previewRating || a.name.localeCompare(b.name)
  );
  return { label: "Wuthering Waves (Encore.moe)", characters: list };
}

const PJSK_UNITS: Record<string, { label: string; tone: string }> = {
  piapro: { label: "VIRTUAL SINGER", tone: "#41DFB3" },
  light_sound: { label: "Leo/need", tone: "#68B5F0" },
  idol: { label: "MORE MORE JUMP!", tone: "#41DFB3" },
  street: { label: "Vivid BAD SQUAD", tone: "#F26D7D" },
  theme_park: { label: "Wonderlands×Showtime", tone: "#F0C457" },
  school_refusal: { label: "Nightcord at 25:00", tone: "#B39DF2" },
};

async function fetchProjectSekai(): Promise<{
  label: string;
  characters: GameCandidate[];
}> {
  const [charRes, cardRes] = await Promise.all([
    fetch(
      "https://sekai-world.github.io/sekai-master-db-en-diff/gameCharacters.json"
    ),
    fetch("https://sekai-world.github.io/sekai-master-db-en-diff/cards.json"),
  ]);
  if (!charRes.ok || !cardRes.ok) {
    throw new Error(`Sekai DB HTTP ${charRes.status}/${cardRes.status}`);
  }
  const chars = (await charRes.json()) as Array<{
    id: number;
    firstName?: string;
    givenName?: string;
    unit?: string;
  }>;
  const cards = (await cardRes.json()) as Array<{
    characterId: number;
    assetbundleName?: string;
    cardRarityType?: string;
  }>;

  // Pick a crisp 4★ (or first available) card portrait per character
  const cardByChar = new Map<number, string>();
  const hasFourStar = new Set<number>();
  for (const card of cards) {
    if (!card.characterId || !card.assetbundleName) continue;
    const isFour = card.cardRarityType === "rarity_4";
    if (!cardByChar.has(card.characterId)) {
      cardByChar.set(card.characterId, card.assetbundleName);
      if (isFour) hasFourStar.add(card.characterId);
    } else if (isFour && !hasFourStar.has(card.characterId)) {
      cardByChar.set(card.characterId, card.assetbundleName);
      hasFourStar.add(card.characterId);
    }
  }

  const list: GameCandidate[] = [];
  for (const ch of chars) {
    const fullName = [ch.firstName, ch.givenName].filter(Boolean).join(" ").trim();
    const asset = cardByChar.get(ch.id);
    if (!fullName || !asset) continue;
    const unitInfo = PJSK_UNITS[ch.unit ?? ""] ?? {
      label: "Colorful Stage",
      tone: "#41DFB3",
    };

    list.push({
      id: `pjsk-${ch.id}`,
      externalId: String(ch.id),
      name: fullName,
      aliases: buildNameAliases(fullName, [ch.givenName ?? ""]),
      origin: "Project SEKAI",
      mediaType: "Game",
      category: "game-anime",
      categoryLabel: "Game Anime Style",
      kanjiMark: fullName.charAt(0).toUpperCase(),
      traits: [unitInfo.label, "Rhythm Game", "SEKAI"],
      factSheet: `${fullName} adalah anggota unit ${unitInfo.label} dari Project SEKAI: Colorful Stage!`,
      crestTone: unitInfo.tone,
      previewRating: ch.unit === "piapro" ? 93 : 89,
      imageUrl: `https://storage.sekai.best/sekai-jp-assets/thumbnail/chara/${asset}_normal.webp`,
      role: unitInfo.label.toUpperCase(),
    });
  }

  return { label: "Project SEKAI (Sekai Master DB)", characters: list };
}

const POKEMON_GENS: Array<{ maxId: number; gen: string; region: string; tone: string }> = [
  { maxId: 151, gen: "Gen 1", region: "Kanto", tone: "#F0C457" },
  { maxId: 251, gen: "Gen 2", region: "Johto", tone: "#41DFB3" },
  { maxId: 386, gen: "Gen 3", region: "Hoenn", tone: "#68B5F0" },
  { maxId: 493, gen: "Gen 4", region: "Sinnoh", tone: "#B39DF2" },
  { maxId: 649, gen: "Gen 5", region: "Unova", tone: "#D6DCEB" },
  { maxId: 721, gen: "Gen 6", region: "Kalos", tone: "#F28FB0" },
  { maxId: 809, gen: "Gen 7", region: "Alola", tone: "#F0C457" },
  { maxId: 905, gen: "Gen 8", region: "Galar", tone: "#F26D7D" },
  { maxId: 1025, gen: "Gen 9", region: "Paldea", tone: "#41DFB3" },
];

const POKEMON_SPECIAL_NAMES: Record<string, string> = {
  "nidoran-f": "Nidoran♀",
  "nidoran-m": "Nidoran♂",
  "mr-mime": "Mr. Mime",
  "mr-rime": "Mr. Rime",
  "mime-jr": "Mime Jr.",
  "ho-oh": "Ho-Oh",
  "porygon-z": "Porygon-Z",
  "farfetchd": "Farfetch'd",
  "sirfetchd": "Sirfetch'd",
  "flabebe": "Flabébé",
  "type-null": "Type: Null",
  "jangmo-o": "Jangmo-o",
  "hakamo-o": "Hakamo-o",
  "kommo-o": "Kommo-o",
  "tapu-koko": "Tapu Koko",
  "tapu-lele": "Tapu Lele",
  "tapu-bulu": "Tapu Bulu",
  "tapu-fini": "Tapu Fini",
  "wo-chien": "Wo-Chien",
  "chien-pao": "Chien-Pao",
  "ting-lu": "Ting-Lu",
  "chi-yu": "Chi-Yu",
};

function formatPokemonName(slug: string): string {
  const lower = slug.toLowerCase().trim();
  if (POKEMON_SPECIAL_NAMES[lower]) return POKEMON_SPECIAL_NAMES[lower];
  return lower
    .split("-")
    .map((w) => (w ? w.charAt(0).toUpperCase() + w.slice(1) : ""))
    .join(" ");
}

async function fetchPokedex(includeAllGens: boolean): Promise<{
  label: string;
  characters: GameCandidate[];
}> {
  const limit = includeAllGens ? 1025 : 251;
  const res = await fetch(
    `https://pokeapi.co/api/v2/pokemon?limit=${limit}&offset=0`,
    { headers: { "User-Agent": "IsekaiUniversity/1.0" } }
  );
  if (!res.ok) throw new Error(`PokéAPI HTTP ${res.status}`);
  const json = (await res.json()) as {
    results?: Array<{ name?: string; url?: string }>;
  };

  const ICONIC_DEX = new Set([
    1, 4, 6, 7, 9, 25, 39, 52, 54, 94, 131, 133, 143, 149, 150, 151,
    196, 197, 249, 250, 257, 282, 384, 445, 448, 658, 700, 778, 887,
  ]);

  const list: GameCandidate[] = [];
  for (const row of json.results ?? []) {
    if (!row.name || !row.url) continue;
    const match = row.url.match(/\/pokemon\/(\d+)\/?$/);
    if (!match) continue;
    const dexId = Number.parseInt(match[1], 10);
    if (!Number.isFinite(dexId) || dexId <= 0) continue;

    const displayName = formatPokemonName(row.name);
    const genInfo =
      POKEMON_GENS.find((g) => dexId <= g.maxId) ??
      POKEMON_GENS[POKEMON_GENS.length - 1];
    const dexTag = `#${String(dexId).padStart(3, "0")}`;
    const isIconic = ICONIC_DEX.has(dexId);

    list.push({
      id: `poke-${dexId}`,
      externalId: String(dexId),
      name: displayName,
      aliases: buildNameAliases(displayName, [dexTag, row.name]),
      origin: "Pokémon",
      mediaType: "Game",
      category: "game-anime",
      categoryLabel: "Game Anime Style",
      kanjiMark: displayName.charAt(0).toUpperCase(),
      traits: ["Pokémon", genInfo.gen, genInfo.region],
      factSheet: `${displayName} (${dexTag}) adalah Pokémon dari ${genInfo.gen} wilayah ${genInfo.region} di National Pokédex.`,
      crestTone: genInfo.tone,
      previewRating: isIconic ? 94 : dexId <= 151 ? 88 : dexId <= 251 ? 85 : 81,
      imageUrl: `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${dexId}.png`,
      role: genInfo.gen.toUpperCase(),
    });
  }

  return {
    label: includeAllGens
      ? "Pokémon Pokédex Gen 1–9 (PokéAPI)"
      : "Pokémon Pokédex Gen 1–2 (PokéAPI)",
    characters: list,
  };
}

export async function fetchDedicatedGameCharacters(
  gameId: GameSourceId,
  includeExtraVariants = false,
  includeNpcs = true
): Promise<{ label: string; characters: GameCandidate[] }> {
  switch (gameId) {
    case "genshin":
      return fetchGenshinImpact(includeNpcs);
    case "hsr":
      return fetchHonkaiStarRail(includeNpcs);
    case "zzz":
      return fetchZenlessZoneZero(includeNpcs);
    case "hi3":
      return fetchHonkaiImpact3rd();
    case "uma-musume":
      return fetchUmaMusume();
    case "azur-lane":
      return fetchAzurLane(includeExtraVariants);
    case "blue-archive":
      return fetchBlueArchive(includeExtraVariants, includeNpcs);
    case "fgo":
      return fetchFateGrandOrder(includeExtraVariants, includeNpcs);
    case "arknights":
      return fetchArknights(includeExtraVariants, includeNpcs);
    case "endfield":
      return fetchArknightsEndfield(includeNpcs);
    case "wuwa":
      return fetchWutheringWaves(includeNpcs);
    case "pjsk":
      return fetchProjectSekai();
    case "pokemon":
      return fetchPokedex(includeExtraVariants);
  }
}
