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
      <div className="mb-10 rounded-2xl border border-amber-400/25 bg-gradient-to-br from-[#161D2F] via-[#121726] to-[#0D111C] p-6 sm:p-8 shadow-xl">
        <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-amber-400/30 bg-amber-500/10 px-3 py-1 text-xs font-semibold text-amber-300">
          <span className="h-2 w-2 rounded-full bg-amber-400" />
          Design Preview Sandbox
        </div>
        <h1 className="font-[family-name:var(--font-display)] text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
          Demo Uji Coba Desain — Semua Halaman
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-slate-300 sm:text-base">
          Pilih halaman mana saja di bawah ini untuk menguji tampilan dan
          interaksi tanpa perlu login atau koneksi database. Gunakan bar
          navigasi di atas untuk berpindah antar halaman dengan cepat.
        </p>
      </div>

      <div className="space-y-10">
        {GROUPS.map((group) => {
          const items = pages.filter((p) => p.group === group);
          return (
            <section key={group}>
              <div className="mb-4 flex items-center gap-3">
                <h2 className="font-[family-name:var(--font-display)] text-lg font-bold text-amber-200">
                  {group}
                </h2>
                <div className="h-px flex-1 bg-white/10" />
                <span className="text-xs text-slate-400">
                  {items.length} halaman
                </span>
              </div>

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {items.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    className="group flex flex-col justify-between rounded-xl border border-white/10 bg-[#141A2B]/80 p-5 transition hover:-translate-y-0.5 hover:border-amber-400/50 hover:bg-[#192136] hover:shadow-lg hover:shadow-amber-500/5"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="font-[family-name:var(--font-display)] text-base font-bold text-white group-hover:text-amber-300 transition">
                          {item.label}
                        </h3>
                        <span className="rounded bg-white/5 px-2 py-0.5 font-mono text-[11px] text-slate-400 group-hover:text-amber-200/90">
                          {item.href}
                        </span>
                      </div>
                      <p className="mt-2 text-xs leading-relaxed text-slate-300">
                        {item.description}
                      </p>
                    </div>

                    <div className="mt-4 flex items-center text-xs font-semibold text-amber-300/90 group-hover:text-amber-200">
                      Buka halaman →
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
