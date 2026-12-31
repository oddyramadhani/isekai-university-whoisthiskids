import Link from "next/link";
import { PREVIEW_LEADERBOARD } from "@/data/preview-data";

function slugifyUsername(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/\s*\(contoh\)$/i, "")
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "sensei"
  );
}

export default function DemoLeaderboardPage() {
  const top3 = PREVIEW_LEADERBOARD.slice(0, 3);
  const rest = PREVIEW_LEADERBOARD.slice(3);

  return (
    <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-xs font-extrabold uppercase tracking-widest text-[#68A3FF]">
            ISEKAI UNIVERSITY // SEASON STANDINGS
          </p>
          <h1 className="mt-1 font-display text-3xl uppercase tracking-wide text-[#F2F5FA] sm:text-4xl">
            Papan Peringkat Pemain
          </h1>
          <p className="mt-1 text-sm text-[#9BA7C2]">
            Tampilan demo leaderboard dengan data contoh untuk uji coba UI.
          </p>
        </div>
        <Link
          href="/demo/home"
          className="esports-chamfer-sm border border-[#283248] bg-[#13161F] px-3.5 py-2 font-mono text-xs font-bold uppercase text-[#F2F5FA] transition hover:border-[#2979FF]"
        >
          ← Beranda Demo
        </Link>
      </div>

      {/* Top 3 Podium */}
      <div className="mb-8 grid gap-4 sm:grid-cols-3">
        {top3.map((entry) => {
          const medal =
            entry.rank === 1
              ? "border-[#FFC83B]/60 bg-gradient-to-b from-[#FFC83B]/16 to-[#13161F]"
              : entry.rank === 2
                ? "border-[#2979FF]/55 bg-gradient-to-b from-[#2979FF]/16 to-[#13161F]"
                : "border-[#FF3355]/50 bg-gradient-to-b from-[#FF3355]/14 to-[#13161F]";
          const badge =
            entry.rank === 1
              ? "bg-[#FFC83B] text-[#0B0C10]"
              : entry.rank === 2
                ? "bg-[#2979FF] text-white"
                : "bg-[#FF3355] text-white";

          return (
            <div
              key={entry.name}
              className={`esports-chamfer border p-5 shadow-lg ${medal}`}
            >
              <div className="flex items-center justify-between">
                <span
                  className={`inline-flex rounded-sm px-2.5 py-1 font-mono text-xs font-black ${badge}`}
                >
                  #{entry.rank}
                </span>
                <span className="flex h-9 w-9 items-center justify-center rounded-sm border border-[#283248] bg-[#0B0C10] font-display text-lg text-[#F2F5FA]">
                  {entry.kanji}
                </span>
              </div>
              <h2 className="mt-4 font-display text-lg uppercase tracking-wide text-[#F2F5FA]">
                {entry.name}
              </h2>
              <p className="font-mono text-xs text-[#9BA7C2]">
                DIVISI {entry.faculty.toUpperCase()}
              </p>
              <div className="mt-4 flex items-center justify-between border-t border-[#242D40] pt-3 text-xs">
                <span className="text-[#9BA7C2]">
                  <strong className="font-mono text-[#F2F5FA]">
                    {entry.wins}
                  </strong>{" "}
                  WIN
                </span>
                <span className="font-mono font-extrabold tabular-nums text-[#FFC83B]">
                  {entry.points.toLocaleString("id-ID")} PTS
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Full Table */}
      <div className="hud-panel overflow-hidden rounded-sm">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-[#283248] bg-[#0B0C10] font-mono text-xs uppercase tracking-wider text-[#9BA7C2]">
            <tr>
              <th className="px-4 py-3">Rank</th>
              <th className="px-4 py-3">Pemain</th>
              <th className="px-4 py-3">Divisi</th>
              <th className="px-4 py-3 text-right">Win</th>
              <th className="px-4 py-3 text-right">Score</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#242D40]">
            {(rest.length > 0 ? rest : PREVIEW_LEADERBOARD).map((entry) => (
              <tr
                key={entry.name}
                className="transition hover:bg-[#191E2B]"
              >
                <td className="px-4 py-3 font-mono font-extrabold text-[#68A3FF]">
                  #{entry.rank}
                </td>
                <td className="px-4 py-3">
                  <Link
                    href={`/u/${slugifyUsername(entry.name)}`}
                    className="flex items-center gap-2.5 font-bold text-[#F2F5FA] hover:text-[#68A3FF]"
                  >
                    <span className="flex h-7 w-7 items-center justify-center rounded-sm border border-[#283248] bg-[#0B0C10] text-xs text-[#FFC83B]">
                      {entry.kanji}
                    </span>
                    {entry.name}
                  </Link>
                </td>
                <td className="px-4 py-3 font-mono text-xs text-[#9BA7C2]">
                  {entry.faculty}
                </td>
                <td className="px-4 py-3 text-right font-mono text-[#F2F5FA]">
                  {entry.wins}
                </td>
                <td className="px-4 py-3 text-right font-mono font-extrabold text-[#FFC83B]">
                  {entry.points.toLocaleString("id-ID")}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </main>
  );
}
