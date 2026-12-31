"use client";

import React, { useEffect, useLayoutEffect, useRef, useState } from "react";

interface TabletopDrawerProps<T extends string> {
  activeKey: T | null;
  onClose: () => void;
  getTitle: (key: T) => string;
  titleClassName?: string;
  className?: string;
  renderContent: (key: T) => React.ReactNode;
}

function cancelAnims(anims: Animation[], commit = false) {
  for (const anim of anims) {
    try {
      if (commit && typeof anim.commitStyles === "function") {
        anim.commitStyles();
      }
      anim.cancel();
    } catch {
      // Ignore already-finished or detached animations
    }
  }
  anims.length = 0;
}

/**
 * 60fps WAAPI-animated floating tabletop drawer (Tanya-Jawab / Live Chat / Catatan):
 * - Opens & closes smoothly from the bottom-left controls on the GPU compositor
 * - Animates smoothly when switching tabs directly
 * - Auto-closes when clicking anywhere outside the drawer (ignoring toggle buttons) or pressing Escape
 */
export function TabletopDrawer<T extends string>({
  activeKey,
  onClose,
  getTitle,
  titleClassName = "font-display text-sm uppercase tracking-wider text-[#F4F6FA]",
  className = "",
  renderContent,
}: TabletopDrawerProps<T>) {
  const [renderedKey, setRenderedKey] = useState<T | null>(activeKey);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const animsRef = useRef<Animation[]>([]);
  const prevRenderedRef = useRef<T | null>(null);
  const isClosingRef = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // Sync open / switch / close lifecycle
  useEffect(() => {
    if (activeKey) {
      isClosingRef.current = false;
      setRenderedKey(activeKey);
      return;
    }

    if (!renderedKey || isClosingRef.current) return;
    isClosingRef.current = true;

    const panel = panelRef.current;
    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (!panel || reducedMotion || typeof panel.animate !== "function") {
      cancelAnims(animsRef.current, true);
      isClosingRef.current = false;
      setRenderedKey(null);
      return;
    }

    cancelAnims(animsRef.current, true);
    const exitAnim = panel.animate(
      [
        { opacity: 1, transform: "translate3d(0px, 0px, 0px) scale(1)" },
        { opacity: 0, transform: "translate3d(0px, 12px, 0px) scale(0.95)" },
      ],
      {
        duration: 190,
        easing: "cubic-bezier(0.32, 0, 0.24, 1)",
        fill: "forwards",
      }
    );
    animsRef.current = [exitAnim];

    exitAnim.finished
      .then(() => {
        if (!isClosingRef.current) return;
        isClosingRef.current = false;
        setRenderedKey(null);
      })
      .catch(() => {
        // Cancelled because drawer reopened mid-close
      });
  }, [activeKey, renderedKey]);

  // Enter & tab-switch animations
  useLayoutEffect(() => {
    const prevKey = prevRenderedRef.current;
    prevRenderedRef.current = renderedKey;

    if (!renderedKey) return;
    const panel = panelRef.current;
    const body = bodyRef.current;
    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    if (reducedMotion || !panel || typeof panel.animate !== "function") return;

    if (!prevKey) {
      cancelAnims(animsRef.current, true);
      const enterAnim = panel.animate(
        [
          { opacity: 0, transform: "translate3d(0px, 14px, 0px) scale(0.95)" },
          { opacity: 1, transform: "translate3d(0px, 0px, 0px) scale(1)" },
        ],
        {
          duration: 240,
          easing: "cubic-bezier(0.22, 1, 0.36, 1)",
          fill: "forwards",
        }
      );
      animsRef.current = [enterAnim];
    } else if (prevKey !== renderedKey && body && typeof body.animate === "function") {
      const swapAnim = body.animate(
        [
          { opacity: 0, transform: "translate3d(0px, 6px, 0px)" },
          { opacity: 1, transform: "translate3d(0px, 0px, 0px)" },
        ],
        {
          duration: 180,
          easing: "cubic-bezier(0.22, 1, 0.36, 1)",
        }
      );
      animsRef.current.push(swapAnim);
    }
  }, [renderedKey]);

  // Cleanup animations on unmount
  useEffect(() => {
    return () => {
      cancelAnims(animsRef.current, true);
    };
  }, []);

  // Auto-close on outside click (pointerdown) or Escape
  useEffect(() => {
    if (!activeKey) return;

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target) return;
      if (panelRef.current?.contains(target)) return;
      if (target.closest("[data-drawer-toggle='true']")) return;
      onCloseRef.current();
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onCloseRef.current();
      }
    };

    document.addEventListener("pointerdown", handlePointerDown, true);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown, true);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [activeKey]);

  if (!renderedKey) return null;

  const title = getTitle(renderedKey);

  return (
    <div
      ref={panelRef}
      role="dialog"
      aria-modal="false"
      aria-label={title}
      style={{ transformOrigin: "bottom left" }}
      className={`will-change-[transform,opacity] ${className}`}
    >
      <div className="mb-2.5 flex shrink-0 items-center justify-between gap-2 border-b border-[#252D40] pb-2">
        <h3 className={titleClassName}>{title}</h3>
        <button
          type="button"
          onClick={() => onCloseRef.current()}
          className="esports-chamfer-sm min-h-[32px] border border-[#2D3852] bg-[#171C29] px-2.5 font-mono text-[11px] font-bold uppercase text-[#F4F6FA] transition-colors hover:border-[#2979FF] hover:bg-[#2979FF] hover:text-white"
        >
          Tutup
        </button>
      </div>

      <div ref={bodyRef} className="flex min-h-0 flex-1 flex-col">
        {renderContent(renderedKey)}
      </div>
    </div>
  );
}
