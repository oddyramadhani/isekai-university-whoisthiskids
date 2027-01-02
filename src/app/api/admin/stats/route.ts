import { NextResponse } from "next/server";
import { getCurrentUserLight } from "@/lib/auth";
import {
  computeCharacterDifficulty,
  ensureExtraTables,
  getSql,
} from "@/lib/db";

const ADMIN_STATS_TTL_MS = 60_000;
let adminStatsCache: { payload: unknown; expiresAt: number } | null = null;

export async function GET() {
  const sql = getSql();
  if (!sql) {
    return NextResponse.json(
      { error: "DATABASE_URL belum dikonfigurasi." },
      { status: 503 }
    );
  }

  const user = await getCurrentUserLight();
  if (!user || user.role !== "SUPER_ADMIN") {
    return NextResponse.json(
      { error: "Akses ditolak. Khusus SUPER_ADMIN." },
      { status: 403 }
    );
  }

  try {
    if (adminStatsCache && Date.now() < adminStatsCache.expiresAt) {
      return NextResponse.json(adminStatsCache.payload, {
        headers: { "Cache-Control": "private, max-age=30" },
      });
    }

    await ensureExtraTables();

    const [
      roomCounts,
      userCounts,
      charCounts,
      statTotals,
      mostSolvedRows,
      hardestRows,
      tournamentCounts,
    ] = await Promise.all([
      sql`
        SELECT
          COUNT(*) FILTER (WHERE status != 'FINISHED' AND updated_at > NOW() - INTERVAL '30 minutes')::int AS active_rooms,
          COUNT(*) FILTER (WHERE status = 'FINISHED')::int AS finished_rooms
        FROM rooms
      `,
      sql`SELECT COUNT(*)::int AS total_users FROM users`,
      sql`SELECT COUNT(*)::int AS total_characters FROM characters`,
      sql`
        SELECT
          COALESCE(SUM(attempts), 0)::int AS total_attempts,
          COALESCE(SUM(solves), 0)::int AS total_solves,
          COALESCE(SUM(forfeits), 0)::int AS total_forfeits
        FROM character_stats
      `,
      sql`
        SELECT c.id, c.name, c.origin, c.category, cs.attempts, cs.solves, cs.forfeits
        FROM character_stats cs
        JOIN characters c ON c.id = cs.character_id
        WHERE cs.solves > 0
        ORDER BY cs.solves DESC, cs.attempts DESC
        LIMIT 8
      `,
      sql`
        SELECT c.id, c.name, c.origin, c.category, cs.attempts, cs.solves, cs.forfeits
        FROM character_stats cs
        JOIN characters c ON c.id = cs.character_id
        WHERE cs.attempts >= 3
        ORDER BY (cs.solves::float / GREATEST(cs.attempts, 1)) ASC, cs.attempts DESC
        LIMIT 8
      `,
      sql`
        SELECT COUNT(*) FILTER (WHERE status != 'FINISHED')::int AS open_tournaments
        FROM tournaments
      `,
    ]);

    const rRow = (roomCounts[0] ?? {}) as Record<string, number>;
    const uRow = (userCounts[0] ?? {}) as Record<string, number>;
    const cRow = (charCounts[0] ?? {}) as Record<string, number>;
    const sRow = (statTotals[0] ?? {}) as Record<string, number>;
    const tRow = (tournamentCounts[0] ?? {}) as Record<string, number>;

    const formatRows = (rows: unknown[]) =>
      (rows as Array<Record<string, unknown>>).map((r) => {
        const attempts = Number(r.attempts) || 0;
        const solves = Number(r.solves) || 0;
        const diff = computeCharacterDifficulty(attempts, solves);
        return {
          id: String(r.id),
          name: String(r.name),
          origin: String(r.origin),
          category: String(r.category),
          attempts,
          solves,
          forfeits: Number(r.forfeits) || 0,
          solveRate: diff.solveRate,
          tier: diff.tier,
        };
      });

    const payload = {
      overview: {
        activeRooms: Number(rRow.active_rooms) || 0,
        finishedRooms: Number(rRow.finished_rooms) || 0,
        totalUsers: Number(uRow.total_users) || 0,
        totalCharacters: Number(cRow.total_characters) || 0,
        totalAttempts: Number(sRow.total_attempts) || 0,
        totalSolves: Number(sRow.total_solves) || 0,
        totalForfeits: Number(sRow.total_forfeits) || 0,
        openTournaments: Number(tRow.open_tournaments) || 0,
      },
      mostSolved: formatRows(mostSolvedRows as unknown[]),
      hardestCharacters: formatRows(hardestRows as unknown[]),
    };
    adminStatsCache = {
      payload,
      expiresAt: Date.now() + ADMIN_STATS_TTL_MS,
    };

    return NextResponse.json(payload, {
      headers: { "Cache-Control": "private, max-age=30" },
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Gagal memuat statistik admin.",
      },
      { status: 500 }
    );
  }
}
