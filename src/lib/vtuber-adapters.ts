import type { PreviewCharacter } from "@/data/preview-data";

export type VtuberSourceId =
  | "hololive-id"
  | "maha5"
  | "aka-virtual"
  | "rememories"
  | "hololive"
  | "nijisanji"
  | "vshojo"
  | "vspo"
  | "phase-connect"
  | "indie-top";

export interface VtuberSourceMeta {
  id: VtuberSourceId;
  group: "VTuber Indonesia" | "VTuber Global";
  label: string;
  org: string;
  suborgRegex?: RegExp;
  minSubs: number;
  maxPages: number;
  description: string;
}

export const VTUBER_SOURCES: VtuberSourceMeta[] = [
  {
    id: "hololive-id",
    group: "VTuber Indonesia",
    label: "Hololive Indonesia",
    org: "Hololive",
    suborgRegex: /indonesia/i,
    minSubs: 0,
    maxPages: 3,
    description: "Seluruh generasi Hololive ID (Gen 1–3) langsung dari Holodex.",
  },
  {
    id: "maha5",
    group: "VTuber Indonesia",
    label: "MAHA5",
    org: "MAHA5",
    minSubs: 0,
    maxPages: 2,
    description: "Agensi VTuber lokal Indonesia (Andi Adinata, Alia Adelia, dll.).",
  },
  {
    id: "aka-virtual",
    group: "VTuber Indonesia",
    label: "AKA Virtual",
    org: "AKA Virtual",
    minSubs: 0,
    maxPages: 2,
    description: "Talent AKA Virtual Indonesia & internasional di Holodex.",
  },
  {
    id: "rememories",
    group: "VTuber Indonesia",
    label: "Re:Memories",
    org: "Re:Memories",
    minSubs: 0,
    maxPages: 2,
    description: "Agensi VTuber lokal Re:Memories (Elaine, Evelyn, Lily, dll.).",
  },
  {
    id: "hololive",
    group: "VTuber Global",
    label: "Hololive All",
    org: "Hololive",
    minSubs: 50_000,
    maxPages: 3,
    description: "Hololive JP, EN, ID, DEV_IS, dan HOLOSTARS terpopuler.",
  },
  {
    id: "nijisanji",
    group: "VTuber Global",
    label: "NIJISANJI",
    org: "Nijisanji",
    minSubs: 50_000,
    maxPages: 4,
    description: "NIJISANJI JP, EN, dan eks-NIJISANJI ID terpopuler.",
  },
  {
    id: "vshojo",
    group: "VTuber Global",
    label: "VShojo",
    org: "VShojo",
    minSubs: 0,
    maxPages: 1,
    description: "Roster VShojo (Ironmouse, Henya, Kson, Kuro, dll.).",
  },
  {
    id: "vspo",
    group: "VTuber Global",
    label: "VSPO!",
    org: "VSPO",
    minSubs: 0,
    maxPages: 1,
    description: "Agensi VTuber esports Jepang VSPO! lengkap.",
  },
  {
    id: "phase-connect",
    group: "VTuber Global",
    label: "Phase Connect",
    org: "Phase Connect",
    minSubs: 0,
    maxPages: 1,
    description: "Roster Phase Connect (Pippa, Tenma, Lia, dll.).",
  },
  {
    id: "indie-top",
    group: "VTuber Global",
    label: "Independents Top",
    org: "Independents",
    minSubs: 150_000,
    maxPages: 3,
    description: "VTuber indie populer di atas 150 ribu subscriber (global & ID).",
  },
];

interface HolodexChannel {
  id: string;
  name?: string;
  english_name?: string | null;
  type?: string;
  org?: string | null;
  suborg?: string | null;
  photo?: string | null;
  subscriber_count?: string | number | null;
  inactive?: boolean;
  group?: string | null;
}

const HOLODEX_ENDPOINT = "https://holodex.net/api/v2/channels";
const TONES = ["#41DFB3", "#F0C457", "#68B5F0", "#F28FB0", "#B39DF2", "#F26D7D"];

const NON_TALENT_CHANNEL_RX =
  /\b(official|vtuber group|hololive production|hololive english|hololive indonesia|hololive dev_is|holostars official|nijisanji en official|nijisanji official|clips?|subber|radio|music channel|staff)\b|公式|グループ/i;

function upgradeYouTubeAvatar(url?: string | null): string | null {
  if (!url || !url.startsWith("https://")) return null;
  // Upgrade low-res =s88 Google/YouTube avatar to crisp 800px square
  if (/googleusercontent\.com|ggpht\.com/i.test(url)) {
    return url.replace(/=s\d+[^/\s]*$/i, "=s800-c-k-c0x00ffffff-no-rj");
  }
  return url;
}

function cleanVtuberName(raw: string): string {
  return raw
    .replace(/【[^】]*】/g, " ")
    .replace(/\[[^\]]*\]/g, " ")
    .replace(/\s*[-/|·]\s*(hololive|nijisanji|maha5|vshojo|vspo|aka virtual|re:memories|phase connect|にじさんじ|ホロライブ).*$/i, "")
    .replace(/\s*\b(ch\.?|channel|official)\b.*$/i, "")
    .replace(/\s+hololive(?:-[a-z]{2})?$/i, "")
    .replace(/\s+/g, " ")
    .trim();
}

function subsToRating(subs: number): number {
  if (subs >= 2_000_000) return 99;
  if (subs >= 1_000_000) return 96;
  if (subs >= 500_000) return 93;
  if (subs >= 250_000) return 89;
  if (subs >= 100_000) return 85;
  if (subs >= 40_000) return 81;
  return 78;
}

function formatSubsShort(subs: number): string {
  if (subs >= 1_000_000) return `${(subs / 1_000_000).toFixed(2)} jt subs`;
  if (subs >= 1_000) return `${Math.round(subs / 1_000)} rb subs`;
  return subs > 0 ? `${subs} subs` : "VTuber";
}

function hashIdToIndex(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) {
    h = (h * 31 + id.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

export async function fetchHolodexVtuberCharacters(
  sourceId: VtuberSourceId,
  options?: { apiKey?: string; includeInactive?: boolean }
): Promise<{
  label: string;
  characters: Array<PreviewCharacter & { externalId: string; role?: string }>;
}> {
  const meta = VTUBER_SOURCES.find((s) => s.id === sourceId);
  if (!meta) {
    throw new Error("Sumber VTuber tidak dikenali.");
  }

  const apiKey =
    options?.apiKey?.trim() || process.env.HOLODEX_API_KEY?.trim() || "";
  const includeInactive = Boolean(options?.includeInactive);

  const headers: Record<string, string> = {
    Accept: "application/json",
    "User-Agent": "IsekaiUniversity/1.0",
  };
  if (apiKey) {
    headers["X-APIKEY"] = apiKey;
  }

  const rawChannels: HolodexChannel[] = [];
  const PAGE_SIZE = 50;
  let useSortParam = true;

  for (let page = 0; page < meta.maxPages; page++) {
    const buildParams = (withSort: boolean) => {
      const p = new URLSearchParams({
        type: "vtuber",
        org: meta.org,
        limit: String(PAGE_SIZE),
        offset: String(page * PAGE_SIZE),
      });
      if (withSort) {
        p.set("sort", "subscriber_count");
        p.set("order", "desc");
      }
      return p;
    };

    let res = await fetch(
      `${HOLODEX_ENDPOINT}?${buildParams(useSortParam).toString()}`,
      { headers, cache: "no-store" }
    );

    // Fallback if sort column is rejected by Holodex API
    if (
      useSortParam &&
      (res.status === 400 || res.status === 500) &&
      page === 0
    ) {
      useSortParam = false;
      res = await fetch(`${HOLODEX_ENDPOINT}?${buildParams(false).toString()}`, {
        headers,
        cache: "no-store",
      });
    }

    if (res.status === 401 || res.status === 403) {
      throw new Error(
        "Holodex API membutuhkan API Key gratis. Buat key di holodex.net (Account Settings) lalu masukkan di kolom API Key atau ENV HOLODEX_API_KEY."
      );
    }
    if (!res.ok) {
      if (page === 0) {
        const detail = await res.text().catch(() => "");
        const snippet = detail.replace(/\s+/g, " ").trim().slice(0, 120);
        throw new Error(
          `Holodex API merespon status ${res.status}${snippet ? `: ${snippet}` : "."}`
        );
      }
      break;
    }

    const batch = (await res.json()) as HolodexChannel[];
    if (!Array.isArray(batch) || batch.length === 0) break;
    rawChannels.push(...batch);
    if (batch.length < PAGE_SIZE) break;
  }

  rawChannels.sort(
    (a, b) =>
      (Number(b.subscriber_count ?? 0) || 0) -
      (Number(a.subscriber_count ?? 0) || 0)
  );

  const mapped: Array<PreviewCharacter & { externalId: string; role?: string }> =
    [];
  const seenIds = new Set<string>();

  for (const ch of rawChannels) {
    if (!ch?.id || seenIds.has(ch.id)) continue;
    seenIds.add(ch.id);

    if (!includeInactive && ch.inactive) continue;

    const suborg = (ch.suborg || ch.group || "").trim();
    if (meta.suborgRegex && !meta.suborgRegex.test(`${suborg} ${ch.name ?? ""} ${ch.english_name ?? ""}`)) {
      continue;
    }

    const subs = Number(ch.subscriber_count ?? 0) || 0;
    if (meta.minSubs > 0 && subs < meta.minSubs) continue;

    const rawEnglish = (ch.english_name || "").trim();
    const rawNative = (ch.name || "").trim();
    if (NON_TALENT_CHANNEL_RX.test(rawEnglish) || NON_TALENT_CHANNEL_RX.test(rawNative)) {
      continue;
    }

    const displayName =
      cleanVtuberName(rawEnglish) || cleanVtuberName(rawNative);
    if (!displayName || displayName.length < 2) continue;

    const imageUrl = upgradeYouTubeAvatar(ch.photo);
    if (!imageUrl) continue;

    const cleanSuborg = suborg
      .replace(/^[a-z]\s+/i, "")
      .replace(/^_+/, "")
      .trim();
    const origin =
      meta.id === "hololive-id"
        ? "Hololive Indonesia"
        : cleanSuborg && cleanSuborg.toLowerCase() !== meta.org.toLowerCase()
          ? `${meta.org} · ${cleanSuborg}`.slice(0, 72)
          : meta.org;

    const aliasSet = new Set<string>();
    if (rawNative && cleanVtuberName(rawNative) !== displayName) {
      aliasSet.add(cleanVtuberName(rawNative));
    }
    if (rawEnglish && rawEnglish !== displayName && rawEnglish.length <= 42) {
      aliasSet.add(rawEnglish);
    }
    for (const token of displayName.split(/\s+/)) {
      const cleanTok = token.replace(/[^a-zA-Z0-9'-]/g, "");
      if (cleanTok.length >= 3) aliasSet.add(cleanTok);
    }
    const aliases = Array.from(aliasSet)
      .filter((a) => a.length >= 2 && a.length <= 42)
      .slice(0, 8);

    const statusText = ch.inactive ? "Graduated / Non-aktif" : "Aktif";
    const factSheet = `${displayName} adalah VTuber dari ${origin} (${formatSubsShort(subs)}, ${statusText}).`.slice(
      0,
      240
    );

    const kanjiMark =
      Array.from(rawNative.replace(/[a-zA-Z0-9\s\-_./【】[\]()]/g, ""))[0] ||
      displayName.charAt(0).toUpperCase();

    mapped.push({
      id: `vt-hd-${ch.id.slice(0, 28)}`,
      name: displayName.slice(0, 80),
      aliases,
      origin,
      mediaType: "Streamer",
      category: "vtuber",
      categoryLabel: "Streamer / VTuber",
      kanjiMark,
      traits: [
        "VTuber",
        meta.org.slice(0, 24),
        ...(cleanSuborg ? [cleanSuborg.slice(0, 24)] : []),
      ].slice(0, 3),
      factSheet,
      crestTone: TONES[hashIdToIndex(ch.id) % TONES.length],
      previewRating: subsToRating(subs),
      imageUrl,
      externalId: ch.id,
      role: ch.inactive ? "GRADUATED" : "ACTIVE",
    });
  }

  return {
    label: `${meta.label} (Holodex)`,
    characters: mapped,
  };
}
