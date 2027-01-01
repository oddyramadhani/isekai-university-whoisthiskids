import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  readAndClearOAuthStateCookie,
  setSessionCookie,
} from "@/lib/auth";
import { getSql, isSuperAdminDiscordId } from "@/lib/db";
import { slugifyUsername } from "@/lib/room-helpers";

interface DiscordUserPayload {
  id: string;
  username: string;
  global_name?: string | null;
  avatar?: string | null;
}

export async function GET(request: NextRequest) {
  const origin = request.nextUrl.origin;
  const code = request.nextUrl.searchParams.get("code");
  const returnedState = request.nextUrl.searchParams.get("state");
  const expectedState = await readAndClearOAuthStateCookie();

  if (!code || !returnedState || !expectedState || returnedState !== expectedState) {
    return NextResponse.redirect(`${origin}/?authError=invalid_state`);
  }

  const clientId = process.env.DISCORD_CLIENT_ID?.trim();
  const clientSecret = process.env.DISCORD_CLIENT_SECRET?.trim();
  const sql = getSql();

  if (!clientId || !clientSecret || !sql) {
    return NextResponse.redirect(`${origin}/?authError=server_not_configured`);
  }

  try {
    const redirectUri = `${origin}/api/auth/callback/discord`;
    const tokenRes = await fetch("https://discord.com/api/oauth2/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        grant_type: "authorization_code",
        code,
        redirect_uri: redirectUri,
      }),
    });

    if (!tokenRes.ok) {
      return NextResponse.redirect(`${origin}/?authError=token_exchange_failed`);
    }

    const tokenData = (await tokenRes.json()) as { access_token?: string };
    if (!tokenData.access_token) {
      return NextResponse.redirect(`${origin}/?authError=missing_access_token`);
    }

    const userRes = await fetch("https://discord.com/api/users/@me", {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });

    if (!userRes.ok) {
      return NextResponse.redirect(`${origin}/?authError=discord_profile_failed`);
    }

    const discordUser = (await userRes.json()) as DiscordUserPayload;
    const displayName = (
      discordUser.global_name ||
      discordUser.username ||
      "Sensei"
    ).slice(0, 20);
    const discordAvatarUrl = discordUser.avatar
      ? `https://cdn.discordapp.com/avatars/${discordUser.id}/${discordUser.avatar}.png?size=256`
      : "";
    const role = isSuperAdminDiscordId(discordUser.id) ? "SUPER_ADMIN" : "USER";

    const existing = (await sql`
      SELECT id, role, profile_config
      FROM users
      WHERE discord_id = ${discordUser.id}
      LIMIT 1
    `) as Array<{
      id: string;
      role: "USER" | "SUPER_ADMIN";
      profile_config: Record<string, unknown> | null;
    }>;

    let userId: string;

    if (existing[0]) {
      userId = existing[0].id;
      const effectiveRole =
        existing[0].role === "SUPER_ADMIN" || role === "SUPER_ADMIN"
          ? "SUPER_ADMIN"
          : "USER";
      const prevConfig = existing[0].profile_config ?? {};
      const nextConfig =
        !prevConfig.avatarImageUrl && discordAvatarUrl
          ? { ...prevConfig, avatarImageUrl: discordAvatarUrl }
          : prevConfig;

      await sql`
        UPDATE users
        SET role = ${effectiveRole},
            profile_config = ${JSON.stringify(nextConfig)}::jsonb,
            updated_at = NOW()
        WHERE id = ${userId}
      `;
    } else {
      userId = `usr_${crypto.randomUUID()}`;
      const baseSlug = slugifyUsername(discordUser.username || displayName);
      let finalSlug = baseSlug;
      const slugTaken = (await sql`
        SELECT 1 FROM users WHERE username_slug = ${finalSlug} LIMIT 1
      `) as Array<unknown>;
      if (slugTaken.length > 0) {
        finalSlug = `${baseSlug}-${discordUser.id.slice(-4)}`;
        const fallbackTaken = (await sql`
          SELECT 1 FROM users WHERE username_slug = ${finalSlug} LIMIT 1
        `) as Array<unknown>;
        if (fallbackTaken.length > 0) {
          finalSlug = `${baseSlug}-${crypto.randomBytes(3).toString("hex")}`;
        }
      }

      const initialConfig = {
        layout: "banner-hero",
        bannerId: "midnight-torii",
        bannerImageUrl: "",
        avatarImageUrl: discordAvatarUrl,
        accentColor: "#F0C457",
        bioBBCode:
          "Mahasiswa baru [color=#F0C457]Isekai University[/color]. Siap main di meja poker!",
        oshiIds: ["ba-hoshino"],
        tags: ["Isekai University"],
      };

      await sql`
        INSERT INTO users (
          id, discord_id, username_slug, nickname, sigil_id, role, profile_config
        )
        VALUES (
          ${userId},
          ${discordUser.id},
          ${finalSlug},
          ${displayName},
          'torii',
          ${role},
          ${JSON.stringify(initialConfig)}::jsonb
        )
      `;
    }

    await setSessionCookie(userId);
    return NextResponse.redirect(`${origin}/`);
  } catch {
    return NextResponse.redirect(`${origin}/?authError=oauth_exception`);
  }
}
