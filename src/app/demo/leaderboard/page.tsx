import Link from "next/link";
import { ToriiCrestIcon } from "@/components/Icons";
import { ThemeBackdrop } from "@/components/ThemeBackdrop";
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
    <div className="relative min-h-screen bg-[#0D1019] text-[#ECEAE4]">
      <ThemeBackdrop themeId="matte" />

      <header className="sticky top-[var(--demo-nav-h,0px)] z-30 border-b border-[#252B3B] bg-[#0D1019]">
        <div className="mx-auto flex h-[60px] max-w-5xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link
            href="/demo/home"
            className="flex shrink-0 items-center gap-2.5 text-[#ECEAE4] transition-opacity hover:opacity-85"
          >
            <ToriiCrestIcon className="h-7 w-7" />
            <div className="leading-none">
              <p className="font-display text-sm font-bold tracking-tight text-[#ECEAE4]">
                Isekai University
              </p>
              <p className="text-[11px] font-normal text-[#949BA8]">
                Leaderboard
              </p>
            </div>
          </Link>

          <nav
            aria-label="Navigasi utama"
            className="hidden items-center gap-5 sm:flex"
          >
            <Link href="/demo/home" className="ui-nav-link">
              Beranda
            </Link>
            <Link href="/demo/lobby" className="ui-nav-link">
              Lobby
            </Link>
            <Link href="/demo/characters" className="ui-nav-link">
              Karakter
            </Link>
            <Link
              href="/demo/leaderboard"
              data-active="true"
              className="ui-nav-link"
            >
              Leaderboard
            </Link>
          </nav>

          <Link
            href="/demo/home"
            className="ui-text-link shrink-0 text-xs font-semibold"
          >
            Beranda Demo
          </Link>
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-5xl px-4 py-10 sm:px-6">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4 border-b border-[#252B3B] pb-6">
          <div>
            <p className="text-xs font-semibold text-[#CFA861]">
              Klasemen Musim Ini · Mode Demo
            </p>
            <h1 className="mt-1.5 font-display text-3xl font-bold tracking-tight text-[#ECEAE4] sm:text-4xl">
              Papan Peringkat Pemain
            </h1>
            <p className="mt-1.5 text-sm text-[#B8BDC8]">
              Data contoh leaderboard lokal untuk melihat tata letak podium dan
              tabel klasemen.
            </p>
          </div>
          <Link
            href="/demo/home"
            className="inline-flex min-h-[40px] items-center rounded-lg border border-[#2B303C] bg-[#181B22] px-4 py-2 text-xs font-semibold text-[#ECEAE4] transition-colors hover:border-[#4A5366] hover:bg-[#1F232C]"
          >
            Kembali ke Beranda
          </Link>
        </div>

        {/* Top 3 Podium (Matte Slate, single Champagne accent for Rank #1) */}
        <div className="mb-8 flex flex-col gap-4 sm:flex-row">
          {top3.map((entry) => {
            const isFirst = entry.rank === 1;
            const isSecond = entry.rank === 2;
            const cardStyle = isFirst
              ? "border-[#CFA861] bg-[#181B22]"
              : "border-[#2B303C] bg-[#181B22]";
            const badge = isFirst
              ? "bg-[#CFA861] text-[#121318]"
              : isSecond
                ? "bg-[#3D67B5] text-white"
                : "bg-[#262B36] text-[#ECEAE4] border border-[#2B303C]";
            const scoreColor = isFirst
              ? "text-[#CFA861]"
              : isSecond
                ? "text-[#8EB0EC]"
                : "text-[#ECEAE4]";

            return (
              <div
                key={entry.name}
                className={`flex min-w-0 flex-1 flex-col rounded-xl border ${cardStyle} p-5 text-[#ECEAE4]`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`inline-flex rounded-md px-2.5 py-1 text-xs font-bold tabular-nums ${badge}`}
                  >
                    #{entry.rank}
                  </span>
                  <span className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#2B303C] bg-[#111318] font-display text-lg font-bold text-[#ECEAE4]">
                    {entry.kanji}
                  </span>
                </div>
                <h2 className="mt-4 truncate font-display text-xl font-bold tracking-tight text-[#ECEAE4]">
                  {entry.name}
                </h2>
                <p className="text-xs font-normal text-[#949BA8]">
                  Divisi {entry.faculty}
                </p>
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#252B3B] pt-3 text-xs">
                  <span className="text-[#949BA8]">
                    <strong className="font-bold tabular-nums text-[#ECEAE4]">
                      {entry.wins}
                    </strong>{" "}
                    menang
                  </span>
                  <span
                    className={`font-bold tabular-nums ${scoreColor}`}
                  >
                    {entry.points.toLocaleString("id-ID")} pt
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Full Responsive Flex Standings (Zero Cutoffs on Mobile/Tablet/Desktop) */}
        <div className="overflow-hidden rounded-xl border border-[#2B303C] bg-[#181B22]">
          <div className="hidden items-center gap-4 border-b border-[#252B3B] bg-[#111318] px-4 py-3 text-xs font-semibold text-[#949BA8] sm:flex">
            <span className="w-14 shrink-0">Rank</span>
            <span className="min-w-0 flex-1">Pemain</span>
            <span className="w-36 shrink-0">Divisi</span>
            <span className="w-20 shrink-0 text-right">Menang</span>
            <span className="w-24 shrink-0 text-right">Poin</span>
          </div>
          <div className="divide-y divide-[#252B3B]">
            {(rest.length > 0 ? rest : PREVIEW_LEADERBOARD).map((entry) => (
              <div
                key={entry.name}
                className="flex flex-col gap-2 px-4 py-3 text-sm transition-colors hover:bg-[#1F232C] sm:flex-row sm:items-center sm:gap-4"
              >
                <div className="flex min-w-0 flex-1 items-center gap-3 sm:gap-4">
                  <span className="w-10 shrink-0 font-bold tabular-nums text-[#8EB0EC] sm:w-14">
                    #{entry.rank}
                  </span>
                  <Link
                    href={`/u/${slugifyUsername(entry.name)}`}
                    className="inline-flex min-w-0 flex-1 items-center gap-2.5 font-semibold text-[#ECEAE4] transition-colors hover:text-[#8EB0EC]"
                  >
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-[#2B303C] bg-[#111318] text-xs font-bold text-[#CFA861]">
                      {entry.kanji}
                    </span>
                    <span className="truncate">{entry.name}</span>
                  </Link>
                </div>

                <div className="flex items-center justify-between gap-4 pl-[52px] text-xs sm:pl-0 sm:text-sm">
                  <span className="text-xs text-[#949BA8] sm:w-36 sm:shrink-0">
                    {entry.faculty}
                  </span>
                  <div className="flex items-center gap-4">
                    <span className="tabular-nums text-[#B8BDC8] sm:w-20 sm:shrink-0 sm:text-right">
                      {entry.wins}
                      <span className="sm:hidden"> menang</span>
                    </span>
                    <span className="font-bold tabular-nums text-[#CFA861] sm:w-24 sm:shrink-0 sm:text-right">
                      {entry.points.toLocaleString("id-ID")}
                      <span className="sm:hidden"> pt</span>
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </main>
    </div>
  );
}
