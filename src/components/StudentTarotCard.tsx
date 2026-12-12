"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  PREVIEW_CHARACTERS,
  type MediaType,
  type PreviewCharacter,
} from "@/data/preview-data";
import { EyeHiddenIcon, HeartLifeIcon, PortraitFrameIcon } from "./Icons";

interface SealedCardProps {
  ownerName: string;
  livesRemaining?: number;
  maxLives?: number;
  size?: "xs" | "sm" | "md" | "lg";
  hideHeader?: boolean;
}

/**
 * Minecraft-style crisp pixel-art heart row for player life indicators.
 */
export function PixelHeartRow({
  lives,
  maxLives,
  sizePx = 13,
}: {
  lives: number;
  maxLives: number;
  sizePx?: number;
}) {
  if (maxLives <= 0) {
    return (
      <span className="rounded bg-[#41DFB3]/18 px-1.5 py-0.5 text-[10px] font-extrabold text-[#41DFB3]">
        Bebas
      </span>
    );
  }
  const safeLives = Math.max(0, lives);
  return (
    <span
      className="inline-flex items-center gap-0.5"
      aria-label={`${safeLives} dari ${maxLives} nyawa tersisa`}
    >
      {Array.from({ length: maxLives }).map((_, idx) => {
        const filled = idx < safeLives;
        const fill = filled ? "#E03C4B" : "#283147";
        const border = filled ? "#111829" : "#151c2b";
        const shine = filled ? "#FFD6DB" : "#3a4563";
        return (
          <svg
            key={idx}
            viewBox="0 0 9 8"
            width={sizePx}
            height={Math.round(sizePx * 0.9)}
            aria-hidden="true"
            shapeRendering="crispEdges"
          >
            <path
              d="M1 0h2v1h1v1h1V1h1V0h2v1h1v3H8v1H7v1H6v1H5v1H4V7H3V6H2V5H1V4H0V1h1V0z"
              fill={border}
            />
            <path
              d="M1 1h2v1h1v1h1V2h1V1h2v3H7v1H6v1H5v1H4V6H3V5H2V4H1V1z"
              fill={fill}
            />
            <rect x="2" y="2" width="1" height="1" fill={shine} />
          </svg>
        );
      })}
    </span>
  );
}

const CARD_WIDTH: Record<"xs" | "sm" | "md" | "lg", string> = {
  xs: "w-[136px] sm:w-[148px]",
  sm: "w-[188px] sm:w-[206px]",
  md: "w-[232px] sm:w-[248px]",
  lg: "w-[264px] sm:w-[286px]",
};

/**
 * Full-art TCG collector card back (5:7 portrait ratio)
 * for the player's fully anonymous secret identity.
 */
export function SealedIdentityCard({
  ownerName,
  livesRemaining,
  maxLives,
  size = "md",
  hideHeader = false,
}: SealedCardProps) {
  if (hideHeader) {
    return (
      <div className="mx-auto flex w-full flex-col items-center select-none">
        <div className="tcg-back-frame relative aspect-[5/7] w-full rounded-[13px] p-[2.5px] shadow-[0_10px_24px_rgba(0,0,0,0.48)] transition-transform duration-200 hover:-translate-y-1">
          <div className="tarot-seal-surface relative flex h-full w-full flex-col items-center justify-between overflow-hidden rounded-[10.5px] border border-[#F0C457]/65 px-2 py-2.5 text-center text-[#F6F3EC]">
            <span className="h-1 w-6 rounded-full bg-[#F0C457]/35" />
            <div className="flex flex-col items-center">
              <p className="font-display text-lg font-extrabold leading-none tracking-wider text-[#F0C457] sm:text-xl">
                ???
              </p>
              <p className="mt-1 text-[10px] font-semibold text-[#C4CADB]">
                Tersegel
              </p>
            </div>
            <span className="w-full truncate border-t border-[#F0C457]/25 pt-1.5 text-[10.5px] font-extrabold text-[#F6F3EC]">
              Kartumu
            </span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`mx-auto flex flex-col items-center ${
        hideHeader ? "w-full" : CARD_WIDTH[size]
      }`}
    >
      <div className="tcg-back-frame relative aspect-[5/7] w-full rounded-[16px] p-[6px] transition-transform duration-300 hover:-translate-y-1">
        <div className="tarot-seal-surface relative flex h-full w-full flex-col justify-between overflow-hidden rounded-[11px] border border-[#F0C457]/75 p-3 text-[#F6F3EC]">
          <div className="flex items-center justify-between">
            <span className="font-display text-[10px] font-bold uppercase tracking-[0.14em] text-[#F0C457]">
              Isekai TCG
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-[#0D111C]/90 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide text-[#F6F3EC]">
              <EyeHiddenIcon className="h-2.5 w-2.5 text-[#F0C457]" />
              Secret
            </span>
          </div>

          <div className="relative flex flex-1 flex-col items-center justify-center text-center">
            <div className="flex h-20 w-20 items-center justify-center rounded-full border-2 border-[#F0C457] bg-[#0D111C]/90 shadow-[0_10px_24px_rgba(0,0,0,0.45)]">
              <div className="flex h-14 w-14 items-center justify-center rounded-full border border-dashed border-[#F0C457]/75 bg-[#1B2B52]">
                <span className="font-display text-3xl font-extrabold text-[#F7D57B]">
                  ?
                </span>
              </div>
            </div>
            <p className="mt-2.5 font-display text-xl font-extrabold tracking-widest text-[#F6F3EC]">
              ???
            </p>
            <p className="mt-0.5 text-[11px] font-medium text-[#C4CADB]">
              Who is this kids??
            </p>
          </div>

          <div className="flex items-center justify-between border-t border-[#F0C457]/30 pt-2">
            <span className="max-w-[75%] truncate text-[11px] font-bold text-[#F7D57B]">
              {ownerName}
            </span>
            <span className="font-display text-[10px] font-bold text-[#C4CADB]">
              ISU
            </span>
          </div>
        </div>
      </div>

      {typeof livesRemaining === "number" && typeof maxLives === "number" ? (
        <div
          className="mt-2.5 flex items-center gap-1.5 rounded-full bg-[#0D111C]/85 px-3 py-1 text-[11px] font-medium tabular-nums ring-1 ring-white/15"
          aria-label={`${livesRemaining} dari ${maxLives} nyawa tersisa`}
        >
          <span className="text-[#C4CADB]">Nyawa</span>
          {maxLives > 0 ? (
            <span className="flex items-center gap-1">
              {Array.from({ length: maxLives }).map((_, idx) => {
                const active = idx < livesRemaining;
                return (
                  <HeartLifeIcon
                    key={idx}
                    filled={active}
                    className={`h-3.5 w-3.5 ${
                      active ? "text-[#F47C87]" : "text-[#667AA8]"
                    }`}
                  />
                );
              })}
            </span>
          ) : (
            <span className="font-bold text-[#41DFB3]">Bebas</span>
          )}
        </div>
      ) : null}
    </div>
  );
}

interface RevealedCardProps {
  ownerName?: string;
  assignedBy?: string;
  character: PreviewCharacter;
  onInspectFacts?: (
    originRect?: DOMRect,
    sourceEl?: HTMLElement | null
  ) => void;
  inspectOnCardClick?: boolean;
  disableMarquee?: boolean;
  highlightSelected?: boolean;
  isActiveTurn?: boolean;
  finishedRank?: number;
  playerStatus?: "active" | "solved" | "forfeit" | "eliminated";
  neutralIdleBorder?: boolean;
  hideOwnerHeader?: boolean;
  size?: "xs" | "sm" | "md" | "lg";
}

const FULL_ART_BACKDROP: Record<
  MediaType,
  {
    artGradient: string;
    orbBg: string;
  }
> = {
  Game: {
    artGradient:
      "radial-gradient(circle at 65% 28%, rgba(104, 164, 230, 0.42), transparent 55%), linear-gradient(160deg, #16294B 0%, #233E6E 45%, #111A30 100%)",
    orbBg: "#2557A7",
  },
  Streamer: {
    artGradient:
      "radial-gradient(circle at 65% 28%, rgba(92, 194, 232, 0.42), transparent 55%), linear-gradient(160deg, #0E2F3D 0%, #19536A 45%, #0D1E28 100%)",
    orbBg: "#0D7087",
  },
  Meme: {
    artGradient:
      "radial-gradient(circle at 65% 28%, rgba(240, 196, 87, 0.42), transparent 55%), linear-gradient(160deg, #3B2B11 0%, #5E4318 45%, #1F170B 100%)",
    orbBg: "#9A660A",
  },
  Anime: {
    artGradient:
      "radial-gradient(circle at 65% 28%, rgba(168, 140, 232, 0.42), transparent 55%), linear-gradient(160deg, #271E42 0%, #433273 45%, #171229 100%)",
    orbBg: "#57409E",
  },
};

/**
 * Full-Art Pokémon TCG (Illustration Rare style) portrait card (5:7):
 * - Full-bleed character artwork covering the entire card
 * - Text overlaid cleanly on top & bottom dark scrims for guaranteed WCAG AA contrast
 * - No top-left category pill: pure focus on Character Name + Rating/Kanji orb
 * - Full character name pops up cleanly on hover/focus when truncated
 * - Friendly rounded typography (M PLUS Rounded 1c) for lore & traits
 */
export function RevealedIdentityCard({
  ownerName,
  assignedBy,
  character,
  onInspectFacts,
  inspectOnCardClick = false,
  disableMarquee = false,
  highlightSelected = false,
  isActiveTurn = false,
  finishedRank,
  playerStatus,
  neutralIdleBorder = false,
  hideOwnerHeader = false,
  size = "md",
}: RevealedCardProps) {
  const palette = FULL_ART_BACKDROP[character.mediaType];
  const aniMatch = character.id.match(/^ani-(\d+)$/);
  const catalogNum =
    PREVIEW_CHARACTERS.findIndex((c) => c.id === character.id) + 1;
  const formattedNum = aniMatch
    ? `#${aniMatch[1]}`
    : catalogNum > 0
      ? `${String(catalogNum).padStart(2, "0")}/${PREVIEW_CHARACTERS.length}`
      : "DB";

  const isMini = size === "xs";
  const isTabletopMini = isMini && hideOwnerHeader;
  const isCompact = size === "sm" || size === "xs";
  const canClickCard = Boolean(onInspectFacts && (isTabletopMini || inspectOnCardClick));
  const cardFrameRef = useRef<HTMLDivElement | null>(null);
  const nameContainerRef = useRef<HTMLDivElement | null>(null);
  const nameTextRef = useRef<HTMLSpanElement | null>(null);
  const [overflowPx, setOverflowPx] = useState(0);

  useEffect(() => {
    if (disableMarquee) {
      setOverflowPx(0);
      return;
    }
    const measure = () => {
      const container = nameContainerRef.current;
      const textEl = nameTextRef.current;
      if (!container || !textEl) return;
      const diff = Math.ceil(textEl.scrollWidth - container.clientWidth);
      setOverflowPx(diff > 2 ? diff + 6 : 0);
    };

    measure();
    const raf = requestAnimationFrame(measure);
    window.addEventListener("resize", measure);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", measure);
    };
  }, [character.name, size, disableMarquee]);

  const hasOverflow = overflowPx > 0;
  const marqueeStyle = hasOverflow
    ? ({
        "--marquee-shift": `-${overflowPx}px`,
        "--marquee-duration": `${Math.max(1.2, Math.min(3.6, overflowPx / 38)).toFixed(2)}s`,
      } as React.CSSProperties)
    : undefined;

  return (
    <div
      className={`group/card relative mx-auto flex flex-col items-center ${
        hideOwnerHeader ? "w-full" : CARD_WIDTH[size]
      }`}
    >
      {ownerName && !hideOwnerHeader ? (
        <div className="mb-1.5 flex w-full flex-col items-center text-center">
          <div className="flex max-w-full items-center justify-center gap-1">
            <p
              className={`truncate font-bold text-[#F6F3EC] ${
                isMini ? "text-[11px]" : "text-xs"
              }`}
            >
              {ownerName}
            </p>
            {isActiveTurn ? (
              <span className="shrink-0 rounded-full bg-[#F0C457] px-1.5 py-[1px] text-[9px] font-extrabold text-[#0D111C]">
                Bertanya
              </span>
            ) : null}
            {typeof finishedRank === "number" ? (
              <span className="shrink-0 rounded-full bg-[#41DFB3] px-1.5 py-[1px] text-[9px] font-extrabold text-[#0B1512]">
                #{finishedRank}
              </span>
            ) : null}
          </div>
          {assignedBy && !isMini ? (
            <p className="truncate text-[11px] text-[#C4CADB]">
              dari {assignedBy}
            </p>
          ) : null}
        </div>
      ) : null}

      {/* Outer Metallic Foil Bevel Frame */}
      <div
        ref={cardFrameRef}
        tabIndex={0}
        role={canClickCard ? "button" : undefined}
        onClick={
          canClickCard
            ? () =>
                onInspectFacts?.(
                  cardFrameRef.current?.getBoundingClientRect(),
                  cardFrameRef.current
                )
            : undefined
        }
        onKeyDown={
          canClickCard
            ? (e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onInspectFacts?.(
                    cardFrameRef.current?.getBoundingClientRect(),
                    cardFrameRef.current
                  );
                }
              }
            : undefined
        }
        title={
          canClickCard
            ? `${character.name} (${character.origin}) — Klik untuk Fact Sheet`
            : character.name
        }
        aria-label={`${character.name}, ${character.mediaType} ${character.origin}, Rating ${character.previewRating}`}
        className={`${
          highlightSelected || isActiveTurn
            ? "tcg-gold-frame"
            : playerStatus === "solved"
              ? "bg-[#41DFB3]/70"
              : playerStatus === "forfeit" || playerStatus === "eliminated"
                ? "bg-[#F47C87]/55 opacity-65 grayscale-[35%]"
                : neutralIdleBorder
                  ? "bg-white/25"
                  : "tcg-silver-frame"
        } ${
          canClickCard
            ? "cursor-pointer hover:ring-2 hover:ring-[#F0C457]/75"
            : ""
        } card-cq relative aspect-[5/7] w-full shadow-[0_10px_22px_rgba(0,0,0,0.42)] transition-transform duration-300 ease-out group-hover/card:-translate-y-1.5 ${
          isMini ? "rounded-[13px] p-[2.5px]" : "rounded-[16px] p-[6px]"
        }`}
      >
        {/* Full-Card Edge-to-Edge Artwork Canvas */}
        <div
          style={{ background: palette.artGradient }}
          className={`relative flex h-full w-full flex-col justify-between overflow-hidden text-[#F6F3EC] ${
            isMini ? "rounded-[10px]" : "rounded-[11px]"
          }`}
        >
          {typeof finishedRank === "number" ? (
            <span className="card-stamp-fluid absolute left-1 top-1 z-20 inline-flex items-center truncate rounded bg-[#41DFB3] font-black text-[#091512] shadow">
              JUARA #{finishedRank}
            </span>
          ) : playerStatus === "forfeit" || playerStatus === "eliminated" ? (
            <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#090d16]/55 px-1">
              <span className="card-stamp-fluid inline-flex items-center justify-center truncate rounded bg-[#F47C87] font-black text-[#0d111c] shadow">
                {playerStatus === "forfeit" ? "MENYERAH" : "ELIMINASI"}
              </span>
            </div>
          ) : null}
          {/* Full-bleed Character Portrait Image (or stylized full-card art placeholder in preview) */}
          {character.imageUrl ? (
            <img
              src={character.imageUrl}
              alt={character.name}
              width={280}
              height={392}
              className="absolute inset-0 h-full w-full object-cover object-top"
            />
          ) : isTabletopMini ? (
            <div
              aria-hidden="true"
              className="absolute inset-x-1.5 top-1.5 bottom-[36%] flex flex-col items-center justify-center rounded-[8px] border border-white/10 bg-[#0B101D]/75 px-1"
            >
              <span
                style={{ color: character.crestTone }}
                className="font-display text-2xl font-extrabold leading-none drop-shadow"
              >
                {character.kanjiMark}
              </span>
              <span className="mt-1 truncate text-[9px] font-semibold text-[#C4CADB]">
                {character.mediaType === "Streamer"
                  ? "VTuber"
                  : character.mediaType}
              </span>
            </div>
          ) : (
            <div
              aria-hidden="true"
              className="tcg-holo-sheen absolute inset-0 flex flex-col items-center justify-center"
            >
              <span
                style={{ color: character.crestTone }}
                className={`pointer-events-none select-none font-display font-extrabold leading-none opacity-[0.16] ${
                  isMini ? "text-[92px]" : "text-[138px]"
                }`}
              >
                {character.kanjiMark}
              </span>
              <div
                className={`absolute inset-0 flex flex-col items-center justify-center ${
                  isMini ? "pb-4" : "pb-8"
                }`}
              >
                <div
                  style={{
                    borderColor: character.crestTone,
                    color: character.crestTone,
                  }}
                  className={`flex items-center justify-center rounded-full border-2 bg-[#0B0F1A]/60 shadow-[0_8px_24px_rgba(0,0,0,0.4)] ${
                    isMini ? "h-11 w-11" : "h-16 w-16"
                  }`}
                >
                  <span
                    className={`font-display font-extrabold ${
                      isMini ? "text-xl" : "text-3xl"
                    }`}
                  >
                    {character.kanjiMark}
                  </span>
                </div>
                {!isMini ? (
                  <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-[#0B0F1A]/75 px-2.5 py-0.5 text-[10px] font-medium text-[#F6F3EC] ring-1 ring-white/15">
                    <PortraitFrameIcon className="h-3 w-3 text-[#F0C457]" />
                    Full-Art API Portrait
                  </span>
                ) : null}
              </div>
            </div>
          )}

          {/* Top Dark Scrim for Guaranteed Contrast Over Any Full-Art Image */}
          {!isTabletopMini ? (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-[36%] bg-gradient-to-b from-[#090D18]/92 via-[#090D18]/60 to-transparent"
            />
          ) : null}

          {/* Bottom Dark Scrim for Guaranteed Contrast Over Any Full-Art Image */}
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-x-0 bottom-0 ${
              isTabletopMini
                ? character.imageUrl
                  ? "h-[52%] bg-gradient-to-t from-[#090D18]/96 via-[#090D18]/80 to-transparent"
                  : "h-[36%] bg-[#090D18]/85"
                : "h-[56%] bg-gradient-to-t from-[#090D18]/96 via-[#090D18]/84 to-transparent"
            }`}
          />

          {isTabletopMini ? (
            <>
              <div className="relative z-10 flex justify-end p-1.5">
                {character.imageUrl ? (
                  <span
                    style={{ backgroundColor: palette.orbBg }}
                    className="flex h-4 w-4 items-center justify-center rounded-full border border-white/75 font-display text-[8px] font-bold text-white shadow-sm"
                    title={character.categoryLabel}
                  >
                    {character.kanjiMark}
                  </span>
                ) : null}
              </div>
              <div className="relative z-10 px-2 pb-1.5 text-left">
                <div
                  ref={nameContainerRef}
                  className={`min-w-0 overflow-hidden whitespace-nowrap ${
                    hasOverflow ? "tcg-name-fade" : ""
                  }`}
                >
                  <h3 className="font-display text-[11px] font-extrabold leading-tight text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
                    <span
                      ref={nameTextRef}
                      data-overflow={hasOverflow ? "true" : "false"}
                      style={marqueeStyle}
                      className="tcg-name-track"
                    >
                      {character.name}
                    </span>
                  </h3>
                </div>
                <p className="mt-0.5 truncate text-[9px] font-medium leading-tight text-[#C4CADB]">
                  {character.origin}
                </p>
              </div>
            </>
          ) : (
            <>
              {/* 1. TOP OVERLAY: Character Name (Hover-Only Running Text if overflowing) + RT Orb */}
              <div className={`relative z-10 ${isMini ? "px-2 pt-2" : "px-2.5 pt-2.5"}`}>
            <div className="flex items-center justify-between gap-1">
              <div
                ref={nameContainerRef}
                className={`min-w-0 flex-1 overflow-hidden whitespace-nowrap ${
                  hasOverflow ? "tcg-name-fade" : ""
                }`}
              >
                <h3
                  className={`font-display font-extrabold leading-tight text-[#FFFFFF] drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)] ${
                    isMini
                      ? "text-[12px]"
                      : isCompact
                        ? "text-[14px]"
                        : "text-[16px]"
                  }`}
                >
                  <span
                    ref={nameTextRef}
                    data-overflow={hasOverflow ? "true" : "false"}
                    style={marqueeStyle}
                    className="tcg-name-track"
                  >
                    {character.name}
                  </span>
                </h3>
              </div>

              <div className="flex shrink-0 items-center gap-0.5">
                {!isMini ? (
                  <span className="text-[9px] font-bold uppercase text-[#C4CADB]">
                    RT
                  </span>
                ) : null}
                <span
                  className={`font-display font-extrabold leading-none tabular-nums text-[#F7D57B] ${
                    isMini
                      ? "text-[11px]"
                      : isCompact
                        ? "text-[13px]"
                        : "text-[15px]"
                  }`}
                >
                  {character.previewRating}
                </span>
                <span
                  style={{ backgroundColor: palette.orbBg }}
                  className={`flex items-center justify-center rounded-full border border-white/80 font-display font-bold text-white shadow-sm ${
                    isMini ? "h-4 w-4 text-[8px]" : "h-4.5 w-4.5 text-[9px]"
                  }`}
                  title={character.categoryLabel}
                >
                  {character.kanjiMark}
                </span>
              </div>
            </div>

            {!isMini ? (
              <div className="mt-1 flex justify-end">
                <span className="max-w-[82%] truncate rounded-full bg-[#090D18]/85 px-2 py-[2px] text-[9.5px] font-bold text-[#F7D57B] ring-1 ring-[#F0C457]/55">
                  {character.origin}
                </span>
              </div>
            ) : null}
          </div>

          {/* 2. BOTTOM OVERLAY: Friendly Rounded Lore / Ciri + Collector Footer */}
          <div className={`relative z-10 ${isMini ? "px-2 pb-2" : "px-2.5 pb-2.5"}`}>
            {isMini ? (
              <>
                <p className="truncate text-[10px] font-bold text-[#F6F3EC]">
                  {character.traits[0]}
                </p>
                <div className="mt-1 flex items-center justify-between gap-1 border-t border-white/15 pt-1">
                  <span className="truncate rounded-full bg-white/12 px-1.5 py-[1px] text-[8.5px] font-bold text-[#F7D57B]">
                    {character.origin}
                  </span>
                </div>
              </>
            ) : (
              <>
                <div className="flex items-center gap-1.5">
                  <span className="shrink-0 rounded-full bg-[#B42336] px-2 py-[1px] text-[8.5px] font-bold uppercase tracking-wide text-white">
                    Ciri
                  </span>
                  <span
                    className={`truncate font-bold leading-snug text-[#F6F3EC] ${
                      isCompact ? "text-[11px]" : "text-[12px]"
                    }`}
                  >
                    {character.traits[0]}
                  </span>
                </div>

                <p
                  className={`mt-1 leading-relaxed text-[#E3E7F2] ${
                    isCompact
                      ? "line-clamp-2 text-[10.5px]"
                      : "line-clamp-3 text-[11.5px]"
                  }`}
                >
                  {isCompact
                    ? character.traits.slice(1).join(" · ") ||
                      character.factSheet
                    : character.factSheet}
                </p>

                <div className="mt-2 flex items-center justify-between gap-1.5 border-t border-white/15 pt-1.5">
                  <span className="text-[9px] font-bold text-[#C4CADB] tabular-nums">
                    ISU {formattedNum}
                  </span>
                  <span className="truncate rounded-full bg-white/12 px-2 py-[1px] text-[9px] font-bold text-[#F7D57B]">
                    {character.mediaType} · {character.origin}
                  </span>
                </div>
              </>
            )}
              </div>
            </>
          )}
        </div>
      </div>

      {onInspectFacts && !isTabletopMini && !inspectOnCardClick ? (
        <button
          type="button"
          onClick={() =>
            onInspectFacts(
              cardFrameRef.current?.getBoundingClientRect(),
              cardFrameRef.current
            )
          }
          className={`w-full rounded-full bg-[#0D111C]/85 font-bold text-[#F6F3EC] ring-1 ring-white/20 transition-all hover:bg-[#F0C457] hover:text-[#0D111C] hover:ring-[#F0C457] ${
            isMini
              ? "mt-1.5 min-h-[34px] px-2 py-1 text-[10.5px]"
              : "mt-2.5 min-h-[38px] px-3 py-1.5 text-xs"
          }`}
        >
          Fact Sheet
        </button>
      ) : null}
    </div>
  );
}

export function CharacterThumb({
  character,
  size = "md",
}: {
  character: PreviewCharacter;
  size?: "sm" | "md";
}) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [character.imageUrl]);

  const boxClass =
    size === "sm"
      ? "h-9 w-9 rounded-xl text-sm"
      : "h-14 w-11 rounded-xl text-lg";

  return (
    <span
      style={{ color: character.crestTone }}
      className={`relative flex shrink-0 items-center justify-center overflow-hidden bg-[var(--bg-canvas)]/90 font-display font-extrabold ring-1 ring-white/14 ${boxClass}`}
    >
      {character.imageUrl && !imgFailed ? (
        <img
          src={character.imageUrl}
          alt={character.name}
          width={size === "sm" ? 36 : 44}
          height={size === "sm" ? 36 : 56}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover object-top"
        />
      ) : (
        character.kanjiMark
      )}
    </span>
  );
}

const BANNER_TYPE_BADGE: Record<
  PreviewCharacter["category"],
  { code: string; color: string }
> = {
  "anime-japan": { code: "ANIME", color: "#68B5F0" },
  "game-anime": { code: "GAME", color: "#F0C457" },
  vtuber: { code: "VTUBER", color: "#41DFB3" },
  "meme-anime": { code: "ANIME", color: "#68B5F0" },
};

/**
 * Wide full-bleed mappool-style character picker tile:
 * Character art fades smoothly on the right (focused on upper face),
 * dark left scrim guarantees crisp text readability, and top-right displays
 * a color-coded type code (ANIME / GAME / VTUBER / MEME).
 */
export function CharacterBannerTile({
  character,
  selected,
  onSelect,
}: {
  character: PreviewCharacter;
  selected: boolean;
  onSelect: () => void;
}) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [character.imageUrl]);

  const badge =
    BANNER_TYPE_BADGE[character.category] ?? BANNER_TYPE_BADGE["anime-japan"];

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={`group relative flex min-h-[86px] w-full flex-col justify-between overflow-hidden rounded-2xl bg-[#0C111E] px-4 py-3 text-left transition-all motion-reduce:transition-none ${
        selected
          ? "ring-2 ring-[#F0C457] shadow-[0_0_0_1px_rgba(240,196,87,0.35),0_10px_24px_rgba(0,0,0,0.45)]"
          : "ring-1 ring-white/14 hover:ring-white/35"
      }`}
    >
      {/* Right-aligned full-bleed character artwork with soft left feather */}
      {character.imageUrl && !imgFailed ? (
        <span
          aria-hidden="true"
          style={{
            maskImage:
              "linear-gradient(to right, transparent 0%, rgba(0,0,0,0.8) 38%, black 100%)",
            WebkitMaskImage:
              "linear-gradient(to right, transparent 0%, rgba(0,0,0,0.8) 38%, black 100%)",
          }}
          className="pointer-events-none absolute inset-y-0 right-0 w-[68%] overflow-hidden"
        >
          <img
            src={character.imageUrl}
            alt=""
            width={240}
            height={96}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="h-full w-full object-cover object-[50%_20%] opacity-85 transition-transform duration-300 group-hover:scale-105 group-hover:opacity-100 motion-reduce:transition-none motion-reduce:group-hover:scale-100"
          />
        </span>
      ) : (
        <span
          aria-hidden="true"
          style={{ color: character.crestTone }}
          className="pointer-events-none absolute -right-1 top-1/2 -translate-y-1/2 select-none font-display text-6xl font-extrabold opacity-15"
        >
          {character.kanjiMark}
        </span>
      )}

      {/* Left-to-right readability scrim */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0C111E] via-[#0C111E]/80 to-[#0C111E]/25"
      />

      {/* Top row: Series origin on left + Type Code badge on top-right */}
      <span className="relative z-10 flex items-start justify-between gap-2">
        <span className="min-w-0 truncate text-[11px] font-semibold text-[#C4CADB]">
          {character.origin}
        </span>
        <span
          style={{ color: badge.color }}
          className="shrink-0 rounded-md bg-[#0A0E19]/75 px-2 py-0.5 font-display text-xs font-extrabold tracking-wider ring-1 ring-white/10 drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)]"
        >
          {badge.code}
        </span>
      </span>

      {/* Middle + bottom: Character Name + Rating / Trait */}
      <span className="relative z-10 mt-1 block max-w-[78%]">
        <span className="block truncate font-display text-base font-extrabold leading-tight text-[#FFFFFF] drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)]">
          {character.name}
        </span>
        <span className="mt-1 flex items-center gap-2 text-[11px] font-semibold text-[#D6DCEB]/90">
          <span className="tabular-nums text-[#F0C457]">
            RT {character.previewRating}
          </span>
          {character.traits[0] ? (
            <>
              <span className="text-white/30">·</span>
              <span className="truncate">{character.traits[0]}</span>
            </>
          ) : null}
        </span>
      </span>
    </button>
  );
}
