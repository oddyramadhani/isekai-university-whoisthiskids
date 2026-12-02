import type { PreviewCharacter } from "@/data/preview-data";

export type GameSourceId =
  | "genshin"
  | "hsr"
  | "blue-archive"
  | "fgo"
  | "arknights";

export interface GameCandidate extends PreviewCharacter {
  externalId: string;
  role?: string;
}

export const GAME_SOURCES: Array<{
  id: GameSourceId;
  label: string;
  provider: string;
  description: string;
}> = [
  {
    id: "genshin",
    label: "Genshin Impact",
    provider: "Project Amber / Yatta",
    description: "100+ karakter playable lengkap dengan Gacha Splash Art, Elemen & Region.",
  },
  {
    id: "hsr",
    label: "Honkai: Star Rail",
    provider: "StarRailRes",
    description: "65+ karakter playable lengkap dengan Portrait penuh, Path & Elemen.",
  },
  {
    id: "blue-archive",
    label: "Blue Archive",
    provider: "SchaleDB",
    description: "200+ murid lengkap dengan Portrait resmi, Akademi, Senjata & Bio.",
  },
  {
    id: "fgo",
    label: "Fate/Grand Order",
    provider: "Atlas Academy API",
    description: "400+ Servant lengkap dengan Saint Graph penuh & Class.",
  },
  {
    id: "arknights",
    label: "Arknights",
    provider: "ArknightsGameData + Aceship",
    description: "300+ Operator lengkap dengan Portrait resmi, Class & Lore.",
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

async function fetchGenshinImpact(): Promise<{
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
    // Skip duplicate Traveler element variants; keep unique named characters
    if (
      item.name === "Traveler" ||
      item.icon.includes("PlayerBoy") ||
      item.icon.includes("PlayerGirl")
    ) {
      continue;
    }
    const cleanName = item.name.trim();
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
      aliases: buildNameAliases(cleanName),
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

  list.sort(
    (a, b) => b.previewRating - a.previewRating || a.name.localeCompare(b.name)
  );
  return { label: "Genshin Impact (Project Amber)", characters: list };
}

async function fetchHonkaiStarRail(): Promise<{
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
    if (item.name.includes("{NICKNAME}")) continue;
    const cleanName = item.name.trim();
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
      aliases: buildNameAliases(cleanName, item.tag ? [item.tag] : []),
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

  list.sort(
    (a, b) => b.previewRating - a.previewRating || a.name.localeCompare(b.name)
  );
  return { label: "Honkai: Star Rail (StarRailRes)", characters: list };
}

async function fetchBlueArchive(
  includeAlts: boolean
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

  const list: GameCandidate[] = [];
  for (const st of Object.values(json)) {
    if (!st.Id || !st.Name) continue;
    // Skip unreleased beta entries
    if (Array.isArray(st.IsReleased) && !st.IsReleased.some(Boolean)) continue;

    const isAltVariant = /\([^)]+\)/.test(st.Name);
    if (!includeAlts && isAltVariant) continue;

    const displayName =
      !isAltVariant && st.FamilyName && st.PersonalName
        ? `${st.FamilyName} ${st.PersonalName}`.trim()
        : st.Name.trim();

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

  list.sort(
    (a, b) => b.previewRating - a.previewRating || a.name.localeCompare(b.name)
  );
  return { label: "Blue Archive (SchaleDB)", characters: list };
}

async function fetchFateGrandOrder(
  includeAlts: boolean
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
    if (s.type !== "normal" && s.type !== "heroine") continue;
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
      traits: [cls, `${star}★ Servant`, "FGO"],
      factSheet: `${cleanName} adalah Servant kelas ${cls} bintang ${star} dari Fate/Grand Order.`,
      crestTone: star >= 5 ? "#F0C457" : "#B39DF2",
      previewRating: star >= 5 ? 92 : star === 4 ? 86 : 80,
      imageUrl: `https://static.atlasacademy.io/NA/CharaGraph/${s.id}/${s.id}a@1.png`,
      role: `${star}-STAR`,
    });
  }

  list.sort(
    (a, b) => b.previewRating - a.previewRating || a.name.localeCompare(b.name)
  );
  return { label: "Fate/Grand Order (Atlas Academy)", characters: list };
}

async function fetchArknights(
  includeLowRarity: boolean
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

  list.sort(
    (a, b) => b.previewRating - a.previewRating || a.name.localeCompare(b.name)
  );
  return { label: "Arknights (ArknightsGameData)", characters: list };
}

export async function fetchDedicatedGameCharacters(
  gameId: GameSourceId,
  includeExtraVariants = false
): Promise<{ label: string; characters: GameCandidate[] }> {
  switch (gameId) {
    case "genshin":
      return fetchGenshinImpact();
    case "hsr":
      return fetchHonkaiStarRail();
    case "blue-archive":
      return fetchBlueArchive(includeExtraVariants);
    case "fgo":
      return fetchFateGrandOrder(includeExtraVariants);
    case "arknights":
      return fetchArknights(includeExtraVariants);
  }
}
