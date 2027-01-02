import type { PreviewCharacter } from "../data/preview-data.ts";

/**
 * Strips diacritics (e.g. "Pokémon" -> "pokemon") and normalizes punctuation
 * (":", "/", "-", "'", "!", etc. -> spaces) for reliable search matching.
 */
export function normalizeSearchText(raw: string): string {
  return raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const SERIES_SYNONYM_GROUPS: string[][] = [
  ["attack on titan", "shingeki no kyojin", "aot", "snk"],
  ["demon slayer", "kimetsu no yaiba", "kny"],
  ["frieren", "sousou no frieren", "beyond journeys end"],
  ["my hero academia", "boku no hero academia", "mha", "bnha"],
  ["jujutsu kaisen", "jjk"],
  ["sword art online", "sao"],
  ["konosuba", "kono subarashii sekai", "gods blessing on this wonderful world"],
  ["re zero", "rezero", "starting life in another world", "kara hajimeru isekai"],
  ["mushoku tensei", "jobless reincarnation", "isekai ittara honki dasu"],
  ["that time i got reincarnated as a slime", "tensura", "tensei shitara slime"],
  ["the eminence in shadow", "kage no jitsuryokusha"],
  ["kaguya sama", "love is war", "kokurasetai"],
  ["oshi no ko"],
  ["chainsaw man", "csm"],
  ["bocchi the rock", "btr"],
  ["spy x family", "spy family"],
  ["tokyo ghoul"],
  ["fullmetal alchemist", "fma", "hagane no renkinjutsushi"],
  ["hunter x hunter", "hxh"],
  ["neon genesis evangelion", "evangelion", "nge"],
  ["puella magi madoka magica", "madoka magica"],
  ["steins gate", "steinsgate"],
  ["fate grand order", "fgo", "fate stay night", "typemoon"],
  ["genshin impact", "genshin"],
  ["honkai star rail", "star rail", "hsr"],
  ["zenless zone zero", "zzz"],
  ["honkai impact 3rd", "honkai impact", "houkai 3rd", "hi3"],
  ["blue archive", "ba", "kivotos"],
  ["arknights", "rhodes island"],
  ["arknights endfield", "endfield"],
  ["wuthering waves", "wuwa"],
  ["uma musume", "umamusume", "pretty derby"],
  ["azur lane"],
  ["project sekai", "colorful stage", "pjsk", "proseka"],
  ["pokemon", "pokedex", "pocket monsters"],
  ["hololive", "holo no graffiti", "hologra", "holoid", "hololive indonesia", "holoen"],
  ["nijisanji", "niji", "nijisanji id", "nijisanji en"],
];

const CANONICAL_SERIES_RULES: Array<[RegExp, string]> = [
  [/hololive|holo no graffiti|hologra/i, "Hololive"],
  [/nijisanji/i, "NIJISANJI"],
  [/shingeki no kyojin|attack on titan/i, "Attack on Titan"],
  [/kimetsu no yaiba|demon slayer/i, "Demon Slayer"],
  [/sousou no frieren|frieren/i, "Frieren"],
  [/boku no hero academia|my hero academia/i, "My Hero Academia"],
  [/kono subarashii sekai|konosuba/i, "KonoSuba"],
  [/re:?zero/i, "Re:ZERO"],
  [/tensei shitara slime|reincarnated as a slime|tensura/i, "TenSura"],
  [/mushoku tensei|jobless reincarnation/i, "Mushoku Tensei"],
  [/kage no jitsuryokusha|eminence in shadow/i, "The Eminence in Shadow"],
  [/kaguya-?sama|love is war/i, "Kaguya-sama: Love is War"],
  [/spy\s*[x×]\s*family/i, "Spy x Family"],
  [/jujutsu kaisen/i, "Jujutsu Kaisen"],
  [/sword art online/i, "Sword Art Online"],
  [/uma\s*musume/i, "Uma Musume"],
  [/pok[eé]mon/i, "Pokémon"],
  [/honkai:?\s*star rail/i, "Honkai: Star Rail"],
  [/honkai impact|houkai 3rd/i, "Honkai Impact 3rd"],
  [/fate\/grand order/i, "Fate/Grand Order"],
];

/**
 * Normalizes split anime seasons & English/Romaji titles into a single clean franchise name.
 */
export function canonicalizeSeriesName(origin: string): string {
  const trimmed = origin.trim();
  if (!trimmed) return "Lainnya";
  for (const [rx, label] of CANONICAL_SERIES_RULES) {
    if (rx.test(trimmed)) return label;
  }
  return trimmed
    .replace(/\s*(?:\(TV\)|Season\s*\d+|Part\s*\d+|2nd Season|3rd Season|Final Season|Cour\s*\d+)\s*$/i, "")
    .trim();
}

export function expandSeriesSynonyms(normalizedOrigin: string): string {
  const padded = ` ${normalizedOrigin} `;
  const extras: string[] = [];
  for (const group of SERIES_SYNONYM_GROUPS) {
    if (
      group.some((term) => {
        if (term.length < 3) return false;
        // Require word-boundary matching for short abbreviations so e.g. "nge" never matches "avenger"
        if (term.length <= 4) {
          return padded.includes(` ${term} `);
        }
        return normalizedOrigin.includes(term);
      })
    ) {
      extras.push(...group);
    }
  }
  return extras.join(" ");
}

/**
 * Matches a character against optional `search` and `series` queries with:
 * - Diacritic & punctuation normalization ("pokemon" -> "Pokémon", "re zero" -> "Re:ZERO")
 * - English <-> Romaji & common franchise abbreviation expansion ("aot", "hsr", "fgo", "konosuba")
 * - Multi-word token matching across name, origin, aliases, and traits
 */
export function matchesCharacterSearch(
  item: PreviewCharacter,
  rawSearch: string,
  rawSeries = ""
): boolean {
  const normOrigin = normalizeSearchText(item.origin);
  const canonicalOrigin = normalizeSearchText(canonicalizeSeriesName(item.origin));
  const originSynonyms = expandSeriesSynonyms(`${normOrigin} ${canonicalOrigin}`);
  const fullOriginHaystack = `${normOrigin} ${canonicalOrigin} ${originSynonyms}`;

  if (rawSeries.trim()) {
    const normSeriesQuery = normalizeSearchText(rawSeries);
    if (normSeriesQuery && !fullOriginHaystack.includes(normSeriesQuery)) {
      const seriesTokens = normSeriesQuery.split(" ").filter(Boolean);
      if (!seriesTokens.every((t) => fullOriginHaystack.includes(t))) {
        return false;
      }
    }
  }

  if (!rawSearch.trim()) return true;

  const normQuery = normalizeSearchText(rawSearch);
  if (!normQuery) return true;

  const fullHaystack = [
    normalizeSearchText(item.name),
    fullOriginHaystack,
    normalizeSearchText(item.mediaType),
    ...item.aliases.map(normalizeSearchText),
    ...item.traits.map(normalizeSearchText),
  ].join(" ");

  if (fullHaystack.includes(normQuery)) return true;

  const tokens = normQuery.split(" ").filter(Boolean);
  return tokens.length > 1 && tokens.every((tok) => fullHaystack.includes(tok));
}

/**
 * Ranks search results so exact character/series matches appear before partial matches,
 * then sorts by rating descending.
 */
export function sortMatchedCharacters(
  items: PreviewCharacter[],
  rawSearch: string
): PreviewCharacter[] {
  const normQuery = normalizeSearchText(rawSearch);
  if (!normQuery) return items;

  const scoreItem = (item: PreviewCharacter): number => {
    const normName = normalizeSearchText(item.name);
    const normOrigin = normalizeSearchText(item.origin);
    const normCanonical = normalizeSearchText(canonicalizeSeriesName(item.origin));
    if (normName === normQuery) return 400;
    if (normOrigin === normQuery || normCanonical === normQuery) return 350;
    if (normName.startsWith(normQuery)) return 300;
    if (normOrigin.includes(normQuery) || normCanonical.includes(normQuery)) return 260;
    if (normName.includes(normQuery)) return 220;
    return 100;
  };

  return [...items].sort((a, b) => {
    const diff = scoreItem(b) - scoreItem(a);
    if (diff !== 0) return diff;
    return b.previewRating - a.previewRating || a.name.localeCompare(b.name);
  });
}
