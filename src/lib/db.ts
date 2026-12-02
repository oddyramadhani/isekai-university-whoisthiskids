/**
 * Server-side environment & role helpers for Neon.tech + Discord Super Admin.
 * shortcut: returns config readiness now; connect @neondatabase/serverless when DATABASE_URL is set.
 */
export function getBackendEnvStatus() {
  const superAdminIds = (process.env.SUPER_ADMIN_DISCORD_IDS ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);

  return {
    hasDatabaseUrl: Boolean(process.env.DATABASE_URL?.trim()),
    hasDiscordAuth: Boolean(
      process.env.DISCORD_CLIENT_ID?.trim() &&
        process.env.DISCORD_CLIENT_SECRET?.trim() &&
        process.env.AUTH_SECRET?.trim()
    ),
    superAdminCount: superAdminIds.length,
  };
}

export function isSuperAdminDiscordId(discordId?: string | null): boolean {
  if (!discordId) return false;
  const allowlist = (process.env.SUPER_ADMIN_DISCORD_IDS ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);
  return allowlist.includes(discordId);
}
