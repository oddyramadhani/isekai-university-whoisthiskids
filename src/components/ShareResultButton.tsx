"use client";

import React, { useState } from "react";

export interface ShareCardSpec {
  modeLabel: string;
  headline: string;
  subline: string;
  stats: Array<{ label: string; value: string }>;
  shareText: string;
  filename?: string;
}

export default function ShareResultButton({ spec }: { spec: ShareCardSpec }) {
  const [copied, setCopied] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const handleCopyText = async () => {
    try {
      await navigator.clipboard.writeText(spec.shareText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      // Clipboard blocked fallback
    }
  };

  const handleDownloadCard = () => {
    setDownloading(true);
    try {
      const canvas = document.createElement("canvas");
      canvas.width = 1200;
      canvas.height = 630;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const grad = ctx.createLinearGradient(0, 0, 1200, 630);
      grad.addColorStop(0, "#0D111C");
      grad.addColorStop(0.55, "#17223B");
      grad.addColorStop(1, "#0F1526");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 1200, 630);

      const radial = ctx.createRadialGradient(960, 140, 20, 960, 140, 420);
      radial.addColorStop(0, "rgba(240, 196, 87, 0.22)");
      radial.addColorStop(1, "rgba(240, 196, 87, 0)");
      ctx.fillStyle = radial;
      ctx.fillRect(0, 0, 1200, 630);

      ctx.strokeStyle = "rgba(240, 196, 87, 0.42)";
      ctx.lineWidth = 3;
      ctx.strokeRect(36, 36, 1128, 558);

      ctx.strokeStyle = "rgba(255, 255, 255, 0.08)";
      ctx.lineWidth = 1;
      ctx.strokeRect(50, 50, 1100, 530);

      ctx.fillStyle = "#F0C457";
      ctx.font = "700 22px system-ui, -apple-system, sans-serif";
      ctx.fillText(
        `ISEKAI UNIVERSITY · ${spec.modeLabel.toUpperCase()}`,
        84,
        116
      );

      ctx.fillStyle = "#F4EFE6";
      ctx.font = "800 54px Georgia, serif";
      ctx.fillText(spec.headline.slice(0, 38), 84, 204);

      ctx.fillStyle = "#B8C4DF";
      ctx.font = "600 28px system-ui, -apple-system, sans-serif";
      ctx.fillText(spec.subline.slice(0, 64), 84, 260);

      const cards = spec.stats.slice(0, 4);
      const boxW = 240;
      const boxH = 148;
      const gap = 24;
      cards.forEach((st, idx) => {
        const x = 84 + idx * (boxW + gap);
        const y = 330;
        ctx.fillStyle = "rgba(13, 17, 28, 0.78)";
        ctx.fillRect(x, y, boxW, boxH);
        ctx.strokeStyle = "rgba(240, 196, 87, 0.28)";
        ctx.lineWidth = 1.5;
        ctx.strokeRect(x, y, boxW, boxH);

        ctx.fillStyle = "#95A2C0";
        ctx.font = "700 18px system-ui, -apple-system, sans-serif";
        ctx.fillText(st.label.toUpperCase().slice(0, 18), x + 22, y + 44);

        ctx.fillStyle = "#41DFB3";
        ctx.font = "800 40px system-ui, -apple-system, sans-serif";
        ctx.fillText(st.value.slice(0, 12), x + 22, y + 108);
      });

      ctx.fillStyle = "#8C98B4";
      ctx.font = "600 20px system-ui, -apple-system, sans-serif";
      ctx.fillText("Who is this kids?? · Tebak Identitas Karakter", 84, 548);

      const url = canvas.toDataURL("image/png");
      const a = document.createElement("a");
      a.href = url;
      a.download = spec.filename ?? "isekai-result-card.png";
      a.click();
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={handleCopyText}
        className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[#F0C457]/40 bg-[#F0C457]/12 px-4 py-2 text-xs font-bold text-[#F0C457] transition-colors hover:bg-[#F0C457]/22"
      >
        {copied ? "Teks Tersalin" : "Salin Hasil"}
      </button>
      <button
        type="button"
        onClick={handleDownloadCard}
        disabled={downloading}
        className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-white/15 bg-[#151D2F] px-4 py-2 text-xs font-bold text-[#F4EFE6] transition-colors hover:bg-[#1E2942] disabled:opacity-50"
      >
        {downloading ? "Menyiapkan..." : "Unduh Kartu PNG"}
      </button>
    </div>
  );
}
