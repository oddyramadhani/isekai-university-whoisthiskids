"use client";

import React from "react";

interface ThemeBackdropProps {
  themeId: string;
}

/**
 * Calm Celestial Night-Sky Starfield Backdrop shared across app routes:
 * Echoes the star motif in the IU emblem without neon glare or visual clutter.
 */
export function ThemeBackdrop({ themeId: _themeId }: ThemeBackdropProps) {
  return (
    <div
      aria-hidden="true"
      className="hero-night-sky pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
    >
      <div className="night-stars-static absolute inset-0" />
      <div className="night-stars-twinkle absolute inset-0 opacity-75" />
      <svg
        viewBox="0 0 1440 900"
        fill="none"
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 h-full w-full opacity-45"
      >
        <path
          d="M170 120l2.5 8 8 2.5-8 2.5-2.5 8-2.5-8-8-2.5 8-2.5 2.5-8z"
          fill="#ECEAE4"
          fillOpacity="0.6"
        />
        <path
          d="M1260 150l2.2 7 7 2.2-7 2.2-2.2 7-2.2-7-7-2.2 7-2.2 2.2-7z"
          fill="#8EB0EC"
          fillOpacity="0.65"
        />
        <path
          d="M360 720l1.8 6 6 1.8-6 1.8-1.8 6-1.8-6-6-1.8 6-1.8 1.8-6z"
          fill="#CFA861"
          fillOpacity="0.55"
        />
        <path
          d="M1120 710l2.5 8 8 2.5-8 2.5-2.5 8-2.5-8-8-2.5 8-2.5 2.5-8z"
          fill="#ECEAE4"
          fillOpacity="0.5"
        />
        <path
          d="M90 480l1.6 5 5 1.6-5 1.6-1.6 5-1.6-5-5-1.6 5-1.6 1.6-5z"
          fill="#8EB0EC"
          fillOpacity="0.48"
        />
        <path
          d="M1360 540l1.8 5.5 5.5 1.8-5.5 1.8-1.8 5.5-1.8-5.5-5.5-1.8 5.5-1.8 1.8-5.5z"
          fill="#CFA861"
          fillOpacity="0.45"
        />
      </svg>
    </div>
  );
}
