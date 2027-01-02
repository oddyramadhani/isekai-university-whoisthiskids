"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { DEMO_ROUTES } from "./demo-routes";

export default function DemoNavBar() {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(true);

  useEffect(() => {
    setCollapsed(true);
  }, [pathname]);

  useEffect(() => {
    document.documentElement.style.setProperty(
      "--demo-nav-h",
      collapsed ? "0px" : "44px"
    );
    document.documentElement.style.setProperty(
      "--demo-nav-footer-pad",
      collapsed && pathname !== "/demo/playing" ? "56px" : "0px"
    );
    return () => {
      document.documentElement.style.removeProperty("--demo-nav-h");
      document.documentElement.style.removeProperty("--demo-nav-footer-pad");
    };
  }, [collapsed, pathname]);

  if (collapsed) {
    const mobileBottom =
      pathname === "/demo/playing" ? "bottom-[68px]" : "bottom-3";
    return (
      <div className={`fixed ${mobileBottom} right-3 z-20 lg:bottom-4 lg:right-4`}>
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          className="flex min-h-[38px] items-center gap-2 rounded-full border border-[#2B303C] bg-[#181B22]/95 px-3.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#ECEAE4] transition-colors hover:border-[#5682D4] hover:text-[#8EB0EC]"
          title="Buka Demo Navigator"
        >
          <span className="h-2 w-2 rounded-full bg-[#8EB0EC]" />
          Demo Nav
        </button>
      </div>
    );
  }

  return (
    <div className="sticky top-0 z-30 border-b border-[#252B3B] bg-[#0D1019]">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2 px-3 py-1.5 sm:flex-nowrap sm:gap-3 sm:px-6">
        <div className="flex shrink-0 items-center text-[10px] font-semibold tracking-widest text-[#8EB0EC]">
          SANDBOX
        </div>

        <span aria-hidden="true" className="hidden h-3 w-px shrink-0 bg-[#2B303C] sm:inline-block" />

        <nav
          aria-label="Demo pages navigation"
          className="order-3 flex w-full min-w-0 items-center gap-3 overflow-x-auto py-0.5 [scrollbar-width:none] sm:order-2 sm:w-auto sm:flex-1 sm:gap-3.5 [&::-webkit-scrollbar]:hidden"
        >
          {DEMO_ROUTES.map((route) => {
            const active = pathname === route.href;
            return (
              <Link
                key={route.href}
                href={route.href}
                className={`inline-flex min-h-[28px] shrink-0 items-center border-b-2 text-[10.5px] uppercase tracking-wide transition-colors ${
                  active
                    ? "border-[#8EB0EC] font-bold text-[#ECEAE4]"
                    : "border-transparent font-semibold text-[#949BA8] hover:border-[#2B303C] hover:text-[#ECEAE4]"
                }`}
              >
                {route.label}
              </Link>
            );
          })}
        </nav>

        <div className="order-2 flex shrink-0 items-center gap-3 sm:order-3">
          <Link
            href="/"
            className="inline-flex min-h-[28px] items-center text-[10.5px] font-semibold uppercase tracking-wide text-[#8EB0EC] underline-offset-4 transition-colors hover:text-[#ECEAE4] hover:underline"
          >
            App Live
          </Link>
          <button
            type="button"
            onClick={() => setCollapsed(true)}
            className="inline-flex min-h-[28px] items-center text-[10.5px] font-semibold uppercase tracking-wide text-[#949BA8] transition-colors hover:text-[#ECEAE4]"
            title="Sembunyikan bar demo"
          >
            Hide
          </button>
        </div>
      </div>
    </div>
  );
}
