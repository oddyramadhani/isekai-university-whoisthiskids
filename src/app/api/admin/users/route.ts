import { NextRequest, NextResponse } from "next/server";
import { getCurrentUserLight } from "@/lib/auth";
import { getSql, invalidateLeaderboardCache } from "@/lib/db";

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
    SELECT id, discord_id, username_slug, nickname, sigil_id, role, granted_title, wins, points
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
      grantedTitle?: string;
    };
    if (!body.userId) {
      return NextResponse.json(
        { error: "userId wajib dikirim." },
        { status: 400 }
      );
    }

    const title =
      typeof body.grantedTitle === "string"
        ? body.grantedTitle.trim().slice(0, 28)
        : "";

    await sql`
      UPDATE users
      SET granted_title = ${title || null},
          updated_at = NOW()
      WHERE id = ${body.userId}
    `;

    await invalidateLeaderboardCache();
    return NextResponse.json({ ok: true, grantedTitle: title });
  } catch {
    return NextResponse.json(
      { error: "Gagal memperbarui gelar pemain." },
      { status: 500 }
    );
  }
}
