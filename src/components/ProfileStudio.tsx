"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  HOUSE_SIGILS,
  PREVIEW_CHARACTERS,
  type PreviewCharacter,
} from "@/data/preview-data";
import { SafeBBCodeView } from "@/lib/safe-bbcode";
import {
  getGrantedTitleStyle,
  type ProfileImageBadge,
} from "@/lib/profile-badges";
import {
  MAX_BIO_BBCODE_LENGTH,
  sanitizeBannerUrl,
} from "@/lib/safe-bbcode-parser";
import {
  isClientCatalogReady,
  queryClientCatalog,
  warmClientCatalogIndex,
} from "@/lib/client-catalog-store";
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
import { ProfileImageBadgesRow } from "./ProfileBadges";

export type ProfileLayoutId = "banner-hero" | "oshi-spotlight" | "compact-card";
export type ProfileBlockId = "bio" | "oshi" | "tags" | "stats";

export interface ProfileBlockConfig {
  id: ProfileBlockId;
  label: string;
  enabled: boolean;
}

export interface UserProfileConfig {
  customTitle: string;
  customTitleColor?: string;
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
    label: "Steel Cobalt",
    background:
      "linear-gradient(135deg, #151820 0%, #1F232C 55%, #111318 100%)",
  },
  {
    id: "sakura-night",
    label: "Muted Rose",
    background:
      "radial-gradient(circle at 80% 25%, rgba(217,107,120,0.14), transparent 55%), linear-gradient(135deg, #181B22 0%, #1F232C 55%, #111318 100%)",
  },
  {
    id: "mint-shibuya",
    label: "Night Slate",
    background:
      "radial-gradient(circle at 80% 25%, rgba(142,176,236,0.16), transparent 55%), linear-gradient(135deg, #0D1019 0%, #181B22 55%, #111318 100%)",
  },
  {
    id: "crimson-duel",
    label: "Deep Cobalt",
    background:
      "radial-gradient(circle at 78% 24%, rgba(61,103,181,0.22), transparent 56%), linear-gradient(135deg, #111318 0%, #181B22 55%, #0D1019 100%)",
  },
  {
    id: "amber-archive",
    label: "Warm Champagne",
    background:
      "radial-gradient(circle at 80% 24%, rgba(207,168,97,0.18), transparent 55%), linear-gradient(135deg, #181B22 0%, #2B2418 55%, #111318 100%)",
  },
  ...STREAK_BANNERS,
];

export const PROFILE_ACCENTS: { label: string; hex: string }[] = [
  { label: "Cobalt", hex: "#5682D4" },
  { label: "Sky", hex: "#8EB0EC" },
  { label: "Champagne", hex: "#CFA861" },
  { label: "Ivory", hex: "#ECEAE4" },
  { label: "Rose", hex: "#D96B78" },
  { label: "Slate", hex: "#949BA8" },
];

export const DEFAULT_PROFILE_CONFIG: UserProfileConfig = {
  customTitle: "Sensei Abydos",
  layout: "banner-hero",
  bannerId: "midnight-torii",
  bannerImageUrl: "",
  avatarImageUrl: "",
  accentColor: "#CFA861",
  bioBBCode:
    "Suka tebak karakter [color=#CFA861]Blue Archive[/color] & [badge]HoloID[/badge]\n[quote]Kalau bingung, coba tanya warna rambut dulu.[/quote]\n[spoiler]Oshi rahasia: Takanashi Hoshino[/spoiler]",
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
      accentColor: "#8EB0EC",
      bioBBCode:
        "[box]Team [b]Hololive ID[/b] & [color=#8EB0EC]VTuber Lore[/color][/box]\nJangan kasih aku karakter mecha tahun 80an ya.",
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
      accentColor: "#D96B78",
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

interface BBCodeToolbarItem {
  label: string;
  title: string;
  prefix: string;
  placeholder: string;
  suffix: string;
  block?: boolean;
}

const BBCODE_TOOLBAR_GROUPS: {
  group: string;
  items: BBCodeToolbarItem[];
}[] = [
  {
    group: "Format",
    items: [
      { label: "[b]", title: "Tebal", prefix: "[b]", placeholder: "tebal", suffix: "[/b]" },
      { label: "[i]", title: "Miring", prefix: "[i]", placeholder: "miring", suffix: "[/i]" },
      { label: "[u]", title: "Garis bawah", prefix: "[u]", placeholder: "garis bawah", suffix: "[/u]" },
      { label: "[s]", title: "Coret", prefix: "[s]", placeholder: "coret", suffix: "[/s]" },
      { label: "[color]", title: "Warna hex/CSS", prefix: "[color=#CFA861]", placeholder: "teks warna", suffix: "[/color]" },
      { label: "[size]", title: "Ukuran 50–200%", prefix: "[size=150]", placeholder: "teks besar", suffix: "[/size]" },
      { label: "[c]", title: "Kode inline (mentah)", prefix: "[c]", placeholder: "kode", suffix: "[/c]" },
      { label: "[spoiler]", title: "Spoiler inline (hover/klik)", prefix: "[spoiler]", placeholder: "rahasia", suffix: "[/spoiler]" },
      { label: "[badge]", title: "Badge aksen", prefix: "[badge]", placeholder: "Badge", suffix: "[/badge]" },
    ],
  },
  {
    group: "Layout",
    items: [
      { label: "[heading]", title: "Judul bagian", prefix: "[heading]", placeholder: "Judul Bagian", suffix: "[/heading]", block: true },
      { label: "[centre]", title: "Rata tengah", prefix: "[centre]", placeholder: "Teks rata tengah", suffix: "[/centre]", block: true },
      { label: "[box=Judul]", title: "Kotak lipat ala osu!", prefix: "[box=Tentang Aku]\n", placeholder: "Isi kotak lipat", suffix: "\n[/box]", block: true },
      { label: "[spoilerbox]", title: "Kotak spoiler lipat", prefix: "[spoilerbox]\n", placeholder: "Isi spoiler besar", suffix: "\n[/spoilerbox]", block: true },
      { label: "[notice]", title: "Kotak pengumuman", prefix: "[notice]", placeholder: "Catatan penting", suffix: "[/notice]", block: true },
      { label: "[quote]", title: "Kutipan (opsional nama)", prefix: '[quote="Sensei"]', placeholder: "Kutipan favorit", suffix: "[/quote]", block: true },
      { label: "[list]", title: "Daftar peluru", prefix: "[list]\n[*] ", placeholder: "Item pertama", suffix: "\n[*] Item kedua\n[/list]", block: true },
      { label: "[list=1]", title: "Daftar bernomor", prefix: "[list=1]\n[*] ", placeholder: "Langkah pertama", suffix: "\n[*] Langkah kedua\n[/list]", block: true },
      { label: "[code]", title: "Blok kode mentah", prefix: "[code]\n", placeholder: "[b]tidak diproses[/b]", suffix: "\n[/code]", block: true },
    ],
  },
  {
    group: "Link & Media",
    items: [
      { label: "[url]", title: "Tautan eksternal", prefix: "[url=https://example.com]", placeholder: "Teks Link", suffix: "[/url]" },
      { label: "[email]", title: "Tautan email", prefix: "[email=nama@example.com]", placeholder: "Email", suffix: "[/email]" },
      { label: "[profile]", title: "Tautan profil pemain", prefix: "[profile=sensei]", placeholder: "Sensei", suffix: "[/profile]" },
      { label: "[img]", title: "Gambar HTTPS", prefix: "[img]", placeholder: "https://example.com/gambar.png", suffix: "[/img]", block: true },
      {
        label: "[imagemap]",
        title: "Gambar interaktif dengan area klik (ala osu!)",
        prefix: "[imagemap]\n",
        placeholder:
          "https://example.com/banner.png\n0 0 50 100 https://example.com Area Kiri\n50 0 50 100 # Tooltip Kanan",
        suffix: "\n[/imagemap]",
        block: true,
      },
      { label: "[youtube]", title: "Embed video YouTube (ID 11 karakter / URL)", prefix: "[youtube]", placeholder: "dQw4w9WgXcQ", suffix: "[/youtube]", block: true },
      { label: "[audio]", title: "Pemutar audio HTTPS", prefix: "[audio]", placeholder: "https://example.com/lagu.mp3", suffix: "[/audio]", block: true },
    ],
  },
];

const BBCODE_CHEATSHEET: { tag: string; desc: string }[] = [
  { tag: "[b] [i] [u] [s]", desc: "Tebal, miring, garis bawah, coret" },
  { tag: "[color=#FF66AB] / [color=gold]", desc: "Warna hex (#RGB/#RRGGBB) atau nama warna CSS" },
  { tag: "[size=85] .. [size=150]", desc: "Ukuran teks persentase 50–200% (standar osu!: 50, 85, 100, 150)" },
  { tag: "[c]...[/c] & [code]...[/code]", desc: "Kode inline & blok kode mentah (isi tidak diproses sebagai BBCode)" },
  { tag: "[spoiler]...[/spoiler]", desc: "Spoiler inline (hover / klik untuk buka)" },
  { tag: "[spoilerbox]...[/spoilerbox]", desc: "Kotak lipat dengan judul tetap SPOILER" },
  { tag: "[box=Judul]...[/box] / [box]", desc: "Kotak lipat berlabel ala osu!, atau kotak bingkai tanpa judul" },
  { tag: "[heading] / [centre] / [notice]", desc: "Subjudul bergaris, rata tengah ([center] juga diterima), & kotak sorotan" },
  { tag: '[quote="Nama"]...[/quote]', desc: "Blok kutipan dengan atau tanpa nama penulis" },
  { tag: "[list] / [list=1|a|A|i|I] + [*]", desc: "Daftar peluru atau bernomor (mendukung list bersarang)" },
  { tag: "[url=https://...] & [email=...]", desc: "Tautan eksternal aman & tautan mailto" },
  { tag: "[profile=username]Nama[/profile]", desc: "Tautan cepat ke halaman profil /u/username" },
  { tag: "[img]https://...[/img]", desc: "Gambar eksternal (wajib HTTPS)" },
  { tag: "[imagemap]...[/imagemap]", desc: "Baris 1: URL gambar HTTPS; baris berikutnya: X Y W H URL Judul (%)" },
  { tag: "[youtube]VIDEO_ID[/youtube]", desc: "Embed YouTube (ID 11 karakter atau link YouTube HTTPS)" },
  { tag: "[audio]https://...[/audio]", desc: "Pemutar audio HTML5 langsung (wajib HTTPS)" },
  { tag: "[badge]...[/badge]", desc: "Label badge khas Isekai University" },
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
  profileBadges?: ProfileImageBadge[];
  config: UserProfileConfig;
  onOpenStudio?: () => void;
  onOpenProfilePage?: () => void;
  onToggleDiscord?: () => void;
  id?: string;
  matteTone?: boolean;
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
  profileBadges = [],
  config,
  onOpenStudio,
  onOpenProfilePage,
  onToggleDiscord,
  id,
  matteTone = true,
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
      className={`flex h-full scroll-mt-24 flex-col overflow-hidden ${
        matteTone
          ? "rounded-xl border border-[#2B303C] bg-[#181B22]"
          : "hud-panel esports-chamfer"
      }`}
    >
      {/* Slim Tactical Banner Top */}
      <div
        style={
          matteTone && !safeBannerUrl
            ? {
                background:
                  "linear-gradient(160deg, #1F232C 0%, #181B22 65%, #111318 100%)",
              }
            : { background: banner.background }
        }
        className={`relative h-24 w-full shrink-0 overflow-hidden border-b ${
          matteTone ? "border-[#2B303C]" : "border-[#283248]"
        }`}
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
          className={`pointer-events-none absolute inset-0 ${
            matteTone
              ? "bg-gradient-to-t from-[#181B22] via-[#181B22]/45 to-transparent"
              : "bg-gradient-to-t from-[#13161F] via-[#13161F]/35 to-transparent"
          }`}
        />
        <span
          className={`pointer-events-none absolute right-3 top-2.5 font-mono text-[9px] uppercase tracking-widest ${
            matteTone
              ? "font-semibold text-[#949BA8]"
              : "rounded-sm border border-white/15 bg-[#0B0C10]/75 px-2 py-0.5 font-bold text-[#9BA7C2]"
          }`}
        >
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
                  borderColor: matteTone ? "#2B303C" : "#283248",
                  color: matteTone ? "#CFA861" : config.accentColor,
                }}
                className={`group relative flex h-[68px] w-[68px] shrink-0 items-center justify-center overflow-hidden border-2 font-display text-2xl transition-transform duration-150 ${
                  matteTone
                    ? "rounded-lg bg-[#1F232C] hover:border-[#5682D4]"
                    : "rounded-sm bg-[#0B0C10] shadow-xl hover:scale-105 hover:border-[#2979FF]"
                }`}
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
                  <UserProfileIcon
                    className={`h-5 w-5 ${
                      matteTone ? "text-[#8EB0EC]" : "text-[#2979FF]"
                    }`}
                  />
                </span>
              </button>
            ) : (
              <span
                style={{
                  borderColor: matteTone ? "#2B303C" : "#283248",
                  color: matteTone ? "#CFA861" : config.accentColor,
                }}
                className={`flex h-[68px] w-[68px] shrink-0 items-center justify-center overflow-hidden border-2 font-display text-2xl ${
                  matteTone
                    ? "rounded-lg bg-[#1F232C]"
                    : "rounded-sm bg-[#0B0C10] shadow-xl"
                }`}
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
                  className={`block max-w-full truncate font-display text-lg font-bold uppercase tracking-tight transition-colors ${
                    matteTone
                      ? "text-[#ECEAE4] hover:text-[#8EB0EC]"
                      : "text-[#F2F5FA] hover:text-[#68A3FF]"
                  }`}
                >
                  {displayName}
                </button>
              ) : (
                <h2
                  className={`truncate font-display text-lg font-bold uppercase tracking-tight ${
                    matteTone ? "text-[#ECEAE4]" : "text-[#F2F5FA]"
                  }`}
                >
                  {displayName}
                </h2>
              )}
              {config.customTitle.trim() ? (
                <span
                  style={
                    matteTone
                      ? getGrantedTitleStyle(config.customTitleColor)
                      : {
                          backgroundColor: config.accentColor,
                          color: "#0B0C10",
                        }
                  }
                  className={`mt-0.5 inline-block uppercase tracking-wider ${
                    matteTone
                      ? getGrantedTitleStyle(config.customTitleColor)
                        ? "rounded border px-2 py-0.5 text-[10px] font-semibold"
                        : "text-[11px] font-semibold text-[#CFA861]"
                      : "rounded-sm px-2 py-0.5 font-mono text-[10px] font-black"
                  }`}
                >
                  {config.customTitle.trim()}
                </span>
              ) : (
                <p
                  className={`mt-0.5 font-mono text-[11px] font-semibold ${
                    matteTone ? "text-[#949BA8]" : "text-[#9BA7C2]"
                  }`}
                >
                  {discordConnected && discordLabel
                    ? discordLabel
                    : sigil.faculty}
                </p>
              )}
            </div>
          </div>

          {profileBadges.length > 0 ? (
            <ProfileImageBadgesRow
              badges={profileBadges}
              size="sm"
              maxVisible={4}
              className="mt-3.5"
            />
          ) : null}

          {showBio ? (
            <div
              className={`mt-3.5 text-xs leading-relaxed ${
                matteTone ? "text-[#B8BDC8]" : "text-[#9BA7C2]"
              }`}
            >
              {config.bioBBCode.trim() ? (
                <SafeBBCodeView text={config.bioBBCode} matteTone={matteTone} />
              ) : (
                <p className="italic text-[#697796]">Belum ada bio profil.</p>
              )}
            </div>
          ) : null}

          {showOshi && oshiList.length > 0 ? (
            <div className="mt-4 flex flex-wrap gap-2">
              {oshiList.slice(0, 3).map((char) => (
                <div
                  key={char.id}
                  className="flex min-w-[78px] flex-1 flex-col items-center gap-1.5 border px-2 py-2.5 text-center"
                  style={{
                    borderRadius: matteTone ? "0.5rem" : "0.125rem",
                    borderColor: matteTone ? "#2B303C" : "#242D40",
                    backgroundColor: matteTone ? "#111318" : "#0B0C10",
                  }}
                >
                  <CharacterThumb character={char} size="sm" matteTone={matteTone} />
                  <span
                    className={`w-full truncate text-[11px] font-bold ${
                      matteTone ? "text-[#ECEAE4]" : "text-[#F2F5FA]"
                    }`}
                  >
                    {char.name}
                  </span>
                </div>
              ))}
            </div>
          ) : null}

          {showStats ? (
            <div className="mt-4 flex flex-wrap gap-2 text-center">
              <div
                className={`min-w-[96px] flex-1 border py-2 ${
                  matteTone
                    ? "rounded-lg border-[#2B303C] bg-[#111318]"
                    : "rounded-sm border-[#242D40] bg-[#0B0C10]"
                }`}
              >
                <p
                  style={{ color: matteTone ? "#CFA861" : config.accentColor }}
                  className="font-mono text-sm font-extrabold tabular-nums"
                >
                  {wins}
                </p>
                <p
                  className={`font-mono text-[10px] uppercase ${
                    matteTone ? "text-[#949BA8]" : "text-[#9BA7C2]"
                  }`}
                >
                  WIN
                </p>
              </div>
              <div
                className={`min-w-[96px] flex-1 border py-2 ${
                  matteTone
                    ? "rounded-lg border-[#2B303C] bg-[#111318]"
                    : "rounded-sm border-[#242D40] bg-[#0B0C10]"
                }`}
              >
                <p
                  className={`font-mono text-sm font-extrabold tabular-nums ${
                    matteTone ? "text-[#ECEAE4]" : "text-[#F2F5FA]"
                  }`}
                >
                  {points} PT
                </p>
                <p
                  className={`font-mono text-[10px] uppercase ${
                    matteTone ? "text-[#949BA8]" : "text-[#9BA7C2]"
                  }`}
                >
                  SCORE
                </p>
              </div>
            </div>
          ) : null}
        </div>

        <div className="mt-4 space-y-3">
          {showTags && config.tags.length > 0 ? (
            <div
              className={`flex flex-wrap items-center justify-center border-t pt-3.5 ${
                matteTone
                  ? "gap-x-3 gap-y-1 border-[#2B303C]"
                  : "gap-1.5 border-[#242D40]"
              }`}
            >
              {config.tags.map((tag) => (
                <span
                  key={tag}
                  style={
                    matteTone
                      ? undefined
                      : {
                          borderColor: `${config.accentColor}66`,
                          color: config.accentColor,
                        }
                  }
                  className={
                    matteTone
                      ? "text-[11px] font-normal text-[#949BA8]"
                      : "rounded-sm border bg-[#0B0C10] px-2 py-0.5 font-mono text-[10px] font-bold"
                  }
                >
                  #{tag}
                </span>
              ))}
            </div>
          ) : null}

          {(!discordConnected && onToggleDiscord) || onOpenStudio ? (
            <div
              className={`flex flex-wrap items-center justify-center gap-2 border-t pt-3 ${
                matteTone ? "border-[#2B303C]" : "border-[#242D40]"
              }`}
            >
              {!discordConnected && onToggleDiscord ? (
                <button
                  type="button"
                  onClick={onToggleDiscord}
                  className={`inline-flex min-h-[42px] items-center gap-1.5 border px-3.5 font-mono text-xs font-bold uppercase tracking-wider transition-colors ${
                    matteTone
                      ? "rounded-lg border-[#2B303C] bg-[#1F232C] text-[#ECEAE4] hover:border-[#5682D4] hover:bg-[#262B36]"
                      : "esports-chamfer-sm border-[#283248] bg-[#0B0C10] text-[#F2F5FA] hover:border-[#18E299] hover:text-[#18E299]"
                  }`}
                >
                  <DiscordMarkIcon className="h-3.5 w-3.5" />
                  Discord
                </button>
              ) : null}
              {onOpenStudio ? (
                <button
                  type="button"
                  onClick={onOpenStudio}
                  className={`inline-flex min-h-[42px] items-center gap-1.5 px-4 font-mono text-xs font-extrabold uppercase tracking-wider text-white transition-colors ${
                    matteTone
                      ? "rounded-lg bg-[#3D67B5] hover:bg-[#4974C4]"
                      : "esports-chamfer-sm bg-[#2979FF] hover:bg-[#448AFF]"
                  }`}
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
  profileBadges?: ProfileImageBadge[];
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
  profileBadges = [],
  bestDailyStreak = 0,
  config,
  onChangeConfig,
}: ProfileStudioModalProps) {
  const baseCatalog = catalog && catalog.length > 0 ? catalog : PREVIEW_CHARACTERS;
  const [tab, setTab] = useState<"visual" | "blocks" | "bbcode">("visual");
  const bbTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [tagsDraft, setTagsDraft] = useState(config.tags.join(", "));
  const [oshiQuery, setOshiQuery] = useState("");
  const [oshiResults, setOshiResults] = useState<PreviewCharacter[]>(baseCatalog);
  const [oshiTotalDb, setOshiTotalDb] = useState<number>(baseCatalog.length);
  const [oshiSearching, setOshiSearching] = useState(false);
  const oshiQueryCacheRef = useRef<
    Map<
      string,
      { characters: PreviewCharacter[]; totalInDatabase?: number; expiresAt: number }
    >
  >(new Map());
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

  useEffect(() => {
    if (!open || tab !== "blocks") return;
    void warmClientCatalogIndex();
  }, [open, tab]);

  // Local Web Worker search first (with fallback to /api/characters when not yet hydrated)
  useEffect(() => {
    if (!open || tab !== "blocks") return;
    const q = oshiQuery.trim();
    const localReady = isClientCatalogReady();
    if (!localReady && q.length === 1 && /^[\x00-\x7F]$/.test(q)) return;
    let cancelled = false;
    const controller = new AbortController();
    const limit = q ? 100 : 36;
    const params = new URLSearchParams();
    if (q) params.set("search", q);
    params.set("limit", String(limit));
    const queryKey = params.toString();

    const cached = oshiQueryCacheRef.current.get(queryKey);
    if (cached && Date.now() < cached.expiresAt) {
      setOshiResults(cached.characters);
      if (typeof cached.totalInDatabase === "number") {
        setOshiTotalDb(cached.totalInDatabase);
      }
      setOshiSearching(false);
      return;
    }

    const delay = q ? (localReady ? 60 : 300) : 0;
    const timer = window.setTimeout(async () => {
      if (!isClientCatalogReady()) {
        setOshiSearching(true);
      }
      try {
        const local = await queryClientCatalog({
          search: q || undefined,
          limit,
        });
        if (cancelled) return;
        if (local) {
          const list = local.characters;
          if (list.length > 0 || q) {
            setOshiResults(list);
            setKnownOshiMap((prev) => {
              const next = { ...prev };
              for (const c of list) next[c.id] = c;
              return next;
            });
            if (oshiQueryCacheRef.current.size >= 30) {
              const oldest = oshiQueryCacheRef.current.keys().next().value;
              if (oldest !== undefined) oshiQueryCacheRef.current.delete(oldest);
            }
            oshiQueryCacheRef.current.set(queryKey, {
              characters: list,
              totalInDatabase: local.totalInDatabase,
              expiresAt: Date.now() + 2 * 60_000,
            });
          }
          setOshiTotalDb(local.totalInDatabase);
          return;
        }

        setOshiSearching(true);
        const res = await fetch(`/api/characters?${queryKey}`, {
          signal: controller.signal,
        });
        const data = (await res.json()) as {
          characters?: PreviewCharacter[];
          totalInDatabase?: number;
        };
        if (cancelled) return;
        const list = data.characters ?? [];
        if (list.length > 0 || q) {
          setOshiResults(list);
          setKnownOshiMap((prev) => {
            const next = { ...prev };
            for (const c of list) next[c.id] = c;
            return next;
          });
          if (oshiQueryCacheRef.current.size >= 30) {
            const oldest = oshiQueryCacheRef.current.keys().next().value;
            if (oldest !== undefined) oshiQueryCacheRef.current.delete(oldest);
          }
          oshiQueryCacheRef.current.set(queryKey, {
            characters: list,
            totalInDatabase: data.totalInDatabase,
            expiresAt: Date.now() + 2 * 60_000,
          });
        }
        if (typeof data.totalInDatabase === "number") {
          setOshiTotalDb(data.totalInDatabase);
        }
      } catch {
        if (!cancelled && !q) setOshiResults(baseCatalog);
      } finally {
        if (!cancelled) setOshiSearching(false);
      }
    }, delay);
    return () => {
      cancelled = true;
      controller.abort();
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

  function insertBBCode(item: BBCodeToolbarItem) {
    const current = config.bioBBCode;
    const el = bbTextareaRef.current;
    const start = el ? el.selectionStart : current.length;
    const end = el ? el.selectionEnd : current.length;
    const selected = current.slice(start, end);
    const body = selected || item.placeholder;
    const needsLeadingNewline =
      Boolean(item.block) && start > 0 && !current.slice(0, start).endsWith("\n");
    const leading = needsLeadingNewline ? "\n" : "";
    const inserted = `${leading}${item.prefix}${body}${item.suffix}`;
    const nextText = (
      current.slice(0, start) +
      inserted +
      current.slice(end)
    ).slice(0, MAX_BIO_BBCODE_LENGTH);

    onChangeConfig({ ...config, bioBBCode: nextText });

    if (el) {
      const selStart = Math.min(
        start + leading.length + item.prefix.length,
        nextText.length
      );
      const selEnd = Math.min(selStart + body.length, nextText.length);
      window.requestAnimationFrame(() => {
        el.focus();
        el.setSelectionRange(selStart, selEnd);
      });
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-studio-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#06080D]/82 p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90dvh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-[#2B303C] bg-[#181B22]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#252B3B] px-5 py-4 sm:px-6">
          <div>
            <h2
              id="profile-studio-title"
              className="font-display text-xl font-bold tracking-tight text-[#ECEAE4] sm:text-2xl"
            >
              Profile Studio <span className="text-[#8EB0EC]">· Kartu Profil</span>
            </h2>
            <p className="text-xs text-[#949BA8]">
              Rancang kartu identitasmu (Visual Builder + BBCode Aman).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup Profile Studio"
            className="flex min-h-[42px] min-w-[42px] items-center justify-center rounded-lg border border-[#2B303C] bg-[#111318] text-[#ECEAE4] transition-colors hover:border-[#6E3843] hover:bg-[#331F25] hover:text-[#E68A95]"
          >
            <CrossSealIcon className="h-4 w-4" />
          </button>
        </div>

        {/* Preset Strip */}
        <div className="flex flex-wrap items-center gap-2 border-b border-[#252B3B] bg-[#111318] px-5 py-3 sm:px-6">
          <span className="text-xs font-semibold text-[#B8BDC8]">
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
                  // Preserve admin-granted title/color and user's custom image links.
                  customTitle: config.customTitle,
                  customTitleColor: config.customTitleColor,
                  avatarImageUrl: config.avatarImageUrl,
                  bannerImageUrl: config.bannerImageUrl,
                });
              }}
              className="min-h-[34px] rounded-md border border-[#2B303C] bg-[#181B22] px-3 text-xs font-semibold text-[#ECEAE4] transition-colors hover:border-[#4A5366] hover:bg-[#1F232C]"
            >
              {preset.label}
            </button>
          ))}
        </div>

        {/* Body: Left Editor + Right Live Preview */}
        <div className="flex flex-1 flex-col gap-6 overflow-y-auto p-4 sm:p-6 lg:flex-row">
          {/* Left 7 Cols: Editor Tabs */}
          <div className="min-w-0 flex-1 space-y-5">
            <div
              role="tablist"
              aria-label="Tab editor profil"
              className="inline-flex flex-wrap rounded-lg border border-[#2B303C] bg-[#111318] p-1"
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
                  className={`min-h-[38px] rounded-md px-3.5 text-xs font-semibold transition-colors ${
                    tab === item.id
                      ? "bg-[#3D67B5] text-white"
                      : "text-[#B8BDC8] hover:text-[#ECEAE4]"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {tab === "visual" ? (
              <div className="space-y-4">
                <div className="flex flex-col gap-3 sm:flex-row">
                  <div className="min-w-0 flex-1">
                    <label
                      htmlFor="studio-nickname"
                      className="block text-xs font-semibold text-[#B8BDC8]"
                    >
                      Nama Panggilan
                    </label>
                    <input
                      id="studio-nickname"
                      type="text"
                      maxLength={20}
                      value={nickname}
                      onChange={(e) => onChangeNickname(e.target.value)}
                      className="mt-1.5 min-h-[44px] w-full rounded-lg border border-[#2B303C] bg-[#111318] px-3.5 text-sm text-[#ECEAE4] focus:border-[#5682D4] focus:outline-none"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="block text-xs font-semibold text-[#B8BDC8]">
                      Custom Title / Gelar
                    </p>
                    <div className="mt-1.5 flex min-h-[44px] items-center justify-between gap-2 rounded-lg border border-[#2B303C] bg-[#111318] px-3.5 text-xs">
                      <span className="truncate font-semibold text-[#ECEAE4]">
                        {config.customTitle.trim() || "Belum ada gelar"}
                      </span>
                      <span
                        style={getGrantedTitleStyle(config.customTitleColor)}
                        className={`shrink-0 rounded-md border px-2.5 py-0.5 text-[10px] font-semibold ${
                          getGrantedTitleStyle(config.customTitleColor)
                            ? ""
                            : "border-[#5E4E2E] bg-[#2B2418] text-[#CFA861]"
                        }`}
                      >
                        Super Admin
                      </span>
                    </div>
                  </div>
                </div>

                <fieldset>
                  <legend className="text-xs font-semibold text-[#B8BDC8]">
                    Lambang Fakultas
                  </legend>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {HOUSE_SIGILS.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => onChangeSigil(s.id)}
                        aria-pressed={sigilId === s.id}
                        className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors ${
                          sigilId === s.id
                            ? "bg-[#3D67B5] text-white"
                            : "border border-[#2B303C] bg-[#111318] text-[#B8BDC8] hover:border-[#4A5366] hover:text-[#ECEAE4]"
                        }`}
                      >
                        <span>{s.kanji}</span>
                        <span>{s.shortLabel}</span>
                      </button>
                    ))}
                  </div>
                </fieldset>

                <fieldset>
                  <legend className="text-xs font-semibold text-[#B8BDC8]">
                    Gaya Layout Kartu
                  </legend>
                  <div className="mt-1.5 flex flex-wrap gap-2">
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
                        className={`min-h-[42px] min-w-[96px] flex-1 rounded-lg px-3 text-xs font-semibold transition-colors ${
                          config.layout === opt.id
                            ? "border border-[#3D67B5] bg-[#1F232C] text-[#8EB0EC]"
                            : "border border-[#2B303C] bg-[#111318] text-[#B8BDC8] hover:border-[#4A5366] hover:text-[#ECEAE4]"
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
                      className="block text-xs font-semibold text-[#B8BDC8]"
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
                        className="min-h-[44px] min-w-0 flex-1 rounded-lg border border-[#2B303C] bg-[#111318] px-3.5 text-sm text-[#ECEAE4] placeholder:text-[#949BA8] focus:border-[#5682D4] focus:outline-none"
                      />
                      {config.avatarImageUrl ? (
                        <button
                          type="button"
                          onClick={() =>
                            onChangeConfig({ ...config, avatarImageUrl: "" })
                          }
                          className="min-h-[44px] shrink-0 rounded-lg border border-[#6E3843] bg-[#331F25] px-3.5 text-xs font-semibold text-[#E68A95]"
                        >
                          Hapus
                        </button>
                      ) : null}
                    </div>
                    {config.avatarImageUrl.trim() &&
                    !sanitizeBannerUrl(config.avatarImageUrl) ? (
                      <p role="alert" className="text-xs font-semibold text-[#E68A95]">
                        Link foto profil harus diawali https:// yang valid.
                      </p>
                    ) : null}
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="studio-banner-url"
                      className="block text-xs font-semibold text-[#B8BDC8]"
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
                        className="min-h-[44px] min-w-0 flex-1 rounded-lg border border-[#2B303C] bg-[#111318] px-3.5 text-sm text-[#ECEAE4] placeholder:text-[#949BA8] focus:border-[#5682D4] focus:outline-none"
                      />
                      {config.bannerImageUrl ? (
                        <button
                          type="button"
                          onClick={() =>
                            onChangeConfig({ ...config, bannerImageUrl: "" })
                          }
                          className="min-h-[44px] shrink-0 rounded-lg border border-[#6E3843] bg-[#331F25] px-3.5 text-xs font-semibold text-[#E68A95]"
                        >
                          Hapus
                        </button>
                      ) : null}
                    </div>
                    {config.bannerImageUrl.trim() &&
                    !sanitizeBannerUrl(config.bannerImageUrl) ? (
                      <p role="alert" className="text-xs font-semibold text-[#E68A95]">
                        Link banner harus diawali https:// yang valid.
                      </p>
                    ) : (
                      <p className="text-[11px] text-[#949BA8]">
                        Foto profil & banner hanya menyimpan link URL (tidak
                        menyimpan file gambar di database).
                      </p>
                    )}
                  </div>
                </div>

                <fieldset>
                  <legend className="text-xs font-semibold text-[#B8BDC8]">
                    Banner Preset dan Hadiah Daily Streak
                  </legend>
                  <div className="mt-1.5 flex flex-wrap gap-2">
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
                          className={`min-h-[46px] w-[calc(50%-0.25rem)] min-w-0 rounded-lg px-3 py-1.5 text-xs font-bold text-[#ECEAE4] transition-opacity sm:w-[calc(33.333%-0.334rem)] ${
                            locked
                              ? "cursor-not-allowed border border-[#2B303C] opacity-55"
                              : config.bannerId === banner.id
                                ? "border-2 border-[#CFA861]"
                                : "border border-[#2B303C]"
                          }`}
                        >
                          <span className="block truncate">{banner.label}</span>
                          {banner.reqStreak ? (
                            <span className="block text-[10px] font-semibold text-[#CFA861]">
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
                  <legend className="text-xs font-semibold text-[#B8BDC8]">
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
                        className={`inline-flex min-h-[38px] items-center gap-2 rounded-lg bg-[#111318] px-3 text-xs font-semibold text-[#ECEAE4] ${
                          config.accentColor === acc.hex
                            ? "border-2 border-[#ECEAE4]"
                            : "border border-[#2B303C]"
                        }`}
                      >
                        <span
                          style={{ backgroundColor: acc.hex }}
                          className="h-3.5 w-3.5 rounded-sm"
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
                  <p className="text-xs font-semibold text-[#B8BDC8]">
                    Susun & Aktifkan Blok Profil (Naik / Turun)
                  </p>
                  <ul className="mt-2 space-y-2">
                    {config.blocks.map((block, idx) => (
                      <li
                        key={block.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#2B303C] bg-[#111318] px-3.5 py-2.5"
                      >
                        <label className="flex items-center gap-2.5 text-sm font-semibold text-[#ECEAE4]">
                          <input
                            type="checkbox"
                            checked={block.enabled}
                            onChange={() => toggleBlock(block.id)}
                            className="h-4 w-4 accent-[#3D67B5]"
                          />
                          {block.label}
                        </label>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => moveBlock(idx, -1)}
                            aria-label={`Pindah ${block.label} ke atas`}
                            className="min-h-[34px] rounded-md border border-[#2B303C] bg-[#181B22] px-2.5 text-xs font-semibold text-[#ECEAE4] disabled:opacity-35"
                          >
                            Naik
                          </button>
                          <button
                            type="button"
                            disabled={idx === config.blocks.length - 1}
                            onClick={() => moveBlock(idx, 1)}
                            aria-label={`Pindah ${block.label} ke bawah`}
                            className="min-h-[34px] rounded-md border border-[#2B303C] bg-[#181B22] px-2.5 text-xs font-semibold text-[#ECEAE4] disabled:opacity-35"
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
                    className="block text-xs font-semibold text-[#B8BDC8]"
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
                    className="mt-1.5 min-h-[44px] w-full rounded-lg border border-[#2B303C] bg-[#111318] px-3.5 text-sm text-[#ECEAE4] focus:border-[#5682D4] focus:outline-none"
                  />
                </div>

                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor="studio-oshi-search"
                      className="text-xs font-semibold text-[#B8BDC8]"
                    >
                      Pilih Karakter Oshi dari Database ({config.oshiIds.length}
                      /3 · Total {oshiTotalDb} karakter)
                    </label>
                    {oshiSearching ? (
                      <span className="text-[11px] font-semibold text-[#CFA861]">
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
                            className="inline-flex min-h-[38px] items-center gap-2 rounded-lg bg-[#CFA861] py-1 pl-1.5 pr-3 text-xs font-bold text-[#121318] hover:bg-[#DFBF7D]"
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

                  {/* Live Search across all characters */}
                  <input
                    id="studio-oshi-search"
                    type="search"
                    value={oshiQuery}
                    onChange={(e) => setOshiQuery(e.target.value)}
                    placeholder="Cari dari semua karakter: Gojo, Furina, Hoshino, Suisei, Luffy..."
                    className="min-h-[44px] w-full rounded-lg border border-[#2B303C] bg-[#111318] px-3.5 text-sm text-[#ECEAE4] placeholder:text-[#949BA8] focus:border-[#5682D4] focus:outline-none"
                  />

                  {oshiResults.length === 0 && !oshiSearching ? (
                    <p className="rounded-lg border border-[#2B303C] bg-[#111318] px-3 py-2 text-xs text-[#949BA8]">
                      Tidak ditemukan karakter untuk &ldquo;{oshiQuery}&rdquo;.
                    </p>
                  ) : (
                    <div className="flex max-h-56 flex-wrap content-start gap-1.5 overflow-y-auto pr-1">
                      {oshiResults.map((char) => {
                        const picked = config.oshiIds.includes(char.id);
                        return (
                          <button
                            key={char.id}
                            type="button"
                            onClick={() => toggleOshi(char.id)}
                            aria-pressed={picked}
                            className={`flex w-full min-w-0 items-center gap-2.5 rounded-lg p-2 text-left transition-colors sm:w-[calc(50%-0.1875rem)] ${
                              picked
                                ? "border-2 border-[#CFA861] bg-[#2B2418] text-[#ECEAE4]"
                                : "border border-[#2B303C] bg-[#111318] text-[#B8BDC8] hover:border-[#4A5366] hover:text-[#ECEAE4]"
                            }`}
                          >
                            <CharacterThumb character={char} size="sm" />
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-xs font-bold text-[#ECEAE4]">
                                {char.name}
                              </span>
                              <span className="block truncate text-[10px] text-[#949BA8]">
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
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-[#B8BDC8]">
                    Sisip Cepat BBCode Gaya osu! (Seleksi teks untuk membungkus otomatis)
                  </p>
                  {BBCODE_TOOLBAR_GROUPS.map((group) => (
                    <div key={group.group} className="space-y-1">
                      <span className="block text-[10px] font-bold uppercase tracking-wider text-[#949BA8]">
                        {group.group}
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {group.items.map((tool) => (
                          <button
                            key={tool.label}
                            type="button"
                            title={tool.title}
                            onClick={() => insertBBCode(tool)}
                            className="min-h-[32px] rounded-md border border-[#2B303C] bg-[#111318] px-2.5 text-[11px] font-semibold text-[#CFA861] transition-colors hover:border-[#CFA861] hover:bg-[#2B2418]"
                          >
                            {tool.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="studio-bbcode-textarea"
                      className="block text-xs font-semibold text-[#B8BDC8]"
                    >
                      Teks Bio BBCode
                    </label>
                    <span className="text-[11px] font-semibold tabular-nums text-[#949BA8]">
                      {config.bioBBCode.length} / {MAX_BIO_BBCODE_LENGTH}
                    </span>
                  </div>
                  <textarea
                    ref={bbTextareaRef}
                    id="studio-bbcode-textarea"
                    rows={8}
                    maxLength={MAX_BIO_BBCODE_LENGTH}
                    value={config.bioBBCode}
                    onChange={(e) =>
                      onChangeConfig({ ...config, bioBBCode: e.target.value })
                    }
                    placeholder="Tulis bio ala osu! pakai [heading], [centre], [box=Judul], [spoilerbox], [list], [url], [profile], [img], [imagemap], [youtube], [audio]..."
                    className="mt-1.5 w-full rounded-lg border border-[#2B303C] bg-[#111318] p-3.5 text-sm leading-relaxed text-[#ECEAE4] focus:border-[#5682D4] focus:outline-none"
                  />
                  <p className="mt-1 text-[11px] text-[#949BA8]">
                    Tag HTML mentah (&lt;script&gt;), skema javascript:/data:, dan URL non-HTTPS untuk media otomatis ditolak demi keamanan XSS.
                  </p>
                </div>

                <details className="rounded-lg border border-[#2B303C] bg-[#111318] text-xs">
                  <summary className="flex list-none items-center justify-between px-3.5 py-2.5 font-semibold text-[#8EB0EC] select-none [&::-webkit-details-marker]:hidden">
                    <span>Panduan Lengkap Aturan BBCode (Gaya osu!)</span>
                    <span className="text-[10px] text-[#949BA8]">Klik untuk buka</span>
                  </summary>
                  <div className="border-t border-[#2B303C] px-3.5 py-3">
                    <ul className="space-y-1.5 text-[11px] text-[#B8BDC8]">
                      {BBCODE_CHEATSHEET.map((row) => (
                        <li
                          key={row.tag}
                          className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:gap-2"
                        >
                          <code
                            style={{
                              fontFamily:
                                "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
                            }}
                            className="shrink-0 rounded bg-[#181B22] px-1.5 py-0.5 text-[10.5px] text-[#CFA861]"
                          >
                            {row.tag}
                          </code>
                          <span>{row.desc}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </details>
              </div>
            ) : null}
          </div>

          {/* Right 5 Cols: Live Profile Card Preview */}
          <div className="w-full min-w-0 space-y-3 lg:w-[340px] lg:shrink-0 xl:w-[380px]">
            <p className="text-xs font-bold text-[#CFA861]">
              Live Preview Kartu Profilmu
            </p>
            <UserProfileCard
              nickname={nickname}
              sigilId={sigilId}
              discordConnected={discordConnected}
              catalog={resolvedOshiPool}
              profileBadges={profileBadges}
              config={config}
            />
          </div>
        </div>

        {/* Modal Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#252B3B] bg-[#111318] px-5 py-3.5 sm:px-6">
          <p className="text-xs text-[#949BA8]">
            Perubahan tampilan dan Oshi langsung tersimpan ke profilmu.
          </p>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] rounded-lg bg-[#3D67B5] px-6 text-xs font-semibold text-white transition-colors hover:bg-[#4974C4]"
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
  profileBadges?: ProfileImageBadge[];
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
  profileBadges = [],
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
      {/* Unified Matte Profile Sheet */}
      <article className="overflow-hidden rounded-xl border border-[#2B303C] bg-[#181B22]">
        {/* Banner with Always-Accessible Back (top-left) & Copy Link (top-right) */}
        <div
          style={{ background: banner.background }}
          className="relative h-48 w-full overflow-hidden border-b border-[#2B303C] sm:h-56"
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
            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#181B22] via-[#181B22]/40 to-transparent"
          />

          <div className="absolute inset-x-4 top-4 z-10 flex items-center justify-between">
            <button
              type="button"
              onClick={onBackHome}
              aria-label="Kembali ke Beranda"
              title="Kembali ke Beranda"
              className="flex h-11 w-11 items-center justify-center rounded-lg border border-[#2B303C] bg-[#111318] text-[#ECEAE4] transition-colors hover:border-[#4A5366] hover:bg-[#1F232C]"
            >
              <ChevronLeftIcon className="h-4 w-4 text-[#8EB0EC]" />
            </button>

            <button
              type="button"
              onClick={handleCopyProfileLink}
              aria-label={copiedLink ? "Link profil tersalin" : `Salin link ${sharePath}`}
              title={copiedLink ? "Link tersalin" : `Salin link ${sharePath}`}
              className="flex h-11 items-center gap-1.5 rounded-lg border border-[#2B303C] bg-[#111318] px-3 text-xs font-semibold text-[#8EB0EC] transition-colors hover:border-[#3D67B5] hover:bg-[#1F232C]"
            >
              {copiedLink ? (
                <CheckSealIcon className="h-4 w-4" />
              ) : (
                <CopyDocIcon className="h-4 w-4" />
              )}
              <span>{copiedLink ? "Tersalin" : "Bagikan"}</span>
            </button>
          </div>
        </div>

        {/* Overlapping Avatar + Name + Custom Title + Edit Action */}
        <div className="relative z-10 px-5 pb-5 sm:px-7">
          <div className="-mt-12 flex flex-wrap items-end justify-between gap-3">
            <div className="flex min-w-0 flex-1 items-end gap-4">
              <div
                style={{
                  borderColor: "#2B303C",
                  color: config.accentColor,
                }}
                className="flex h-[84px] w-[84px] shrink-0 items-center justify-center overflow-hidden rounded-xl border-2 bg-[#111318] font-display text-3xl font-bold"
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
                <h1 className="truncate font-display text-2xl font-bold tracking-tight text-[#ECEAE4] sm:text-3xl">
                  {displayName}
                </h1>
                {config.customTitle.trim() ? (
                  <span
                    style={getGrantedTitleStyle(config.customTitleColor)}
                    className={`rounded-md border px-2.5 py-0.5 text-xs font-semibold ${
                      getGrantedTitleStyle(config.customTitleColor)
                        ? ""
                        : "border-[#5E4E2E] bg-[#2B2418] text-[#CFA861]"
                    }`}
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
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[#2B303C] bg-[#111318] px-3.5 text-xs font-semibold text-[#ECEAE4] hover:border-[#4A5366] hover:bg-[#1F232C]"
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
                  className="flex h-11 items-center gap-1.5 rounded-lg bg-[#3D67B5] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#4974C4]"
                >
                  <QuillNoteIcon className="h-4 w-4" />
                  <span className="hidden sm:inline">Studio</span>
                </button>
              ) : null}
            </div>
          </div>
        </div>

        {/* Attached 8/4 Body Separated by Crisp Hairlines */}
        <div className="flex flex-col border-t border-[#252B3B] lg:flex-row">
          {/* Left 8 Cols: Badges + Bio + Pajangan Kartu Oshi */}
          <div className="min-w-0 flex-1 divide-y divide-[#252B3B]">
            {profileBadges.length > 0 ? (
              <div className="px-5 py-4 sm:px-7">
                <div className="mb-2.5 flex items-center justify-between gap-2">
                  <h2 className="font-display text-sm font-bold text-[#ECEAE4]">
                    Badge Turnamen &amp; Penghargaan
                  </h2>
                  <span className="text-[11px] font-semibold tabular-nums text-[#CFA861]">
                    {profileBadges.length} Badge
                  </span>
                </div>
                <ProfileImageBadgesRow badges={profileBadges} size="md" />
              </div>
            ) : null}

            <div className="px-5 py-5 sm:px-7">
              <h2 className="font-display text-base font-bold text-[#ECEAE4]">
                Tentang {displayName}
              </h2>
              <div className="mt-2.5 text-sm text-[#B8BDC8]">
                {config.bioBBCode.trim() ? (
                  <SafeBBCodeView text={config.bioBBCode} matteTone />
                ) : (
                  <p className="text-xs italic text-[#949BA8]">
                    Bio masih kosong.
                  </p>
                )}
              </div>
            </div>

            <div className="px-5 py-5 sm:px-7">
              <div className="flex items-center justify-between gap-2 pb-4">
                <h2 className="font-display text-base font-bold text-[#ECEAE4]">
                  Pajangan Kartu Oshi
                </h2>
                {canEdit && onOpenStudio ? (
                  <button
                    type="button"
                    onClick={onOpenStudio}
                    className="min-h-[36px] rounded-lg border border-[#2B303C] bg-[#111318] px-3.5 text-xs font-semibold text-[#ECEAE4] transition-colors hover:border-[#4A5366] hover:bg-[#1F232C]"
                  >
                    Ganti Oshi
                  </button>
                ) : null}
              </div>

              {oshiList.length === 0 ? (
                <p className="rounded-xl border border-[#2B303C] bg-[#111318] p-5 text-center text-xs text-[#949BA8]">
                  Belum ada karakter Oshi yang dipajang.
                </p>
              ) : (
                <div className="flex flex-wrap items-start justify-center gap-4">
                  {oshiList.map((char) => (
                    <div
                      key={char.id}
                      className="flex w-full max-w-[206px] justify-center min-[440px]:w-[calc(50%-0.5rem)] sm:w-[calc(33.333%-0.67rem)]"
                    >
                      <RevealedIdentityCard character={char} size="sm" />
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Koleksi Kartu Terbuka */}
            <div className="px-5 py-5 sm:px-7">
              <div className="flex items-center justify-between gap-2 pb-3">
                <h2 className="font-display text-base font-bold text-[#ECEAE4]">
                  Koleksi Kartu Terbuka
                </h2>
                <span className="rounded-md border border-[#3D67B5] bg-[#1F232C] px-2.5 py-0.5 text-[11px] font-semibold tabular-nums text-[#8EB0EC]">
                  {progression?.collectionTotal ?? collectionCharacters.length} Kartu
                </span>
              </div>
              {collectionCharacters.length === 0 ? (
                <p className="rounded-xl border border-[#2B303C] bg-[#111318] p-4 text-center text-xs text-[#949BA8]">
                  Belum ada kartu yang terpecahkan. Mainkan Room Multiplayer atau
                  Daily Challenge untuk membuka koleksi kartu.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2.5">
                  {collectionCharacters.slice(0, 12).map((char) => (
                    <div
                      key={char.id}
                      className="flex w-full min-w-0 items-center gap-2.5 rounded-lg border border-[#2B303C] bg-[#111318] p-2.5 min-[420px]:w-[calc(50%-0.3125rem)] sm:w-[calc(33.333%-0.4167rem)]"
                    >
                      <CharacterThumb character={char} size="sm" />
                      <div className="min-w-0">
                        <div className="truncate text-xs font-bold text-[#ECEAE4]">
                          {char.name}
                        </div>
                        <div className="truncate text-[10.5px] text-[#949BA8]">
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
                <h2 className="font-display text-base font-bold text-[#ECEAE4]">
                  Achievement dan Badge
                </h2>
                <span className="text-[11px] font-semibold tabular-nums text-[#CFA861]">
                  {(progression?.badges ?? []).length}/{ACHIEVEMENT_DEFS.length} Terbuka
                </span>
              </div>
              <div className="flex flex-wrap gap-2.5">
                {ACHIEVEMENT_DEFS.map((badge) => {
                  const unlocked = (progression?.badges ?? []).includes(badge.id);
                  const toneStyle = unlocked
                    ? badge.tone === "mint"
                      ? "border-[#3D67B5] bg-[#1F232C] text-[#8EB0EC]"
                      : badge.tone === "rose"
                        ? "border-[#6E3843] bg-[#331F25] text-[#E68A95]"
                        : "border-[#5E4E2E] bg-[#2B2418] text-[#CFA861]"
                    : "border-[#2B303C] bg-[#111318] text-[#949BA8]";
                  return (
                    <div
                      key={badge.id}
                      className={`w-full min-w-0 rounded-lg border p-3 sm:w-[calc(50%-0.3125rem)] md:w-[calc(33.333%-0.4167rem)] ${toneStyle}`}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="text-xs font-bold">
                          {badge.title}
                        </span>
                        <span className="text-[10px] font-semibold">
                          {unlocked ? "Aktif" : "Terkunci"}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] leading-snug text-[#B8BDC8]">
                        {badge.description}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right 4 Cols: Minat & Statistik */}
          <aside className="w-full min-w-0 space-y-5 border-t border-[#252B3B] bg-[#111318] px-5 py-5 sm:px-6 lg:w-[340px] lg:shrink-0 lg:border-l lg:border-t-0 xl:w-[360px]">
            <div>
              <h2 className="font-display text-base font-bold text-[#ECEAE4]">
                Minat &amp; Identitas
              </h2>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {config.tags.length > 0 ? (
                  config.tags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-md border border-[#2B303C] bg-[#181B22] px-2.5 py-1 text-xs font-semibold text-[#B8BDC8]"
                    >
                      #{tag}
                    </span>
                  ))
                ) : (
                  <p className="text-xs text-[#949BA8]">Belum ada tag minat.</p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap gap-2.5 text-center">
              <div className="min-w-[100px] flex-1 rounded-xl border border-[#2B303C] bg-[#181B22] p-3.5">
                <p className="font-display text-2xl font-bold tabular-nums text-[#CFA861]">
                  {wins}
                </p>
                <p className="text-xs text-[#949BA8]">Menang</p>
              </div>
              <div className="min-w-[100px] flex-1 rounded-xl border border-[#2B303C] bg-[#181B22] p-3.5">
                <p className="font-display text-2xl font-bold tabular-nums text-[#ECEAE4]">
                  {points} pt
                </p>
                <p className="text-xs text-[#949BA8]">Poin</p>
              </div>
            </div>

            {/* Daily Streak & Series Mastery */}
            <div className="space-y-3 border-t border-[#252B3B] pt-4">
              <div className="flex items-center justify-between rounded-xl border border-[#2B303C] bg-[#181B22] px-3.5 py-2.5">
                <div>
                  <p className="text-xs font-bold text-[#ECEAE4]">
                    Daily Challenge Streak
                  </p>
                  <p className="text-[11px] text-[#949BA8]">
                    Rekor Terbaik: {progression?.dailyStreak.bestStreak ?? 0} Hari
                  </p>
                </div>
                <span className="rounded-md border border-[#3D67B5] bg-[#1F232C] px-3 py-1 text-xs font-bold tabular-nums text-[#8EB0EC]">
                  {progression?.dailyStreak.currentStreak ?? 0} Hari
                </span>
              </div>

              <div>
                <h2 className="font-display text-base font-bold text-[#ECEAE4]">
                  Mastery per Series
                </h2>
                {!progression || progression.seriesMastery.length === 0 ? (
                  <p className="mt-2 rounded-xl border border-[#2B303C] bg-[#181B22] px-3.5 py-3 text-center text-xs text-[#949BA8]">
                    Mastery terbuka otomatis saat menebak karakter dari suatu series.
                  </p>
                ) : (
                  <ul className="mt-2 space-y-1.5">
                    {progression.seriesMastery.slice(0, 6).map((m) => (
                      <li
                        key={m.series}
                        className="flex items-center justify-between gap-2 rounded-lg border border-[#2B303C] bg-[#181B22] px-3 py-2 text-xs"
                      >
                        <span className="truncate font-semibold text-[#ECEAE4]">
                          {m.series}
                        </span>
                        <span
                          className={`shrink-0 rounded-md border px-2 py-0.5 text-[10px] font-semibold tabular-nums ${
                            m.tier === "Emas"
                              ? "border-[#5E4E2E] bg-[#2B2418] text-[#CFA861]"
                              : m.tier === "Perak"
                                ? "border-[#3D67B5] bg-[#1F232C] text-[#8EB0EC]"
                                : "border-[#2B303C] bg-[#111318] text-[#B8BDC8]"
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

            <div className="border-t border-[#252B3B] pt-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-base font-bold text-[#ECEAE4]">
                  Riwayat Match Terakhir
                </h2>
                {recentMatches.length > 0 ? (
                  <span className="text-[11px] font-semibold tabular-nums text-[#949BA8]">
                    {recentMatches.length} ronde
                  </span>
                ) : null}
              </div>

              {recentMatches.length === 0 ? (
                <p className="mt-2.5 rounded-xl border border-[#2B303C] bg-[#181B22] px-3.5 py-4 text-center text-xs text-[#949BA8]">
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
                        ? "border-[#3D67B5] bg-[#1F232C] text-[#8EB0EC]"
                        : m.outcome === "forfeit"
                          ? "border-[#5E4E2E] bg-[#2B2418] text-[#CFA861]"
                          : "border-[#6E3843] bg-[#331F25] text-[#E68A95]";

                    return (
                      <li
                        key={m.id}
                        className="flex items-center gap-2.5 rounded-lg border border-[#2B303C] bg-[#181B22] px-2.5 py-2"
                      >
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-md border border-[#2B303C] bg-[#111318] font-display text-xs font-bold text-[#CFA861]">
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
                          <p className="truncate text-xs font-bold text-[#ECEAE4]">
                            {m.characterName}
                          </p>
                          <p className="truncate text-[10.5px] text-[#949BA8]">
                            {m.characterOrigin || m.roomCode}
                          </p>
                        </div>
                        <div className="flex shrink-0 flex-col items-end gap-0.5">
                          <span
                            className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold ${statusClass}`}
                          >
                            {statusLabel}
                          </span>
                          {m.points > 0 ? (
                            <span className="text-[10px] font-bold tabular-nums text-[#CFA861]">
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
