"use client";

import React from "react";

interface ThemeBackdropProps {
  themeId: string;
}

const ACCENT_PAIR_BY_THEME: Record<string, { left: string; right: string }> = {
  aizome: { left: "#2979FF", right: "#FF3355" },
  charcoal: { left: "#4D91FF", right: "#FFC83B" },
  fuji: { left: "#2979FF", right: "#18E299" },
  torii: { left: "#FF3355", right: "#FFC83B" },
  shibuya: { left: "#38BDF8", right: "#2979FF" },
  matcha: { left: "#18E299", right: "#2979FF" },
  washi: { left: "#6366F1", right: "#FF3355" },
  sakura: { left: "#A855F7", right: "#FF3355" },
  kitsune: { left: "#FFC83B", right: "#FF5A36" },
  bamboo: { left: "#18E299", right: "#FFC83B" },
};

/**
 * Tactical Esports Broadcast HUD Backdrop (VCT Masters x Arknights Endfield):
 * Architectural calibration brackets, diagonal telemetry traces, and subtle dual-team polarity lines.
 */
export function ThemeBackdrop({ themeId }: ThemeBackdropProps) {
  const pair = ACCENT_PAIR_BY_THEME[themeId] ?? ACCENT_PAIR_BY_THEME.aizome;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
    >
      <svg
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        className="h-full w-full"
      >
        <defs>
          <linearGradient id="hud-wing-left" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={pair.left} stopOpacity="0.16" />
            <stop offset="100%" stopColor={pair.left} stopOpacity="0" />
          </linearGradient>
          <linearGradient id="hud-wing-right" x1="1" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={pair.right} stopOpacity="0.15" />
            <stop offset="100%" stopColor={pair.right} stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Asymmetrical Broadcast Polarity Wings */}
        <polygon points="0,0 520,0 340,220 0,220" fill="url(#hud-wing-left)" />
        <polygon points="1440,0 920,0 1100,220 1440,220" fill="url(#hud-wing-right)" />

        {/* Architectural Telemetry Traces */}
        <g stroke={pair.left} strokeOpacity="0.2" strokeWidth="1" fill="none">
          <path d="M 32 88 L 32 32 L 164 32" />
          <path d="M 0 220 L 336 220 L 420 136" />
          <path d="M 32 812 L 32 868 L 148 868" />
        </g>

        <g stroke={pair.right} strokeOpacity="0.2" strokeWidth="1" fill="none">
          <path d="M 1408 88 L 1408 32 L 1276 32" />
          <path d="M 1440 220 L 1104 220 L 1020 136" />
          <path d="M 1408 812 L 1408 868 L 1292 868" />
        </g>

        {/* Subtle Calibration Crosshairs (+) */}
        <g stroke="#9BA7C2" strokeOpacity="0.18" strokeWidth="1.2">
          <path d="M 714 44 H 726 M 720 38 V 50" />
          <path d="M 96 450 H 108 M 102 444 V 456" />
          <path d="M 1332 450 H 1344 M 1338 444 V 456" />
          <path d="M 714 856 H 726 M 720 850 V 862" />
        </g>

        {/* Lower Telemetry Scale Ticks */}
        <g stroke="#9BA7C2" strokeOpacity="0.12" strokeWidth="1">
          <line x1="220" y1="868" x2="540" y2="868" strokeDasharray="3 9" />
          <line x1="900" y1="868" x2="1220" y2="868" strokeDasharray="3 9" />
        </g>
      </svg>
    </div>
  );
}
