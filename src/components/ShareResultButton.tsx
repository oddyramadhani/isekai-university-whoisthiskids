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

      // Obsidian Carbon Base
      const grad = ctx.createLinearGradient(0, 0, 1200, 630);
      grad.addColorStop(0, "#0B0C10");
      grad.addColorStop(0.55, "#13161F");
      grad.addColorStop(1, "#0D1018");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 1200, 630);

      // Asymmetrical Cobalt & Crimson Broadcast Polarity Wings
      const cobaltWing = ctx.createLinearGradient(0, 0, 520, 260);
      cobaltWing.addColorStop(0, "rgba(41, 121, 255, 0.24)");
      cobaltWing.addColorStop(1, "rgba(41, 121, 255, 0)");
      ctx.fillStyle = cobaltWing;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(560, 0);
      ctx.lineTo(360, 240);
      ctx.lineTo(0, 240);
      ctx.closePath();
      ctx.fill();

      const crimsonWing = ctx.createLinearGradient(1200, 0, 740, 260);
      crimsonWing.addColorStop(0, "rgba(255, 51, 85, 0.2)");
      crimsonWing.addColorStop(1, "rgba(255, 51, 85, 0)");
      ctx.fillStyle = crimsonWing;
      ctx.beginPath();
      ctx.moveTo(1200, 0);
      ctx.lineTo(760, 0);
      ctx.lineTo(960, 240);
      ctx.lineTo(1200, 240);
      ctx.closePath();
      ctx.fill();

      // Structural Telemetry Frame
      ctx.strokeStyle = "#283248";
      ctx.lineWidth = 2;
      ctx.strokeRect(36, 36, 1128, 558);

      // Top Cobalt & Crimson Dual Bar
      ctx.fillStyle = "#2979FF";
      ctx.fillRect(36, 36, 720, 5);
      ctx.fillStyle = "#FF3355";
      ctx.fillRect(756, 36, 408, 5);

      // Eyebrow Telemetry Tag
      ctx.fillStyle = "#2979FF";
      ctx.font = "700 20px 'JetBrains Mono', monospace";
      ctx.fillText(
        `ISEKAI UNIVERSITY // ${spec.modeLabel.toUpperCase()}`,
        76,
        108
      );

      // Main Headline
      ctx.fillStyle = "#F2F5FA";
      ctx.font = "800 50px 'Russo One', system-ui, sans-serif";
      ctx.fillText(spec.headline.toUpperCase().slice(0, 36), 76, 192);

      // Subline
      ctx.fillStyle = "#9BA7C2";
      ctx.font = "600 26px 'Chakra Petch', system-ui, sans-serif";
      ctx.fillText(spec.subline.slice(0, 64), 76, 248);

      // Stat Readout Modules
      const cards = spec.stats.slice(0, 4);
      const boxW = 248;
      const boxH = 152;
      const gap = 20;
      cards.forEach((st, idx) => {
        const x = 76 + idx * (boxW + gap);
        const y = 322;
        ctx.fillStyle = "#13161F";
        ctx.fillRect(x, y, boxW, boxH);
        ctx.strokeStyle = "#283248";
        ctx.lineWidth = 1.5;
        ctx.strokeRect(x, y, boxW, boxH);

        ctx.fillStyle = idx === 0 ? "#2979FF" : idx === 1 ? "#18E299" : "#FFC83B";
        ctx.fillRect(x, y, boxW, 3);

        ctx.fillStyle = "#9BA7C2";
        ctx.font = "700 16px 'JetBrains Mono', monospace";
        ctx.fillText(st.label.toUpperCase().slice(0, 18), x + 20, y + 42);

        ctx.fillStyle = "#F2F5FA";
        ctx.font = "800 38px 'JetBrains Mono', monospace";
        ctx.fillText(st.value.slice(0, 12), x + 20, y + 108);
      });

      ctx.fillStyle = "#697796";
      ctx.font = "600 18px 'JetBrains Mono', monospace";
      ctx.fillText(
        "WHO IS THIS KIDS?? // TACTICAL IDENTITY DEDUCTION BROADCAST",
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
        className="esports-chamfer-sm inline-flex min-h-[44px] items-center justify-center bg-[#2979FF] px-4 py-2 font-mono text-xs font-extrabold uppercase tracking-wider text-white transition-colors hover:bg-[#448AFF]"
      >
        {copied ? "TEKS TERSALIN" : "SALIN HASIL"}
      </button>
      <button
        type="button"
        onClick={handleDownloadCard}
        disabled={downloading}
        className="esports-chamfer-sm inline-flex min-h-[44px] items-center justify-center border border-[#283248] bg-[#13161F] px-4 py-2 font-mono text-xs font-bold uppercase tracking-wider text-[#F2F5FA] transition-colors hover:border-[#2979FF] hover:text-white disabled:opacity-50"
      >
        {downloading ? "MENYIAPKAN..." : "UNDUH KARTU PNG"}
      </button>
    </div>
  );
}
