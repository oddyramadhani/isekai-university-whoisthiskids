export interface ProfileImageBadge {
  id: string;
  imageUrl: string;
  description: string;
  awardedAt: string;
  url?: string;
  tournamentId?: string;
}

export interface TournamentChampionBadgeConfig {
  imageUrl: string;
  description: string;
  url?: string;
}

export const MAX_PROFILE_IMAGE_BADGES = 24;

export const TITLE_COLOR_PRESETS: { label: string; hex: string }[] = [
  { label: "Champagne", hex: "#CFA861" },
  { label: "Sky", hex: "#8EB0EC" },
  { label: "Cobalt", hex: "#5682D4" },
  { label: "Rose", hex: "#E68A95" },
  { label: "Emerald", hex: "#41DFB3" },
  { label: "Violet", hex: "#B388FF" },
  { label: "Coral", hex: "#FF8A65" },
  { label: "Crimson", hex: "#F43F5E" },
  { label: "Pearl", hex: "#ECEAE4" },
];

export const TOURNAMENT_BADGE_PRESETS: {
  id: string;
  label: string;
  imageUrl: string;
  defaultDescription: string;
}[] = [
  {
    id: "grand-champion",
    label: "Grand Champion",
    imageUrl: "/badges/grand-champion.svg",
    defaultDescription: "Juara 1 Turnamen Resmi",
  },
  {
    id: "isekai-masters",
    label: "Isekai Masters",
    imageUrl: "/badges/isekai-masters.svg",
    defaultDescription: "Juara Isekai Open Masters",
  },
  {
    id: "winter-crown",
    label: "Seasonal Winner",
    imageUrl: "/badges/winter-crown.svg",
    defaultDescription: "Pemenang Turnamen Musiman",
  },
  {
    id: "oracle-crest",
    label: "Academy Oracle",
    imageUrl: "/badges/oracle-crest.svg",
    defaultDescription: "Penghargaan Khusus Akademi",
  },
];

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const LOCAL_BADGE_PATH_RE =
  /^\/badges\/[a-z0-9][a-z0-9_-]*\.(?:svg|png|webp|jpg|jpeg)$/i;
const SAFE_INTERNAL_LINK_RE =
  /^\/(?:tournaments|characters|daily|u\/[a-z0-9][a-z0-9_-]{0,39})(?:[?#][^\s]*)?$/i;

export function sanitizeGrantedTitleColor(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!HEX_COLOR_RE.test(trimmed)) return null;
  return trimmed.toUpperCase();
}

export function sanitizeProfileBadgeImageUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 500) return null;
  if (LOCAL_BADGE_PATH_RE.test(trimmed)) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function sanitizeProfileBadgeLinkUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 500) return null;
  if (SAFE_INTERNAL_LINK_RE.test(trimmed)) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export function sanitizeTournamentChampionBadge(
  raw: unknown,
  fallbackDescription?: string
): TournamentChampionBadgeConfig | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const imageUrl = sanitizeProfileBadgeImageUrl(obj.imageUrl);
  if (!imageUrl) return null;

  const rawDesc =
    typeof obj.description === "string" ? obj.description.trim() : "";
  const description = (rawDesc || fallbackDescription || "Juara Turnamen")
    .trim()
    .slice(0, 140);
  const url = sanitizeProfileBadgeLinkUrl(obj.url) ?? undefined;

  return {
    imageUrl,
    description,
    ...(url ? { url } : {}),
  };
}

export function sanitizeProfileBadge(raw: unknown): ProfileImageBadge | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const imageUrl = sanitizeProfileBadgeImageUrl(obj.imageUrl);
  if (!imageUrl) return null;

  const description =
    typeof obj.description === "string"
      ? obj.description.trim().slice(0, 140)
      : "";
  if (!description) return null;

  const rawId = typeof obj.id === "string" ? obj.id.trim().slice(0, 64) : "";
  const id =
    rawId ||
    `bdg_${
      typeof globalThis.crypto?.randomUUID === "function"
        ? globalThis.crypto.randomUUID().slice(0, 10)
        : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
    }`;

  const rawAwardedAt =
    typeof obj.awardedAt === "string" ? obj.awardedAt.trim() : "";
  const parsedDate = rawAwardedAt ? Date.parse(rawAwardedAt) : Number.NaN;
  const awardedAt = Number.isNaN(parsedDate)
    ? new Date().toISOString()
    : new Date(parsedDate).toISOString();

  const url = sanitizeProfileBadgeLinkUrl(obj.url) ?? undefined;
  const tournamentId =
    typeof obj.tournamentId === "string" && obj.tournamentId.trim()
      ? obj.tournamentId.trim().slice(0, 64)
      : undefined;

  return {
    id,
    imageUrl,
    description,
    awardedAt,
    ...(url ? { url } : {}),
    ...(tournamentId ? { tournamentId } : {}),
  };
}

export function extractGrantedTitleColor(
  profileConfig: Record<string, unknown> | null | undefined
): string {
  return sanitizeGrantedTitleColor(profileConfig?._grantedTitleColor) ?? "";
}

export function extractUserProfileBadges(
  profileConfig: Record<string, unknown> | null | undefined
): ProfileImageBadge[] {
  const raw = profileConfig?._profileBadges;
  if (!Array.isArray(raw)) return [];
  const out: ProfileImageBadge[] = [];
  const seenIds = new Set<string>();
  for (const item of raw) {
    const clean = sanitizeProfileBadge(item);
    if (!clean || seenIds.has(clean.id)) continue;
    seenIds.add(clean.id);
    out.push(clean);
    if (out.length >= MAX_PROFILE_IMAGE_BADGES) break;
  }
  return out;
}

export function grantProfileBadgeToConfig(
  existingConfig: Record<string, unknown> | null | undefined,
  badgeInput: {
    id?: string;
    imageUrl: string;
    description: string;
    awardedAt?: string;
    url?: string;
    tournamentId?: string;
  }
): Record<string, unknown> | null {
  const badge = sanitizeProfileBadge(badgeInput);
  if (!badge) return null;

  const base = existingConfig ? { ...existingConfig } : {};
  const existing = extractUserProfileBadges(base);

  const next = badge.tournamentId
    ? [
        badge,
        ...existing.filter(
          (b) => b.tournamentId !== badge.tournamentId && b.id !== badge.id
        ),
      ]
    : [badge, ...existing.filter((b) => b.id !== badge.id)];

  return {
    ...base,
    _profileBadges: next.slice(0, MAX_PROFILE_IMAGE_BADGES),
  };
}

export function revokeProfileBadgeFromConfig(
  existingConfig: Record<string, unknown> | null | undefined,
  badgeId: string
): Record<string, unknown> {
  const base = existingConfig ? { ...existingConfig } : {};
  const existing = extractUserProfileBadges(base);
  const next = existing.filter((b) => b.id !== badgeId);
  return {
    ...base,
    _profileBadges: next,
  };
}

/**
 * Returns inline color/border/background styles for a SUPER_ADMIN-configured title color,
 * or undefined when using the default Champagne theme classes.
 */
export function getGrantedTitleStyle(
  color?: string | null,
  solid = false
): { color: string; borderColor: string; backgroundColor: string } | undefined {
  const hex = sanitizeGrantedTitleColor(color);
  if (!hex) return undefined;
  if (solid) {
    return {
      color: "#0D1019",
      borderColor: hex,
      backgroundColor: hex,
    };
  }
  return {
    color: hex,
    borderColor: `${hex}80`,
    backgroundColor: `${hex}1F`,
  };
}

export function formatBadgeAwardedDate(isoOrDate: string): string {
  const ms = Date.parse(isoOrDate);
  if (Number.isNaN(ms)) return "";
  try {
    return new Intl.DateTimeFormat("id-ID", {
      day: "numeric",
      month: "short",
      year: "numeric",
    }).format(new Date(ms));
  } catch {
    return isoOrDate.slice(0, 10);
  }
}
