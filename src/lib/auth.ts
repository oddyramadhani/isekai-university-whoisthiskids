import crypto from "node:crypto";
import { cookies } from "next/headers";
import { getSql, isSuperAdminDiscordId } from "./db";
import {
  extractGrantedTitleColor,
  extractUserProfileBadges,
  sanitizeGrantedTitleColor,
  type ProfileImageBadge,
} from "./profile-badges";
import type { UserProfileConfig } from "@/components/ProfileStudio";

const SESSION_COOKIE = "isu_session";
const OAUTH_STATE_COOKIE = "isu_oauth_state";
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30; // 30 days

export interface SessionUserLight {
  id: string;
  discordId: string | null;
  usernameSlug: string;
  nickname: string;
  sigilId: string;
  role: "USER" | "SUPER_ADMIN";
  grantedTitle: string;
  grantedTitleColor: string;
  profileBadges: ProfileImageBadge[];
  wins: number;
  points: number;
}

export interface SessionUser extends SessionUserLight {
  profileConfig: Partial<UserProfileConfig>;
}

function getAuthSecret(): string {
  const secret = process.env.AUTH_SECRET?.trim();
  if (!secret) {
    throw new Error("AUTH_SECRET is not configured.");
  }
  return secret;
}

function signPayload(payloadB64: string): string {
  return crypto
    .createHmac("sha256", getAuthSecret())
    .update(payloadB64)
    .digest("base64url");
}

export function createSessionToken(userId: string): string {
  const exp = Math.floor(Date.now() / 1000) + SESSION_MAX_AGE_SECONDS;
  const payloadB64 = Buffer.from(JSON.stringify({ uid: userId, exp })).toString(
    "base64url"
  );
  const sig = signPayload(payloadB64);
  return `${payloadB64}.${sig}`;
}

export function verifySessionToken(token: string): { uid: string } | null {
  try {
    const [payloadB64, sig] = token.split(".");
    if (!payloadB64 || !sig) return null;
    const expected = signPayload(payloadB64);
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return null;
    }
    const parsed = JSON.parse(
      Buffer.from(payloadB64, "base64url").toString("utf8")
    ) as { uid?: string; exp?: number };
    if (!parsed.uid || !parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return { uid: parsed.uid };
  } catch {
    return null;
  }
}

export async function setSessionCookie(userId: string) {
  const token = createSessionToken(userId);
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
}

export async function clearSessionCookie() {
  const jar = await cookies();
  jar.set(SESSION_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}

export async function setOAuthStateCookie(state: string) {
  const jar = await cookies();
  jar.set(OAUTH_STATE_COOKIE, state, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 600,
  });
}

export async function readAndClearOAuthStateCookie(): Promise<string | null> {
  const jar = await cookies();
  const state = jar.get(OAUTH_STATE_COOKIE)?.value ?? null;
  jar.set(OAUTH_STATE_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
  return state;
}

interface DbUserLightRow {
  id: string;
  discord_id: string | null;
  username_slug: string;
  nickname: string;
  sigil_id: string;
  role: "USER" | "SUPER_ADMIN";
  granted_title: string | null;
  granted_title_color?: string | null;
  profile_badges?: unknown;
  wins: number;
  points: number;
}

interface DbUserRow extends DbUserLightRow {
  profile_config: Partial<UserProfileConfig> | null;
}

export async function getCurrentUserLight(): Promise<SessionUserLight | null> {
  const sql = getSql();
  if (!sql || !process.env.AUTH_SECRET?.trim()) return null;

  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const verified = verifySessionToken(token);
  if (!verified) return null;

  const rows = (await sql`
    SELECT id, discord_id, username_slug, nickname, sigil_id, role, granted_title,
           profile_config->>'_grantedTitleColor' AS granted_title_color,
           profile_config->'_profileBadges' AS profile_badges,
           wins, points
    FROM users
    WHERE id = ${verified.uid}
    LIMIT 1
  `) as DbUserLightRow[];

  const row = rows[0];
  if (!row) return null;

  const computedRole: "USER" | "SUPER_ADMIN" =
    row.role === "SUPER_ADMIN" || isSuperAdminDiscordId(row.discord_id)
      ? "SUPER_ADMIN"
      : "USER";

  return {
    id: row.id,
    discordId: row.discord_id,
    usernameSlug: row.username_slug,
    nickname: row.nickname,
    sigilId: row.sigil_id,
    role: computedRole,
    grantedTitle: row.granted_title ?? "",
    grantedTitleColor:
      sanitizeGrantedTitleColor(row.granted_title_color) ?? "",
    profileBadges: extractUserProfileBadges({
      _profileBadges: row.profile_badges,
    }),
    wins: Number(row.wins) || 0,
    points: Number(row.points) || 0,
  };
}

export async function getCurrentUser(): Promise<SessionUser | null> {
  const sql = getSql();
  if (!sql || !process.env.AUTH_SECRET?.trim()) return null;

  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const verified = verifySessionToken(token);
  if (!verified) return null;

  const rows = (await sql`
    SELECT id, discord_id, username_slug, nickname, sigil_id, role, granted_title, profile_config, wins, points
    FROM users
    WHERE id = ${verified.uid}
    LIMIT 1
  `) as DbUserRow[];

  const row = rows[0];
  if (!row) return null;

  const computedRole: "USER" | "SUPER_ADMIN" =
    row.role === "SUPER_ADMIN" || isSuperAdminDiscordId(row.discord_id)
      ? "SUPER_ADMIN"
      : "USER";

  const rawCfg = (row.profile_config ?? {}) as Record<string, unknown>;
  return {
    id: row.id,
    discordId: row.discord_id,
    usernameSlug: row.username_slug,
    nickname: row.nickname,
    sigilId: row.sigil_id,
    role: computedRole,
    grantedTitle: row.granted_title ?? "",
    grantedTitleColor: extractGrantedTitleColor(rawCfg),
    profileBadges: extractUserProfileBadges(rawCfg),
    profileConfig: row.profile_config ?? {},
    wins: Number(row.wins) || 0,
    points: Number(row.points) || 0,
  };
}
