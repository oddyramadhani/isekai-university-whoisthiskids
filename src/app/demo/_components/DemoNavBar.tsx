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
          className="esports-chamfer-sm flex items-center gap-2 border border-[#2979FF]/50 bg-[#0B0C10]/95 px-3.5 py-2 font-mono text-xs font-extrabold uppercase tracking-wider text-[#68A3FF] shadow-lg backdrop-blur-md transition hover:border-[#2979FF] hover:text-white"
          title="Buka Demo Navigator"
        >
          <span className="h-2 w-2 rounded-full bg-[#2979FF] animate-pulse" />
          Demo Nav
        </button>
      </div>
    );
  }

  return (
    <div className="hud-header-bar sticky top-0 z-[9999]">
      <div className="mx-auto flex max-w-7xl items-center gap-2 px-3 py-1.5">
        <div className="flex shrink-0 items-center gap-1.5 rounded-sm border border-[#2979FF]/45 bg-[#2979FF]/14 px-2 py-1 font-mono text-[10px] font-extrabold tracking-widest text-[#68A3FF]">
          <span className="h-1.5 w-1.5 rounded-full bg-[#2979FF]" />
          SANDBOX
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
                className={`shrink-0 rounded-sm px-2.5 py-1 font-mono text-[11px] font-bold uppercase tracking-wide transition ${
                  active
                    ? "bg-[#2979FF] font-extrabold text-white"
                    : "text-[#9BA7C2] hover:bg-[#191E2B] hover:text-[#F2F5FA]"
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
            className="rounded-sm border border-[#18E299]/40 bg-[#18E299]/12 px-2.5 py-1 font-mono text-[11px] font-extrabold uppercase text-[#18E299] transition hover:bg-[#18E299] hover:text-[#071510]"
          >
            App Live
          </Link>
          <button
            type="button"
            onClick={() => setCollapsed(true)}
            className="rounded-sm border border-[#283248] bg-[#13161F] px-2.5 py-1 font-mono text-[11px] font-bold uppercase text-[#9BA7C2] transition hover:border-[#2979FF] hover:text-white"
            title="Sembunyikan bar demo"
          >
            Hide
          </button>
        </div>
      </div>
    </div>
  );
}
