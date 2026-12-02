import { NextRequest, NextResponse } from "next/server";
import { setOAuthStateCookie } from "@/lib/auth";
import { generateOpaqueToken } from "@/lib/room-helpers";

export async function GET(request: NextRequest) {
  const clientId = process.env.DISCORD_CLIENT_ID?.trim();
  const clientSecret = process.env.DISCORD_CLIENT_SECRET?.trim();
  const authSecret = process.env.AUTH_SECRET?.trim();

  if (!clientId || !clientSecret || !authSecret) {
    const fallbackUrl = new URL("/?authError=discord_not_configured", request.url);
    return NextResponse.redirect(fallbackUrl);
  }

  const state = generateOpaqueToken();
  await setOAuthStateCookie(state);

  const redirectUri = `${request.nextUrl.origin}/api/auth/callback/discord`;
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "identify",
    state,
  });

  return NextResponse.redirect(
    `https://discord.com/api/oauth2/authorize?${params.toString()}`
  );
}
