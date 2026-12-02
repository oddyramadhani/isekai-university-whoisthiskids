import crypto from "node:crypto";

function sanitizeHttpsUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 500) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function generateRoomCode(): string {
  let suffix = "";
  for (let i = 0; i < 4; i++) {
    suffix += CODE_ALPHABET[crypto.randomInt(0, CODE_ALPHABET.length)];
  }
  return `ISU-${suffix}`;
}

export function generateOpaqueToken(): string {
  return crypto.randomBytes(24).toString("base64url");
}

export function hashSessionToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export function slugifyUsername(name: string): string {
  return (
    name
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 28) || "sensei"
  );
}

/**
 * Generates a random circular derangement mapping each playerId -> targetPlayerId
 * so nobody ever assigns a character to themselves.
 */
export function buildCircularAssignments(
  playerIds: string[]
): Record<string, string> {
  if (playerIds.length < 2) return {};
  const shuffled = [...playerIds];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  const mapping: Record<string, string> = {};
  for (let i = 0; i < shuffled.length; i++) {
    mapping[shuffled[i]] = shuffled[(i + 1) % shuffled.length];
  }
  return mapping;
}

const ALLOWED_LAYOUTS = new Set([
  "banner-hero",
  "oshi-spotlight",
  "compact-card",
]);
const ALLOWED_BANNERS = new Set([
  "midnight-torii",
  "sakura-night",
  "mint-shibuya",
  "crimson-duel",
  "amber-archive",
]);
const SAFE_HEX = /^#[0-9a-fA-F]{6}$/;

/**
 * Sanitizes user-submitted profile_config before persisting to Neon.tech.
 * Strips customTitle/grantedTitle completely (only SUPER_ADMIN may set granted_title).
 */
export function sanitizeProfileConfigPayload(
  raw: Record<string, unknown>
): Record<string, unknown> {
  const layout =
    typeof raw.layout === "string" && ALLOWED_LAYOUTS.has(raw.layout)
      ? raw.layout
      : "banner-hero";
  const bannerId =
    typeof raw.bannerId === "string" && ALLOWED_BANNERS.has(raw.bannerId)
      ? raw.bannerId
      : "midnight-torii";
  const accentColor =
    typeof raw.accentColor === "string" && SAFE_HEX.test(raw.accentColor)
      ? raw.accentColor
      : "#F0C457";

  const bannerImageUrl =
    typeof raw.bannerImageUrl === "string"
      ? (sanitizeHttpsUrl(raw.bannerImageUrl) ?? "")
      : "";
  const avatarImageUrl =
    typeof raw.avatarImageUrl === "string"
      ? (sanitizeHttpsUrl(raw.avatarImageUrl) ?? "")
      : "";

  const bioBBCode =
    typeof raw.bioBBCode === "string" ? raw.bioBBCode.slice(0, 400) : "";

  const oshiIds = Array.isArray(raw.oshiIds)
    ? raw.oshiIds
        .filter((v): v is string => typeof v === "string" && v.length <= 64)
        .slice(0, 3)
    : [];

  const tags = Array.isArray(raw.tags)
    ? raw.tags
        .filter((v): v is string => typeof v === "string")
        .map((s) => s.trim().slice(0, 24))
        .filter(Boolean)
        .slice(0, 5)
    : [];

  const validBlockIds = new Set(["bio", "oshi", "tags", "stats"]);
  const blocks = Array.isArray(raw.blocks)
    ? raw.blocks
        .filter(
          (b): b is { id: string; label: string; enabled: boolean } =>
            Boolean(b) &&
            typeof b === "object" &&
            validBlockIds.has(String((b as { id?: unknown }).id))
        )
        .map((b) => ({
          id: b.id,
          label: String(b.label).slice(0, 32),
          enabled: Boolean(b.enabled),
        }))
        .slice(0, 4)
    : undefined;

  return {
    layout,
    bannerId,
    bannerImageUrl,
    avatarImageUrl,
    accentColor,
    bioBBCode,
    oshiIds,
    tags,
    ...(blocks && blocks.length > 0 ? { blocks } : {}),
  };
}
