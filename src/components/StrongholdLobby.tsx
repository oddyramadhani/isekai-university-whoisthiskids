"use client";

import React, { useEffect, useLayoutEffect, useRef } from "react";
import Link from "next/link";
import { HOUSE_SIGILS, type CategoryId } from "@/data/preview-data";
import { type RoomGameMode } from "@/lib/draft-battle";
import { POKAJAN_SERIES_PRESETS } from "@/lib/pokajan-engine";
import { getGrantedTitleStyle } from "@/lib/profile-badges";
import {
  computePolygonCoords,
  hexToRgba,
  resolveProfileFallbackColor,
  useDominantImageColor,
} from "@/lib/dominant-color";
import { CheckSealIcon, CopyDocIcon, CrossSealIcon, CrownIcon } from "./Icons";
import { PROFILE_BANNERS } from "./ProfileStudio";

export interface StrongholdLobbyPlayer {
  id: string;
  nickname: string;
  sigilId: string;
  hasDiscord: boolean;
  usernameSlug?: string | null;
  grantedTitle?: string;
  grantedTitleColor?: string;
  lobbyWins?: number;
  wins?: number;
  bannerId?: string;
  bannerImageUrl?: string;
  avatarImageUrl?: string;
  accentColor?: string;
  isHost: boolean;
  isMe: boolean;
  isOnline?: boolean;
  isReady: boolean;
}

export interface StrongholdLobbySettings {
  gameMode: RoomGameMode;
  pokajanPresetId: string;
  rhythm: "turn-based" | "free-flow";
  maxLives: number;
  turnTimer: number;
  partyFinish: "first-winner" | "full-ranking";
  allowedCategories: CategoryId[];
  allowedCharacterIds: string[];
  tabooMode: boolean;
}

interface TimerOption {
  val: number;
  label: string;
}

interface StrongholdLobbyProps {
  players: StrongholdLobbyPlayer[];
  isHost: boolean;
  myIsReady: boolean;
  copiedLink: boolean;
  onCopyInvite: () => void;
  onToggleReady: () => void;
  onKickPlayer?: (playerId: string, nickname: string) => void;
  onStartGame: () => void;
  actionBusy?: boolean;
  settings: StrongholdLobbySettings;
  isTournamentRoom?: boolean;
  tournamentThemeLabel?: string | null;
  onUpdateSettings?: (patch: Partial<StrongholdLobbySettings>) => void;
  onOpenCustomPack?: () => void;
  showModeControls?: boolean;
  showExtendedControls?: boolean;
  showPartyRules?: boolean;
  timerOptions?: TimerOption[];
}

interface SliderOption<T extends string | number | boolean> {
  val: T;
  label: string;
}

const MODE_OPTIONS: SliderOption<RoomGameMode>[] = [
  { val: "classic", label: "Klasik" },
  { val: "reverse", label: "Reverse" },
  { val: "draft", label: "Draft" },
  { val: "pokajan", label: "Pokajan" },
  { val: "impostor", label: "Undercover" },
  { val: "trivia", label: "Trivia" },
];

const DEFAULT_TIMER_OPTIONS: TimerOption[] = [
  { val: 120, label: "2m" },
  { val: 150, label: "2.5m" },
  { val: 0, label: "∞" },
];

function SlidingSegmentedTrack<T extends string | number | boolean>({
  options,
  value,
  onChange,
  thumbClass = "bg-[#3D67B5]",
  activeTextClass = "text-white",
  className = "",
  ariaLabel,
}: {
  options: readonly SliderOption<T>[];
  value: T;
  onChange: (val: T) => void;
  thumbClass?: string;
  activeTextClass?: string;
  className?: string;
  ariaLabel?: string;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const thumbRef = useRef<HTMLDivElement>(null);
  const btnRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const initializedRef = useRef(false);

  const syncThumb = (animate: boolean) => {
    const thumb = thumbRef.current;
    const activeIdx = options.findIndex((o) => o.val === value);
    const activeBtn = activeIdx >= 0 ? btnRefs.current[activeIdx] : null;
    if (!thumb || !activeBtn) return;

    const left = activeBtn.offsetLeft;
    const top = activeBtn.offsetTop;
    const width = activeBtn.offsetWidth;
    const height = activeBtn.offsetHeight;

    if (!animate) {
      thumb.style.transition = "none";
      thumb.style.transform = `translate3d(${left}px, ${top}px, 0)`;
      thumb.style.width = `${width}px`;
      thumb.style.height = `${height}px`;
      return;
    }

    thumb.style.transition = "";
    thumb.style.transform = `translate3d(${left}px, ${top}px, 0)`;
    thumb.style.width = `${width}px`;
    thumb.style.height = `${height}px`;
  };

  useLayoutEffect(() => {
    syncThumb(initializedRef.current);
    initializedRef.current = true;
  });

  useEffect(() => {
    const track = trackRef.current;
    if (!track || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => syncThumb(false));
    ro.observe(track);
    return () => ro.disconnect();
  });

  return (
    <div
      ref={trackRef}
      role="group"
      aria-label={ariaLabel}
      className={`relative inline-flex items-center rounded-lg border border-[#2B303C] bg-[#111318] p-0.5 ${className}`}
    >
      <div
        ref={thumbRef}
        aria-hidden="true"
        className={`sliding-pill-thumb pointer-events-none absolute top-0 left-0 rounded-md ${thumbClass}`}
      />
      {options.map((opt, idx) => {
        const active = opt.val === value;
        return (
          <button
            key={String(opt.val)}
            ref={(el) => {
              btnRefs.current[idx] = el;
            }}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(opt.val)}
            className={`relative z-10 rounded-md px-2 py-0.5 text-xs font-semibold transition-colors duration-150 ${
              active
                ? activeTextClass
                : "text-[#949BA8] hover:text-[#ECEAE4]"
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

function StrongholdPennantCard({
  player,
  canKick,
  onKick,
  sizeClass,
}: {
  player: StrongholdLobbyPlayer;
  canKick: boolean;
  onKick?: () => void;
  sizeClass: string;
}) {
  const sig =
    HOUSE_SIGILS.find((s) => s.id === player.sigilId) ?? HOUSE_SIGILS[0];
  const presetBanner =
    PROFILE_BANNERS.find((b) => b.id === player.bannerId) ??
    PROFILE_BANNERS[
      HOUSE_SIGILS.findIndex((s) => s.id === sig.id) % PROFILE_BANNERS.length
    ];

  const fallbackColor = resolveProfileFallbackColor({
    accentColor: player.accentColor,
    bannerId: player.bannerId,
    sigilId: player.sigilId,
  });
  const dominantColor = useDominantImageColor(
    player.avatarImageUrl || player.bannerImageUrl || undefined,
    fallbackColor
  );

  const effectiveReady = player.isHost || player.isReady;
  const lobbyWins = Math.max(0, Number(player.lobbyWins ?? 0));

  const borderGradient = `linear-gradient(180deg, ${hexToRgba(
    dominantColor,
    effectiveReady ? 1 : 0.48
  )} 0%, ${hexToRgba(
    dominantColor,
    effectiveReady ? 0.42 : 0.18
  )} 48%, #2B303C 84%, #181B22 100%)`;

  const clothWash = effectiveReady
    ? `radial-gradient(ellipse 95% 58% at 50% 10%, ${hexToRgba(
        dominantColor,
        0.42
      )}, transparent 68%), radial-gradient(ellipse 80% 35% at 50% 96%, ${hexToRgba(
        dominantColor,
        0.18
      )}, transparent 70%), linear-gradient(180deg, ${hexToRgba(
        dominantColor,
        0.26
      )} 0%, #181B22 54%, #111318 82%, #0D1019 100%)`
    : `radial-gradient(ellipse 90% 52% at 50% 10%, ${hexToRgba(
        dominantColor,
        0.2
      )}, transparent 66%), linear-gradient(180deg, ${hexToRgba(
        dominantColor,
        0.12
      )} 0%, #151820 55%, #111318 85%, #0D1019 100%)`;

  const shieldContent = (
    <div
      style={{
        backgroundColor: effectiveReady
          ? dominantColor
          : hexToRgba(dominantColor, 0.6),
      }}
      className="stronghold-shield-clip relative z-10 h-14 w-12 p-[2px] shadow-md"
    >
      <div
        style={{ color: dominantColor }}
        className="stronghold-shield-clip flex h-full w-full items-center justify-center overflow-hidden bg-[#111318] font-display text-xl font-bold"
      >
        {player.avatarImageUrl ? (
          <img
            src={player.avatarImageUrl}
            alt={player.nickname}
            width={48}
            height={56}
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover"
          />
        ) : (
          sig.kanji
        )}
      </div>
    </div>
  );

  return (
    <div
      className={`group/card hover-zone relative flex flex-col items-center transition-transform duration-150 hover:-translate-y-0.5 ${sizeClass}`}
    >
      {/* Lobby win crowns above crossbar (1-5 lined up, >5 with xN, zero border/box) */}
      {lobbyWins > 0 ? (
        <div
          title={`Menang ${lobbyWins} ronde di lobby ini`}
          aria-label={`Menang ${lobbyWins} ronde di lobby ini`}
          className="pointer-events-none absolute -top-5 left-1/2 z-30 flex -translate-x-1/2 items-center gap-1 text-xs font-bold text-[#CFA861] drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]"
        >
          {lobbyWins > 5 ? (
            <>
              <CrownIcon className="h-3.5 w-4 shrink-0" />
              <span className="tabular-nums">×{lobbyWins}</span>
            </>
          ) : (
            Array.from({ length: lobbyWins }).map((_, idx) => (
              <CrownIcon key={idx} className="h-3.5 w-4 shrink-0" />
            ))
          )}
        </div>
      ) : null}

      {/* Stronghold Crossbar Rod */}
      <div
        aria-hidden="true"
        className="relative z-20 flex w-full items-center justify-between px-0.5"
      >
        <span
          style={{
            backgroundColor: effectiveReady
              ? dominantColor
              : hexToRgba(dominantColor, 0.55),
          }}
          className="h-2.5 w-2.5 rounded-full border border-[#0D1019]"
        />
        <span
          style={{
            backgroundColor: effectiveReady
              ? dominantColor
              : hexToRgba(dominantColor, 0.55),
          }}
          className="h-1.5 flex-1"
        />
        <span
          style={{
            backgroundColor: effectiveReady
              ? dominantColor
              : hexToRgba(dominantColor, 0.55),
          }}
          className="h-2.5 w-2.5 rounded-full border border-[#0D1019]"
        />
      </div>

      {/* Hanging Cloth V-Tip Pennant */}
      <div
        style={{ background: borderGradient }}
        className="stronghold-pennant-clip -mt-0.5 w-[94%] flex-1 p-[2px]"
      >
        <article
          style={{
            background: player.bannerImageUrl
              ? clothWash
              : `${clothWash}, ${presetBanner.background}`,
          }}
          className="stronghold-pennant-clip relative flex h-full w-full flex-col items-center justify-between overflow-hidden pt-3"
        >
          {player.bannerImageUrl ? (
            <>
              <img
                src={player.bannerImageUrl}
                alt=""
                width={144}
                height={208}
                referrerPolicy="no-referrer"
                className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-60"
              />
              <div
                aria-hidden="true"
                style={{
                  background: `linear-gradient(180deg, ${hexToRgba(
                    dominantColor,
                    0.22
                  )} 0%, rgba(17,19,24,0.55) 50%, rgba(13,16,25,0.96) 100%)`,
                }}
                className="pointer-events-none absolute inset-0"
              />
            </>
          ) : (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 flex items-center justify-center select-none font-display text-[70px] text-white/[0.05]"
            >
              {sig.kanji}
            </span>
          )}

          {/* Host hover-only Kick button */}
          {canKick && onKick ? (
            <button
              type="button"
              onClick={onKick}
              title={`Kick ${player.nickname}`}
              aria-label={`Kick ${player.nickname}`}
              className="hover-reveal absolute top-1.5 right-1.5 z-20 flex h-5 w-5 items-center justify-center rounded border border-[#6E3843] bg-[#331F25]/90 text-xs font-bold text-[#E68A95] transition-colors hover:bg-[#D96B78] hover:text-[#121318]"
            >
              <CrossSealIcon className="h-3 w-3" />
            </button>
          ) : null}

          {/* Centered Heraldic Shield Avatar */}
          <div className="relative z-10 mt-1">
            {player.usernameSlug ? (
              <Link
                href={`/u/${player.usernameSlug}`}
                target="_blank"
                rel="noreferrer"
                title={`Lihat profil ${player.nickname}`}
                className="block rounded-sm focus-visible:outline-2 focus-visible:outline-[#5682D4] focus-visible:outline-offset-2"
              >
                {shieldContent}
              </Link>
            ) : (
              shieldContent
            )}
          </div>

          {/* Player Nameplate & Profile Title */}
          <div className="relative z-10 w-full px-2 text-center">
            <h2 className="truncate font-display text-xs font-bold text-[#ECEAE4] drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)]">
              {player.nickname}
            </h2>
            {player.grantedTitle ? (
              <p
                style={
                  getGrantedTitleStyle(player.grantedTitleColor) ?? {
                    color: effectiveReady
                      ? dominantColor
                      : hexToRgba(dominantColor, 0.72),
                  }
                }
                className="mt-0.5 truncate text-xs font-semibold"
              >
                {player.grantedTitle}
              </p>
            ) : (
              <p
                style={{
                  color: effectiveReady
                    ? dominantColor
                    : hexToRgba(dominantColor, 0.72),
                }}
                className="mt-0.5 truncate text-xs font-semibold"
              >
                {sig.shortLabel}
              </p>
            )}
          </div>

          {/* Seamless Ready / Host Status directly on cloth (no divider line) */}
          <div className="relative z-10 w-full pt-1 pb-5 text-center text-xs font-bold uppercase tracking-wider">
            {player.isHost ? (
              <span className="text-[#CFA861]">HOST</span>
            ) : (
              <span
                className={
                  player.isReady ? "text-[#ECEAE4]" : "text-[#949BA8]/80"
                }
              >
                {player.isReady ? "SIAP" : "TUNGGU"}
              </span>
            )}
          </div>
        </article>
      </div>
    </div>
  );
}

export function StrongholdLobby({
  players,
  isHost,
  myIsReady,
  copiedLink,
  onCopyInvite,
  onToggleReady,
  onKickPlayer,
  onStartGame,
  actionBusy = false,
  settings,
  isTournamentRoom = false,
  tournamentThemeLabel = null,
  onUpdateSettings,
  onOpenCustomPack,
  showModeControls = true,
  showExtendedControls = true,
  showPartyRules = true,
  timerOptions = DEFAULT_TIMER_OPTIONS,
}: StrongholdLobbyProps) {
  const readyCount = players.filter((p) => p.isHost || p.isReady).length;
  const allReady = players.length > 0 && readyCount === players.length;

  const activeModeLabel =
    MODE_OPTIONS.find((m) => m.val === settings.gameMode)?.label ?? "Klasik";

  const activePaketKey: "all" | CategoryId =
    settings.allowedCategories.length === 1
      ? settings.allowedCategories[0]
      : "all";

  const pokajanOverflow =
    settings.gameMode === "pokajan" && players.length > 4;
  const startDisabled =
    actionBusy ||
    (settings.gameMode === "pokajan"
      ? players.length < 1 || players.length > 4
      : settings.gameMode === "trivia"
        ? players.length < 1
        : players.length < 2);

  const startLabel = pokajanOverflow
    ? "Maksimal 4 Pemain"
    : settings.gameMode !== "pokajan" &&
        settings.gameMode !== "trivia" &&
        players.length < 2
      ? "Minimal 2 Pemain"
      : actionBusy
        ? "Menyiapkan..."
        : "Start Game";

  const formatTimerSummary = (sec: number) => {
    const found = timerOptions.find((t) => t.val === sec);
    if (found) return found.label;
    if (sec <= 0) return "Bebas";
    return `${Math.round(sec / 60)}m`;
  };

  const formatPaketSummary = () => {
    if (settings.allowedCategories.length === 0) return "Semua";
    return settings.allowedCategories
      .map((c) =>
        c === "anime-japan" ? "Anime" : c === "game-anime" ? "Game" : "VTuber"
      )
      .join(", ");
  };

  const copyIconButton = (
    <button
      type="button"
      onClick={onCopyInvite}
      title={copiedLink ? "Link tersalin" : "Salin link undangan"}
      aria-label={copiedLink ? "Link tersalin" : "Salin link undangan"}
      className={`flex h-8 w-8 items-center justify-center rounded-lg border transition-colors ${
        copiedLink
          ? "border-[#5682D4] bg-[#3D67B5] text-white"
          : "border-[#2B303C] bg-[#111318] text-[#8EB0EC] hover:border-[#3D67B5] hover:bg-[#1F232C]"
      }`}
    >
      {copiedLink ? (
        <CheckSealIcon className="h-4 w-4" />
      ) : (
        <CopyDocIcon className="h-4 w-4" />
      )}
    </button>
  );

  const renderCenterControls = (isDesktop: boolean) => {
    const widthClass = isDesktop ? "w-[456px]" : "w-full max-w-[456px] mx-auto";

    if (!isHost) {
      return (
        <section className={`${widthClass} flex flex-col justify-between gap-2.5`}>
          <div className="flex items-center justify-between gap-2 px-1">
            <div className="flex items-center gap-2.5">
              <span className="rounded-md border border-[#5E4E2E] bg-[#2B2418] px-2.5 py-0.5 text-xs font-bold text-[#CFA861]">
                {isTournamentRoom && tournamentThemeLabel
                  ? tournamentThemeLabel
                  : activeModeLabel}
              </span>
              <span
                className={`text-xs font-bold tabular-nums ${
                  allReady ? "text-[#8EB0EC]" : "text-[#ECEAE4]"
                }`}
              >
                {readyCount}/{players.length} ready
              </span>
            </div>
            {copyIconButton}
          </div>

          <div className="grid grid-cols-2 gap-1.5 text-xs">
            <div className="rounded-lg border border-[#2B303C] bg-[#111318]/90 px-2.5 py-1.5">
              <span className="text-[#949BA8]">Ritme &amp; Waktu</span>
              <p className="mt-0.5 font-bold text-[#ECEAE4]">
                {settings.rhythm === "turn-based" ? "Turn" : "Free"} ·{" "}
                {formatTimerSummary(settings.turnTimer)}
              </p>
            </div>
            <div className="rounded-lg border border-[#2B303C] bg-[#111318]/90 px-2.5 py-1.5">
              <span className="text-[#949BA8]">Nyawa &amp; Paket</span>
              <p className="mt-0.5 truncate font-bold text-[#ECEAE4]">
                {settings.maxLives === 0 ? "Bebas" : `${settings.maxLives} Hati`} ·{" "}
                {formatPaketSummary()}
              </p>
            </div>
            <div className="rounded-lg border border-[#2B303C] bg-[#111318]/90 px-2.5 py-1.5">
              <span className="text-[#949BA8]">Taboo</span>
              <p className="mt-0.5 font-bold text-[#ECEAE4]">
                {settings.tabooMode ? "Aktif" : "Off"}
              </p>
            </div>
            <div className="rounded-lg border border-[#2B303C] bg-[#111318]/90 px-2.5 py-1.5">
              <span className="text-[#949BA8]">Selesai</span>
              <p className="mt-0.5 font-bold text-[#ECEAE4]">
                {settings.partyFinish === "first-winner" ? "Juara 1" : "Full Rank"}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={actionBusy}
            onClick={onToggleReady}
            aria-pressed={myIsReady}
            className={`min-h-[38px] w-full rounded-xl px-4 text-xs font-bold uppercase tracking-wider transition-colors disabled:opacity-50 ${
              myIsReady
                ? "border border-[#5682D4] bg-[#3D67B5] text-white hover:bg-[#4974C4]"
                : "bg-[#CFA861] text-[#121318] hover:bg-[#DFBF7D]"
            }`}
          >
            {myIsReady ? "Ready ✓" : "Ready"}
          </button>
        </section>
      );
    }

    return (
      <section className={`${widthClass} flex flex-col justify-between gap-2`}>
        {/* Ready ratio (no yellow dot) + icon-only Copy Link */}
        <div className="flex items-center justify-between gap-2 px-0.5">
          <span
            className={`text-xs font-bold tabular-nums ${
              allReady ? "text-[#8EB0EC]" : "text-[#ECEAE4]"
            }`}
          >
            {readyCount}/{players.length} ready
          </span>
          {copyIconButton}
        </div>

        {/* Mode Selector */}
        {showModeControls ? (
          isTournamentRoom ? (
            <div className="flex justify-center">
              <span className="inline-flex items-center rounded-lg border border-[#5E4E2E] bg-[#2B2418] px-3 py-1 text-xs font-semibold text-[#CFA861]">
                Match Turnamen · {tournamentThemeLabel ?? "Utama"}
              </span>
            </div>
          ) : (
            <SlidingSegmentedTrack<RoomGameMode>
              ariaLabel="Mode permainan"
              options={MODE_OPTIONS}
              value={settings.gameMode}
              onChange={(val) => onUpdateSettings?.({ gameMode: val })}
              thumbClass="bg-[#CFA861]"
              activeTextClass="text-[#121318]"
              className="w-full justify-between flex-wrap"
            />
          )
        ) : null}

        {/* Conditional Pokajan Deck Series */}
        {showModeControls &&
        !isTournamentRoom &&
        settings.gameMode === "pokajan" ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#2B303C] bg-[#111318] px-2 py-0.5">
            <span className="text-xs font-semibold text-[#949BA8]">
              Dek Series
            </span>
            <SlidingSegmentedTrack<string>
              ariaLabel="Dek series Pokajan"
              options={POKAJAN_SERIES_PRESETS.map((pr) => ({
                val: pr.id,
                label: pr.label,
              }))}
              value={settings.pokajanPresetId}
              onChange={(val) => onUpdateSettings?.({ pokajanPresetId: val })}
              className="border-0 bg-transparent p-0"
            />
          </div>
        ) : null}

        {/* Compact 2-Column Rules Grid */}
        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
          <div className="flex items-center justify-between gap-1 rounded-lg border border-[#2B303C] bg-[#111318] px-2 py-0.5">
            <span className="text-xs font-semibold text-[#949BA8]">Ritme</span>
            <SlidingSegmentedTrack<"turn-based" | "free-flow">
              ariaLabel="Ritme giliran"
              options={[
                { val: "turn-based", label: "Turn" },
                { val: "free-flow", label: "Free" },
              ]}
              value={settings.rhythm}
              onChange={(val) => onUpdateSettings?.({ rhythm: val })}
              className="border-0 bg-transparent p-0"
            />
          </div>

          <div className="flex items-center justify-between gap-1 rounded-lg border border-[#2B303C] bg-[#111318] px-2 py-0.5">
            <span className="text-xs font-semibold text-[#949BA8]">Nyawa</span>
            <SlidingSegmentedTrack<number>
              ariaLabel="Jumlah nyawa"
              options={[
                { val: 1, label: "1" },
                { val: 3, label: "3" },
                { val: 5, label: "5" },
                { val: 0, label: "∞" },
              ]}
              value={settings.maxLives}
              onChange={(val) => onUpdateSettings?.({ maxLives: val })}
              className="border-0 bg-transparent p-0"
            />
          </div>

          {showPartyRules ? (
            <>
              <div className="flex items-center justify-between gap-1 rounded-lg border border-[#2B303C] bg-[#111318] px-2 py-0.5">
                <span className="text-xs font-semibold text-[#949BA8]">
                  Waktu
                </span>
                <SlidingSegmentedTrack<number>
                  ariaLabel="Batas waktu giliran"
                  options={timerOptions}
                  value={settings.turnTimer}
                  onChange={(val) => onUpdateSettings?.({ turnTimer: val })}
                  className="border-0 bg-transparent p-0"
                />
              </div>

              <div className="flex items-center justify-between gap-1 rounded-lg border border-[#2B303C] bg-[#111318] px-2 py-0.5">
                <span className="text-xs font-semibold text-[#949BA8]">
                  Selesai
                </span>
                <SlidingSegmentedTrack<"first-winner" | "full-ranking">
                  ariaLabel="Syarat selesai"
                  options={[
                    { val: "first-winner", label: "Juara 1" },
                    { val: "full-ranking", label: "Rank" },
                  ]}
                  value={settings.partyFinish}
                  onChange={(val) => onUpdateSettings?.({ partyFinish: val })}
                  className="border-0 bg-transparent p-0"
                />
              </div>
            </>
          ) : null}

          {showExtendedControls ? (
            <div className="flex flex-wrap items-center justify-between gap-1 rounded-lg border border-[#2B303C] bg-[#111318] px-2 py-0.5 sm:col-span-2">
              <div className="flex items-center gap-1">
                <span className="text-xs font-semibold text-[#949BA8]">
                  Paket
                </span>
                <SlidingSegmentedTrack<"all" | CategoryId>
                  ariaLabel="Paket kategori"
                  options={[
                    { val: "all", label: "All" },
                    { val: "anime-japan", label: "Anime" },
                    { val: "game-anime", label: "Game" },
                    { val: "vtuber", label: "VTuber" },
                  ]}
                  value={activePaketKey}
                  onChange={(val) => {
                    onUpdateSettings?.({
                      allowedCategories: val === "all" ? [] : [val],
                    });
                  }}
                  className="border-0 bg-transparent p-0"
                />
              </div>

              <div className="flex items-center gap-1.5">
                <div className="flex items-center gap-1">
                  <span className="text-xs font-semibold text-[#949BA8]">
                    Taboo
                  </span>
                  <SlidingSegmentedTrack<boolean>
                    ariaLabel="Mode Taboo"
                    options={[
                      { val: false, label: "Off" },
                      { val: true, label: "On" },
                    ]}
                    value={settings.tabooMode}
                    onChange={(val) => onUpdateSettings?.({ tabooMode: val })}
                    thumbClass={
                      settings.tabooMode ? "bg-[#D96B78]" : "bg-[#2B303C]"
                    }
                    activeTextClass={
                      settings.tabooMode ? "text-[#1A0D10]" : "text-[#ECEAE4]"
                    }
                    className="border-0 bg-[#181B22] p-0.5"
                  />
                </div>

                {onOpenCustomPack ? (
                  <button
                    type="button"
                    onClick={onOpenCustomPack}
                    className={`rounded-md border px-2 py-0.5 text-xs font-semibold transition-colors ${
                      settings.allowedCharacterIds.length >= 12
                        ? "border-[#3D67B5] bg-[#1F232C] text-[#8EB0EC]"
                        : settings.allowedCharacterIds.length > 0
                          ? "border-[#5E4E2E] bg-[#2B2418] text-[#CFA861]"
                          : "border-[#2B303C] bg-[#181B22] text-[#949BA8] hover:text-[#ECEAE4]"
                    }`}
                  >
                    {settings.allowedCharacterIds.length > 0
                      ? `Pack · ${settings.allowedCharacterIds.length}`
                      : "Custom"}
                  </button>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>

        <button
          type="button"
          disabled={startDisabled}
          onClick={onStartGame}
          className="min-h-[38px] w-full rounded-xl bg-[#CFA861] px-4 text-xs font-bold uppercase tracking-wider text-[#121318] transition-colors hover:bg-[#DFBF7D] disabled:opacity-45"
        >
          {startLabel}
        </button>
      </section>
    );
  };

  const coords = computePolygonCoords(players.length);

  return (
    <div className="w-full">
      {/* Desktop Stronghold Polygon Arena (>=1024px) */}
      <div className="hidden lg:block">
        <div className="overflow-x-auto">
          <div className="relative mx-auto h-[824px] w-[960px]">
            <div className="absolute left-1/2 top-1/2 z-20 -translate-x-1/2 -translate-y-1/2">
              {renderCenterControls(true)}
            </div>

            {players.map((p, idx) => {
              const pt = coords[idx] ?? { dx: 0, dy: 0 };
              return (
                <div
                  key={p.id}
                  style={{
                    transform: `translate(calc(-50% + ${pt.dx}px), calc(-50% + ${pt.dy}px))`,
                  }}
                  className="stronghold-seat-node absolute left-1/2 top-1/2 z-10"
                >
                  <StrongholdPennantCard
                    player={p}
                    canKick={isHost && !p.isMe}
                    onKick={
                      onKickPlayer
                        ? () => onKickPlayer(p.id, p.nickname)
                        : undefined
                    }
                    sizeClass="w-[144px] h-[208px]"
                  />
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Mobile & Tablet Reflow (<1024px) */}
      <div className="space-y-6 pt-2 lg:hidden">
        {renderCenterControls(false)}
        <div className="flex flex-wrap justify-center gap-x-2.5 gap-y-7 pt-2">
          {players.map((p) => (
            <div key={p.id} className="w-[calc(50%-5px)] max-w-[168px]">
              <StrongholdPennantCard
                player={p}
                canKick={isHost && !p.isMe}
                onKick={
                  onKickPlayer
                    ? () => onKickPlayer(p.id, p.nickname)
                    : undefined
                }
                sizeClass="w-full h-[212px]"
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
