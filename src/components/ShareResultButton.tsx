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

      // Dark Matte Slate Base
      ctx.fillStyle = "#0D1019";
      ctx.fillRect(0, 0, 1200, 630);

      // Subtle Surface Panel
      ctx.fillStyle = "#181B22";
      ctx.fillRect(36, 36, 1128, 558);

      // Hairline Frame
      ctx.strokeStyle = "#2B303C";
      ctx.lineWidth = 2;
      ctx.strokeRect(36, 36, 1128, 558);

      // Top Steel Cobalt & Champagne Bar
      ctx.fillStyle = "#3D67B5";
      ctx.fillRect(36, 36, 760, 4);
      ctx.fillStyle = "#CFA861";
      ctx.fillRect(796, 36, 368, 4);

      // Eyebrow Label
      ctx.fillStyle = "#8EB0EC";
      ctx.font = "700 20px Torus, system-ui, sans-serif";
      ctx.fillText(
        `ISEKAI UNIVERSITY · ${spec.modeLabel.toUpperCase()}`,
        76,
        108
      );

      // Main Headline
      ctx.fillStyle = "#ECEAE4";
      ctx.font = "700 48px Torus, system-ui, sans-serif";
      ctx.fillText(spec.headline.slice(0, 38), 76, 192);

      // Subline
      ctx.fillStyle = "#B8BDC8";
      ctx.font = "400 25px Torus, system-ui, sans-serif";
      ctx.fillText(spec.subline.slice(0, 64), 76, 248);

      // Stat Readout Modules
      const cards = spec.stats.slice(0, 4);
      const boxW = 248;
      const boxH = 152;
      const gap = 20;
      cards.forEach((st, idx) => {
        const x = 76 + idx * (boxW + gap);
        const y = 322;
        ctx.fillStyle = "#111318";
        ctx.fillRect(x, y, boxW, boxH);
        ctx.strokeStyle = "#2B303C";
        ctx.lineWidth = 1.5;
        ctx.strokeRect(x, y, boxW, boxH);

        ctx.fillStyle = idx === 0 ? "#3D67B5" : idx === 1 ? "#8EB0EC" : "#CFA861";
        ctx.fillRect(x, y, boxW, 3);

        ctx.fillStyle = "#949BA8";
        ctx.font = "600 16px Torus, system-ui, sans-serif";
        ctx.fillText(st.label.slice(0, 20), x + 20, y + 42);

        ctx.fillStyle = "#ECEAE4";
        ctx.font = "700 36px Torus, system-ui, sans-serif";
        ctx.fillText(st.value.slice(0, 14), x + 20, y + 108);
      });

      ctx.fillStyle = "#949BA8";
      ctx.font = "400 18px Torus, system-ui, sans-serif";
      ctx.fillText(
        "Who is this kids?? · Isekai University",
        76,
        548
      );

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
    <div className="flex flex-wrap items-center gap-2.5">
      <button
        type="button"
        onClick={handleCopyText}
        className="inline-flex min-h-[44px] items-center justify-center rounded-lg bg-[#3D67B5] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#4974C4]"
      >
        {copied ? "Teks Tersalin" : "Salin Hasil"}
      </button>
      <button
        type="button"
        onClick={handleDownloadCard}
        disabled={downloading}
        className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-[#2B303C] bg-[#181B22] px-4 py-2 text-xs font-semibold text-[#ECEAE4] transition-colors hover:border-[#4A5366] hover:bg-[#1F232C] disabled:opacity-50"
      >
        {downloading ? "Menyiapkan..." : "Unduh Kartu PNG"}
      </button>
    </div>
  );
}
