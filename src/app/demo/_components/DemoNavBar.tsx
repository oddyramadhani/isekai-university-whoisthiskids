"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { DEMO_ROUTES } from "./demo-routes";

export default function DemoNavBar() {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);

  if (collapsed) {
    return (
      <div className="fixed bottom-4 right-4 z-[9999]">
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          className="flex items-center gap-2 rounded-full border border-amber-400/40 bg-[#131826]/95 px-3.5 py-2 text-xs font-semibold text-amber-200 shadow-lg backdrop-blur-md transition hover:border-amber-300 hover:bg-[#1b2236]"
          title="Buka Demo Navigator"
        >
          <span className="h-2 w-2 rounded-full bg-amber-400 animate-pulse" />
          Demo Nav
        </button>
      </div>
    );
  }

  return (
    <div className="sticky top-0 z-[9999] border-b border-amber-400/20 bg-[#0B0F1A]/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center gap-2 px-3 py-2">
        <div className="flex shrink-0 items-center gap-1.5 rounded-md border border-amber-400/30 bg-amber-500/10 px-2 py-1 text-[11px] font-bold tracking-wide text-amber-300">
          <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
          DEMO
        </div>

        <nav
          aria-label="Demo pages navigation"
          className="flex flex-1 items-center gap-1 overflow-x-auto py-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {DEMO_ROUTES.map((route) => {
            const active = pathname === route.href;
            return (
              <Link
                key={route.href}
                href={route.href}
                className={`shrink-0 rounded-md px-2.5 py-1 text-xs font-medium transition ${
                  active
                    ? "bg-amber-400 text-[#0D111C] font-bold shadow-sm"
                    : "text-slate-300 hover:bg-white/10 hover:text-white"
                }`}
              >
                {route.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex shrink-0 items-center gap-1.5">
          <Link
            href="/"
            className="rounded-md border border-white/10 px-2 py-1 text-[11px] text-slate-300 transition hover:bg-white/10 hover:text-white"
          >
            App Live
          </Link>
          <button
            type="button"
            onClick={() => setCollapsed(true)}
            className="rounded-md border border-white/10 px-2 py-1 text-[11px] text-slate-400 transition hover:bg-white/10 hover:text-white"
            title="Sembunyikan bar demo"
          >
            Sembunyikan
          </button>
        </div>
      </div>
    </div>
  );
}
