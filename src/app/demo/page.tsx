import Link from "next/link";
import { DEMO_ROUTES, type DemoRouteItem } from "./_components/demo-routes";

const GROUPS: DemoRouteItem["group"][] = [
  "Game Flow",
  "Explore & Profile",
  "Admin",
];

export default function DemoHubPage() {
  const pages = DEMO_ROUTES.filter((r) => r.href !== "/demo");

  return (
    <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <div className="hud-panel esports-chamfer mb-10 border-[#2979FF]/45 p-6 sm:p-8 shadow-xl">
        <div className="mb-3 inline-flex items-center gap-2 rounded-sm border border-[#2979FF]/45 bg-[#2979FF]/14 px-3 py-1 font-mono text-xs font-extrabold uppercase tracking-wider text-[#68A3FF]">
          <span className="h-2 w-2 rounded-full bg-[#2979FF]" />
          SANDBOX // TEMA 1 V2 ESPORTS HUD
        </div>
        <h1 className="font-display text-3xl uppercase tracking-wide text-[#F2F5FA] sm:text-4xl">
          Demo Uji Coba Desain — Semua Halaman
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-[#9BA7C2] sm:text-base">
          Pilih rute di bawah untuk menguji tampilan dan alur antar halaman
          tanpa login atau koneksi database. Gunakan navigasi atas untuk
          berpindah cepat.
        </p>
      </div>

      <div className="space-y-10">
        {GROUPS.map((group) => {
          const items = pages.filter((p) => p.group === group);
          return (
            <section key={group}>
              <div className="mb-4 flex items-center gap-3">
                <h2 className="font-display text-lg uppercase tracking-wider text-[#68A3FF]">
                  {group}
                </h2>
                <div className="h-px flex-1 bg-[#283248]" />
                <span className="font-mono text-xs font-bold text-[#9BA7C2]">
                  {items.length} ROUTES
                </span>
              </div>

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {items.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    className="hud-panel group flex flex-col justify-between rounded-sm border-[#283248] p-5 transition hover:-translate-y-0.5 hover:border-[#2979FF]"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="font-display text-base uppercase tracking-wide text-[#F2F5FA] transition group-hover:text-[#68A3FF]">
                          {item.label}
                        </h3>
                        <span className="rounded-sm border border-[#242D40] bg-[#0B0C10] px-2 py-0.5 font-mono text-[11px] text-[#9BA7C2] group-hover:text-[#68A3FF]">
                          {item.href}
                        </span>
                      </div>
                      <p className="mt-2 text-xs leading-relaxed text-[#9BA7C2]">
                        {item.description}
                      </p>
                    </div>

                    <div className="mt-4 flex items-center font-mono text-xs font-extrabold uppercase tracking-wider text-[#18E299]">
                      Buka Halaman →
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </main>
  );
}
