"use client";

import React, { useEffect, useId, useRef } from "react";

interface TurnFocusArrowProps {
  label?: string;
  alignClass?: string;
  className?: string;
}

/**
 * Animated downward golden focus arrow with soft echo pulse hovering over the active-turn player.
 */
export function TurnFocusArrow({
  label,
  alignClass = "left-1/2 -translate-x-1/2",
  className = "-top-[28px]",
}: TurnFocusArrowProps) {
  const gradId = useId();

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute z-30 flex flex-col items-center ${alignClass} ${className}`}
    >
      {label ? (
        <span className="esports-chamfer-sm mb-1 whitespace-nowrap border border-[#FFC83B]/80 bg-[#0B0C10]/95 px-2.5 py-[1px] font-mono text-[9.5px] font-black uppercase tracking-wider text-[#FFC83B] shadow-[0_4px_12px_rgba(255,200,59,0.35)]">
          {label}
        </span>
      ) : null}
      <div className="relative flex items-center justify-center">
        {/* Echo chevron trailing upward */}
        <svg
          viewBox="0 0 28 24"
          width="24"
          height="21"
          className="animate-turn-arrow-echo absolute inset-0"
        >
          <path
            d="M 14 21 L 4 9 L 24 9 Z"
            fill="none"
            stroke="#FFC83B"
            strokeWidth="2"
            strokeLinejoin="round"
          />
        </svg>

        {/* Main sculpted golden pointer */}
        <svg
          viewBox="0 0 28 24"
          width="24"
          height="21"
          className="animate-turn-arrow-bob relative drop-shadow-[0_4px_10px_rgba(255,200,59,0.85)]"
        >
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FFF6CE" />
              <stop offset="50%" stopColor="#FFC83B" />
              <stop offset="100%" stopColor="#C98A1A" />
            </linearGradient>
          </defs>
          <path
            d="M 14 22 L 2 8 L 8.5 8 L 8.5 2 L 19.5 2 L 19.5 8 L 26 8 Z"
            fill={`url(#${gradId})`}
            stroke="#0B0C10"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path
            d="M 11.5 4.5 L 16.5 4.5"
            stroke="#FFF9E0"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </svg>
      </div>
    </div>
  );
}

/**
 * 60fps GPU-composited golden selection aura rendered behind the active-turn card.
 */
export function TurnCardAura() {
  return (
    <>
      <span
        aria-hidden="true"
        style={{
          background:
            "radial-gradient(ellipse at center, rgba(255,200,59,0.62) 0%, rgba(255,200,59,0.22) 52%, transparent 75%)",
        }}
        className="animate-turn-aura-glow pointer-events-none absolute -inset-3.5 -z-10 rounded-xl"
      />
      <span
        aria-hidden="true"
        className="animate-turn-aura-ring esports-chamfer-sm pointer-events-none absolute -inset-[3px] -z-10 border-2 border-[#FFC83B]/85"
      />
    </>
  );
}

interface CenterTurnArrowSvgProps {
  targetX: number;
  targetY: number;
}

/**
 * Rotating directional spotlight arrow + subtle beam gliding smoothly around the center oval rim
 * inside the 1280x720 tabletop SVG, always aiming at the active turn seat.
 */
export function CenterTurnArrowSvg({
  targetX,
  targetY,
}: CenterTurnArrowSvgProps) {
  const arrowGradId = useId();
  const beamGradId = useId();
  const groupRef = useRef<SVGGElement | null>(null);
  const currentAngleRef = useRef<number | null>(null);

  useEffect(() => {
    const rawRad = Math.atan2((targetY - 51.67) * 9, (targetX - 50) * 16);
    const rawDeg = (rawRad * 180) / Math.PI;

    const placeAt = (deg: number) => {
      const g = groupRef.current;
      if (!g) return;
      const rad = (deg * Math.PI) / 180;
      const px = 640 + Math.cos(rad) * 296;
      const py = 372 + Math.sin(rad) * 116;
      g.setAttribute(
        "transform",
        `translate(${px.toFixed(1)}, ${py.toFixed(1)}) rotate(${deg.toFixed(1)})`
      );
    };

    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (currentAngleRef.current === null || reducedMotion) {
      currentAngleRef.current = rawDeg;
      placeAt(rawDeg);
      return;
    }

    const startDeg = currentAngleRef.current;
    const shortestDelta = ((rawDeg - startDeg + 540) % 360) - 180;
    const endDeg = startDeg + shortestDelta;

    if (Math.abs(shortestDelta) < 0.5) {
      currentAngleRef.current = endDeg;
      placeAt(endDeg);
      return;
    }

    const duration = 540;
    const startTime = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const t = Math.min(1, (now - startTime) / duration);
      // Smooth symmetric ease-in-out cubic
      const eased =
        t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      const nextDeg = startDeg + shortestDelta * eased;
      currentAngleRef.current = nextDeg;
      placeAt(nextDeg);
      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [targetX, targetY]);

  return (
    <g ref={groupRef} transform="translate(640, 256) rotate(-90)">
      <defs>
        <linearGradient id={arrowGradId} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#C98A1A" />
          <stop offset="55%" stopColor="#FFC83B" />
          <stop offset="100%" stopColor="#FFF6CE" />
        </linearGradient>
        <linearGradient id={beamGradId} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#FFC83B" stopOpacity="0.34" />
          <stop offset="100%" stopColor="#FFC83B" stopOpacity="0" />
        </linearGradient>
      </defs>
      <g className="animate-turn-compass-pulse">
        {/* Soft spotlight cone aiming toward the active player */}
        <polygon points="8,-7 74,-26 74,26 8,7" fill={`url(#${beamGradId})`} />
        <circle cx="0" cy="0" r="14" fill="rgba(255, 200, 59, 0.22)" />
        {/* Sharp directional pointer aiming outward */}
        <path
          d="M 19 0 L -5 -10.5 L -1 0 L -5 10.5 Z"
          fill={`url(#${arrowGradId})`}
          stroke="#0B0C10"
          strokeWidth="2"
          strokeLinejoin="round"
        />
      </g>
    </g>
  );
}
