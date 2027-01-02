"use client";

import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import type { PreviewCharacter } from "@/data/preview-data";
import { CrossSealIcon } from "./Icons";
import { CharacterThumb, RevealedIdentityCard } from "./StudentTarotCard";

export interface CardInspectTarget {
  character: PreviewCharacter;
  originRect: DOMRect | null;
  sourceEl?: HTMLElement | null;
}

interface CardDetailFlipModalProps {
  target: CardInspectTarget | null;
  onClose: () => void;
}

function computeOriginDelta(
  origin: DOMRect | null,
  targetRect: DOMRect
): { dx: number; dy: number; scale: number } {
  if (
    origin &&
    origin.width > 0 &&
    origin.height > 0 &&
    targetRect.width > 0
  ) {
    const originCx = origin.left + origin.width / 2;
    const originCy = origin.top + origin.height / 2;
    const targetCx = targetRect.left + targetRect.width / 2;
    const targetCy = targetRect.top + targetRect.height / 2;
    return {
      dx: originCx - targetCx,
      dy: originCy - targetCy,
      scale: Math.max(0.12, Math.min(1, origin.width / targetRect.width)),
    };
  }
  return { dx: 0, dy: 28, scale: 0.78 };
}

function restoreSourceCard(el: HTMLElement | null | undefined) {
  if (!el) return;
  el.style.transition = "";
  el.style.opacity = "";
  el.style.pointerEvents = "";
}

function cancelAllAnimations(anims: Animation[], commit = false) {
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
 * 60fps GPU-composited 3D FLIP card detail modal (Web Animations API):
 * - Hides the source card on the table/deck so it physically lifts off from its slot
 * - Flies to viewport center while flipping 180° in 3D on the compositor thread
 * - Flips back and lands seamlessly onto its slot on close
 */
export function CardDetailFlipModal({
  target,
  onClose,
}: CardDetailFlipModalProps) {
  const [renderedTarget, setRenderedTarget] =
    useState<CardInspectTarget | null>(target);
  const [showingCardFront, setShowingCardFront] = useState(false);

  const backdropRef = useRef<HTMLDivElement | null>(null);
  const moverRef = useRef<HTMLDivElement | null>(null);
  const flipperRef = useRef<HTMLDivElement | null>(null);
  const frontFaceRef = useRef<HTMLDivElement | null>(null);
  const backFaceRef = useRef<HTMLDivElement | null>(null);
  const controlsRef = useRef<HTMLDivElement | null>(null);
  const hiddenSourceRef = useRef<HTMLElement | null>(null);
  const targetRestRectRef = useRef<DOMRect | null>(null);
  const originDeltaRef = useRef<{ dx: number; dy: number; scale: number }>({
    dx: 0,
    dy: 28,
    scale: 0.78,
  });
  const activeAnimsRef = useRef<Animation[]>([]);
  const isClosingRef = useRef(false);
  const handoffTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (target) {
      if (handoffTimerRef.current !== null) {
        window.clearTimeout(handoffTimerRef.current);
        handoffTimerRef.current = null;
      }
      isClosingRef.current = false;
      setRenderedTarget(target);
    } else if (!isClosingRef.current) {
      cancelAllAnimations(activeAnimsRef.current, true);
      restoreSourceCard(hiddenSourceRef.current);
      hiddenSourceRef.current = null;
      setRenderedTarget(null);
    }
  }, [target]);

  useEffect(() => {
    return () => {
      if (handoffTimerRef.current !== null) {
        window.clearTimeout(handoffTimerRef.current);
      }
      cancelAllAnimations(activeAnimsRef.current, true);
      restoreSourceCard(hiddenSourceRef.current);
      hiddenSourceRef.current = null;
    };
  }, []);

  useLayoutEffect(() => {
    if (!renderedTarget) return;
    isClosingRef.current = false;
    setShowingCardFront(false);
    cancelAllAnimations(activeAnimsRef.current, true);

    if (
      hiddenSourceRef.current &&
      hiddenSourceRef.current !== renderedTarget.sourceEl
    ) {
      restoreSourceCard(hiddenSourceRef.current);
    }

    const sourceEl = renderedTarget.sourceEl ?? null;
    if (sourceEl) {
      sourceEl.style.transition = "none";
      sourceEl.style.opacity = "0";
      sourceEl.style.pointerEvents = "none";
      hiddenSourceRef.current = sourceEl;
    } else {
      hiddenSourceRef.current = null;
    }

    const mover = moverRef.current;
    const flipper = flipperRef.current;
    const front = frontFaceRef.current;
    const back = backFaceRef.current;
    const backdrop = backdropRef.current;
    const controls = controlsRef.current;
    if (!mover || !flipper || !front || !back || !backdrop) return;

    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    mover.style.transform = "translate3d(0px, 0px, 0px) scale(1)";
    mover.style.opacity = "1";
    backdrop.style.opacity = "";
    flipper.style.transform = "";
    front.style.opacity = "";
    back.style.opacity = "";
    const targetRect = mover.getBoundingClientRect();
    targetRestRectRef.current = targetRect;

    const delta = computeOriginDelta(renderedTarget.originRect, targetRect);
    originDeltaRef.current = delta;

    if (reducedMotion || typeof mover.animate !== "function") {
      backdrop.style.opacity = "1";
      flipper.style.transform = "rotateY(180deg)";
      front.style.opacity = "0";
      back.style.opacity = "1";
      if (controls) controls.style.opacity = "1";
      return;
    }

    const duration = 460;
    const anims: Animation[] = [
      backdrop.animate([{ opacity: 0 }, { opacity: 1 }], {
        duration: 280,
        easing: "cubic-bezier(0.22, 1, 0.36, 1)",
        fill: "forwards",
      }),
      mover.animate(
        [
          {
            transform: `translate3d(${delta.dx}px, ${delta.dy}px, 0px) scale(${delta.scale})`,
          },
          { transform: "translate3d(0px, 0px, 0px) scale(1)" },
        ],
        {
          duration,
          easing: "cubic-bezier(0.22, 1, 0.36, 1)",
          fill: "forwards",
        }
      ),
      flipper.animate(
        [{ transform: "rotateY(0deg)" }, { transform: "rotateY(180deg)" }],
        {
          duration,
          easing: "cubic-bezier(0.45, 0, 0.55, 1)",
          fill: "forwards",
        }
      ),
      front.animate(
        [
          { opacity: 1, offset: 0 },
          { opacity: 1, offset: 0.49 },
          { opacity: 0, offset: 0.51 },
          { opacity: 0, offset: 1 },
        ],
        { duration, easing: "linear", fill: "forwards" }
      ),
      back.animate(
        [
          { opacity: 0, offset: 0 },
          { opacity: 0, offset: 0.49 },
          { opacity: 1, offset: 0.51 },
          { opacity: 1, offset: 1 },
        ],
        { duration, easing: "linear", fill: "forwards" }
      ),
    ];

    if (controls) {
      controls.style.opacity = "";
      controls.style.transform = "";
      anims.push(
        controls.animate(
          [
            { opacity: 0, transform: "translate3d(0px, 10px, 0px) scale(0.95)" },
            { opacity: 1, transform: "translate3d(0px, 0px, 0px) scale(1)" },
          ],
          {
            duration: 260,
            delay: 190,
            easing: "cubic-bezier(0.22, 1, 0.36, 1)",
            fill: "both",
          }
        )
      );
    }

    activeAnimsRef.current = anims;

    return () => {
      cancelAllAnimations(activeAnimsRef.current, true);
    };
  }, [renderedTarget]);

  const triggerClose = useCallback(() => {
    if (isClosingRef.current || !renderedTarget) return;
    isClosingRef.current = true;

    const mover = moverRef.current;
    const flipper = flipperRef.current;
    const front = frontFaceRef.current;
    const back = backFaceRef.current;
    const backdrop = backdropRef.current;
    const controls = controlsRef.current;
    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    if (
      reducedMotion ||
      !mover ||
      !flipper ||
      !front ||
      !back ||
      !backdrop ||
      typeof mover.animate !== "function"
    ) {
      cancelAllAnimations(activeAnimsRef.current, true);
      restoreSourceCard(hiddenSourceRef.current);
      hiddenSourceRef.current = null;
      isClosingRef.current = false;
      setRenderedTarget(null);
      onClose();
      return;
    }

    let landingDelta = originDeltaRef.current;
    const liveSource = hiddenSourceRef.current;
    if (liveSource && liveSource.isConnected && targetRestRectRef.current) {
      landingDelta = computeOriginDelta(
        liveSource.getBoundingClientRect(),
        targetRestRectRef.current
      );
    }

    cancelAllAnimations(activeAnimsRef.current, true);

    const closeDuration = 380;
    const backdropAnim = backdrop.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: 280,
      easing: "ease-out",
      fill: "forwards",
    });

    const moverAnim = mover.animate(
      [
        { transform: "translate3d(0px, 0px, 0px) scale(1)" },
        {
          transform: `translate3d(${landingDelta.dx}px, ${landingDelta.dy}px, 0px) scale(${landingDelta.scale})`,
        },
      ],
      {
        duration: closeDuration,
        easing: "cubic-bezier(0.22, 1, 0.36, 1)",
        fill: "forwards",
      }
    );

    const moverOpacityAnim = mover.animate(
      [
        { opacity: 1, offset: 0 },
        { opacity: 1, offset: 0.76 },
        { opacity: 0, offset: 1 },
      ],
      {
        duration: closeDuration,
        easing: "linear",
        fill: "forwards",
      }
    );

    if (liveSource) {
      // Smoothly bring the table card back during the final 90ms handoff
      handoffTimerRef.current = window.setTimeout(() => {
        handoffTimerRef.current = null;
        if (!isClosingRef.current || !liveSource.isConnected) return;
        liveSource.style.transition = "opacity 90ms ease-out";
        liveSource.style.opacity = "1";
      }, closeDuration - 90);
    }

    const anims: Animation[] = [backdropAnim, moverAnim, moverOpacityAnim];

    if (controls && typeof controls.animate === "function") {
      anims.push(
        controls.animate(
          [
            { opacity: 1, transform: "translate3d(0px, 0px, 0px) scale(1)" },
            { opacity: 0, transform: "translate3d(0px, 8px, 0px) scale(0.95)" },
          ],
          {
            duration: 150,
            easing: "ease-out",
            fill: "forwards",
          }
        )
      );
    }

    if (!showingCardFront) {
      anims.push(
        flipper.animate(
          [{ transform: "rotateY(180deg)" }, { transform: "rotateY(0deg)" }],
          {
            duration: closeDuration,
            easing: "cubic-bezier(0.45, 0, 0.55, 1)",
            fill: "forwards",
          }
        ),
        back.animate(
          [
            { opacity: 1, offset: 0 },
            { opacity: 1, offset: 0.49 },
            { opacity: 0, offset: 0.51 },
            { opacity: 0, offset: 1 },
          ],
          { duration: closeDuration, easing: "linear", fill: "forwards" }
        ),
        front.animate(
          [
            { opacity: 0, offset: 0 },
            { opacity: 0, offset: 0.49 },
            { opacity: 1, offset: 0.51 },
            { opacity: 1, offset: 1 },
          ],
          { duration: closeDuration, easing: "linear", fill: "forwards" }
        )
      );
    } else {
      flipper.style.transform = "rotateY(0deg)";
      front.style.opacity = "1";
      back.style.opacity = "0";
    }

    activeAnimsRef.current = anims;

    moverAnim.finished
      .then(() => {
        if (!isClosingRef.current) return;
        // Do NOT cancel fill-forwards animations before unmount (prevents 1-frame flash)
        restoreSourceCard(hiddenSourceRef.current);
        hiddenSourceRef.current = null;
        isClosingRef.current = false;
        setRenderedTarget(null);
        onClose();
      })
      .catch(() => {
        // Animation was cancelled because another target opened
      });
  }, [onClose, renderedTarget, showingCardFront]);

  const handleToggleFace = () => {
    if (isClosingRef.current) return;
    const flipper = flipperRef.current;
    const front = frontFaceRef.current;
    const back = backFaceRef.current;
    if (!flipper || !front || !back || typeof flipper.animate !== "function") {
      return;
    }

    cancelAllAnimations(activeAnimsRef.current, true);
    const toggleDuration = 440;

    setShowingCardFront((prev) => {
      const nextShowFront = !prev;
      const fromDeg = prev ? "0deg" : "180deg";
      const toDeg = nextShowFront ? "0deg" : "180deg";

      const anims: Animation[] = [
        flipper.animate(
          [
            { transform: `rotateY(${fromDeg})` },
            { transform: `rotateY(${toDeg})` },
          ],
          {
            duration: toggleDuration,
            easing: "cubic-bezier(0.45, 0, 0.55, 1)",
            fill: "forwards",
          }
        ),
        front.animate(
          [
            { opacity: prev ? 1 : 0, offset: 0 },
            { opacity: prev ? 1 : 0, offset: 0.49 },
            { opacity: nextShowFront ? 1 : 0, offset: 0.51 },
            { opacity: nextShowFront ? 1 : 0, offset: 1 },
          ],
          { duration: toggleDuration, easing: "linear", fill: "forwards" }
        ),
        back.animate(
          [
            { opacity: prev ? 0 : 1, offset: 0 },
            { opacity: prev ? 0 : 1, offset: 0.49 },
            { opacity: nextShowFront ? 0 : 1, offset: 0.51 },
            { opacity: nextShowFront ? 0 : 1, offset: 1 },
          ],
          { duration: toggleDuration, easing: "linear", fill: "forwards" }
        ),
      ];
      activeAnimsRef.current = anims;
      return nextShowFront;
    });
  };

  useEffect(() => {
    if (!renderedTarget) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        triggerClose();
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [renderedTarget, triggerClose]);

  if (!renderedTarget) return null;

  const { character } = renderedTarget;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="factsheet-title"
      onClick={triggerClose}
      className="justify-safe-center fixed inset-0 z-50 flex flex-col items-center gap-3 overflow-y-auto p-3 sm:gap-3.5 sm:p-4"
    >
      {/* Pure GPU Opacity Backdrop */}
      <div
        ref={backdropRef}
        aria-hidden="true"
        className="fixed inset-0 bg-[#06080D]/84 will-change-[opacity]"
      />

      {/* FLIP Mover (GPU-composited translate3d + scale) */}
      <div
        ref={moverRef}
        onClick={(e) => e.stopPropagation()}
        className={`relative z-10 max-w-full shrink-0 will-change-transform ${
          showingCardFront
            ? "aspect-[734/1024] w-[min(390px,92dvw,calc((100dvh-100px)*734/1024))]"
            : "aspect-[734/1024] w-[min(390px,92dvw,calc((100dvh-100px)*734/1024))] [@media(max-height:520px)_and_(min-width:500px)]:aspect-auto [@media(max-height:520px)_and_(min-width:500px)]:h-[min(300px,calc(100dvh-88px))] [@media(max-height:520px)_and_(min-width:500px)]:w-[min(560px,92dvw)]"
        }`}
      >
        {/* Dedicated 3D Perspective Parent */}
        <div className="h-full w-full [perspective:1200px]">
          {/* 3D Rotating Two-Sided Card */}
          <div
            ref={flipperRef}
            className="relative h-full w-full [transform-style:preserve-3d] will-change-transform"
          >
            {/* FRONT FACE (0deg): Full-Art Collector Card */}
            <div
              ref={frontFaceRef}
              className={`card-flip-face absolute inset-0 h-full w-full isolate [contain:layout_style_paint] [transform:rotateY(0deg)] will-change-[opacity] ${
                showingCardFront ? "" : "pointer-events-none"
              }`}
            >
              <div className="relative h-full w-full [&>div]:h-full [&>div>div:first-child]:h-full [&>div>div:first-child]:!transition-none [&>div>div:first-child]:group-hover/card:translate-y-0">
                <RevealedIdentityCard
                  character={character}
                  highlightSelected
                  hideOwnerHeader
                  disableMarquee
                  size="lg"
                />
              </div>
            </div>

            {/* BACK FACE (180deg): Detailed Fact Sheet Side */}
            <div
              ref={backFaceRef}
              className={`card-flip-face card-flip-back absolute inset-0 h-full w-full isolate [contain:layout_style_paint] will-change-[opacity] ${
                showingCardFront ? "pointer-events-none" : ""
              }`}
            >
              <div className="tcg-gold-frame h-full w-full rounded-2xl p-[3px]">
                <div className="relative flex h-full w-full flex-col overflow-hidden rounded-[13px] bg-[#181B22] text-[#ECEAE4]">
                  {/* Subtle Kanji Crest Watermark */}
                  <span
                    aria-hidden="true"
                    style={{ color: character.crestTone }}
                    className="pointer-events-none absolute -right-4 bottom-12 select-none font-display text-[150px] font-bold leading-none opacity-[0.06]"
                  >
                    {character.kanjiMark}
                  </span>

                  {/* Header */}
                  <div className="relative z-10 flex shrink-0 items-start justify-between gap-2 border-b border-[#252B3B] bg-[#111318] px-3 py-2.5 sm:gap-3 sm:px-4 sm:py-3.5">
                    <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:gap-3">
                      <CharacterThumb character={character} size="sm" />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[11px] font-semibold text-[#CFA861]">
                            {character.mediaType}
                          </span>
                          <span className="rounded-md border border-[#2B303C] bg-[#181B22] px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-[#8EB0EC]">
                            RT {character.previewRating}
                          </span>
                        </div>
                        <h2
                          id="factsheet-title"
                          className="mt-0.5 break-words font-display text-sm font-bold leading-snug text-[#ECEAE4] sm:text-xl"
                        >
                          {character.name}
                        </h2>
                        <p className="break-words text-[11px] text-[#949BA8] sm:text-xs">
                          {character.origin}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={triggerClose}
                      aria-label="Tutup Fact Sheet"
                      className="flex min-h-[38px] min-w-[38px] shrink-0 items-center justify-center rounded-lg border border-[#2B303C] bg-[#181B22] text-[#ECEAE4] transition-colors hover:border-[#6E3843] hover:bg-[#331F25] hover:text-[#E68A95]"
                    >
                      <CrossSealIcon className="h-4 w-4" />
                    </button>
                  </div>

                  {/* Scrollable Detail Content */}
                  <div className="relative z-10 min-h-0 flex-1 space-y-3.5 overflow-y-auto px-4 py-4">
                    <div className="rounded-lg border border-[#2B303C] bg-[#111318] p-3">
                      <p className="text-[11px] font-semibold text-[#949BA8]">
                        Ringkasan Karakter
                      </p>
                      <p className="mt-1.5 text-sm leading-relaxed text-[#ECEAE4]">
                        {character.factSheet}
                      </p>
                    </div>

                    {character.traits.length > 0 ? (
                      <div>
                        <p className="text-[11px] font-semibold text-[#949BA8]">
                          Ciri Utama
                        </p>
                        <ul className="mt-1.5 flex flex-wrap gap-1.5">
                          {character.traits.map((trait) => (
                            <li
                              key={trait}
                              className="rounded-md border border-[#2B303C] bg-[#111318] px-2.5 py-1 text-xs font-semibold text-[#B8BDC8]"
                            >
                              {trait}
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null}

                    <div className="rounded-lg border border-[#2B303C] bg-[#111318] px-3 py-2.5">
                      <p className="text-[11px] font-semibold text-[#949BA8]">
                        Alias yang Diterima Fuzzy Match
                      </p>
                      <p className="mt-1 text-xs font-semibold leading-relaxed text-[#CFA861]">
                        {character.aliases.length > 0
                          ? character.aliases.join(", ")
                          : "-"}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Out-of-Box Floating Action Bar Beneath the Card Pop-Up */}
      <div
        ref={controlsRef}
        onClick={(e) => e.stopPropagation()}
        className="relative z-10 flex flex-wrap items-center justify-center gap-2.5 will-change-[transform,opacity]"
      >
        <button
          type="button"
          onClick={handleToggleFace}
          className="min-h-[42px] rounded-lg border border-[#5E4E2E] bg-[#181B22] px-5 text-xs font-semibold text-[#CFA861] transition-colors hover:bg-[#CFA861] hover:text-[#121318]"
        >
          {showingCardFront ? "Lihat Detail" : "Lihat Sisi Kartu"}
        </button>
        <button
          type="button"
          onClick={triggerClose}
          className="min-h-[42px] rounded-lg border border-[#2B303C] bg-[#181B22] px-5 text-xs font-semibold text-[#ECEAE4] transition-colors hover:border-[#4A5366] hover:bg-[#1F232C]"
        >
          Tutup
        </button>
      </div>
    </div>
  );
}
