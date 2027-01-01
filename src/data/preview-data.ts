export type CategoryId =
  | "game-anime"
  | "vtuber"
  | "meme-anime"
  | "anime-japan";

export type MediaType = "Game" | "Streamer" | "Meme" | "Anime";

export type CharacterDifficultyTier =
  | "Baru"
  | "Mudah"
  | "Sedang"
  | "Sulit"
  | "Legendaris";

export interface CharacterDifficultyInfo {
  tier: CharacterDifficultyTier;
  attempts: number;
  solves: number;
  solveRate: number;
}

export interface PreviewCharacter {
  id: string;
  name: string;
  aliases: string[];
  origin: string;
  mediaType: MediaType;
  category: CategoryId;
  categoryLabel: string;
  kanjiMark: string;
  traits: string[];
  factSheet: string;
  crestTone: string;
  /** Preview rating score (0-100) for default Top 20 sorting; replaced by AniList/DB rating in backend phase. */
  previewRating: number;
  imageUrl?: string;
  difficulty?: CharacterDifficultyInfo;
}

export interface CategoryMeta {
  id: CategoryId;
  label: string;
  shortDesc: string;
  examples: string;
}

export interface BackgroundTheme {
  id: string;
  name: string;
  canvas: string;
  surface: string;
  card: string;
  felt: string;
  rail: string;
}

export const BACKGROUND_THEMES: BackgroundTheme[] = [
  {
    id: "aizome",
    name: "VCT Carbon HUD",
    canvas: "#0B0C10",
    surface: "#13161F",
    card: "#191E2B",
    felt: "#0F131D",
    rail: "#232A3B",
  },
  {
    id: "charcoal",
    name: "Endfield Gunmetal",
    canvas: "#0E1014",
    surface: "#161920",
    card: "#1E222C",
    felt: "#131720",
    rail: "#2B3140",
  },
  {
    id: "fuji",
    name: "Cobalt Telemetry",
    canvas: "#090D16",
    surface: "#111827",
    card: "#182236",
    felt: "#0E1626",
    rail: "#253552",
  },
  {
    id: "torii",
    name: "Crimson Broadcast",
    canvas: "#110B10",
    surface: "#1A1219",
    card: "#241923",
    felt: "#181018",
    rail: "#3B2434",
  },
  {
    id: "shibuya",
    name: "OWC Mappool Slate",
    canvas: "#0B1017",
    surface: "#131B26",
    card: "#1A2534",
    felt: "#101824",
    rail: "#27384F",
  },
  {
    id: "matcha",
    name: "Emerald Ops",
    canvas: "#0A1010",
    surface: "#111B1B",
    card: "#172526",
    felt: "#0F191A",
    rail: "#233A3B",
  },
  {
    id: "washi",
    name: "Obsidian Stage",
    canvas: "#0D0D12",
    surface: "#15151E",
    card: "#1D1D2A",
    felt: "#12121B",
    rail: "#2D2D40",
  },
  {
    id: "sakura",
    name: "Phantom Violet",
    canvas: "#100D16",
    surface: "#181422",
    card: "#211B2F",
    felt: "#151120",
    rail: "#352B4A",
  },
  {
    id: "kitsune",
    name: "Amber Overload",
    canvas: "#110E0B",
    surface: "#1B1612",
    card: "#241E18",
    felt: "#17130F",
    rail: "#3A3025",
  },
  {
    id: "bamboo",
    name: "Cyber Moss",
    canvas: "#0B100D",
    surface: "#121A16",
    card: "#19241E",
    felt: "#101814",
    rail: "#273930",
  },
];

export const CATEGORIES: CategoryMeta[] = [
  {
    id: "game-anime",
    label: "Game Anime Style",
    shortDesc: "Karakter gacha dan RPG anime populer lintas server.",
    examples: "Genshin Impact, Honkai: Star Rail, HI3, Blue Archive",
  },
  {
    id: "vtuber",
    label: "Streamer / VTuber",
    shortDesc: "Talent VTuber agensi hingga indie yang akrab di tongkrongan.",
    examples: "Hololive ID/JP/EN, Nijisanji, Indie VTuber",
  },
  {
    id: "anime-japan",
    label: "Anime & Kultur Jepang",
    shortDesc: "Karakter anime, meme ikonik, yokai, hingga kultur Jepang.",
    examples: "AniList Search, Jujutsu Kaisen, Frieren, Bocchi, JoJo",
  },
];

export const PREVIEW_CHARACTERS: PreviewCharacter[] = [
  {
    id: "ba-hoshino",
    name: "Takanashi Hoshino",
    aliases: ["Hoshino", "Ojisan", "Takanashi", "Hoshino Blue Archive"],
    origin: "Blue Archive",
    mediaType: "Game",
    category: "game-anime",
    categoryLabel: "Game Anime Style",
    kanjiMark: "星",
    traits: ["Rambut pink", "Suka tidur siang", "Shotgun & shield"],
    factSheet:
      "Siswa kelas 3 sekaligus ketua komite Abydos yang sering menyebut dirinya 'ojisan', tapi sangat kuat saat serius di medan tempur.",
    crestTone: "#D97C9F",
    previewRating: 99,
  },
  {
    id: "gi-furina",
    name: "Furina de Fontaine",
    aliases: ["Furina", "Focalors", "Lady Furina"],
    origin: "Genshin Impact",
    mediaType: "Game",
    category: "game-anime",
    categoryLabel: "Game Anime Style",
    kanjiMark: "水",
    traits: ["Elemen Hydro", "Gaya teatrikal", "Topi kecil"],
    factSheet:
      "Mantan figur Hydro Archon Fontaine yang penuh drama di panggung opera, gemar makan kue, dan punya tiga salon members.",
    crestTone: "#68A4E6",
    previewRating: 98,
  },
  {
    id: "an-frieren",
    name: "Frieren",
    aliases: ["Frieren the Slayer", "Sousou no Frieren"],
    origin: "Sousou no Frieren",
    mediaType: "Anime",
    category: "anime-japan",
    categoryLabel: "Anime & Kultur Jepang",
    kanjiMark: "杖",
    traits: ["Elf penyihir", "Peti mimic", "Umur ribuan tahun"],
    factSheet:
      "Penyihir elf dari party pahlawan yang berkelana memahami manusia, selalu tertipu peti harta karun mimic.",
    crestTone: "#A8C3E6",
    previewRating: 97,
  },
  {
    id: "an-gojo",
    name: "Gojo Satoru",
    aliases: ["Gojo", "Satoru Gojo", "Nah I'd Win"],
    origin: "Jujutsu Kaisen",
    mediaType: "Anime",
    category: "anime-japan",
    categoryLabel: "Anime & Kultur Jepang",
    kanjiMark: "空",
    traits: ["Penutup mata", "Rambut putih", "Limitless & Six Eyes"],
    factSheet:
      "Penyihir jujutsu terkuat guru SMA Jujutsu Tokyo dengan teknik Infinity dan meme ikonik 'Nah, I'd win'.",
    crestTone: "#7AB8F5",
    previewRating: 96,
  },
  {
    id: "vt-kobo",
    name: "Kobo Kanaeru",
    aliases: ["Kobo", "Kobokan", "Bokobokobo", "Rain Shaman"],
    origin: "Hololive ID",
    mediaType: "Streamer",
    category: "vtuber",
    categoryLabel: "Streamer / VTuber",
    kanjiMark: "雨",
    traits: ["Pawang hujan", "Rambut biru", "Mantra Hujan"],
    factSheet:
      "VTuber Hololive ID Gen 3 yang mengaku pawang hujan, terkenal dengan lagu 'Mantra Hujan' dan tingkah ala bocil iseng.",
    crestTone: "#5CC2E8",
    previewRating: 95,
  },
  {
    id: "hsr-kafka",
    name: "Kafka",
    aliases: ["Kafka HSR", "Stellaron Hunter Kafka"],
    origin: "Honkai: Star Rail",
    mediaType: "Game",
    category: "game-anime",
    categoryLabel: "Game Anime Style",
    kanjiMark: "雷",
    traits: ["Rambut magenta", "Kacamata di kepala", "Katana & SMG"],
    factSheet:
      "Anggota Stellaron Hunters yang elegan dan misterius, terkenal dengan kalimat 'Listen' dan serangan petir DoT.",
    crestTone: "#C47AD6",
    previewRating: 94,
  },
  {
    id: "vt-suisei",
    name: "Hoshimachi Suisei",
    aliases: ["Suisei", "Suichan", "Sui-chan"],
    origin: "Hololive JP",
    mediaType: "Streamer",
    category: "vtuber",
    categoryLabel: "Streamer / VTuber",
    kanjiMark: "彗",
    traits: ["Komet biru", "Penyanyi kuat", "Legenda Tetris"],
    factSheet:
      "Idol VTuber bersuara powerful dari Hololive Gen 0 dengan jargon 'Sui-chan wa kyou mo kawaii', terkenal jago Tetris dan lagu Stellar Stellar.",
    crestTone: "#7A9CF5",
    previewRating: 93,
  },
  {
    id: "meme-truck",
    name: "Truck-kun",
    aliases: ["Truck kun", "Truk Isekai", "Isekai Truck", "Truck"],
    origin: "Isekai Universal",
    mediaType: "Anime",
    category: "anime-japan",
    categoryLabel: "Anime & Kultur Jepang",
    kanjiMark: "送",
    traits: ["Kendaraan putih", "Pengirim isekai", "Tidak pernah pensiun"],
    factSheet:
      "Entitas kendaraan paling ditakuti protagonis anime modern karena tugas utamanya mengirim orang biasa langsung ke dunia isekai.",
    crestTone: "#E5B85B",
    previewRating: 92,
  },
  {
    id: "hsr-firefly",
    name: "Firefly",
    aliases: ["SAM", "Hotaru", "Firefly HSR"],
    origin: "Honkai: Star Rail",
    mediaType: "Game",
    category: "game-anime",
    categoryLabel: "Game Anime Style",
    kanjiMark: "蛍",
    traits: ["Pilot armor SAM", "Rambut perak", "Penacony"],
    factSheet:
      "Anggota Stellaron Hunters berhati hangat di balik baju zirah mekanis SAM, penggemar oak cake roll di Penacony.",
    crestTone: "#7AD9B5",
    previewRating: 91,
  },
  {
    id: "meme-bocchi",
    name: "Hitori Gotoh",
    aliases: ["Bocchi", "Bocchi the Rock", "Gotoh Hitori", "Bocchi Glitch"],
    origin: "Bocchi the Rock!",
    mediaType: "Anime",
    category: "anime-japan",
    categoryLabel: "Anime & Kultur Jepang",
    kanjiMark: "音",
    traits: ["Tracksuit pink", "Social anxiety", "Gitaris Kessoku"],
    factSheet:
      "Gitaris jenius yang langsung meleleh jadi kotak kardus atau glitch 3D setiap kali diajak bicara orang baru.",
    crestTone: "#E68BB5",
    previewRating: 90,
  },
  {
    id: "gi-raiden",
    name: "Raiden Shogun",
    aliases: ["Ei", "Raiden Ei", "Beelzebul", "Baal"],
    origin: "Genshin Impact",
    mediaType: "Game",
    category: "game-anime",
    categoryLabel: "Game Anime Style",
    kanjiMark: "電",
    traits: ["Electro Archon", "Penguasa Inazuma", "Tidak bisa masak"],
    factSheet:
      "Electro Archon penguasa Inazuma yang mengejar keabadian, gemar dango milk dan terkenal tidak bisa memasak.",
    crestTone: "#B088E8",
    previewRating: 89,
  },
  {
    id: "vt-gura",
    name: "Gawr Gura",
    aliases: ["Gura", "Shark", "Same", "Gooba"],
    origin: "Hololive EN",
    mediaType: "Streamer",
    category: "vtuber",
    categoryLabel: "Streamer / VTuber",
    kanjiMark: "鮫",
    traits: ["Hiu Atlantis", "Hoodie hiu", "Debut huruf 'a'"],
    factSheet:
      "VTuber bertema hiu Atlantis yang ikonik sejak tweet pertama huruf 'a' dan lagu original Reflect.",
    crestTone: "#6CAEE8",
    previewRating: 88,
  },
  {
    id: "meme-dio",
    name: "Dio Brando",
    aliases: ["Dio", "Kono Dio Da", "Za Warudo", "DIO"],
    origin: "JoJo's Bizarre Adventure",
    mediaType: "Anime",
    category: "anime-japan",
    categoryLabel: "Anime & Kultur Jepang",
    kanjiMark: "時",
    traits: ["Vampir pirang", "Stop waktu", "Road Roller"],
    factSheet:
      "Antagonis legendaris JoJo sumber meme 'Kono Dio Da', 'Za Warudo', dan pose berjalan ikonik melawan Jotaro.",
    crestTone: "#E5B85B",
    previewRating: 87,
  },
  {
    id: "hi3-kiana",
    name: "Kiana Kaslana",
    aliases: ["Kiana", "Tuna", "Herrscher of Finality", "Kiana HI3"],
    origin: "Honkai Impact 3rd",
    mediaType: "Game",
    category: "game-anime",
    categoryLabel: "Game Anime Style",
    kanjiMark: "月",
    traits: ["Rambut putih", "Protagonis utama", "Dual pistol"],
    factSheet:
      "Protagonis Honkai Impact 3rd yang dijuluki 'Tuna' oleh komunitas, berevolusi dari murid St. Freya hingga Herrscher of Finality.",
    crestTone: "#91A9E8",
    previewRating: 86,
  },
  {
    id: "an-luffy",
    name: "Monkey D. Luffy",
    aliases: ["Luffy", "Mugiwara", "Straw Hat", "Joyboy"],
    origin: "One Piece",
    mediaType: "Anime",
    category: "anime-japan",
    categoryLabel: "Anime & Kultur Jepang",
    kanjiMark: "海",
    traits: ["Topi jerami", "Manusia karet", "Kapten bajak laut"],
    factSheet:
      "Kapten Bajak Laut Topi Jerami yang bercita-cita menjadi Raja Bajak Laut dan sangat menyukai daging.",
    crestTone: "#E87066",
    previewRating: 85,
  },
  {
    id: "meme-anya",
    name: "Anya Forger",
    aliases: ["Anya", "Anya Smug", "Anya Heh", "Waku Waku"],
    origin: "Spy x Family",
    mediaType: "Anime",
    category: "anime-japan",
    categoryLabel: "Anime & Kultur Jepang",
    kanjiMark: "心",
    traits: ["Telepati", "Suka kacang", "Ekspresi 'Heh'"],
    factSheet:
      "Bocah pembaca pikiran yang terkenal dengan kalimat 'Waku Waku' dan senyum smug 'Heh' di Eden Academy.",
    crestTone: "#E893A8",
    previewRating: 84,
  },
  {
    id: "ba-shiroko",
    name: "Shiroko Sunaookami",
    aliases: ["Shiroko", "Sunaookami", "Bank Robber"],
    origin: "Blue Archive",
    mediaType: "Game",
    category: "game-anime",
    categoryLabel: "Game Anime Style",
    kanjiMark: "狼",
    traits: ["Telinga serigala", "Topeng ski", "Suka bersepeda"],
    factSheet:
      "Siswi Abydos bertelinga serigala yang hobi bersepeda jauh dan selalu siap dengan ide merampok bank memakai topeng ski.",
    crestTone: "#6EC8E8",
    previewRating: 83,
  },
  {
    id: "hsr-acheron",
    name: "Acheron",
    aliases: ["Raiden Bosenmori Mei", "Acheron HSR"],
    origin: "Honkai: Star Rail",
    mediaType: "Game",
    category: "game-anime",
    categoryLabel: "Game Anime Style",
    kanjiMark: "虚",
    traits: ["Emanator Nihility", "Katana panjang", "Sering tersesat"],
    factSheet:
      "Galaxy Ranger misterius dengan pedang panjang yang super kuat saat mencabut bilahnya, tapi sangat mudah lupa arah jalan.",
    crestTone: "#A88CE8",
    previewRating: 82,
  },
  {
    id: "vt-moona",
    name: "Moona Hoshinova",
    aliases: ["Moona", "Hoshinova", "NPC Moona"],
    origin: "Hololive ID",
    mediaType: "Streamer",
    category: "vtuber",
    categoryLabel: "Streamer / VTuber",
    kanjiMark: "月",
    traits: ["Tema bulan", "Vokal kuat", "Arsitek Minecraft"],
    factSheet:
      "VTuber Hololive ID Gen 1 yang terkenal dengan vokal lagu High Tide dan persahabatan legendarisnya di server Minecraft.",
    crestTone: "#9F8CE8",
    previewRating: 81,
  },
  {
    id: "gi-hutao",
    name: "Hu Tao",
    aliases: ["Hutao", "Director Hu", "Wangsheng"],
    origin: "Genshin Impact",
    mediaType: "Game",
    category: "game-anime",
    categoryLabel: "Game Anime Style",
    kanjiMark: "火",
    traits: ["Elemen Pyro", "Direktur Wangsheng", "Hantu kecil Boo Tao"],
    factSheet:
      "Direktur ke-77 Wangsheng Funeral Parlor di Liyue yang ceria, suka puisi nyeleneh, dan bertarung dengan tombak api.",
    crestTone: "#E87A68",
    previewRating: 80,
  },
  // Ranked #21-#24 (surface immediately when filtering by series or searching!)
  {
    id: "ba-mika",
    name: "Misono Mika",
    aliases: ["Mika", "Mika Blue Archive", "Princess Trinity"],
    origin: "Blue Archive",
    mediaType: "Game",
    category: "game-anime",
    categoryLabel: "Game Anime Style",
    kanjiMark: "羽",
    traits: ["Sayap malaikat", "Trinity Tea Party", "Kekuatan fisik besar"],
    factSheet:
      "Anggota Tea Party dari Trinity General School dengan aura putri elegan, suka roll cake, dan punya kekuatan fisik luar biasa.",
    crestTone: "#E6A0C4",
    previewRating: 79,
  },
  {
    id: "hi3-mei",
    name: "Raiden Mei",
    aliases: ["Mei", "Herrscher of Thunder", "Mei HI3"],
    origin: "Honkai Impact 3rd",
    mediaType: "Game",
    category: "game-anime",
    categoryLabel: "Game Anime Style",
    kanjiMark: "剣",
    traits: ["Katana petir", "Jago memasak", "Herrscher of Thunder"],
    factSheet:
      "Pendekar katana dari St. Freya yang menjadi Herrscher of Thunder dan terkenal sebagai juru masak terbaik bagi Kiana.",
    crestTone: "#9C7EE8",
    previewRating: 78,
  },
  {
    id: "jp-kitsune",
    name: "Kitsune",
    aliases: ["Rubah Ekor Sembilan", "Kyuubi", "Inari Fox"],
    origin: "Mitologi Jepang",
    mediaType: "Anime",
    category: "anime-japan",
    categoryLabel: "Anime & Kultur Jepang",
    kanjiMark: "狐",
    traits: ["Roh rubah", "Berubah wujud", "Kuil Inari"],
    factSheet:
      "Makhluk folklor Jepang berwujud rubah cerdas yang jumlah ekornya bertambah seiring usia dan kekuatan spiritual.",
    crestTone: "#E88B63",
    previewRating: 77,
  },
  {
    id: "jp-takoyaki",
    name: "Takoyaki",
    aliases: ["Bola Gurita", "Osaka Takoyaki"],
    origin: "Kuliner Osaka",
    mediaType: "Anime",
    category: "anime-japan",
    categoryLabel: "Anime & Kultur Jepang",
    kanjiMark: "蛸",
    traits: ["Bentuk bulat", "Isi gurita", "Katsuobushi"],
    factSheet:
      "Jajanan khas Osaka berbentuk bola adonan panggang berisi gurita dengan saus manis, mayones, dan serpihan ikan cakalang.",
    crestTone: "#D9935B",
    previewRating: 76,
  },
];

export const TOP_DEFAULT_LIMIT = 20;

export const UNIQUE_SERIES: string[] = Array.from(
  new Set(PREVIEW_CHARACTERS.map((c) => c.origin))
);

export interface HouseSigil {
  id: string;
  shortLabel: string;
  kanji: string;
  faculty: string;
}

export const HOUSE_SIGILS: HouseSigil[] = [
  { id: "torii", shortLabel: "Lore", kanji: "門", faculty: "Fakultas Lore" },
  { id: "tsuki", shortLabel: "Gacha", kanji: "月", faculty: "Fakultas Gacha" },
  { id: "koe", shortLabel: "VTuber", kanji: "声", faculty: "Fakultas VTuber" },
  { id: "wara", shortLabel: "Chaos", kanji: "笑", faculty: "Fakultas Chaos" },
];

export interface LeaderboardEntry {
  rank: number;
  name: string;
  faculty: string;
  kanji: string;
  wins: number;
  points: number;
  isSample: boolean;
}

/** Sample preview leaderboard rows; replaced by Neon.tech queries in backend phase. */
export const PREVIEW_LEADERBOARD: LeaderboardEntry[] = [
  {
    rank: 1,
    name: "Raka_ID (Contoh)",
    faculty: "Gacha",
    kanji: "月",
    wins: 14,
    points: 1420,
    isSample: true,
  },
  {
    rank: 2,
    name: "MinaKobo (Contoh)",
    faculty: "VTuber",
    kanji: "声",
    wins: 11,
    points: 1180,
    isSample: true,
  },
  {
    rank: 3,
    name: "SoraMeme (Contoh)",
    faculty: "Chaos",
    kanji: "笑",
    wins: 9,
    points: 960,
    isSample: true,
  },
  {
    rank: 4,
    name: "Renji_JP (Contoh)",
    faculty: "Lore",
    kanji: "門",
    wins: 7,
    points: 790,
    isSample: true,
  },
];

/**
 * Preview fuzzy matcher: normalizes spacing/punctuation, supports word-order swap,
 * and allows small typo distance based on name length.
 * shortcut: runs client-side only for UI preview; final game moves this to Vercel API routes.
 */
export function normalizeGuessText(raw: string): string {
  return raw
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function editDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () =>
    Array<number>(n + 1).fill(0)
  );
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        dp[i][j] = Math.min(dp[i][j], dp[i - 2][j - 2] + 1);
      }
    }
  }
  return dp[m][n];
}

export function checkPreviewFuzzyGuess(
  guessInput: string,
  target: PreviewCharacter
): { matched: boolean; matchedVia?: string } {
  const guess = normalizeGuessText(guessInput);
  if (!guess) return { matched: false };

  const candidates = new Set<string>();
  const rawNames = [target.name, ...target.aliases];
  for (const name of rawNames) {
    const cleanFull = normalizeGuessText(name);
    if (cleanFull) candidates.add(cleanFull);

    // Strip disambiguation series suffix like "Rem (Re:ZERO)" or "Sakura (Naruto)"
    // so the bare name is accepted while the series name isn't matched as a character word.
    const bare = normalizeGuessText(name.replace(/\s*\([^)]+\)\s*$/, ""));
    if (!bare) continue;
    candidates.add(bare);
    const words = bare.split(" ");
    if (words.length === 2) {
      candidates.add(`${words[1]} ${words[0]}`);
    }
    for (const word of words) {
      if (word.length >= 5) candidates.add(word);
    }
  }

  for (const candidate of candidates) {
    if (guess === candidate) {
      return { matched: true, matchedVia: candidate };
    }
    const maxDist = candidate.length >= 8 ? 2 : candidate.length >= 5 ? 1 : 0;
    if (maxDist > 0 && editDistance(guess, candidate) <= maxDist) {
      return { matched: true, matchedVia: candidate };
    }
  }

  return { matched: false };
}
