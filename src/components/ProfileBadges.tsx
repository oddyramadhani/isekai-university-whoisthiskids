"use client";

import React, { useId, useState } from "react";
import Link from "next/link";
import {
  formatBadgeAwardedDate,
  sanitizeProfileBadgeImageUrl,
  sanitizeProfileBadgeLinkUrl,
  type ProfileImageBadge,
} from "@/lib/profile-badges";

interface ProfileBadgeItemProps {
  badge: ProfileImageBadge;
  size?: "md" | "sm";
}

function ProfileBadgeItem({ badge, size = "md" }: ProfileBadgeItemProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const [pinnedOpen, setPinnedOpen] = useState(false);
  const tooltipId = useId();

  const safeImg = sanitizeProfileBadgeImageUrl(badge.imageUrl);
  const safeHref = badge.url ? sanitizeProfileBadgeLinkUrl(badge.url) : null;
  const formattedDate = formatBadgeAwardedDate(badge.awardedAt);
  const isCompact = size === "sm";

  const sizeClass = isCompact ? "h-8 w-[69px]" : "h-10 w-[86px]";
  const isInternalLink = Boolean(safeHref && safeHref.startsWith("/"));

  const badgeVisual =
    safeImg && !imgFailed ? (
      <img
        src={safeImg}
        alt={badge.description}
        width={isCompact ? 69 : 86}
        height={isCompact ? 32 : 40}
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className="h-full w-full object-cover"
      />
    ) : (
      <span className="flex h-full w-full items-center justify-center bg-[#181B22] px-1.5 text-center text-[9px] font-bold leading-tight text-[#CFA861]">
        {badge.description.slice(0, 22)}
      </span>
    );

  const tooltipContent = (
    <div
      id={tooltipId}
      role="tooltip"
      className={`pointer-events-none absolute bottom-full left-1/2 z-30 mb-2 w-52 -translate-x-1/2 rounded-lg border border-[#2B303C] bg-[#0D1019] px-3 py-2 text-left shadow-xl transition-opacity duration-150 ${
        pinnedOpen
          ? "visible opacity-100"
          : "invisible opacity-0 group-hover/badge:visible group-hover/badge:opacity-100 group-focus-within/badge:visible group-focus-within/badge:opacity-100"
      }`}
    >
      <p className="text-[11px] font-bold leading-snug text-[#ECEAE4]">
        {badge.description}
      </p>
      {formattedDate ? (
        <p className="mt-0.5 text-[10px] font-medium text-[#949BA8]">
          Diraih pada {formattedDate}
        </p>
      ) : null}
      {safeHref ? (
        <p className="mt-1 text-[10px] font-semibold text-[#8EB0EC]">
          Klik untuk lihat turnamen &rarr;
        </p>
      ) : null}
    </div>
  );

  const frameClass = `relative block ${sizeClass} overflow-hidden rounded-[5px] border border-[#2B303C] bg-[#111318] transition-transform duration-150 hover:-translate-y-0.5 hover:border-[#CFA861] focus-visible:-translate-y-0.5 focus-visible:border-[#8EB0EC]`;

  if (safeHref) {
    return (
      <div className="group/badge relative inline-block">
        {isInternalLink ? (
          <Link
            href={safeHref}
            aria-label={`${badge.description}${formattedDate ? ` (${formattedDate})` : ""}`}
            aria-describedby={tooltipId}
            className={frameClass}
          >
            {badgeVisual}
          </Link>
        ) : (
          <a
            href={safeHref}
            target="_blank"
            rel="noopener noreferrer nofollow"
            aria-label={`${badge.description}${formattedDate ? ` (${formattedDate})` : ""}`}
            aria-describedby={tooltipId}
            className={frameClass}
          >
            {badgeVisual}
          </a>
        )}
        {tooltipContent}
      </div>
    );
  }

  return (
    <div className="group/badge relative inline-block">
      <button
        type="button"
        aria-expanded={pinnedOpen}
        aria-describedby={tooltipId}
        aria-label={`${badge.description}${formattedDate ? ` (${formattedDate})` : ""}`}
        onClick={() => setPinnedOpen((prev) => !prev)}
        onBlur={() => setPinnedOpen(false)}
        onKeyDown={(e) => {
          if (e.key === "Escape") setPinnedOpen(false);
        }}
        className={frameClass}
      >
        {badgeVisual}
      </button>
      {tooltipContent}
    </div>
  );
}

export function ProfileImageBadgesRow({
  badges,
  size = "md",
  maxVisible,
  className = "",
}: {
  badges: ProfileImageBadge[];
  size?: "md" | "sm";
  maxVisible?: number;
  className?: string;
}) {
  if (!badges || badges.length === 0) return null;
  const visible =
    typeof maxVisible === "number" ? badges.slice(0, maxVisible) : badges;
  const overflow = badges.length - visible.length;

  return (
    <div className={`flex flex-wrap items-center gap-2 ${className}`}>
      {visible.map((badge) => (
        <ProfileBadgeItem key={badge.id} badge={badge} size={size} />
      ))}
      {overflow > 0 ? (
        <span className="inline-flex h-8 items-center rounded-md border border-[#2B303C] bg-[#111318] px-2 text-[10px] font-bold tabular-nums text-[#949BA8]">
          +{overflow}
        </span>
      ) : null}
    </div>
  );
}
