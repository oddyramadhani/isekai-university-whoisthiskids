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
 * Crisp pixel/tactical heart pips for player life indicators.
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
      <span className="rounded-sm bg-[#18E299]/18 px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase text-[#18E299]">
        FREE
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
        const fill = filled ? "#FF3355" : "#252D40";
        const border = filled ? "#0B0C10" : "#151924";
        const shine = filled ? "#FFD1D9" : "#38435E";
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
 * Tactical Classified Card Back (5:7 portrait ratio)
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
      <div className="mx-auto flex w-full select-none flex-col items-center">
        <div className="tcg-back-frame esports-chamfer-sm relative aspect-[5/7] w-full p-[2px] shadow-[0_10px_24px_rgba(0,0,0,0.55)] transition-transform duration-200 hover:-translate-y-1">
          <div className="tarot-seal-surface esports-chamfer-sm relative flex h-full w-full flex-col items-center justify-between overflow-hidden border border-[#2979FF]/60 px-1.5 py-2 text-center text-[#F4F6FA]">
            <span className="h-1 w-5 rounded-full bg-[#2979FF]/50" />
            <div className="flex flex-col items-center">
              <p className="font-mono text-sm font-black leading-none tracking-widest text-[#2979FF] sm:text-base">
                ???
              </p>
              <p className="mt-1 font-mono text-[9px] font-bold uppercase tracking-wider text-[#9BA7C2]">
                Sealed
              </p>
            </div>
            <span className="w-full truncate border-t border-[#2979FF]/30 pt-1 font-mono text-[9.5px] font-extrabold uppercase text-[#F4F6FA]">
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
      <div className="tcg-back-frame esports-chamfer relative aspect-[5/7] w-full p-[3px] transition-transform duration-200 hover:-translate-y-1">
        <div className="tarot-seal-surface esports-chamfer relative flex h-full w-full flex-col justify-between overflow-hidden border border-[#2979FF]/55 p-3 text-[#F4F6FA]">
          <div className="flex items-center justify-between border-b border-[#2979FF]/25 pb-1.5">
            <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-[#2979FF]">
              ISU // CLASSIFIED
            </span>
            <span className="inline-flex items-center gap-1 rounded-sm bg-[#FF3355]/20 px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase text-[#FF3355] ring-1 ring-[#FF3355]/45">
              <EyeHiddenIcon className="h-2.5 w-2.5" />
              LOCKED
            </span>
          </div>

          <div className="relative flex flex-1 flex-col items-center justify-center text-center">
            <div className="esports-chamfer-sm flex h-20 w-20 items-center justify-center border border-[#2979FF] bg-[#0B0C10]/90 shadow-[0_10px_24px_rgba(0,0,0,0.5)]">
              <div className="flex h-14 w-14 items-center justify-center border border-dashed border-[#2979FF]/70 bg-[#141D33]">
                <span className="font-display text-3xl text-[#2979FF]">?</span>
              </div>
            </div>
            <p className="mt-2.5 font-mono text-lg font-extrabold tracking-[0.2em] text-[#F4F6FA]">
              [ ??? ]
            </p>
            <p className="mt-0.5 text-[11px] font-semibold uppercase tracking-wider text-[#9BA7C2]">
              Target Rahasia
            </p>
          </div>

          <div className="flex items-center justify-between border-t border-[#2979FF]/25 pt-1.5">
            <span className="max-w-[75%] truncate text-[11px] font-bold text-[#F4F6FA]">
              {ownerName}
            </span>
            <span className="font-mono text-[10px] font-bold text-[#2979FF]">
              UNIT-01
            </span>
          </div>
        </div>
      </div>

      {typeof livesRemaining === "number" && typeof maxLives === "number" ? (
        <div
          className="mt-2 flex items-center gap-1.5 rounded-sm border border-[#2B354B] bg-[#0F131D] px-3 py-1 font-mono text-[11px] font-bold tabular-nums"
          aria-label={`${livesRemaining} dari ${maxLives} nyawa tersisa`}
        >
          <span className="text-[#9BA7C2]">HP</span>
          {maxLives > 0 ? (
            <span className="flex items-center gap-1">
              {Array.from({ length: maxLives }).map((_, idx) => {
                const active = idx < livesRemaining;
                return (
                  <HeartLifeIcon
                    key={idx}
                    filled={active}
                    className={`h-3.5 w-3.5 ${
                      active ? "text-[#FF3355]" : "text-[#323C54]"
                    }`}
                  />
                );
              })}
            </span>
          ) : (
            <span className="font-bold text-[#18E299]">FREE</span>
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
    accentHex: string;
    code: string;
  }
> = {
  Game: {
    artGradient:
      "radial-gradient(circle at 60% 28%, rgba(255, 200, 59, 0.24), transparent 58%), linear-gradient(160deg, #151B2A 0%, #1E2840 50%, #0D1018 100%)",
    accentHex: "#FFC83B",
    code: "GME",
  },
  Streamer: {
    artGradient:
      "radial-gradient(circle at 60% 28%, rgba(24, 226, 153, 0.24), transparent 58%), linear-gradient(160deg, #0E1F28 0%, #14323E 50%, #0B1218 100%)",
    accentHex: "#18E299",
    code: "VTB",
  },
  Meme: {
    artGradient:
      "radial-gradient(circle at 60% 28%, rgba(255, 51, 85, 0.24), transparent 58%), linear-gradient(160deg, #24131D 0%, #381B2B 50%, #120B10 100%)",
    accentHex: "#FF3355",
    code: "MEM",
  },
  Anime: {
    artGradient:
      "radial-gradient(circle at 60% 28%, rgba(41, 121, 255, 0.26), transparent 58%), linear-gradient(160deg, #111A30 0%, #1A2B4E 50%, #0B0F1A 100%)",
    accentHex: "#2979FF",
    code: "ANM",
  },
};

const CATALOG_INDEX_MAP = new Map<string, number>(
  PREVIEW_CHARACTERS.map((c, idx) => [c.id, idx + 1])
);

/**
 * VCT x Endfield Tactical Esports Character Card (5:7):
 * - Dedicated top plated header bar (Name + RT score + type crest) ABOVE portrait
 * - Unobstructed full-bleed portrait window in center (zero muddy dual scrims hiding face)
 * - Clean plated dossier bar BELOW portrait (Origin + primary trait)
 * - No dead keyboard tabIndex on non-interactive wrapper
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
  const aniMatch = character.id.match(/^ani(?:list)?-(\d+)$/);
  const catalogNum = CATALOG_INDEX_MAP.get(character.id) ?? 0;
  const formattedNum = aniMatch
    ? `#${aniMatch[1]}`
    : catalogNum > 0
      ? `${String(catalogNum).padStart(2, "0")}/${PREVIEW_CHARACTERS.length}`
      : "DB";

  const isMini = size === "xs";
  const isTabletopMini = isMini && hideOwnerHeader;
  const isCompact = size === "sm" || size === "xs";
  const canClickCard = Boolean(
    onInspectFacts && (isTabletopMini || inspectOnCardClick)
  );
  const [imgFailed, setImgFailed] = useState(false);
  const cardFrameRef = useRef<HTMLDivElement | null>(null);
  const nameContainerRef = useRef<HTMLDivElement | null>(null);
  const nameTextRef = useRef<HTMLSpanElement | null>(null);
  const [overflowPx, setOverflowPx] = useState(0);

  useEffect(() => {
    setImgFailed(false);
  }, [character.imageUrl]);

  useEffect(() => {
    if (disableMarquee) {
      setOverflowPx(0);
      return;
    }
    const container = nameContainerRef.current;
    const textEl = nameTextRef.current;
    if (!container || !textEl) return;

    const measure = () => {
      const diff = Math.ceil(textEl.scrollWidth - container.clientWidth);
      setOverflowPx(diff > 2 ? diff + 6 : 0);
    };

    measure();
    if (typeof ResizeObserver !== "undefined") {
      const ro = new ResizeObserver(measure);
      ro.observe(container);
      return () => ro.disconnect();
    }
  }, [character.name, size, disableMarquee]);

  const hasOverflow = overflowPx > 0;
  const marqueeStyle = hasOverflow
    ? ({
        "--marquee-shift": `-${overflowPx}px`,
        "--marquee-duration": `${Math.max(1.2, Math.min(3.4, overflowPx / 38)).toFixed(2)}s`,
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
          <div className="flex max-w-full items-center justify-center gap-1.5">
            <p
              className={`truncate font-bold text-[#F4F6FA] ${
                isMini ? "text-[11px]" : "text-xs"
              }`}
            >
              {ownerName}
            </p>
            {isActiveTurn ? (
              <span className="shrink-0 rounded-sm bg-[#FF3355] px-1.5 py-[1px] font-mono text-[9px] font-extrabold uppercase text-white">
                ACTIVE
              </span>
            ) : null}
            {typeof finishedRank === "number" ? (
              <span className="shrink-0 rounded-sm bg-[#18E299] px-1.5 py-[1px] font-mono text-[9px] font-extrabold text-[#081510]">
                #{finishedRank}
              </span>
            ) : null}
          </div>
          {assignedBy && !isMini ? (
            <p className="truncate font-mono text-[10px] text-[#9BA7C2]">
              BY // {assignedBy}
            </p>
          ) : null}
        </div>
      ) : null}

      {/* Tactical Chamfered Outer Bevel Frame */}
      <div
        ref={cardFrameRef}
        title={character.name}
        role={canClickCard ? "button" : undefined}
        tabIndex={canClickCard ? 0 : undefined}
        aria-label={canClickCard ? `Lihat detail ${character.name}` : undefined}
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
        className={`${
          highlightSelected || isActiveTurn
            ? "tcg-gold-frame"
            : playerStatus === "solved"
              ? "bg-[#18E299]"
              : playerStatus === "forfeit" || playerStatus === "eliminated"
                ? "bg-[#FF3355]/65 opacity-70 grayscale-[45%]"
                : neutralIdleBorder
                  ? "bg-[#2C364D]"
                  : "tcg-silver-frame"
        } card-cq esports-chamfer-sm relative aspect-[5/7] w-full transition-transform duration-200 ease-out group-hover/card:-translate-y-1 ${
          canClickCard ? "cursor-pointer" : ""
        } ${isMini ? "p-[2px]" : "p-[3px]"}`}
      >
        <div className="esports-chamfer-sm relative flex h-full w-full flex-col overflow-hidden bg-[#0F131D] text-[#F4F6FA]">
          {/* 1. PLATED TOP HEADER BAR (Outside Artwork!) */}
          <div
            className={`relative z-10 flex shrink-0 items-center justify-between gap-1 border-b border-[#283248] bg-[#0D1018] ${
              isMini ? "px-1.5 py-1" : "px-2.5 py-1.5"
            }`}
          >
            <div
              ref={nameContainerRef}
              className={`min-w-0 flex-1 overflow-hidden whitespace-nowrap ${
                hasOverflow ? "tcg-name-fade" : ""
              }`}
            >
              <h3
                className={`font-bold leading-tight text-[#F4F6FA] ${
                  isMini
                    ? "text-[11px]"
                    : isCompact
                      ? "text-[12.5px]"
                      : "text-[14px]"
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

            <div className="flex shrink-0 items-center gap-1">
              <span
                style={{
                  backgroundColor: `${palette.accentHex}22`,
                  color: palette.accentHex,
                  borderColor: `${palette.accentHex}66`,
                }}
                className={`rounded-sm border font-mono font-extrabold leading-none tabular-nums ${
                  isMini
                    ? "px-1 py-0.5 text-[9.5px]"
                    : "px-1.5 py-0.5 text-[10.5px]"
                }`}
              >
                {character.previewRating}
              </span>
            </div>
          </div>

          {/* 2. UNOBSTRUCTED PORTRAIT WINDOW */}
          <div
            style={{ background: palette.artGradient }}
            className="relative min-h-0 flex-1 w-full overflow-hidden"
          >
            {typeof finishedRank === "number" ? (
              <span className="card-stamp-fluid absolute left-1.5 top-1.5 z-20 inline-flex items-center truncate rounded-sm bg-[#18E299] font-mono font-black uppercase text-[#07150F] shadow">
                RANK #{finishedRank}
              </span>
            ) : playerStatus === "forfeit" || playerStatus === "eliminated" ? (
              <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#0B0C10]/65 px-1">
                <span className="card-stamp-fluid -rotate-6 inline-flex items-center justify-center truncate rounded-sm border border-white/25 bg-[#FF3355] font-mono font-black uppercase tracking-wider text-white shadow-lg">
                  {playerStatus === "forfeit" ? "FORFEIT" : "ELIMINATED"}
                </span>
              </div>
            ) : null}

            {character.imageUrl && !imgFailed ? (
              <img
                src={character.imageUrl}
                alt={character.name}
                width={280}
                height={340}
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="h-full w-full object-cover object-top"
              />
            ) : (
              <div
                aria-hidden="true"
                className="tcg-holo-sheen flex h-full w-full flex-col items-center justify-center p-2"
              >
                <div
                  style={{
                    borderColor: palette.accentHex,
                    color: palette.accentHex,
                  }}
                  className={`esports-chamfer-sm flex items-center justify-center border bg-[#0B0C10]/80 ${
                    isMini ? "h-10 w-10 text-lg" : "h-14 w-14 text-2xl"
                  } font-display`}
                >
                  {character.kanjiMark}
                </div>
                {!isMini ? (
                  <span className="mt-2 inline-flex items-center gap-1 rounded-sm bg-[#0B0C10]/85 px-2 py-0.5 font-mono text-[9.5px] font-bold uppercase text-[#9BA7C2] ring-1 ring-white/10">
                    <PortraitFrameIcon className="h-3 w-3 text-[#2979FF]" />
                    {palette.code} // {formattedNum}
                  </span>
                ) : null}
              </div>
            )}

            {/* Subtle corner type code tag */}
            {!isMini ? (
              <span
                style={{ backgroundColor: "#0B0C10CC", color: palette.accentHex }}
                className="pointer-events-none absolute bottom-1.5 right-1.5 rounded-sm border border-white/15 px-1.5 py-[1px] font-mono text-[9px] font-extrabold tracking-wider"
              >
                {palette.code}
              </span>
            ) : null}
          </div>

          {/* 3. PLATED BOTTOM DOSSIER STRIP */}
          <div
            className={`relative z-10 shrink-0 border-t border-[#283248] bg-[#0D1018] ${
              isMini ? "px-1.5 py-1" : "px-2.5 py-1.5"
            }`}
          >
            <div className="flex items-center justify-between gap-1">
              <span
                style={{ color: palette.accentHex }}
                className={`truncate font-bold ${
                  isMini ? "text-[9.5px]" : "text-[10.5px]"
                }`}
              >
                {character.origin}
              </span>
              {!isMini ? (
                <span className="shrink-0 font-mono text-[9px] font-bold text-[#9BA7C2] tabular-nums">
                  {formattedNum}
                </span>
              ) : null}
            </div>

            {!isMini ? (
              <p
                className={`mt-0.5 truncate font-medium text-[#D5DDF0] ${
                  isCompact ? "text-[10px]" : "text-[11px]"
                }`}
              >
                {character.traits[0] ?? character.factSheet}
              </p>
            ) : null}
          </div>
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
          className={`esports-chamfer-sm w-full border border-[#2D3852] bg-[#13161F] font-mono font-bold uppercase tracking-wider text-[#F4F6FA] transition-colors hover:border-[#2979FF] hover:bg-[#2979FF] hover:text-white ${
            isMini
              ? "mt-1.5 min-h-[36px] px-2 py-1 text-[10px]"
              : "mt-2 min-h-[40px] px-3 py-1.5 text-[11px]"
          }`}
        >
          Dossier // Info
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
      ? "h-9 w-9 rounded-md text-sm"
      : "h-14 w-11 rounded-md text-lg";

  return (
    <span
      style={{ color: character.crestTone }}
      className={`relative flex shrink-0 items-center justify-center overflow-hidden border border-[#2D374E] bg-[#0B0C10] font-display font-bold ${boxClass}`}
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
  "anime-japan": { code: "ANIME", color: "#2979FF" },
  "game-anime": { code: "GAME", color: "#FFC83B" },
  vtuber: { code: "VTUBER", color: "#18E299" },
  "meme-anime": { code: "MEME", color: "#FF3355" },
};

/**
 * Tactical Mappool Character Picker Slot (osu! World Cup / VCT Mappool style)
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
      className={`esports-chamfer-sm group relative flex min-h-[88px] w-full flex-col justify-between overflow-hidden bg-[#13161F] px-4 py-3 text-left transition-all motion-reduce:transition-none ${
        selected
          ? "ring-2 ring-[#2979FF] shadow-[0_0_0_1px_rgba(41,121,255,0.4),0_12px_26px_rgba(0,0,0,0.5)]"
          : "ring-1 ring-[#2B344A] hover:ring-[#2979FF]/70"
      }`}
    >
      {/* Right-aligned full-bleed character artwork with clean diagonal mask */}
      {character.imageUrl && !imgFailed ? (
        <span
          aria-hidden="true"
          style={{
            maskImage:
              "linear-gradient(105deg, transparent 8%, rgba(0,0,0,0.85) 42%, black 100%)",
            WebkitMaskImage:
              "linear-gradient(105deg, transparent 8%, rgba(0,0,0,0.85) 42%, black 100%)",
          }}
          className="pointer-events-none absolute inset-y-0 right-0 w-[62%] overflow-hidden"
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
            className="h-full w-full object-cover object-[50%_18%] opacity-90 transition-transform duration-300 group-hover:scale-105 group-hover:opacity-100 motion-reduce:transition-none motion-reduce:group-hover:scale-100"
          />
        </span>
      ) : (
        <span
          aria-hidden="true"
          style={{ color: badge.color }}
          className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 select-none font-display text-5xl opacity-15"
        >
          {character.kanjiMark}
        </span>
      )}

      {/* Left readability plate */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#13161F] via-[#13161F]/88 to-transparent"
      />

      {/* Top telemetry row */}
      <span className="relative z-10 flex items-start justify-between gap-2">
        <span className="min-w-0 truncate font-mono text-[10.5px] font-bold uppercase tracking-wider text-[#9BA7C2]">
          {character.origin}
        </span>
        <span
          style={{
            color: badge.color,
            borderColor: `${badge.color}55`,
          }}
          className="shrink-0 rounded-sm border bg-[#0B0C10]/85 px-1.5 py-0.5 font-mono text-[10px] font-extrabold tracking-widest"
        >
          {badge.code}
        </span>
      </span>

      {/* Character Name + Monospace Rating / Primary Trait */}
      <span className="relative z-10 mt-1 block max-w-[76%]">
        <span className="block truncate text-base font-bold leading-tight text-[#F4F6FA]">
          {character.name}
        </span>
        <span className="mt-1 flex items-center gap-2 text-[11px] font-semibold text-[#C8D3EA]">
          <span className="rounded-sm bg-[#2979FF]/20 px-1.5 py-[1px] font-mono text-[10.5px] font-extrabold tabular-nums text-[#6EA6FF]">
            RT {character.previewRating}
          </span>
          {character.traits[0] ? (
            <span className="truncate text-[#9BA7C2]">
              {character.traits[0]}
            </span>
          ) : null}
        </span>
      </span>
    </button>
  );
}
