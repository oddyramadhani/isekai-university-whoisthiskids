"use client";

import React, { useEffect, useRef, useState } from "react";

interface TurnTimerBadgeProps {
  turnStartedAt: string | null | undefined;
  turnTimerSec: number;
  activeTurnPlayerId: string | null | undefined;
  serverOffsetMsRef: React.MutableRefObject<number>;
  enabled: boolean;
  variant: "plain" | "chip" | "severity" | "inline";
  onExpire?: (turnKey: string) => void;
}

function formatClock(sec: number): string {
  return `${String(Math.floor(sec / 60)).padStart(2, "0")}:${String(
    sec % 60
  ).padStart(2, "0")}`;
}

export const TurnTimerBadge = React.memo(function TurnTimerBadge({
  turnStartedAt,
  turnTimerSec,
  activeTurnPlayerId,
  serverOffsetMsRef,
  enabled,
  variant,
  onExpire,
}: TurnTimerBadgeProps) {
  const [secondsRemaining, setSecondsRemaining] = useState<number | null>(null);
  const expiredKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (!enabled || turnTimerSec <= 0 || !turnStartedAt || !activeTurnPlayerId) {
      setSecondsRemaining(null);
      return;
    }
    const startMs = Date.parse(turnStartedAt);
    if (!Number.isFinite(startMs)) {
      setSecondsRemaining(null);
      return;
    }
    const turnKey = `${activeTurnPlayerId}_${turnStartedAt}`;

    const tick = () => {
      const approxServerNow = Date.now() + serverOffsetMsRef.current;
      const elapsedSec = Math.floor((approxServerNow - startMs) / 1000);
      const rem = Math.max(0, turnTimerSec - elapsedSec);
      setSecondsRemaining(rem);
      if (rem === 0 && onExpire && expiredKeyRef.current !== turnKey) {
        expiredKeyRef.current = turnKey;
        onExpire(turnKey);
      }
    };

    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [enabled, turnTimerSec, turnStartedAt, activeTurnPlayerId, serverOffsetMsRef, onExpire]);

  if (secondsRemaining === null) return null;
  const formatted = formatClock(secondsRemaining);

  if (variant === "plain") {
    return (
      <span className="mt-0.5 text-xs font-bold tabular-nums text-[#ECEAE4]">
        {formatted}
      </span>
    );
  }

  if (variant === "inline") {
    return <> · {formatted}</>;
  }

  if (variant === "chip") {
    return (
      <>
        <span className="text-[#4A5366]">·</span>
        <span className="rounded-md border border-[#2B303C] bg-[#111318] px-2 py-0.5 text-xs font-bold tabular-nums text-[#CFA861]">
          {formatted}
        </span>
      </>
    );
  }

  return (
    <>
      <span className="text-[#4A5366]">·</span>
      <span
        className={`rounded-md border px-2 py-0.5 text-[11px] font-bold tabular-nums ${
          secondsRemaining <= 10
            ? "border-[#6E3843] bg-[#331F25] text-[#E68A95]"
            : secondsRemaining <= 25
              ? "border-[#5E4E2E] bg-[#2B2418] text-[#CFA861]"
              : "border-[#2B303C] bg-[#111318] text-[#ECEAE4]"
        }`}
      >
        {formatted}
      </span>
    </>
  );
});
