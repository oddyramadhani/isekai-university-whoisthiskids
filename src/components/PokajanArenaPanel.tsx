"use client";

import React, { useMemo } from "react";
import cardBackSmImg from "@/assets/brand/card-back-sm.webp";
import type { PokajanClientDTO } from "@/lib/modes/pokajan-mode";
import type { PokajanCard, PokajanCardColor } from "@/lib/pokajan-engine";

const POKAJAN_COLOR_STYLES: Record<
  PokajanCardColor,
  { badge: string; ring: string; label: string }
> = {
  gold: {
    badge: "bg-[#F0C457] text-[#0D111C]",
    ring: "ring-[#F0C457]/80",
    label: "Gold",
  },
  mint: {
    badge: "bg-[#41DFB3] text-[#091512]",
    ring: "ring-[#41DFB3]/80",
    label: "Mint",
  },
  rose: {
    badge: "bg-[#F47C87] text-[#1A090D]",
    ring: "ring-[#F47C87]/80",
    label: "Rose",
  },
};

function SeatBadge({
  seat,
  isSeatActive,
  rankLabel,
  align = "left",
}: {
  seat: PokajanClientDTO["seats"][number];
  isSeatActive: boolean;
  rankLabel: string;
  align?: "left" | "right" | "center";
}) {
  const alignCls =
    align === "right"
      ? "items-end text-right"
      : align === "center"
        ? "items-center text-center"
        : "items-start text-left";
  const rowCls = align === "right" ? "flex-row-reverse" : "flex-row";

  return (
    <div
      className={`flex min-w-0 shrink-0 flex-col gap-0.5 rounded-lg border border-white/10 bg-[#0d1019]/78 px-2 py-1.5 [text-shadow:0_1px_2px_rgba(0,0,0,0.85)] ${alignCls}`}
    >
      <div className={`flex items-center gap-1.5 ${rowCls}`}>
        <span
          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 bg-[#161f36] text-[10px] font-black ${
            isSeatActive
              ? "border-[#F0C457] text-[#F0C457]"
              : "border-white/80 text-[#F6F3EC]"
          }`}
        >
          {seat.nickname.slice(0, 2).toUpperCase()}
        </span>
        <span
          className={`font-display text-sm font-black italic leading-none ${
            rankLabel === "1st" ? "text-[#ffe052]" : "text-[#a6e3ff]"
          }`}
        >
          {rankLabel}
        </span>
      </div>
      <span className="max-w-[84px] truncate text-[10px] font-bold leading-tight text-[#F6F3EC]">
        {seat.nickname}
        {seat.isBot ? " · Bot" : ""}
      </span>
      <span className="flex items-center gap-1 text-xs font-black leading-tight tabular-nums text-[#F6F3EC]">
        <span className="inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full border border-[#fff3b0] bg-[#f0c457] text-[8px] font-black text-[#5c3200]">
          P
        </span>
        {seat.coins}
      </span>
    </div>
  );
}

function OpponentCardBacks({
  seatId,
  count,
  variant,
}: {
  seatId: string;
  count: number;
  variant: "top" | "left" | "right";
}) {
  const safeCount = Math.min(8, Math.max(0, count));

  if (variant === "top") {
    return (
      <div className="flex shrink-0 items-center gap-0.5">
        {Array.from({ length: safeCount }).map((_, idx) => (
          <span
            key={`${seatId}-${idx}`}
            className="relative aspect-[734/1024] w-7 shrink-0 overflow-hidden rounded-[4px] border border-[#2B303C] bg-[#0d1019]"
          >
            <img
              src={cardBackSmImg.src}
              alt=""
              width={112}
              height={156}
              decoding="async"
              draggable={false}
              className="absolute inset-0 h-full w-full object-cover"
            />
          </span>
        ))}
      </div>
    );
  }

  // Side seats stack vertically on tabletop inside explicit landscape slots (rotation does not change layout box).
  const rotCls = variant === "left" ? "tabletop:rotate-90" : "tabletop:-rotate-90";
  return (
    <div className="flex shrink-0 flex-row items-center -space-x-2 tabletop:flex-col tabletop:space-x-0 tabletop:-space-y-3">
      {Array.from({ length: safeCount }).map((_, idx) => (
        <span
          key={`${seatId}-${idx}`}
          className="relative h-[30px] w-[22px] shrink-0 overflow-hidden rounded-[4px] border border-[#2B303C] bg-[#0d1019] tabletop:h-[26px] tabletop:w-[36px] tabletop:overflow-visible tabletop:rounded-none tabletop:border-0 tabletop:bg-transparent"
        >
          <span
            className={`absolute left-1/2 top-1/2 aspect-[734/1024] w-[22px] -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-[4px] border border-[#2B303C] bg-[#0d1019] tabletop:w-[26px] ${rotCls}`}
          >
            <img
              src={cardBackSmImg.src}
              alt=""
              width={112}
              height={156}
              decoding="async"
              draggable={false}
              className="h-full w-full object-cover"
            />
          </span>
        </span>
      ))}
    </div>
  );
}

function DiscardRiver({
  discards,
  totalCount,
  label,
  orientation,
}: {
  discards: PokajanCard[];
  totalCount: number;
  label: string;
  orientation: "horizontal" | "vertical";
}) {
  const recent = discards.slice(-5);
  const cls =
    orientation === "vertical"
      ? "hidden tabletop:flex tabletop:min-h-[126px] tabletop:w-[26px] tabletop:shrink-0 tabletop:flex-col tabletop:items-center tabletop:justify-center tabletop:gap-1"
      : "flex min-h-[28px] items-center justify-center gap-1";

  return (
    <div aria-label={`Buangan ${label}`} className={cls}>
      {recent.length > 0 ? (
        recent.map((d) => (
          <span
            key={d.uid}
            title={`${label} buang: ${d.name} (${d.series})`}
            className={`inline-flex h-[28px] w-[21px] shrink-0 items-center justify-center overflow-hidden rounded-[3px] border border-white/75 bg-[#161f36] text-[8px] font-black ring-1 ${POKAJAN_COLOR_STYLES[d.color].ring}`}
          >
            {d.imageUrl ? (
              <img
                src={d.imageUrl}
                alt={d.name}
                loading="lazy"
                decoding="async"
                className="h-full w-full object-cover object-top"
              />
            ) : (
              d.kanjiMark
            )}
          </span>
        ))
      ) : (
        <span
          aria-hidden="true"
          className="inline-block h-[26px] w-[20px] rounded-[3px] border border-dashed border-white/10"
        />
      )}
      {totalCount > 5 ? (
        <span className="text-[9px] font-bold tabular-nums text-[#949BA8]">
          +{totalCount - 5}
        </span>
      ) : null}
    </div>
  );
}

export interface PokajanArenaPanelProps {
  data: PokajanClientDTO;
  myPlayerId: string;
  actionBusy: boolean;
  chatCount: number;
  isChatOpen: boolean;
  onDraw: () => void;
  onDiscard: (cardUid: string) => void;
  onCall: () => void;
  onPass: () => void;
  onToggleChat: () => void;
}

export const PokajanArenaPanel = React.memo(function PokajanArenaPanel({
  data: pk,
  myPlayerId,
  actionBusy,
  chatCount,
  isChatOpen,
  onDraw,
  onDiscard,
  onCall,
  onPass,
  onToggleChat,
}: PokajanArenaPanelProps) {
  const layout = useMemo(() => {
    const myIdx = Math.max(
      0,
      pk.seats.findIndex((s) => !s.isBot && s.seatId === myPlayerId)
    );
    const leftIdx = (myIdx + 1) % 4;
    const topIdx = (myIdx + 2) % 4;
    const rightIdx = (myIdx + 3) % 4;

    const sortedRanks = pk.seats
      .map((s) => ({ seatId: s.seatId, coins: s.coins }))
      .sort((a, b) => b.coins - a.coins);
    const rankBySeatId = new Map<string, string>();
    sortedRanks.forEach((entry, i) => {
      rankBySeatId.set(
        entry.seatId,
        i === 0 ? "1st" : i === 1 ? "2nd" : i === 2 ? "3rd" : "4th"
      );
    });

    const isMyTurn = pk.activeSeatIndex === myIdx;
    const canTsumo = Boolean(
      isMyTurn && pk.turnPhase === "WAIT_DISCARD" && pk.myEval?.matched
    );
    const canCall = canTsumo || pk.canRon;
    const activeYaku = pk.canRon ? pk.myRonEval : pk.myEval;
    const glowUidSet = new Set(activeYaku?.yakuCardUids ?? []);

    const statusHint = pk.canRon
      ? "Peluang Ron! Klik POKAJAN! atau Lewati"
      : pk.turnPhase === "RON_WINDOW"
        ? "Menunggu pemain lain merespons Ron..."
        : isMyTurn && pk.turnPhase === "WAIT_DRAW"
          ? "Giliranmu · Klik Dek untuk tarik kartu"
          : isMyTurn && pk.turnPhase === "WAIT_DISCARD"
            ? canTsumo
              ? "Tsumo siap! Klik POKAJAN! atau buang 1 kartu"
              : "Giliranmu · Klik 1 kartu di tangan untuk dibuang"
            : `Menunggu giliran ${pk.seats[pk.activeSeatIndex]?.nickname ?? "pemain lain"}...`;

    return {
      myIdx,
      leftIdx,
      topIdx,
      rightIdx,
      bottomSeat: pk.seats[myIdx],
      leftSeat: pk.seats[leftIdx],
      topSeat: pk.seats[topIdx],
      rightSeat: pk.seats[rightIdx],
      rankBySeatId,
      isMyTurn,
      canTsumo,
      canCall,
      activeYaku,
      glowUidSet,
      statusHint,
    };
  }, [pk, myPlayerId]);

  const {
    myIdx,
    leftIdx,
    topIdx,
    rightIdx,
    bottomSeat,
    leftSeat,
    topSeat,
    rightSeat,
    rankBySeatId,
    isMyTurn,
    canCall,
    activeYaku,
    glowUidSet,
    statusHint,
  } = layout;

  const canDraw = !actionBusy && isMyTurn && pk.turnPhase === "WAIT_DRAW";
  const canDiscard = isMyTurn && pk.turnPhase === "WAIT_DISCARD" && !actionBusy;

  return (
    <div className="relative z-10 flex flex-col justify-between gap-2.5 tabletop:absolute tabletop:inset-0 tabletop:h-full tabletop:px-4 tabletop:pb-3 tabletop:pt-12">
      {/* Subtle static felt watermark */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-[20%] hidden text-center font-display text-4xl font-black italic tracking-widest text-white/[0.04] tabletop:block [transform:rotate(180deg)]"
      >
        POKAJAN!
      </div>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-[26%] hidden text-center font-display text-4xl font-black italic tracking-widest text-white/[0.04] tabletop:block"
      >
        POKAJAN!
      </div>

      {/* Top Opponent Hand + Fixed Badge */}
      <div className="relative z-10 flex flex-wrap items-center justify-center gap-2.5 tabletop:flex-nowrap tabletop:gap-3">
        {topSeat ? (
          <>
            <OpponentCardBacks
              seatId={topSeat.seatId}
              count={topSeat.handCount}
              variant="top"
            />
            <SeatBadge
              seat={topSeat}
              isSeatActive={pk.activeSeatIndex === topIdx}
              rankLabel={rankBySeatId.get(topSeat.seatId) ?? "4th"}
              align="left"
            />
          </>
        ) : null}
      </div>

      {/* Middle Row: Rigid 3-column grid on tabletop so side rails never wrap or shear */}
      <div className="relative z-10 grid grid-cols-2 gap-2 tabletop:grid-cols-[140px_minmax(0,1fr)_140px] tabletop:items-center tabletop:gap-2">
        {/* Left Seat Rail */}
        <div className="order-1 flex min-w-0 flex-col items-start gap-1.5 tabletop:flex-row tabletop:items-center tabletop:justify-start tabletop:gap-2">
          {leftSeat ? (
            <>
              <SeatBadge
                seat={leftSeat}
                isSeatActive={pk.activeSeatIndex === leftIdx}
                rankLabel={rankBySeatId.get(leftSeat.seatId) ?? "4th"}
                align="left"
              />
              <OpponentCardBacks
                seatId={leftSeat.seatId}
                count={leftSeat.handCount}
                variant="left"
              />
            </>
          ) : null}
        </div>

        {/* Center Pit with 4-Side Discard River */}
        <div className="order-3 col-span-2 mx-auto flex w-full min-w-0 max-w-[540px] flex-col items-center gap-1.5 tabletop:order-2 tabletop:col-span-1">
          {pk.lastCallBanner ? (
            <div className="w-full max-w-[440px] rounded-xl border border-[#F0C457] bg-[#0a111e]/92 px-3 py-1.5 text-center">
              <p className="font-display text-xs font-black italic text-[#F0C457]">
                POKAJAN! · {pk.lastCallBanner.winnerName}
              </p>
              <p className="text-[10px] font-bold text-[#41DFB3]">
                {pk.lastCallBanner.yakuName} · +{pk.lastCallBanner.totalScore} Koin
              </p>
            </div>
          ) : null}

          {topSeat ? (
            <DiscardRiver
              discards={topSeat.discards}
              totalCount={topSeat.discardCount ?? topSeat.discards.length}
              label={topSeat.nickname}
              orientation="horizontal"
            />
          ) : null}

          <div className="flex w-full items-center justify-center gap-2">
            {leftSeat ? (
              <DiscardRiver
                discards={leftSeat.discards}
                totalCount={leftSeat.discardCount ?? leftSeat.discards.length}
                label={leftSeat.nickname}
                orientation="vertical"
              />
            ) : null}

            <div className="flex w-full min-w-0 max-w-[440px] flex-1 flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[#b9e060]/45 bg-[#0a1019]/55 px-3 py-2.5 sm:flex-nowrap sm:rounded-full sm:px-4">
              <div className="flex shrink-0 flex-col items-center gap-1">
                <button
                  type="button"
                  disabled={!canDraw}
                  onClick={onDraw}
                  aria-label={`Tarik kartu dari dek Pokajan (sisa ${pk.deckCount})`}
                  className={`relative aspect-[734/1024] w-13 overflow-hidden rounded-lg border-2 bg-[#0d1019] transition-transform duration-150 ${
                    canDraw
                      ? "cursor-pointer border-[#F0C457] ring-2 ring-[#F0C457]/55 hover:-translate-y-0.5"
                      : "cursor-default border-[#2B303C] opacity-90"
                  }`}
                >
                  <img
                    src={cardBackSmImg.src}
                    alt="Dek Pokajan"
                    width={112}
                    height={156}
                    decoding="async"
                    draggable={false}
                    className="absolute inset-0 h-full w-full object-cover"
                  />
                </button>
                <span className="text-[10px] font-black tabular-nums text-[#F6F3EC]">
                  Sisa {pk.deckCount}
                </span>
              </div>

              <div className="min-w-[120px] flex-1 space-y-1">
                {pk.seriesList.map((sr, i) => (
                  <div
                    key={sr}
                    className="flex items-center justify-between gap-2 rounded bg-black/40 px-2 py-0.5 text-[10px] font-bold text-[#F6F3EC]"
                  >
                    <span className="truncate">{sr}</span>
                    <span className="shrink-0 text-[#F0C457]">S{i + 1}</span>
                  </div>
                ))}
              </div>

              <div className="flex shrink-0 flex-col items-center gap-1">
                <div
                  title={`Bonus Card: ${pk.bonusCharacter.name} (+100)`}
                  className="relative aspect-[734/1024] w-13 overflow-hidden rounded-lg border-2 border-white bg-[#161f36]"
                >
                  {pk.bonusCharacter.imageUrl ? (
                    <img
                      src={pk.bonusCharacter.imageUrl}
                      alt={pk.bonusCharacter.name}
                      decoding="async"
                      className="absolute inset-0 h-full w-full object-cover object-top"
                    />
                  ) : (
                    <div className="absolute inset-0 flex h-full w-full items-center justify-center font-display text-base font-black text-[#41DFB3]">
                      {pk.bonusCharacter.kanjiMark}
                    </div>
                  )}
                  <span className="absolute left-0.5 top-0.5 rounded bg-white/90 px-1 text-[8px] font-black text-[#161f36]">
                    +100
                  </span>
                </div>
                <span className="text-[9px] font-black tracking-widest text-[#a8d994]">
                  BONUS
                </span>
              </div>
            </div>

            {rightSeat ? (
              <DiscardRiver
                discards={rightSeat.discards}
                totalCount={rightSeat.discardCount ?? rightSeat.discards.length}
                label={rightSeat.nickname}
                orientation="vertical"
              />
            ) : null}
          </div>

          {bottomSeat ? (
            <DiscardRiver
              discards={bottomSeat.discards}
              totalCount={bottomSeat.discardCount ?? bottomSeat.discards.length}
              label={bottomSeat.nickname}
              orientation="horizontal"
            />
          ) : null}

          {/* Compact mobile-only discard river for left/right seats */}
          <div className="flex w-full flex-wrap items-center justify-center gap-3 text-[10px] text-[#949BA8] tabletop:hidden">
            {leftSeat && leftSeat.discards.length > 0 ? (
              <div className="flex items-center gap-1">
                <span className="font-semibold">{leftSeat.nickname}:</span>
                <DiscardRiver
                  discards={leftSeat.discards}
                  totalCount={leftSeat.discardCount ?? leftSeat.discards.length}
                  label={leftSeat.nickname}
                  orientation="horizontal"
                />
              </div>
            ) : null}
            {rightSeat && rightSeat.discards.length > 0 ? (
              <div className="flex items-center gap-1">
                <span className="font-semibold">{rightSeat.nickname}:</span>
                <DiscardRiver
                  discards={rightSeat.discards}
                  totalCount={rightSeat.discardCount ?? rightSeat.discards.length}
                  label={rightSeat.nickname}
                  orientation="horizontal"
                />
              </div>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-1.5">
            {pk.lastDiscard ? (
              <span className="rounded-full border border-white/15 bg-[#0a101c]/85 px-2.5 py-0.5 text-[10px] font-bold text-[#F6F3EC]">
                Buangan: {pk.lastDiscard.card.name}
              </span>
            ) : null}
            <p className="rounded-md border border-[#2B303C] bg-[#111318]/90 px-2.5 py-0.5 text-[10px] font-semibold text-[#CFA861]">
              {statusHint}
            </p>
          </div>
        </div>

        {/* Right Seat Rail */}
        <div className="order-2 flex min-w-0 flex-col items-end gap-1.5 tabletop:order-3 tabletop:flex-row tabletop:items-center tabletop:justify-end tabletop:gap-2">
          {rightSeat ? (
            <>
              <OpponentCardBacks
                seatId={rightSeat.seatId}
                count={rightSeat.handCount}
                variant="right"
              />
              <SeatBadge
                seat={rightSeat}
                isSeatActive={pk.activeSeatIndex === rightIdx}
                rankLabel={rankBySeatId.get(rightSeat.seatId) ?? "4th"}
                align="right"
              />
            </>
          ) : null}
        </div>
      </div>

      {/* Bottom: My Badge + Live Chat Trigger | My Hand | Call Controls */}
      <div className="relative z-10 flex flex-wrap items-end justify-between gap-2.5 tabletop:flex-nowrap">
        <div className="flex shrink-0 flex-col items-start gap-1.5">
          {bottomSeat ? (
            <SeatBadge
              seat={bottomSeat}
              isSeatActive={pk.activeSeatIndex === myIdx}
              rankLabel={rankBySeatId.get(bottomSeat.seatId) ?? "4th"}
              align="left"
            />
          ) : null}
          <button
            type="button"
            data-drawer-toggle="true"
            onClick={onToggleChat}
            className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-semibold transition-colors ${
              isChatOpen
                ? "border-[#5682D4] bg-[#3D67B5] text-white"
                : "border-[#3D67B5] bg-[#111318] text-[#8EB0EC] hover:bg-[#1F232C]"
            }`}
          >
            <span>Live Chat</span>
            <span className="rounded-sm border border-[#3D67B5] bg-[#1F232C] px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-[#8EB0EC]">
              {chatCount}
            </span>
          </button>
        </div>

        <div className="justify-safe-center flex w-full min-w-0 flex-1 items-end gap-1.5 overflow-x-auto px-1 py-1.5">
          {pk.myHand.map((card) => {
            const cStyle = POKAJAN_COLOR_STYLES[card.color];
            const isBonus = card.characterId === pk.bonusCharacter.id;
            const isGlow = glowUidSet.has(card.uid);
            return (
              <button
                key={card.uid}
                type="button"
                disabled={!canDiscard}
                onClick={() => onDiscard(card.uid)}
                className={`relative aspect-[734/1024] w-[78px] shrink-0 overflow-hidden rounded-lg border-2 bg-[#161f36] text-left transition-transform duration-150 sm:w-[86px] ${
                  isGlow
                    ? "border-[#ffe866] ring-2 ring-[#ffe866]/80"
                    : canDiscard
                      ? "cursor-pointer border-white/90 hover:-translate-y-2 hover:border-[#F0C457]"
                      : "cursor-default border-white/75"
                }`}
              >
                {card.imageUrl ? (
                  <img
                    src={card.imageUrl}
                    alt={card.name}
                    decoding="async"
                    className="absolute inset-0 h-full w-full object-cover object-top"
                  />
                ) : (
                  <div className="absolute inset-0 flex h-full w-full items-center justify-center bg-[#161f36] font-display text-2xl font-black text-[#F0C457]">
                    {card.kanjiMark}
                  </div>
                )}
                <span
                  className={`absolute left-1 top-1 rounded px-1 py-0.5 text-[8px] font-black uppercase ${cStyle.badge}`}
                >
                  {cStyle.label}
                </span>
                {isBonus ? (
                  <span className="absolute right-1 top-1 rounded bg-[#0D111C]/90 px-1 py-0.5 text-[8px] font-black text-[#41DFB3] ring-1 ring-[#41DFB3]/70">
                    +100
                  </span>
                ) : null}
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-white/95 via-white/85 to-transparent px-1.5 pb-1 pt-3">
                  <p className="truncate text-[9px] font-black text-[#16243d]">
                    {card.name}
                  </p>
                </div>
              </button>
            );
          })}
        </div>

        <div className="flex shrink-0 flex-col items-end gap-1.5">
          {pk.myTenpai?.isTenpai && !canCall ? (
            <span
              title={`Menunggu: ${pk.myTenpai.waitingNames.join(", ")}`}
              className="rounded-lg border border-[#F0C457]/60 bg-[#0d111c]/90 px-2.5 py-1 text-[10px] font-black text-[#F0C457]"
            >
              TENPAI · Tunggu {pk.myTenpai.waitingNames.slice(0, 2).join(" / ")}
            </span>
          ) : null}
          {canCall ? (
            <button
              type="button"
              disabled={actionBusy}
              onClick={onCall}
              className="min-h-[38px] rounded-xl border-2 border-white bg-[#F0C457] px-3.5 text-sm font-black italic text-[#261200] transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              POKAJAN! · {activeYaku?.totalScore ?? 0}
            </button>
          ) : null}
          {pk.canRon ? (
            <button
              type="button"
              disabled={actionBusy}
              onClick={onPass}
              className="min-h-[34px] rounded-full border border-white/40 bg-[#0d111c]/85 px-3 text-xs font-bold text-white hover:bg-white/20 disabled:opacity-50"
            >
              Lewati
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
});
