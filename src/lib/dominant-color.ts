"use client";

import { useEffect, useState } from "react";

export interface PolygonCoord {
  dx: number;
  dy: number;
}

const BANNER_ACCENT_MAP: Record<string, string> = {
  "midnight-torii": "#5682D4",
  "sakura-night": "#D96B78",
  "mint-shibuya": "#8EB0EC",
  "crimson-duel": "#5682D4",
  "amber-archive": "#CFA861",
};

const SIGIL_ACCENT_MAP: Record<string, string> = {
  torii: "#5682D4",
  tsuki: "#CFA861",
  koe: "#8EB0EC",
  wara: "#D96B78",
};

/**
 * Computes regular N-gon coordinates anchored at North (0 deg, clockwise)
 * projected onto a p=4 superellipse so 144x208px pennants never overlap
 * the borderless central game controls for any player count (1..8).
 */
export function computePolygonCoords(totalCount: number): PolygonCoord[] {
  if (totalCount <= 0) return [];
  const rx = 398;
  const ry = 276;
  const p = 4.0;
  const coords: PolygonCoord[] = [];
  for (let k = 0; k < totalCount; k++) {
    const theta = (k * 2 * Math.PI) / totalCount;
    const sinT = Math.sin(theta);
    const cosT = Math.cos(theta);
    const denom = Math.pow(
      Math.pow(Math.abs(sinT) / rx, p) + Math.pow(Math.abs(cosT) / ry, p),
      1 / p
    );
    const r = 1 / denom;
    coords.push({
      dx: Math.round(r * sinT) || 0,
      dy: Math.round(-r * cosT) || 0,
    });
  }
  return coords;
}

/**
 * Converts a #RRGGBB hex color into rgba(r, g, b, alpha).
 */
export function hexToRgba(hex: string, alpha: number): string {
  const normalized = /^#[0-9a-fA-F]{6}$/.test(hex) ? hex : "#5682D4";
  const clean = normalized.slice(1);
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}

/**
 * Keeps extracted or profile colors legible on the dark matte #0D1019 canvas
 * without distorting the dominant hue.
 */
export function ensureReadableDarkAccentHex(
  rIn: number,
  gIn: number,
  bIn: number
): string {
  const r = Math.min(255, Math.max(0, rIn)) / 255;
  const g = Math.min(255, Math.max(0, gIn)) / 255;
  const b = Math.min(255, Math.max(0, bIn)) / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  let l = (max + min) / 2;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / d + 2;
        break;
      default:
        h = (r - g) / d + 4;
        break;
    }
    h /= 6;
  }

  if (s > 0.08 && s < 0.48) s = 0.52;
  if (l < 0.54) l = 0.56;
  if (l > 0.78) l = 0.76;

  const hue2rgb = (p: number, q: number, tRaw: number): number => {
    let t = tRaw;
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };

  let outR = l;
  let outG = l;
  let outB = l;
  if (s !== 0) {
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    outR = hue2rgb(p, q, h + 1 / 3);
    outG = hue2rgb(p, q, h);
    outB = hue2rgb(p, q, h - 1 / 3);
  }

  const toHex = (v: number) =>
    Math.round(v * 255)
      .toString(16)
      .padStart(2, "0")
      .toUpperCase();
  return `#${toHex(outR)}${toHex(outG)}${toHex(outB)}`;
}

/**
 * Resolves a player's fallback profile accent color before/without image sampling.
 */
export function resolveProfileFallbackColor(opts: {
  accentColor?: string;
  bannerId?: string;
  sigilId?: string;
}): string {
  const rawAccent = typeof opts.accentColor === "string" ? opts.accentColor.trim() : "";
  const isDefaultServerAccent = rawAccent.toUpperCase() === "#41DFB3";
  if (/^#[0-9a-fA-F]{6}$/.test(rawAccent) && !isDefaultServerAccent) {
    const clean = rawAccent.slice(1);
    return ensureReadableDarkAccentHex(
      Number.parseInt(clean.slice(0, 2), 16),
      Number.parseInt(clean.slice(2, 4), 16),
      Number.parseInt(clean.slice(4, 6), 16)
    );
  }
  if (opts.bannerId && BANNER_ACCENT_MAP[opts.bannerId]) {
    return BANNER_ACCENT_MAP[opts.bannerId];
  }
  if (opts.sigilId && SIGIL_ACCENT_MAP[opts.sigilId]) {
    return SIGIL_ACCENT_MAP[opts.sigilId];
  }
  return "#5682D4";
}

const imageColorCache = new Map<string, string | null>();
const imageColorInflight = new Map<string, Promise<string | null>>();

function sampleImageDominantColor(url: string): Promise<string | null> {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return Promise.resolve(null);
  }
  if (imageColorCache.has(url)) {
    return Promise.resolve(imageColorCache.get(url) ?? null);
  }
  const existing = imageColorInflight.get(url);
  if (existing) return existing;

  const task = new Promise<string | null>((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.referrerPolicy = "no-referrer";

    const finish = (hex: string | null) => {
      imageColorCache.set(url, hex);
      imageColorInflight.delete(url);
      resolve(hex);
    };

    img.onload = () => {
      try {
        const size = 24;
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx) {
          finish(null);
          return;
        }
        ctx.drawImage(img, 0, 0, size, size);
        const data = ctx.getImageData(0, 0, size, size).data;

        const bins = Array.from({ length: 25 }, () => ({
          weight: 0,
          r: 0,
          g: 0,
          b: 0,
        }));

        for (let i = 0; i < data.length; i += 4) {
          const a = data[i + 3];
          if (a < 128) continue;
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          const max = Math.max(r, g, b);
          const min = Math.min(r, g, b);
          const lum = (max + min) / 510;
          if (lum < 0.06 || lum > 0.94) continue;

          const d = max - min;
          const sat = max === 0 ? 0 : d / max;

          let binIdx = 24;
          if (sat >= 0.14 && d > 12) {
            let hue = 0;
            if (max === r) hue = (g - b) / d + (g < b ? 6 : 0);
            else if (max === g) hue = (b - r) / d + 2;
            else hue = (r - g) / d + 4;
            binIdx = Math.min(23, Math.max(0, Math.floor((hue / 6) * 24)));
          }

          const w = binIdx === 24 ? 0.25 : 0.4 + sat * 1.4;
          bins[binIdx].weight += w;
          bins[binIdx].r += r * w;
          bins[binIdx].g += g * w;
          bins[binIdx].b += b * w;
        }

        let best = bins[0];
        for (const b of bins) {
          if (b.weight > best.weight) best = b;
        }
        if (best.weight <= 0) {
          finish(null);
          return;
        }

        const hex = ensureReadableDarkAccentHex(
          best.r / best.weight,
          best.g / best.weight,
          best.b / best.weight
        );
        finish(hex);
      } catch {
        // SecurityError when remote host forbids CORS canvas reads
        finish(null);
      }
    };

    img.onerror = () => finish(null);
    img.src = url;
  });

  imageColorInflight.set(url, task);
  return task;
}

/**
 * Extracts and caches the dominant accent color from a player's avatar/banner image
 * with graceful fallback to their profile accent color when CORS or no image is present.
 */
export function useDominantImageColor(
  imageUrl: string | undefined,
  fallbackHex: string
): string {
  const cleanUrl = imageUrl?.trim() ?? "";
  const [sampled, setSampled] = useState<string | null>(() =>
    cleanUrl && imageColorCache.has(cleanUrl)
      ? (imageColorCache.get(cleanUrl) ?? null)
      : null
  );

  useEffect(() => {
    if (!cleanUrl) {
      setSampled(null);
      return;
    }
    const cached = imageColorCache.get(cleanUrl);
    if (cached !== undefined) {
      setSampled(cached);
      return;
    }
    let cancelled = false;
    void sampleImageDominantColor(cleanUrl).then((hex) => {
      if (!cancelled) setSampled(hex);
    });
    return () => {
      cancelled = true;
    };
  }, [cleanUrl]);

  return sampled ?? fallbackHex;
}
