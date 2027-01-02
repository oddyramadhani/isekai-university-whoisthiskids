import { NextRequest, NextResponse } from "next/server";
import { getCurrentUserLight } from "@/lib/auth";
import { getSql, invalidateLeaderboardCache } from "@/lib/db";
import {
  extractUserProfileBadges,
  grantProfileBadgeToConfig,
  revokeProfileBadgeFromConfig,
  sanitizeGrantedTitleColor,
} from "@/lib/profile-badges";

export async function GET() {
  const sql = getSql();
  if (!sql) {
    return NextResponse.json({ mode: "preview", users: [] });
  }

  const user = await getCurrentUserLight();
  if (!user || user.role !== "SUPER_ADMIN") {
    return NextResponse.json(
      { error: "Akses ditolak. Login dengan akun Discord Super Admin." },
      { status: 403 }
    );
  }

  const rows = (await sql`
    SELECT id, discord_id, username_slug, nickname, sigil_id, role, granted_title,
           profile_config->>'_grantedTitleColor' AS granted_title_color,
           profile_config->'_profileBadges' AS profile_badges,
           wins, points
    FROM users
    ORDER BY points DESC, created_at DESC
    LIMIT 100
  `) as Array<{
    id: string;
    discord_id: string | null;
    username_slug: string;
    nickname: string;
    sigil_id: string;
    role: string;
    granted_title: string | null;
    granted_title_color: string | null;
    profile_badges: unknown;
    wins: number;
    points: number;
  }>;

  return NextResponse.json({
    mode: "live",
    users: rows.map((r) => ({
      id: r.id,
      discordId: r.discord_id,
      usernameSlug: r.username_slug,
      nickname: r.nickname,
      sigilId: r.sigil_id,
      role: r.role,
      grantedTitle: r.granted_title ?? "",
      grantedTitleColor:
        sanitizeGrantedTitleColor(r.granted_title_color) ?? "",
      profileBadges: extractUserProfileBadges({
        _profileBadges: r.profile_badges,
      }),
      wins: Number(r.wins) || 0,
      points: Number(r.points) || 0,
    })),
  });
}

export async function PATCH(request: NextRequest) {
  const sql = getSql();
  if (!sql) {
    return NextResponse.json(
      { error: "DATABASE_URL belum dikonfigurasi." },
      { status: 503 }
    );
  }

  const admin = await getCurrentUserLight();
  if (!admin || admin.role !== "SUPER_ADMIN") {
    return NextResponse.json(
      { error: "Hanya Super Admin yang dapat memberikan atau mencabut gelar." },
      { status: 403 }
    );
  }

  try {
    const body = (await request.json()) as {
      userId?: string;
      action?: "grant_badge" | "revoke_badge";
      grantedTitle?: string;
      grantedTitleColor?: string;
      badge?: {
        imageUrl?: string;
        description?: string;
        url?: string;
      };
      badgeId?: string;
    };
    if (!body.userId) {
      return NextResponse.json(
        { error: "userId wajib dikirim." },
        { status: 400 }
      );
    }

    if (body.action === "grant_badge") {
      const rows = (await sql`
        SELECT profile_config FROM users WHERE id = ${body.userId} LIMIT 1
      `) as Array<{ profile_config: Record<string, unknown> | null }>;
      if (!rows[0]) {
        return NextResponse.json(
          { error: "Pemain tidak ditemukan." },
          { status: 404 }
        );
      }

      const nextCfg = grantProfileBadgeToConfig(rows[0].profile_config, {
        imageUrl: body.badge?.imageUrl ?? "",
        description: body.badge?.description ?? "",
        url: body.badge?.url,
        awardedAt: new Date().toISOString(),
      });
      if (!nextCfg) {
        return NextResponse.json(
          {
            error:
              "Data badge tidak valid. Pastikan URL gambar HTTPS (atau preset /badges/) dan deskripsi terisi.",
          },
          { status: 400 }
        );
      }

      await sql`
        UPDATE users
        SET profile_config = ${JSON.stringify(nextCfg)}::jsonb,
            updated_at = NOW()
        WHERE id = ${body.userId}
      `;
      return NextResponse.json({
        ok: true,
        profileBadges: extractUserProfileBadges(nextCfg),
      });
    }

    if (body.action === "revoke_badge") {
      if (!body.badgeId) {
        return NextResponse.json(
          { error: "badgeId wajib dikirim." },
          { status: 400 }
        );
      }
      const rows = (await sql`
        SELECT profile_config FROM users WHERE id = ${body.userId} LIMIT 1
      `) as Array<{ profile_config: Record<string, unknown> | null }>;
      if (!rows[0]) {
        return NextResponse.json(
          { error: "Pemain tidak ditemukan." },
          { status: 404 }
        );
      }
      const nextCfg = revokeProfileBadgeFromConfig(
        rows[0].profile_config,
        body.badgeId
      );
      await sql`
        UPDATE users
        SET profile_config = ${JSON.stringify(nextCfg)}::jsonb,
            updated_at = NOW()
        WHERE id = ${body.userId}
      `;
      return NextResponse.json({
        ok: true,
        profileBadges: extractUserProfileBadges(nextCfg),
      });
    }

    const title =
      typeof body.grantedTitle === "string"
        ? body.grantedTitle.trim().slice(0, 28)
        : "";
    const titleColor = title
      ? sanitizeGrantedTitleColor(body.grantedTitleColor) ?? ""
      : "";

    const rows = (await sql`
      SELECT profile_config FROM users WHERE id = ${body.userId} LIMIT 1
    `) as Array<{ profile_config: Record<string, unknown> | null }>;
    const nextCfg: Record<string, unknown> = rows[0]?.profile_config
      ? { ...rows[0].profile_config }
      : {};
    if (titleColor) {
      nextCfg._grantedTitleColor = titleColor;
    } else {
      delete nextCfg._grantedTitleColor;
    }

    await sql`
      UPDATE users
      SET granted_title = ${title || null},
          profile_config = ${JSON.stringify(nextCfg)}::jsonb,
          updated_at = NOW()
      WHERE id = ${body.userId}
    `;

    await invalidateLeaderboardCache();
    return NextResponse.json({
      ok: true,
      grantedTitle: title,
      grantedTitleColor: titleColor,
    });
  } catch {
    return NextResponse.json(
      { error: "Gagal memperbarui gelar atau badge pemain." },
      { status: 500 }
    );
  }
}
