import Link from "next/link";
import { ToriiCrestIcon } from "@/components/Icons";
import { ThemeBackdrop } from "@/components/ThemeBackdrop";
import { DEMO_ROUTES, type DemoRouteItem } from "./_components/demo-routes";

const GROUPS: DemoRouteItem["group"][] = [
  "Game Flow",
  "Explore & Profile",
  "Admin",
];

export default function DemoHubPage() {
  const pages = DEMO_ROUTES.filter((r) => r.href !== "/demo");

  return (
    <div className="relative min-h-screen bg-[#0D1019] text-[#ECEAE4]">
      <ThemeBackdrop themeId="matte" />

      <header className="sticky top-[var(--demo-nav-h,0px)] z-30 border-b border-[#252B3B] bg-[#0D1019]">
        <div className="mx-auto flex h-[60px] max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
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
                Demo Hub
              </p>
            </div>
          </Link>

          <nav
            aria-label="Navigasi demo"
            className="hidden items-center gap-5 sm:flex"
          >
            <Link href="/demo/home" className="ui-nav-link">
              Beranda
            </Link>
            <Link href="/demo/lobby" className="ui-nav-link">
              Lobby
            </Link>
            <Link href="/demo/playing" className="ui-nav-link">
              Meja Poker
            </Link>
            <Link href="/demo/leaderboard" className="ui-nav-link">
              Leaderboard
            </Link>
            <Link href="/demo/characters" className="ui-nav-link">
              Karakter
            </Link>
          </nav>

          <Link
            href="/"
            className="ui-text-link shrink-0 text-xs font-semibold"
          >
            Versi Live
          </Link>
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-12">
        <div className="mb-10 border-b border-[#252B3B] pb-8">
          <p className="text-xs font-semibold text-[#8EB0EC]">
            Sandbox Desain · Tanpa Login & Tanpa Database
          </p>
          <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-[#ECEAE4] sm:text-4xl">
            Demo Uji Coba Desain: Semua Halaman
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#B8BDC8] sm:text-base">
            Pilih rute di bawah untuk menguji tampilan dan alur antar halaman
            dalam sistem Dark Matte Slate. Gunakan tautan atas atau tombol Demo
            Nav di pojok kanan bawah untuk berpindah cepat.
          </p>
        </div>

        <div className="space-y-12">
          {GROUPS.map((group) => {
            const items = pages.filter((p) => p.group === group);
            return (
              <section key={group}>
                <div className="mb-5 flex items-baseline justify-between gap-4 border-b border-[#252B3B] pb-3">
                  <h2 className="font-display text-lg font-bold tracking-tight text-[#ECEAE4]">
                    {group}
                  </h2>
                  <span className="text-xs font-semibold tabular-nums text-[#949BA8]">
                    {items.length} rute
                  </span>
                </div>

                <div className="flex flex-wrap gap-4">
                  {items.map((item) => (
                    <Link
                      key={item.href}
                      href={item.href}
                      className="group flex w-full min-w-0 flex-col justify-between rounded-xl border border-[#2B303C] bg-[#181B22] p-5 transition-colors hover:border-[#4A5366] hover:bg-[#1F232C] sm:w-[calc(50%-0.5rem)] lg:w-[calc(33.333%-0.67rem)]"
                    >
                      <div>
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <h3 className="font-display text-base font-bold text-[#ECEAE4] transition-colors group-hover:text-[#8EB0EC]">
                            {item.label}
                          </h3>
                          <span className="shrink-0 text-[11px] font-normal tabular-nums text-[#949BA8]">
                            {item.href}
                          </span>
                        </div>
                        <p className="mt-2 text-xs leading-relaxed text-[#B8BDC8]">
                          {item.description}
                        </p>
                      </div>

                      <div className="mt-5 border-t border-[#252B3B] pt-3">
                        <span className="text-xs font-semibold text-[#8EB0EC] group-hover:underline group-hover:underline-offset-4">
                          Buka halaman
                        </span>
                      </div>
                    </Link>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      </main>
    </div>
  );
}
