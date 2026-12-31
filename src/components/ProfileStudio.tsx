"use client";

import React, { useEffect, useState } from "react";
import {
  HOUSE_SIGILS,
  PREVIEW_CHARACTERS,
  type PreviewCharacter,
} from "@/data/preview-data";
import { SafeBBCodeView } from "@/lib/safe-bbcode";
import { sanitizeBannerUrl } from "@/lib/safe-bbcode-parser";
import {
  ACHIEVEMENT_DEFS,
  STREAK_BANNERS,
  type UserProgressionSummary,
} from "@/lib/progression";
import {
  CheckSealIcon,
  ChevronLeftIcon,
  CopyDocIcon,
  CrossSealIcon,
  DiscordMarkIcon,
  QuillNoteIcon,
  UserProfileIcon,
} from "./Icons";
import { CharacterThumb, RevealedIdentityCard } from "./StudentTarotCard";

export type ProfileLayoutId = "banner-hero" | "oshi-spotlight" | "compact-card";
export type ProfileBlockId = "bio" | "oshi" | "tags" | "stats";

export interface ProfileBlockConfig {
  id: ProfileBlockId;
  label: string;
  enabled: boolean;
}

export interface UserProfileConfig {
  customTitle: string;
  layout: ProfileLayoutId;
  bannerId: string;
  bannerImageUrl: string;
  avatarImageUrl: string;
  accentColor: string;
  bioBBCode: string;
  oshiIds: string[];
  tags: string[];
  blocks: ProfileBlockConfig[];
}

export const PROFILE_BANNERS: {
  id: string;
  label: string;
  background: string;
  reqStreak?: number;
}[] = [
  {
    id: "midnight-torii",
    label: "Cobalt Broadcast",
    background:
      "radial-gradient(circle at 82% 24%, rgba(41,121,255,0.38), transparent 54%), linear-gradient(135deg, #0D1528 0%, #16284C 55%, #0B0C10 100%)",
  },
  {
    id: "sakura-night",
    label: "Crimson Polarity",
    background:
      "radial-gradient(circle at 80% 30%, rgba(255,51,85,0.36), transparent 54%), linear-gradient(135deg, #260E18 0%, #421526 55%, #0D0B10 100%)",
  },
  {
    id: "mint-shibuya",
    label: "Emerald Telemetry",
    background:
      "radial-gradient(circle at 78% 26%, rgba(24,226,153,0.32), transparent 54%), linear-gradient(135deg, #0B2220 0%, #123D37 55%, #0B0E12 100%)",
  },
  {
    id: "crimson-duel",
    label: "VCT Stage Red",
    background:
      "radial-gradient(circle at 82% 28%, rgba(255,51,85,0.42), transparent 52%), linear-gradient(135deg, #2B0D14 0%, #521623 55%, #120A0E 100%)",
  },
  {
    id: "amber-archive",
    label: "Grand Final Gold",
    background:
      "radial-gradient(circle at 80% 28%, rgba(255,200,59,0.36), transparent 54%), linear-gradient(135deg, #261E0E 0%, #463514 55%, #120F0A 100%)",
  },
  ...STREAK_BANNERS,
];

export const PROFILE_ACCENTS: { label: string; hex: string }[] = [
  { label: "Cobalt", hex: "#2979FF" },
  { label: "Emerald", hex: "#18E299" },
  { label: "Crimson", hex: "#FF3355" },
  { label: "Amber", hex: "#FFC83B" },
  { label: "Sky", hex: "#38BDF8" },
  { label: "Violet", hex: "#A855F7" },
];

export const DEFAULT_PROFILE_CONFIG: UserProfileConfig = {
  customTitle: "Sensei Abydos",
  layout: "banner-hero",
  bannerId: "midnight-torii",
  bannerImageUrl: "",
  avatarImageUrl: "",
  accentColor: "#F0C457",
  bioBBCode:
    "Suka tebak karakter [color=#F0C457]Blue Archive[/color] & [badge]HoloID[/badge]\n[quote]Kalau bingung, coba tanya warna rambut dulu.[/quote]\n[spoiler]Oshi rahasia: Takanashi Hoshino[/spoiler]",
  oshiIds: ["ani-386545", "ani-176754"],
  tags: ["Blue Archive", "Genshin", "VTuber"],
  blocks: [
    { id: "bio", label: "Bio BBCode", enabled: true },
    { id: "oshi", label: "Oshi Showcase", enabled: true },
    { id: "tags", label: "Tags Minat", enabled: true },
    { id: "stats", label: "Statistik Ringkas", enabled: false },
  ],
};

export const PROFILE_PRESETS: {
  id: string;
  label: string;
  sigilId: string;
  config: UserProfileConfig;
}[] = [
  {
    id: "sensei",
    label: "Sensei Abydos",
    sigilId: "tsuki",
    config: DEFAULT_PROFILE_CONFIG,
  },
  {
    id: "holoid",
    label: "Pawang HoloID",
    sigilId: "koe",
    config: {
      customTitle: "Penonton Live 24/7",
      layout: "oshi-spotlight",
      bannerId: "mint-shibuya",
      bannerImageUrl: "",
      avatarImageUrl: "",
      accentColor: "#41DFB3",
      bioBBCode:
        "[box]Team [b]Hololive ID[/b] & [color=#41DFB3]VTuber Lore[/color][/box]\nJangan kasih aku karakter mecha tahun 80an ya.",
      oshiIds: ["ani-169504", "ani-206017"],
      tags: ["Hololive ID", "Suisei", "Karaoke Stream"],
      blocks: [
        { id: "oshi", label: "Oshi Showcase", enabled: true },
        { id: "bio", label: "Bio BBCode", enabled: true },
        { id: "tags", label: "Tags Minat", enabled: true },
        { id: "stats", label: "Statistik Ringkas", enabled: true },
      ],
    },
  },
  {
    id: "chaos",
    label: "Meme Lord",
    sigilId: "wara",
    config: {
      customTitle: "Pengirim Isekai",
      layout: "compact-card",
      bannerId: "crimson-duel",
      bannerImageUrl: "",
      avatarImageUrl: "",
      accentColor: "#F28FB0",
      bioBBCode:
        "[badge]Meme Hunter[/badge] [b]No Mercy di Meja Poker[/b]\n[spoiler]Siap-siap aku kasih Truck-kun ronde depan.[/spoiler]",
      oshiIds: ["ani-257562", "ani-4004", "ani-138100"],
      tags: ["Meme Anime", "JoJo", "Chaos 8 Pemain"],
      blocks: [
        { id: "tags", label: "Tags Minat", enabled: true },
        { id: "bio", label: "Bio BBCode", enabled: true },
        { id: "oshi", label: "Oshi Showcase", enabled: true },
        { id: "stats", label: "Statistik Ringkas", enabled: false },
      ],
    },
  },
];

const BBCODE_TOOLBAR: { label: string; snippet: string }[] = [
  { label: "[b]", snippet: "[b]tebal[/b]" },
  { label: "[i]", snippet: "[i]miring[/i]" },
  { label: "[color]", snippet: "[color=#F0C457]teks warna[/color]" },
  { label: "[badge]", snippet: "[badge]Badge[/badge]" },
  { label: "[quote]", snippet: "\n[quote]Kutipan favorit[/quote]" },
  { label: "[box]", snippet: "\n[box]Kotak sorotan[/box]" },
  { label: "[spoiler]", snippet: "\n[spoiler]Rahasia kecil[/spoiler]" },
];

interface UserProfileCardProps {
  nickname: string;
  sigilId: string;
  discordConnected: boolean;
  discordLabel?: string;
  wins?: number;
  points?: number;
  catalog?: PreviewCharacter[];
  oshiCharactersOverride?: PreviewCharacter[];
  config: UserProfileConfig;
  onOpenStudio?: () => void;
  onOpenProfilePage?: () => void;
  onToggleDiscord?: () => void;
  id?: string;
}

/**
 * Mini Profile Card shown on Beranda (and inside Profile Studio live preview).
 */
export function UserProfileCard({
  nickname,
  sigilId,
  discordConnected,
  discordLabel,
  wins = 0,
  points = 0,
  catalog,
  oshiCharactersOverride,
  config,
  onOpenStudio,
  onOpenProfilePage,
  onToggleDiscord,
  id,
}: UserProfileCardProps) {
  const sigil =
    HOUSE_SIGILS.find((s) => s.id === sigilId) ?? HOUSE_SIGILS[0];
  const banner =
    PROFILE_BANNERS.find((b) => b.id === config.bannerId) ?? PROFILE_BANNERS[0];
  const oshiSource = catalog && catalog.length > 0 ? catalog : PREVIEW_CHARACTERS;
  const oshiById = new Map<string, PreviewCharacter>();
  for (const c of oshiSource) oshiById.set(c.id, c);
  for (const c of oshiCharactersOverride ?? []) oshiById.set(c.id, c);
  const oshiList: PreviewCharacter[] = config.oshiIds
    .map((oid) => oshiById.get(oid))
    .filter((c): c is PreviewCharacter => Boolean(c));

  const displayName = nickname.trim() || "Sensei";
  const safeBannerUrl = sanitizeBannerUrl(config.bannerImageUrl);
  const safeAvatarUrl = sanitizeBannerUrl(config.avatarImageUrl);
  const [bannerImgFailed, setBannerImgFailed] = useState(false);
  const [avatarImgFailed, setAvatarImgFailed] = useState(false);

  useEffect(() => {
    setBannerImgFailed(false);
  }, [safeBannerUrl]);

  useEffect(() => {
    setAvatarImgFailed(false);
  }, [safeAvatarUrl]);

  const showBio = config.blocks.some((b) => b.id === "bio" && b.enabled);
  const showOshi = config.blocks.some((b) => b.id === "oshi" && b.enabled);
  const showTags = config.blocks.some((b) => b.id === "tags" && b.enabled);
  const showStats = config.blocks.some((b) => b.id === "stats" && b.enabled);

  return (
    <article
      id={id}
      className="hud-panel esports-chamfer flex h-full scroll-mt-24 flex-col overflow-hidden"
    >
      {/* Slim Tactical Banner Top */}
      <div
        style={{ background: banner.background }}
        className="relative h-24 w-full shrink-0 overflow-hidden border-b border-[#283248]"
      >
        {safeBannerUrl && !bannerImgFailed ? (
          <img
            src={safeBannerUrl}
            alt=""
            width={640}
            height={160}
            referrerPolicy="no-referrer"
            onError={() => setBannerImgFailed(true)}
            className="pointer-events-none absolute inset-0 h-full w-full object-cover"
          />
        ) : null}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#13161F] via-[#13161F]/35 to-transparent"
        />
        <span className="pointer-events-none absolute right-3 top-2.5 rounded-sm border border-white/15 bg-[#0B0C10]/75 px-2 py-0.5 font-mono text-[9px] font-bold uppercase tracking-widest text-[#9BA7C2]">
          PLAYER CARD
        </span>
      </div>

      {/* Tactical Player Body */}
      <div className="relative z-10 flex flex-1 flex-col justify-between px-5 pb-5">
        <div>
          <div className="-mt-9 flex items-end gap-3.5">
            {onOpenProfilePage ? (
              <button
                type="button"
                onClick={onOpenProfilePage}
                title={`Lihat profil ${displayName}`}
                aria-label={`Buka profil ${displayName}`}
                style={{
                  borderColor: "#283248",
                  color: config.accentColor,
                }}
                className="group relative flex h-[68px] w-[68px] shrink-0 items-center justify-center overflow-hidden rounded-sm border-2 bg-[#0B0C10] font-display text-2xl shadow-xl transition-transform duration-150 hover:scale-105 hover:border-[#2979FF]"
              >
                {safeAvatarUrl && !avatarImgFailed ? (
                  <img
                    src={safeAvatarUrl}
                    alt={displayName}
                    width={68}
                    height={68}
                    referrerPolicy="no-referrer"
                    onError={() => setAvatarImgFailed(true)}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  sigil.kanji
                )}
                <span className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/60 opacity-0 transition-opacity duration-150 group-hover:opacity-100">
                  <UserProfileIcon className="h-5 w-5 text-[#2979FF]" />
                </span>
              </button>
            ) : (
              <span
                style={{
                  borderColor: "#283248",
                  color: config.accentColor,
                }}
                className="flex h-[68px] w-[68px] shrink-0 items-center justify-center overflow-hidden rounded-sm border-2 bg-[#0B0C10] font-display text-2xl shadow-xl"
              >
                {safeAvatarUrl && !avatarImgFailed ? (
                  <img
                    src={safeAvatarUrl}
                    alt={displayName}
                    width={68}
                    height={68}
                    referrerPolicy="no-referrer"
                    onError={() => setAvatarImgFailed(true)}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  sigil.kanji
                )}
              </span>
            )}

            <div className="min-w-0 pb-0.5">
              {onOpenProfilePage ? (
                <button
                  type="button"
                  onClick={onOpenProfilePage}
                  className="block max-w-full truncate font-display text-lg uppercase tracking-wide text-[#F2F5FA] transition-colors hover:text-[#68A3FF]"
                >
                  {displayName}
                </button>
              ) : (
                <h2 className="truncate font-display text-lg uppercase tracking-wide text-[#F2F5FA]">
                  {displayName}
                </h2>
              )}
              {config.customTitle.trim() ? (
                <span
                  style={{
                    backgroundColor: config.accentColor,
                    color: "#0B0C10",
                  }}
                  className="mt-0.5 inline-block rounded-sm px-2 py-0.5 font-mono text-[10px] font-black uppercase tracking-wider"
                >
                  {config.customTitle.trim()}
                </span>
              ) : (
                <p className="mt-0.5 font-mono text-[11px] font-semibold text-[#9BA7C2]">
                  {discordConnected && discordLabel
                    ? discordLabel
                    : sigil.faculty}
                </p>
              )}
            </div>
          </div>

          {showBio ? (
            <div className="mt-3.5 text-xs leading-relaxed text-[#9BA7C2]">
              {config.bioBBCode.trim() ? (
                <SafeBBCodeView text={config.bioBBCode} />
              ) : (
                <p className="italic text-[#697796]">Belum ada bio profil.</p>
              )}
            </div>
          ) : null}

          {showOshi && oshiList.length > 0 ? (
            <div className="mt-4 grid grid-cols-3 gap-2">
              {oshiList.slice(0, 3).map((char) => (
                <div
                  key={char.id}
                  className="flex flex-col items-center gap-1.5 rounded-sm border border-[#242D40] bg-[#0B0C10] px-2 py-2.5 text-center"
                >
                  <CharacterThumb character={char} size="sm" />
                  <span className="w-full truncate text-[11px] font-bold text-[#F2F5FA]">
                    {char.name}
                  </span>
                </div>
              ))}
            </div>
          ) : null}

          {showStats ? (
            <div className="mt-4 grid grid-cols-2 gap-2 text-center">
              <div className="rounded-sm border border-[#242D40] bg-[#0B0C10] py-2">
                <p
                  style={{ color: config.accentColor }}
                  className="font-mono text-sm font-extrabold tabular-nums"
                >
                  {wins}
                </p>
                <p className="font-mono text-[10px] uppercase text-[#9BA7C2]">
                  WIN
                </p>
              </div>
              <div className="rounded-sm border border-[#242D40] bg-[#0B0C10] py-2">
                <p className="font-mono text-sm font-extrabold tabular-nums text-[#F2F5FA]">
                  {points} PT
                </p>
                <p className="font-mono text-[10px] uppercase text-[#9BA7C2]">
                  SCORE
                </p>
              </div>
            </div>
          ) : null}
        </div>

        <div className="mt-4 space-y-3">
          {showTags && config.tags.length > 0 ? (
            <div className="flex flex-wrap items-center justify-center gap-1.5 border-t border-[#242D40] pt-3.5">
              {config.tags.map((tag) => (
                <span
                  key={tag}
                  style={{
                    borderColor: `${config.accentColor}66`,
                    color: config.accentColor,
                  }}
                  className="rounded-sm border bg-[#0B0C10] px-2 py-0.5 font-mono text-[10px] font-bold"
                >
                  #{tag}
                </span>
              ))}
            </div>
          ) : null}

          {(!discordConnected && onToggleDiscord) || onOpenStudio ? (
            <div className="flex flex-wrap items-center justify-center gap-2 border-t border-[#242D40] pt-3">
              {!discordConnected && onToggleDiscord ? (
                <button
                  type="button"
                  onClick={onToggleDiscord}
                  className="esports-chamfer-sm inline-flex min-h-[42px] items-center gap-1.5 border border-[#283248] bg-[#0B0C10] px-3.5 font-mono text-xs font-bold uppercase tracking-wider text-[#F2F5FA] transition-colors hover:border-[#18E299] hover:text-[#18E299]"
                >
                  <DiscordMarkIcon className="h-3.5 w-3.5" />
                  Discord
                </button>
              ) : null}
              {onOpenStudio ? (
                <button
                  type="button"
                  onClick={onOpenStudio}
                  className="esports-chamfer-sm inline-flex min-h-[42px] items-center gap-1.5 bg-[#2979FF] px-4 font-mono text-xs font-extrabold uppercase tracking-wider text-white transition-colors hover:bg-[#448AFF]"
                >
                  <QuillNoteIcon className="h-3.5 w-3.5" />
                  Kustomisasi
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
    </article>
  );
}

interface ProfileStudioModalProps {
  open: boolean;
  onClose: () => void;
  nickname: string;
  onChangeNickname: (val: string) => void;
  sigilId: string;
  onChangeSigil: (val: string) => void;
  discordConnected: boolean;
  catalog?: PreviewCharacter[];
  initialOshiCharacters?: PreviewCharacter[];
  bestDailyStreak?: number;
  config: UserProfileConfig;
  onChangeConfig: (next: UserProfileConfig) => void;
}

export function ProfileStudioModal({
  open,
  onClose,
  nickname,
  onChangeNickname,
  sigilId,
  onChangeSigil,
  discordConnected,
  catalog,
  initialOshiCharacters,
  bestDailyStreak = 0,
  config,
  onChangeConfig,
}: ProfileStudioModalProps) {
  const baseCatalog = catalog && catalog.length > 0 ? catalog : PREVIEW_CHARACTERS;
  const [tab, setTab] = useState<"visual" | "blocks" | "bbcode">("visual");
  const [tagsDraft, setTagsDraft] = useState(config.tags.join(", "));
  const [oshiQuery, setOshiQuery] = useState("");
  const [oshiResults, setOshiResults] = useState<PreviewCharacter[]>(baseCatalog);
  const [oshiTotalDb, setOshiTotalDb] = useState<number>(baseCatalog.length);
  const [oshiSearching, setOshiSearching] = useState(false);
  const [knownOshiMap, setKnownOshiMap] = useState<
    Record<string, PreviewCharacter>
  >(() => {
    const map: Record<string, PreviewCharacter> = {};
    for (const c of baseCatalog) map[c.id] = c;
    for (const c of initialOshiCharacters ?? []) map[c.id] = c;
    return map;
  });

  useEffect(() => {
    setKnownOshiMap((prev) => {
      const next = { ...prev };
      for (const c of baseCatalog) next[c.id] = c;
      for (const c of initialOshiCharacters ?? []) next[c.id] = c;
      return next;
    });
  }, [baseCatalog, initialOshiCharacters]);

  // Live server search across all 2,111+ characters in Neon.tech when Oshi tab is open
  useEffect(() => {
    if (!open || tab !== "blocks") return;
    let cancelled = false;
    const q = oshiQuery.trim();
    const delay = q ? 200 : 0;
    const timer = window.setTimeout(() => {
      setOshiSearching(true);
      const params = new URLSearchParams();
      if (q) params.set("search", q);
      params.set("limit", q ? "100" : "36");
      fetch(`/api/characters?${params.toString()}`)
        .then((r) => r.json())
        .then(
          (data: {
            characters?: PreviewCharacter[];
            totalInDatabase?: number;
          }) => {
            if (cancelled) return;
            const list = data.characters ?? [];
            if (list.length > 0 || q) {
              setOshiResults(list);
              setKnownOshiMap((prev) => {
                const next = { ...prev };
                for (const c of list) next[c.id] = c;
                return next;
              });
            }
            if (typeof data.totalInDatabase === "number") {
              setOshiTotalDb(data.totalInDatabase);
            }
          }
        )
        .catch(() => {
          if (!cancelled && !q) setOshiResults(baseCatalog);
        })
        .finally(() => {
          if (!cancelled) setOshiSearching(false);
        });
    }, delay);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, tab, oshiQuery, baseCatalog]);

  const resolvedOshiPool = Object.values(knownOshiMap);

  const tagsKey = config.tags.join("|");
  useEffect(() => {
    setTagsDraft((prev) => {
      const prevKey = prev
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 5)
        .join("|");
      return prevKey === tagsKey ? prev : config.tags.join(", ");
    });
  }, [open, tagsKey, config.tags]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  function moveBlock(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= config.blocks.length) return;
    const nextBlocks = [...config.blocks];
    const [item] = nextBlocks.splice(index, 1);
    nextBlocks.splice(target, 0, item);
    onChangeConfig({ ...config, blocks: nextBlocks });
  }

  function toggleBlock(id: ProfileBlockId) {
    onChangeConfig({
      ...config,
      blocks: config.blocks.map((b) =>
        b.id === id ? { ...b, enabled: !b.enabled } : b
      ),
    });
  }

  function toggleOshi(charId: string) {
    const exists = config.oshiIds.includes(charId);
    if (exists) {
      onChangeConfig({
        ...config,
        oshiIds: config.oshiIds.filter((id) => id !== charId),
      });
      return;
    }
    if (config.oshiIds.length >= 3) {
      onChangeConfig({
        ...config,
        oshiIds: [...config.oshiIds.slice(1), charId],
      });
      return;
    }
    onChangeConfig({ ...config, oshiIds: [...config.oshiIds, charId] });
  }

  function appendBBCode(snippet: string) {
    const nextText = config.bioBBCode
      ? `${config.bioBBCode}${snippet.startsWith("\n") ? "" : " "}${snippet}`
      : snippet.trimStart();
    onChangeConfig({ ...config, bioBBCode: nextText });
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-studio-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        className="hud-panel esports-chamfer flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#283248] px-5 py-4 sm:px-6">
          <div>
            <h2
              id="profile-studio-title"
              className="font-display text-xl uppercase tracking-wide text-[#F2F5FA] sm:text-2xl"
            >
              Profile Studio <span className="text-[#68A3FF]">// Tactical Card</span>
            </h2>
            <p className="text-xs text-[#9BA7C2]">
              Rancang kartu identitas kompetitifmu (Visual Builder + BBCode Aman).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup Profile Studio"
            className="esports-chamfer-sm flex min-h-[42px] min-w-[42px] items-center justify-center border border-[#283248] bg-[#0B0C10] text-[#F2F5FA] hover:border-[#FF3355] hover:bg-[#FF3355] hover:text-white"
          >
            <CrossSealIcon className="h-4 w-4" />
          </button>
        </div>

        {/* Preset Strip */}
        <div className="flex flex-wrap items-center gap-2 border-b border-white/10 bg-[var(--bg-canvas)]/55 px-5 py-3 sm:px-6">
          <span className="text-xs font-bold text-[#C4CADB]">
            Coba Preset Variasi:
          </span>
          {PROFILE_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => {
                onChangeSigil(preset.sigilId);
                onChangeConfig({
                  ...preset.config,
                  // Preserve admin-granted title and user's custom image links.
                  customTitle: config.customTitle,
                  avatarImageUrl: config.avatarImageUrl,
                  bannerImageUrl: config.bannerImageUrl,
                });
              }}
              className="min-h-[34px] rounded-full bg-white/10 px-3 text-xs font-bold text-[#F6F3EC] transition-colors hover:bg-[#F0C457] hover:text-[#0D111C]"
            >
              {preset.label}
            </button>
          ))}
        </div>

        {/* Body: Left Editor + Right Live Preview */}
        <div className="grid flex-1 gap-6 overflow-y-auto p-5 sm:p-6 lg:grid-cols-12">
          {/* Left 7 Cols: Editor Tabs */}
          <div className="space-y-5 lg:col-span-7">
            <div
              role="tablist"
              aria-label="Tab editor profil"
              className="inline-flex flex-wrap rounded-full bg-[var(--bg-canvas)]/85 p-1 ring-1 ring-white/12"
            >
              {[
                { id: "visual" as const, label: "1. Gaya & Warna" },
                { id: "blocks" as const, label: "2. Blok & Oshi" },
                { id: "bbcode" as const, label: "3. Bio BBCode" },
              ].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={tab === item.id}
                  onClick={() => setTab(item.id)}
                  className={`min-h-[38px] rounded-full px-3.5 text-xs font-bold transition-colors ${
                    tab === item.id
                      ? "bg-[#F0C457] text-[#0D111C]"
                      : "text-[#C4CADB] hover:text-[#F6F3EC]"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {tab === "visual" ? (
              <div className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="studio-nickname"
                      className="block text-xs font-bold text-[#C4CADB]"
                    >
                      Nama Panggilan
                    </label>
                    <input
                      id="studio-nickname"
                      type="text"
                      maxLength={20}
                      value={nickname}
                      onChange={(e) => onChangeNickname(e.target.value)}
                      className="mt-1.5 min-h-[44px] w-full rounded-2xl bg-[var(--bg-canvas)]/90 px-3.5 text-sm text-[#F6F3EC] ring-1 ring-white/15"
                    />
                  </div>
                  <div>
                    <p className="block text-xs font-bold text-[#C4CADB]">
                      Custom Title / Gelar
                    </p>
                    <div className="mt-1.5 flex min-h-[44px] items-center justify-between gap-2 rounded-2xl bg-[var(--bg-canvas)]/55 px-3.5 text-xs ring-1 ring-white/10">
                      <span className="truncate font-bold text-[#F6F3EC]">
                        {config.customTitle.trim() || "Belum ada gelar"}
                      </span>
                      <span className="shrink-0 rounded-full bg-[#F0C457]/16 px-2.5 py-0.5 text-[10px] font-bold text-[#F0C457]">
                        Khusus Super Admin
                      </span>
                    </div>
                  </div>
                </div>

                <fieldset>
                  <legend className="text-xs font-bold text-[#C4CADB]">
                    Lambang Fakultas
                  </legend>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {HOUSE_SIGILS.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => onChangeSigil(s.id)}
                        aria-pressed={sigilId === s.id}
                        className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-3 text-xs font-bold ${
                          sigilId === s.id
                            ? "bg-[#F0C457] text-[#0D111C]"
                            : "bg-[var(--bg-canvas)]/80 text-[#C4CADB] ring-1 ring-white/12"
                        }`}
                      >
                        <span>{s.kanji}</span>
                        <span>{s.shortLabel}</span>
                      </button>
                    ))}
                  </div>
                </fieldset>

                <fieldset>
                  <legend className="text-xs font-bold text-[#C4CADB]">
                    Gaya Layout Kartu
                  </legend>
                  <div className="mt-1.5 grid grid-cols-3 gap-2">
                    {[
                      { id: "banner-hero" as const, label: "Banner Hero" },
                      {
                        id: "oshi-spotlight" as const,
                        label: "Oshi Spotlight",
                      },
                      { id: "compact-card" as const, label: "Compact" },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          onChangeConfig({ ...config, layout: opt.id })
                        }
                        aria-pressed={config.layout === opt.id}
                        className={`min-h-[42px] rounded-2xl px-3 text-xs font-bold ${
                          config.layout === opt.id
                            ? "bg-[#41DFB3] text-[#0B1512]"
                            : "bg-[var(--bg-canvas)]/80 text-[#C4CADB] ring-1 ring-white/12"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </fieldset>

                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="studio-avatar-url"
                      className="block text-xs font-bold text-[#C4CADB]"
                    >
                      Link Foto Profil / Avatar (HTTPS, Opsional)
                    </label>
                    <div className="flex gap-2">
                      <input
                        id="studio-avatar-url"
                        type="url"
                        value={config.avatarImageUrl}
                        onChange={(e) =>
                          onChangeConfig({
                            ...config,
                            avatarImageUrl: e.target.value,
                          })
                        }
                        placeholder="https://... (avatar jpg, png, webp, gif)"
                        className="min-h-[44px] min-w-0 flex-1 rounded-2xl bg-[var(--bg-canvas)]/90 px-3.5 text-sm text-[#F6F3EC] ring-1 ring-white/15 placeholder:text-[#C4CADB]/60"
                      />
                      {config.avatarImageUrl ? (
                        <button
                          type="button"
                          onClick={() =>
                            onChangeConfig({ ...config, avatarImageUrl: "" })
                          }
                          className="min-h-[44px] shrink-0 rounded-full bg-white/10 px-3.5 text-xs font-bold text-[#F6F3EC] hover:bg-[#F47C87]/20 hover:text-[#F47C87]"
                        >
                          Hapus
                        </button>
                      ) : null}
                    </div>
                    {config.avatarImageUrl.trim() &&
                    !sanitizeBannerUrl(config.avatarImageUrl) ? (
                      <p role="alert" className="text-xs font-bold text-[#F47C87]">
                        Link foto profil harus diawali https:// yang valid.
                      </p>
                    ) : null}
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="studio-banner-url"
                      className="block text-xs font-bold text-[#C4CADB]"
                    >
                      Link Gambar Banner (HTTPS, Opsional)
                    </label>
                    <div className="flex gap-2">
                      <input
                        id="studio-banner-url"
                        type="url"
                        value={config.bannerImageUrl}
                        onChange={(e) =>
                          onChangeConfig({
                            ...config,
                            bannerImageUrl: e.target.value,
                          })
                        }
                        placeholder="https://... (banner jpg, png, webp, gif)"
                        className="min-h-[44px] min-w-0 flex-1 rounded-2xl bg-[var(--bg-canvas)]/90 px-3.5 text-sm text-[#F6F3EC] ring-1 ring-white/15 placeholder:text-[#C4CADB]/60"
                      />
                      {config.bannerImageUrl ? (
                        <button
                          type="button"
                          onClick={() =>
                            onChangeConfig({ ...config, bannerImageUrl: "" })
                          }
                          className="min-h-[44px] shrink-0 rounded-full bg-white/10 px-3.5 text-xs font-bold text-[#F6F3EC] hover:bg-[#F47C87]/20 hover:text-[#F47C87]"
                        >
                          Hapus
                        </button>
                      ) : null}
                    </div>
                    {config.bannerImageUrl.trim() &&
                    !sanitizeBannerUrl(config.bannerImageUrl) ? (
                      <p role="alert" className="text-xs font-bold text-[#F47C87]">
                        Link banner harus diawali https:// yang valid.
                      </p>
                    ) : (
                      <p className="text-[11px] text-[#C4CADB]">
                        Foto profil & banner hanya menyimpan link URL (tidak
                        menyimpan file gambar di database).
                      </p>
                    )}
                  </div>
                </div>

                <fieldset>
                  <legend className="text-xs font-bold text-[#C4CADB]">
                    Banner Preset dan Hadiah Daily Streak
                  </legend>
                  <div className="mt-1.5 grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {PROFILE_BANNERS.map((banner) => {
                      const locked =
                        Boolean(banner.reqStreak) &&
                        bestDailyStreak < (banner.reqStreak ?? 0);
                      return (
                        <button
                          key={banner.id}
                          type="button"
                          disabled={locked}
                          onClick={() => {
                            if (!locked) {
                              onChangeConfig({ ...config, bannerId: banner.id });
                            }
                          }}
                          aria-pressed={config.bannerId === banner.id}
                          style={{ background: banner.background }}
                          className={`min-h-[46px] rounded-2xl px-3 py-1.5 text-xs font-extrabold text-white transition-opacity ${
                            locked
                              ? "cursor-not-allowed opacity-55 ring-1 ring-white/10"
                              : config.bannerId === banner.id
                                ? "ring-2 ring-[#F0C457]"
                                : "ring-1 ring-white/15"
                          }`}
                        >
                          <span className="block truncate">{banner.label}</span>
                          {banner.reqStreak ? (
                            <span className="block text-[10px] font-semibold text-[#F0C457]">
                              {locked
                                ? `Terkunci · Streak ${banner.reqStreak}`
                                : `Hadiah Streak ${banner.reqStreak}`}
                            </span>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                </fieldset>

                <fieldset>
                  <legend className="text-xs font-bold text-[#C4CADB]">
                    Warna Aksen Profil
                  </legend>
                  <div className="mt-1.5 flex flex-wrap gap-2">
                    {PROFILE_ACCENTS.map((acc) => (
                      <button
                        key={acc.hex}
                        type="button"
                        onClick={() =>
                          onChangeConfig({ ...config, accentColor: acc.hex })
                        }
                        aria-pressed={config.accentColor === acc.hex}
                        className={`inline-flex min-h-[38px] items-center gap-2 rounded-full bg-[var(--bg-canvas)]/85 px-3 text-xs font-bold text-[#F6F3EC] ${
                          config.accentColor === acc.hex
                            ? "ring-2 ring-white"
                            : "ring-1 ring-white/15"
                        }`}
                      >
                        <span
                          style={{ backgroundColor: acc.hex }}
                          className="h-3.5 w-3.5 rounded-full"
                        />
                        {acc.label}
                      </button>
                    ))}
                  </div>
                </fieldset>
              </div>
            ) : null}

            {tab === "blocks" ? (
              <div className="space-y-5">
                <div>
                  <p className="text-xs font-bold text-[#C4CADB]">
                    Susun & Aktifkan Blok Profil (Naik / Turun)
                  </p>
                  <ul className="mt-2 space-y-2">
                    {config.blocks.map((block, idx) => (
                      <li
                        key={block.id}
                        className="flex items-center justify-between gap-2 rounded-2xl bg-[var(--bg-canvas)]/80 px-3.5 py-2.5 ring-1 ring-white/10"
                      >
                        <label className="flex items-center gap-2.5 text-sm font-bold text-[#F6F3EC]">
                          <input
                            type="checkbox"
                            checked={block.enabled}
                            onChange={() => toggleBlock(block.id)}
                            className="h-4 w-4 accent-[#F0C457]"
                          />
                          {block.label}
                        </label>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => moveBlock(idx, -1)}
                            aria-label={`Pindah ${block.label} ke atas`}
                            className="min-h-[34px] rounded-full bg-white/10 px-2.5 text-xs font-bold text-[#F6F3EC] disabled:opacity-35"
                          >
                            Naik
                          </button>
                          <button
                            type="button"
                            disabled={idx === config.blocks.length - 1}
                            onClick={() => moveBlock(idx, 1)}
                            aria-label={`Pindah ${block.label} ke bawah`}
                            className="min-h-[34px] rounded-full bg-white/10 px-2.5 text-xs font-bold text-[#F6F3EC] disabled:opacity-35"
                          >
                            Turun
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>

                <div>
                  <label
                    htmlFor="studio-tags"
                    className="block text-xs font-bold text-[#C4CADB]"
                  >
                    Tags Minat (Pisahkan koma, maks 5)
                  </label>
                  <input
                    id="studio-tags"
                    type="text"
                    value={tagsDraft}
                    onChange={(e) => {
                      setTagsDraft(e.target.value);
                      const parsed = e.target.value
                        .split(",")
                        .map((s) => s.trim())
                        .filter(Boolean)
                        .slice(0, 5);
                      onChangeConfig({ ...config, tags: parsed });
                    }}
                    onBlur={() => setTagsDraft(config.tags.join(", "))}
                    placeholder="Blue Archive, HoloID, Genshin"
                    className="mt-1.5 min-h-[44px] w-full rounded-2xl bg-[var(--bg-canvas)]/90 px-3.5 text-sm text-[#F6F3EC] ring-1 ring-white/15"
                  />
                </div>

                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor="studio-oshi-search"
                      className="text-xs font-bold text-[#C4CADB]"
                    >
                      Pilih Karakter Oshi dari Database ({config.oshiIds.length}
                      /3 · Total {oshiTotalDb} karakter)
                    </label>
                    {oshiSearching ? (
                      <span className="text-[11px] font-bold text-[#F0C457]">
                        Mencari...
                      </span>
                    ) : null}
                  </div>

                  {/* Currently Selected Oshi Chips */}
                  {config.oshiIds.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {config.oshiIds.map((oid) => {
                        const char = knownOshiMap[oid];
                        if (!char) return null;
                        return (
                          <button
                            key={oid}
                            type="button"
                            onClick={() => toggleOshi(oid)}
                            className="inline-flex min-h-[38px] items-center gap-2 rounded-full bg-[#F0C457] py-1 pl-1.5 pr-3 text-xs font-extrabold text-[#0D111C] hover:bg-[#f7d57b]"
                          >
                            <CharacterThumb character={char} size="sm" />
                            <span>{char.name}</span>
                            <span aria-hidden="true" className="opacity-70">
                              ×
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  ) : null}

                  {/* Live Search across all 2,111+ characters */}
                  <input
                    id="studio-oshi-search"
                    type="search"
                    value={oshiQuery}
                    onChange={(e) => setOshiQuery(e.target.value)}
                    placeholder="Cari dari semua karakter: Gojo, Furina, Hoshino, Suisei, Luffy..."
                    className="min-h-[44px] w-full rounded-2xl bg-[var(--bg-canvas)]/90 px-3.5 text-sm text-[#F6F3EC] ring-1 ring-white/15 placeholder:text-[#C4CADB]/60"
                  />

                  {oshiResults.length === 0 && !oshiSearching ? (
                    <p className="rounded-xl bg-[var(--bg-canvas)]/70 px-3 py-2 text-xs text-[#C4CADB]">
                      Tidak ditemukan karakter untuk &ldquo;{oshiQuery}&rdquo;.
                    </p>
                  ) : (
                    <div className="grid max-h-56 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-2">
                      {oshiResults.map((char) => {
                        const picked = config.oshiIds.includes(char.id);
                        return (
                          <button
                            key={char.id}
                            type="button"
                            onClick={() => toggleOshi(char.id)}
                            aria-pressed={picked}
                            className={`flex items-center gap-2.5 rounded-2xl p-2 text-left transition-colors ${
                              picked
                                ? "bg-[#F0C457]/18 text-[#F6F3EC] ring-2 ring-[#F0C457]"
                                : "bg-[var(--bg-canvas)]/80 text-[#C4CADB] ring-1 ring-white/12 hover:bg-white/10 hover:text-[#F6F3EC]"
                            }`}
                          >
                            <CharacterThumb character={char} size="sm" />
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-xs font-bold text-[#F6F3EC]">
                                {char.name}
                              </span>
                              <span className="block truncate text-[10px] text-[#C4CADB]">
                                {char.origin}
                              </span>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            ) : null}

            {tab === "bbcode" ? (
              <div className="space-y-3">
                <div>
                  <p className="text-xs font-bold text-[#C4CADB]">
                    Sisip Cepat Tag BBCode Aman (Tanpa Raw HTML)
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {BBCODE_TOOLBAR.map((tool) => (
                      <button
                        key={tool.label}
                        type="button"
                        onClick={() => appendBBCode(tool.snippet)}
                        className="min-h-[36px] rounded-full bg-white/10 px-3 text-xs font-bold text-[#F0C457] transition-colors hover:bg-[#F0C457] hover:text-[#0D111C]"
                      >
                        {tool.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="studio-bbcode-textarea"
                    className="block text-xs font-bold text-[#C4CADB]"
                  >
                    Teks Bio BBCode
                  </label>
                  <textarea
                    id="studio-bbcode-textarea"
                    rows={6}
                    maxLength={400}
                    value={config.bioBBCode}
                    onChange={(e) =>
                      onChangeConfig({ ...config, bioBBCode: e.target.value })
                    }
                    placeholder="Tulis bio pakai [b], [i], [color=#F0C457], [badge], [quote], [box], [spoiler]..."
                    className="mt-1.5 w-full rounded-2xl bg-[var(--bg-canvas)]/90 p-3.5 text-sm leading-relaxed text-[#F6F3EC] ring-1 ring-white/15"
                  />
                  <p className="mt-1 text-[11px] text-[#C4CADB]">
                    Tag HTML seperti &lt;script&gt; otomatis ditampilkan sebagai
                    teks biasa agar aman dari XSS.
                  </p>
                </div>
              </div>
            ) : null}
          </div>

          {/* Right 5 Cols: Live Profile Card Preview */}
          <div className="space-y-3 lg:col-span-5">
            <p className="text-xs font-bold uppercase tracking-wider text-[#F0C457]">
              Live Preview Kartu Profilmu
            </p>
            <UserProfileCard
              nickname={nickname}
              sigilId={sigilId}
              discordConnected={discordConnected}
              catalog={resolvedOshiPool}
              config={config}
            />
          </div>
        </div>

        {/* Modal Footer */}
        <div className="flex items-center justify-between gap-3 border-t border-[#283248] bg-[#0B0C10]/80 px-5 py-3.5 sm:px-6">
          <p className="text-xs text-[#9BA7C2]">
            Perubahan tampilan dan Oshi langsung tersimpan ke profilmu.
          </p>
          <button
            type="button"
            onClick={onClose}
            className="esports-chamfer-sm min-h-[44px] bg-[#2979FF] px-6 font-mono text-xs font-extrabold uppercase tracking-wider text-white hover:bg-[#448AFF]"
          >
            Simpan & Tutup
          </button>
        </div>
      </div>
    </div>
  );
}

interface UserProfileFullPageProps {
  nickname: string;
  sigilId: string;
  discordConnected: boolean;
  discordLabel?: string;
  usernameSlug?: string;
  wins?: number;
  points?: number;
  canEdit?: boolean;
  catalog?: PreviewCharacter[];
  oshiCharactersOverride?: PreviewCharacter[];
  collectionCharacters?: PreviewCharacter[];
  progression?: UserProgressionSummary | null;
  recentMatches?: Array<{
    id: string;
    roomCode: string;
    characterName: string;
    characterOrigin: string;
    characterImageUrl?: string;
    rank: number | null;
    points: number;
    outcome: "won" | "forfeit" | "eliminated";
    playedAt: string;
  }>;
  config: UserProfileConfig;
  onOpenStudio?: () => void;
  onToggleDiscord?: () => void;
  onBackHome: () => void;
}

/**
 * Dedicated full User Profile Page (/u/<username>):
 * Full-width HTTPS banner, large HTTPS avatar, shareable URL copy,
 * spacious BBCode bio, Full-Art TCG Oshi Showcase, tags, and live match stats.
 */
export function UserProfileFullPage({
  nickname,
  sigilId,
  discordConnected,
  discordLabel,
  usernameSlug,
  wins = 0,
  points = 0,
  canEdit = true,
  catalog,
  oshiCharactersOverride,
  collectionCharacters = [],
  progression = null,
  recentMatches = [],
  config,
  onOpenStudio,
  onToggleDiscord,
  onBackHome,
}: UserProfileFullPageProps) {
  const sigil =
    HOUSE_SIGILS.find((s) => s.id === sigilId) ?? HOUSE_SIGILS[0];
  const banner =
    PROFILE_BANNERS.find((b) => b.id === config.bannerId) ?? PROFILE_BANNERS[0];
  const oshiSource = catalog && catalog.length > 0 ? catalog : PREVIEW_CHARACTERS;
  const oshiById = new Map<string, PreviewCharacter>();
  for (const c of oshiSource) oshiById.set(c.id, c);
  for (const c of oshiCharactersOverride ?? []) oshiById.set(c.id, c);
  const oshiList: PreviewCharacter[] = config.oshiIds
    .map((oid) => oshiById.get(oid))
    .filter((c): c is PreviewCharacter => Boolean(c));

  const displayName = nickname.trim() || "Sensei";
  const slug =
    usernameSlug?.trim() ||
    displayName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") ||
    "sensei";
  const sharePath = `/u/${slug}`;

  const safeBannerUrl = sanitizeBannerUrl(config.bannerImageUrl);
  const safeAvatarUrl = sanitizeBannerUrl(config.avatarImageUrl);
  const [bannerImgFailed, setBannerImgFailed] = useState(false);
  const [avatarImgFailed, setAvatarImgFailed] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    setBannerImgFailed(false);
  }, [safeBannerUrl]);

  useEffect(() => {
    setAvatarImgFailed(false);
  }, [safeAvatarUrl]);

  async function handleCopyProfileLink() {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${sharePath}`);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1800);
    }
  }

  return (
    <section>
      {/* Unified Tactical Profile Sheet */}
      <article className="hud-panel esports-chamfer overflow-hidden">
        {/* Banner with Always-Accessible Back (top-left) & Copy Link (top-right) */}
        <div
          style={{ background: banner.background }}
          className="relative h-48 w-full overflow-hidden border-b border-[#283248] sm:h-56"
        >
          {safeBannerUrl && !bannerImgFailed ? (
            <img
              src={safeBannerUrl}
              alt=""
              width={1200}
              height={260}
              referrerPolicy="no-referrer"
              onError={() => setBannerImgFailed(true)}
              className="pointer-events-none absolute inset-0 h-full w-full object-cover"
            />
          ) : null}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#13161F] via-[#13161F]/40 to-black/25"
          />

          <div className="absolute inset-x-4 top-4 z-10 flex items-center justify-between">
            <button
              type="button"
              onClick={onBackHome}
              aria-label="Kembali ke Beranda"
              title="Kembali ke Beranda"
              className="esports-chamfer-sm flex h-11 w-11 items-center justify-center border border-[#283248] bg-[#0B0C10]/90 text-[#F2F5FA] backdrop-blur-md transition-colors hover:border-[#2979FF] hover:text-white"
            >
              <ChevronLeftIcon className="h-4 w-4 text-[#2979FF]" />
            </button>

            <button
              type="button"
              onClick={handleCopyProfileLink}
              aria-label={copiedLink ? "Link profil tersalin" : `Salin link ${sharePath}`}
              title={copiedLink ? "Link tersalin" : `Salin link ${sharePath}`}
              className="esports-chamfer-sm flex h-11 items-center gap-1.5 border border-[#283248] bg-[#0B0C10]/90 px-3 font-mono text-[11px] font-bold uppercase text-[#18E299] backdrop-blur-md transition-colors hover:border-[#18E299]"
            >
              {copiedLink ? (
                <CheckSealIcon className="h-4 w-4" />
              ) : (
                <CopyDocIcon className="h-4 w-4" />
              )}
              <span>{copiedLink ? "COPIED" : "SHARE"}</span>
            </button>
          </div>
        </div>

        {/* Overlapping Avatar + Name + Custom Title + Edit Action */}
        <div className="relative z-10 px-5 pb-5 sm:px-7">
          <div className="-mt-12 flex items-end justify-between gap-4">
            <div className="flex min-w-0 items-end gap-4">
              <div
                style={{
                  borderColor: "#283248",
                  color: config.accentColor,
                }}
                className="flex h-[84px] w-[84px] shrink-0 items-center justify-center overflow-hidden rounded-sm border-2 bg-[#0B0C10] font-display text-3xl shadow-xl"
              >
                {safeAvatarUrl && !avatarImgFailed ? (
                  <img
                    src={safeAvatarUrl}
                    alt={displayName}
                    width={84}
                    height={84}
                    referrerPolicy="no-referrer"
                    onError={() => setAvatarImgFailed(true)}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  sigil.kanji
                )}
              </div>

              <div className="flex min-w-0 flex-wrap items-center gap-2.5 pb-1">
                <h1 className="truncate font-display text-2xl uppercase tracking-wide text-[#F2F5FA] sm:text-3xl">
                  {displayName}
                </h1>
                {config.customTitle.trim() ? (
                  <span
                    style={{
                      backgroundColor: config.accentColor,
                      color: "#0B0C10",
                    }}
                    className="rounded-sm px-2.5 py-0.5 font-mono text-xs font-black uppercase tracking-wider"
                  >
                    {config.customTitle.trim()}
                  </span>
                ) : null}
              </div>
            </div>

            <div className="mb-1 flex shrink-0 items-center gap-2">
              {!discordConnected && canEdit && onToggleDiscord ? (
                <button
                  type="button"
                  onClick={onToggleDiscord}
                  className="esports-chamfer-sm inline-flex min-h-[44px] items-center gap-1.5 border border-[#283248] bg-[#0B0C10] px-3.5 font-mono text-xs font-bold uppercase text-[#F2F5FA] hover:border-[#18E299] hover:text-[#18E299]"
                >
                  <DiscordMarkIcon className="h-3.5 w-3.5" />
                  Login Discord
                </button>
              ) : null}

              {canEdit && onOpenStudio ? (
                <button
                  type="button"
                  onClick={onOpenStudio}
                  aria-label="Edit Profile Studio"
                  title="Edit Profile Studio"
                  className="esports-chamfer-sm flex h-11 items-center gap-1.5 bg-[#2979FF] px-3.5 font-mono text-xs font-extrabold uppercase text-white transition-colors hover:bg-[#448AFF]"
                >
                  <QuillNoteIcon className="h-4 w-4" />
                  <span className="hidden sm:inline">Studio</span>
                </button>
              ) : null}
            </div>
          </div>
        </div>

        {/* Attached 8/4 Body Separated by Crisp Hairlines */}
        <div className="grid border-t border-white/8 lg:grid-cols-12">
          {/* Left 8 Cols: Bio + Pajangan Kartu Oshi */}
          <div className="divide-y divide-white/8 lg:col-span-8">
            <div className="px-5 py-5 sm:px-7">
              <h2 className="font-display text-base font-extrabold text-[#F6F3EC]">
                Tentang {displayName}
              </h2>
              <div className="mt-2.5 text-sm text-[#C4CADB]">
                {config.bioBBCode.trim() ? (
                  <SafeBBCodeView text={config.bioBBCode} />
                ) : (
                  <p className="text-xs italic text-[#9CA8C2]">
                    Bio masih kosong.
                  </p>
                )}
              </div>
            </div>

            <div className="px-5 py-5 sm:px-7">
              <div className="flex items-center justify-between gap-2 pb-4">
                <h2 className="font-display text-base font-extrabold text-[#F6F3EC]">
                  Pajangan Kartu Oshi
                </h2>
                {canEdit && onOpenStudio ? (
                  <button
                    type="button"
                    onClick={onOpenStudio}
                    className="min-h-[36px] rounded-full bg-white/8 px-3.5 text-xs font-bold text-[#F6F3EC] ring-1 ring-white/12 transition-colors hover:bg-[#F0C457] hover:text-[#0D111C]"
                  >
                    Ganti Oshi
                  </button>
                ) : null}
              </div>

              {oshiList.length === 0 ? (
                <p className="rounded-2xl bg-[var(--bg-canvas)]/65 p-5 text-center text-xs text-[#C4CADB]">
                  Belum ada karakter Oshi yang dipajang.
                </p>
              ) : (
                <div className="grid grid-cols-1 justify-items-center gap-4 sm:grid-cols-3">
                  {oshiList.map((char) => (
                    <RevealedIdentityCard
                      key={char.id}
                      character={char}
                      size="sm"
                    />
                  ))}
                </div>
              )}
            </div>

            {/* Koleksi Kartu Terbuka */}
            <div className="px-5 py-5 sm:px-7">
              <div className="flex items-center justify-between gap-2 pb-3">
                <h2 className="font-display text-base font-extrabold text-[#F6F3EC]">
                  Koleksi Kartu Terbuka
                </h2>
                <span className="rounded-full bg-[#41DFB3]/14 px-2.5 py-0.5 text-[11px] font-bold text-[#41DFB3]">
                  {progression?.collectionTotal ?? collectionCharacters.length} Kartu
                </span>
              </div>
              {collectionCharacters.length === 0 ? (
                <p className="rounded-2xl bg-[var(--bg-canvas)]/65 p-4 text-center text-xs text-[#9CA8C2]">
                  Belum ada kartu yang terpecahkan. Mainkan Room Multiplayer atau
                  Daily Challenge untuk membuka koleksi kartu.
                </p>
              ) : (
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  {collectionCharacters.slice(0, 12).map((char) => (
                    <div
                      key={char.id}
                      className="flex items-center gap-2.5 rounded-xl bg-[var(--bg-canvas)]/75 p-2.5 ring-1 ring-white/8"
                    >
                      <CharacterThumb character={char} size="sm" />
                      <div className="min-w-0">
                        <div className="truncate text-xs font-extrabold text-[#F6F3EC]">
                          {char.name}
                        </div>
                        <div className="truncate text-[10.5px] text-[#9CA8C2]">
                          {char.origin}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Achievement & Badge Akademi */}
            <div className="px-5 py-5 sm:px-7">
              <div className="flex items-center justify-between gap-2 pb-3">
                <h2 className="font-display text-base font-extrabold text-[#F6F3EC]">
                  Achievement dan Badge
                </h2>
                <span className="text-[11px] font-bold text-[#F0C457]">
                  {(progression?.badges ?? []).length}/{ACHIEVEMENT_DEFS.length} Terbuka
                </span>
              </div>
              <div className="grid gap-2.5 sm:grid-cols-3">
                {ACHIEVEMENT_DEFS.map((badge) => {
                  const unlocked = (progression?.badges ?? []).includes(badge.id);
                  const toneStyle = unlocked
                    ? badge.tone === "mint"
                      ? "bg-[#41DFB3]/14 text-[#41DFB3] ring-[#41DFB3]/35"
                      : badge.tone === "rose"
                        ? "bg-[#F47C87]/14 text-[#F47C87] ring-[#F47C87]/35"
                        : "bg-[#F0C457]/14 text-[#F0C457] ring-[#F0C457]/35"
                    : "bg-[var(--bg-canvas)]/55 text-[#8A96B2] ring-white/8 opacity-75";
                  return (
                    <div
                      key={badge.id}
                      className={`rounded-xl p-3 ring-1 ${toneStyle}`}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="text-xs font-extrabold">
                          {badge.title}
                        </span>
                        <span className="text-[10px] font-bold uppercase">
                          {unlocked ? "Aktif" : "Terkunci"}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] leading-snug text-[#C4CADB]">
                        {badge.description}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right 4 Cols: Minat & Statistik */}
          <aside className="space-y-5 border-t border-white/8 bg-[var(--bg-canvas)]/35 px-5 py-5 sm:px-6 lg:col-span-4 lg:border-l lg:border-t-0">
            <div>
              <h2 className="font-display text-base font-extrabold text-[#F6F3EC]">
                Minat &amp; Identitas
              </h2>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {config.tags.length > 0 ? (
                  config.tags.map((tag) => (
                    <span
                      key={tag}
                      style={{
                        borderColor: `${config.accentColor}66`,
                        color: config.accentColor,
                      }}
                      className="rounded-full border bg-[var(--bg-canvas)]/85 px-3 py-1 text-xs font-bold"
                    >
                      #{tag}
                    </span>
                  ))
                ) : (
                  <p className="text-xs text-[#9CA8C2]">Belum ada tag minat.</p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-center">
              <div className="rounded-2xl bg-[var(--bg-canvas)]/85 p-3.5 ring-1 ring-white/8">
                <p
                  style={{ color: config.accentColor }}
                  className="font-display text-2xl font-extrabold tabular-nums"
                >
                  {wins}
                </p>
                <p className="text-xs text-[#C4CADB]">Menang</p>
              </div>
              <div className="rounded-2xl bg-[var(--bg-canvas)]/85 p-3.5 ring-1 ring-white/8">
                <p className="font-display text-2xl font-extrabold tabular-nums text-[#F6F3EC]">
                  {points} pt
                </p>
                <p className="text-xs text-[#C4CADB]">Poin</p>
              </div>
            </div>

            {/* Daily Streak & Series Mastery */}
            <div className="space-y-3 border-t border-white/8 pt-4">
              <div className="flex items-center justify-between rounded-xl bg-[var(--bg-canvas)]/80 px-3.5 py-2.5 ring-1 ring-white/8">
                <div>
                  <p className="text-xs font-extrabold text-[#F6F3EC]">
                    Daily Challenge Streak
                  </p>
                  <p className="text-[11px] text-[#9CA8C2]">
                    Rekor Terbaik: {progression?.dailyStreak.bestStreak ?? 0} Hari
                  </p>
                </div>
                <span className="rounded-full bg-[#41DFB3]/16 px-3 py-1 text-xs font-extrabold text-[#41DFB3]">
                  {progression?.dailyStreak.currentStreak ?? 0} Hari
                </span>
              </div>

              <div>
                <h2 className="font-display text-base font-extrabold text-[#F6F3EC]">
                  Mastery per Series
                </h2>
                {!progression || progression.seriesMastery.length === 0 ? (
                  <p className="mt-2 rounded-2xl bg-[var(--bg-canvas)]/70 px-3.5 py-3 text-center text-xs text-[#9CA8C2]">
                    Mastery terbuka otomatis saat menebak karakter dari suatu series.
                  </p>
                ) : (
                  <ul className="mt-2 space-y-1.5">
                    {progression.seriesMastery.slice(0, 6).map((m) => (
                      <li
                        key={m.series}
                        className="flex items-center justify-between gap-2 rounded-xl bg-[var(--bg-canvas)]/80 px-3 py-2 text-xs ring-1 ring-white/8"
                      >
                        <span className="truncate font-bold text-[#F6F3EC]">
                          {m.series}
                        </span>
                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                            m.tier === "Emas"
                              ? "bg-[#F0C457]/18 text-[#F0C457]"
                              : m.tier === "Perak"
                                ? "bg-[#41DFB3]/18 text-[#41DFB3]"
                                : "bg-white/10 text-[#C4CADB]"
                          }`}
                        >
                          {m.tier} · {m.count}x
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            <div className="border-t border-white/8 pt-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-base font-extrabold text-[#F6F3EC]">
                  Riwayat Match Terakhir
                </h2>
                {recentMatches.length > 0 ? (
                  <span className="text-[11px] font-bold tabular-nums text-[#9CA8C2]">
                    {recentMatches.length} ronde
                  </span>
                ) : null}
              </div>

              {recentMatches.length === 0 ? (
                <p className="mt-2.5 rounded-2xl bg-[var(--bg-canvas)]/70 px-3.5 py-4 text-center text-xs text-[#9CA8C2]">
                  Belum ada riwayat ronde yang tercatat.
                </p>
              ) : (
                <ul className="mt-2.5 space-y-2">
                  {recentMatches.slice(0, 8).map((m) => {
                    const safeThumb = m.characterImageUrl
                      ? sanitizeBannerUrl(m.characterImageUrl)
                      : "";
                    const statusLabel =
                      m.outcome === "won"
                        ? m.rank
                          ? `Juara #${m.rank}`
                          : "Menang"
                        : m.outcome === "forfeit"
                          ? "Menyerah"
                          : "Nyawa Habis";
                    const statusClass =
                      m.outcome === "won"
                        ? "bg-[#41DFB3]/16 text-[#41DFB3]"
                        : m.outcome === "forfeit"
                          ? "bg-[#F0C457]/16 text-[#F0C457]"
                          : "bg-[#F47C87]/16 text-[#F47C87]";

                    return (
                      <li
                        key={m.id}
                        className="flex items-center gap-2.5 rounded-xl bg-[var(--bg-canvas)]/80 px-2.5 py-2 ring-1 ring-white/8"
                      >
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-[#151D2F] font-display text-xs font-extrabold text-[#F0C457] ring-1 ring-white/10">
                          {safeThumb ? (
                            <img
                              src={safeThumb}
                              alt=""
                              width={36}
                              height={36}
                              loading="lazy"
                              referrerPolicy="no-referrer"
                              className="h-full w-full object-cover object-top"
                            />
                          ) : (
                            m.characterName.charAt(0).toUpperCase()
                          )}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-extrabold text-[#F6F3EC]">
                            {m.characterName}
                          </p>
                          <p className="truncate text-[10.5px] text-[#9CA8C2]">
                            {m.characterOrigin || m.roomCode}
                          </p>
                        </div>
                        <div className="flex shrink-0 flex-col items-end gap-0.5">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${statusClass}`}
                          >
                            {statusLabel}
                          </span>
                          {m.points > 0 ? (
                            <span className="text-[10px] font-bold tabular-nums text-[#F0C457]">
                              +{m.points} pt
                            </span>
                          ) : null}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </aside>
        </div>
      </article>
    </section>
  );
}
