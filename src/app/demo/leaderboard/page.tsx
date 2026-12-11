import Link from "next/link";
import { PREVIEW_LEADERBOARD } from "@/data/preview-data";

function slugifyUsername(name: string): string {
  return name
    .toLowerCase()
    .replace(/\s*\(contoh\)$/i, "")
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "sensei";
}

export default function DemoLeaderboardPage() {
  const top3 = PREVIEW_LEADERBOARD.slice(0, 3);
  const rest = PREVIEW_LEADERBOARD.slice(3);

  return (
    <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-amber-300">
            Isekai University · Hall of Fame
          </p>
          <h1 className="mt-1 font-[family-name:var(--font-display)] text-3xl font-extrabold text-white sm:text-4xl">
            Papan Peringkat Mahasiswa
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Tampilan demo leaderboard dengan data contoh untuk uji coba desain.
          </p>
        </div>
        <Link
          href="/demo/home"
          className="rounded-lg border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-semibold text-slate-200 transition hover:bg-white/10"
        >
          ← Kembali ke Beranda
        </Link>
      </div>

      {/* Top 3 Podium */}
      <div className="mb-8 grid gap-4 sm:grid-cols-3">
        {top3.map((entry) => {
          const medal =
            entry.rank === 1
              ? "border-amber-400/50 bg-gradient-to-b from-amber-500/20 to-[#141A2B]"
              : entry.rank === 2
              ? "border-slate-300/40 bg-gradient-to-b from-slate-300/15 to-[#141A2B]"
              : "border-orange-400/40 bg-gradient-to-b from-orange-500/15 to-[#141A2B]";
          const badge =
            entry.rank === 1
              ? "bg-amber-400 text-[#0D111C]"
              : entry.rank === 2
              ? "bg-slate-200 text-[#0D111C]"
              : "bg-orange-400 text-[#0D111C]";

          return (
            <div
              key={entry.name}
              className={`rounded-2xl border p-5 shadow-lg ${medal}`}
            >
              <div className="flex items-center justify-between">
                <span
                  className={`inline-flex h-7 w-7 items-center justify-center rounded-full text-xs font-extrabold ${badge}`}
                >
                  #{entry.rank}
                </span>
                <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-black/30 text-lg font-bold text-amber-200">
                  {entry.kanji}
                </span>
              </div>
              <h2 className="mt-4 font-[family-name:var(--font-display)] text-lg font-bold text-white">
                {entry.name}
              </h2>
              <p className="text-xs text-slate-400">
                Fakultas {entry.faculty}
              </p>
              <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-3 text-xs">
                <span className="text-slate-300">
                  <strong className="text-white">{entry.wins}</strong> Menang
                </span>
                <span className="font-mono font-bold text-amber-300">
                  {entry.points.toLocaleString("id-ID")} pts
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Full Table */}
      <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#131929]/90">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-white/10 bg-white/[0.03] text-xs uppercase tracking-wider text-slate-400">
            <tr>
              <th className="px-4 py-3">Rank</th>
              <th className="px-4 py-3">Pemain</th>
              <th className="px-4 py-3">Fakultas</th>
              <th className="px-4 py-3 text-right">Menang</th>
              <th className="px-4 py-3 text-right">Poin</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {(rest.length > 0 ? rest : PREVIEW_LEADERBOARD).map((entry) => (
              <tr
                key={entry.name}
                className="transition hover:bg-white/[0.04]"
              >
                <td className="px-4 py-3 font-mono font-bold text-amber-300">
                  #{entry.rank}
                </td>
                <td className="px-4 py-3">
                  <Link
                    href={`/u/${slugifyUsername(entry.name)}`}
                    className="flex items-center gap-2.5 font-semibold text-white hover:text-amber-300"
                  >
                    <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/15 bg-black/30 text-xs text-amber-200">
                      {entry.kanji}
                    </span>
                    {entry.name}
                  </Link>
                </td>
                <td className="px-4 py-3 text-slate-300">{entry.faculty}</td>
                <td className="px-4 py-3 text-right font-mono text-slate-200">
                  {entry.wins}
                </td>
                <td className="px-4 py-3 text-right font-mono font-bold text-amber-300">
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
