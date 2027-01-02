"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import cardBackImg from "@/assets/brand/card-back.webp";
import {
  BACKGROUND_THEMES,
  CATEGORIES,
  HOUSE_SIGILS,
  TOP_DEFAULT_LIMIT,
  type CategoryId,
  type PreviewCharacter,
} from "@/data/preview-data";
import { getGrantedTitleStyle } from "@/lib/profile-badges";
import {
  ChatBubbleIcon,
  CheckSealIcon,
  ChevronLeftIcon,
  CopyDocIcon,
  CrossSealIcon,
  FilterSlidersIcon,
  HelpGuideIcon,
  PlusInviteIcon,
  QuillNoteIcon,
  SealedCardIcon,
  SearchGlassIcon,
  ShuffleThemeIcon,
  SoundToggleIcon,
  ToriiCrestIcon,
} from "./Icons";
import {
  isSfxMuted,
  playErrorThud,
  playPhaseReady,
  playQuestionPing,
  playTurnAlert,
  playVictoryChime,
  setSfxMuted,
} from "@/lib/sound-fx";
import {
  isClientCatalogReady,
  queryClientCatalog,
  warmClientCatalogIndex,
} from "@/lib/client-catalog-store";
import { HowToPlayModal } from "./HowToPlayModal";
import { CustomPackModal } from "./CustomPackModal";
import { PROFILE_BANNERS } from "./ProfileStudio";
import ShareResultButton from "./ShareResultButton";
import {
  CardDetailFlipModal,
  type CardInspectTarget,
} from "./CardDetailFlipModal";
import { TabletopDrawer } from "./TabletopDrawer";
import {
  CenterTurnArrowSvg,
  TurnCardAura,
  TurnFocusArrow,
} from "./TurnFocusArrow";
import {
  isValidRoomGameMode,
  type DraftStanding,
  type RoomGameMode,
} from "@/lib/draft-battle";
import {
  POKAJAN_SERIES_PRESETS,
  type PokajanCard,
  type PokajanCardColor,
  type PokajanTenpaiInfo,
  type PokajanYakuResult,
} from "@/lib/pokajan-engine";
import type { ImpostorClientDTO } from "@/lib/modes/impostor-mode";
import type { TriviaClientDTO } from "@/lib/modes/trivia-mode";
import {
  ImpostorArenaPanel,
  PartyFinishedSummary,
  TriviaArenaPanel,
} from "./PartyModePanels";
import {
  CharacterBannerTile,
  PixelHeartRow,
  RevealedIdentityCard,
  SealedIdentityCard,
} from "./StudentTarotCard";
import { ThemeBackdrop } from "./ThemeBackdrop";

type QuickAnswer = "Ya" | "Tidak" | "Mendekati" | "Tidak Tahu";

interface TableSeatCoord {
  x: number;
  y: number;
  tiltClass: string;
  cardWidthClass: string;
}

const SEAT_FORMATIONS: Record<number, TableSeatCoord[]> = {
  1: [{ x: 50, y: 18, tiltClass: "", cardWidthClass: "w-[88px] sm:w-[104px]" }],
  2: [
    { x: 22, y: 21, tiltClass: "[transform:perspective(640px)_rotateY(14deg)_rotateZ(-3deg)]", cardWidthClass: "w-[86px] sm:w-[100px]" },
    { x: 78, y: 21, tiltClass: "[transform:perspective(640px)_rotateY(-14deg)_rotateZ(3deg)]", cardWidthClass: "w-[86px] sm:w-[100px]" },
  ],
  3: [
    { x: 13, y: 48, tiltClass: "[transform:perspective(640px)_rotateY(14deg)_rotateZ(-3deg)]", cardWidthClass: "w-[84px] sm:w-[96px]" },
    { x: 50, y: 16, tiltClass: "", cardWidthClass: "w-[84px] sm:w-[96px]" },
    { x: 87, y: 48, tiltClass: "[transform:perspective(640px)_rotateY(-14deg)_rotateZ(3deg)]", cardWidthClass: "w-[84px] sm:w-[96px]" },
  ],
  4: [
    { x: 12, y: 50, tiltClass: "[transform:perspective(640px)_rotateY(14deg)_rotateZ(-3deg)]", cardWidthClass: "w-[78px] sm:w-[90px]" },
    { x: 32, y: 16, tiltClass: "", cardWidthClass: "w-[78px] sm:w-[90px]" },
    { x: 68, y: 16, tiltClass: "", cardWidthClass: "w-[78px] sm:w-[90px]" },
    { x: 88, y: 50, tiltClass: "[transform:perspective(640px)_rotateY(-14deg)_rotateZ(3deg)]", cardWidthClass: "w-[78px] sm:w-[90px]" },
  ],
  5: [
    { x: 11, y: 51, tiltClass: "[transform:perspective(640px)_rotateY(14deg)_rotateZ(-3deg)]", cardWidthClass: "w-[74px] sm:w-[86px]" },
    { x: 22, y: 18, tiltClass: "[transform:perspective(640px)_rotateY(12deg)_rotateZ(-2deg)]", cardWidthClass: "w-[74px] sm:w-[86px]" },
    { x: 50, y: 15, tiltClass: "", cardWidthClass: "w-[74px] sm:w-[86px]" },
    { x: 78, y: 18, tiltClass: "[transform:perspective(640px)_rotateY(-12deg)_rotateZ(2deg)]", cardWidthClass: "w-[74px] sm:w-[86px]" },
    { x: 89, y: 51, tiltClass: "[transform:perspective(640px)_rotateY(-14deg)_rotateZ(3deg)]", cardWidthClass: "w-[74px] sm:w-[86px]" },
  ],
  6: [
    { x: 10, y: 56, tiltClass: "[transform:perspective(640px)_rotateY(14deg)_rotateZ(-3deg)]", cardWidthClass: "w-[70px] sm:w-[80px]" },
    { x: 13, y: 24, tiltClass: "[transform:perspective(640px)_rotateY(12deg)_rotateZ(-2deg)]", cardWidthClass: "w-[70px] sm:w-[80px]" },
    { x: 37, y: 15, tiltClass: "", cardWidthClass: "w-[70px] sm:w-[80px]" },
    { x: 63, y: 15, tiltClass: "", cardWidthClass: "w-[70px] sm:w-[80px]" },
    { x: 87, y: 24, tiltClass: "[transform:perspective(640px)_rotateY(-12deg)_rotateZ(2deg)]", cardWidthClass: "w-[70px] sm:w-[80px]" },
    { x: 90, y: 56, tiltClass: "[transform:perspective(640px)_rotateY(-14deg)_rotateZ(3deg)]", cardWidthClass: "w-[70px] sm:w-[80px]" },
  ],
  7: [
    { x: 9.5, y: 57, tiltClass: "[transform:perspective(640px)_rotateY(14deg)_rotateZ(-3deg)]", cardWidthClass: "w-[66px] sm:w-[76px]" },
    { x: 11.5, y: 25, tiltClass: "[transform:perspective(640px)_rotateY(12deg)_rotateZ(-2deg)]", cardWidthClass: "w-[66px] sm:w-[76px]" },
    { x: 31, y: 15, tiltClass: "", cardWidthClass: "w-[66px] sm:w-[76px]" },
    { x: 50, y: 14, tiltClass: "", cardWidthClass: "w-[66px] sm:w-[76px]" },
    { x: 69, y: 15, tiltClass: "", cardWidthClass: "w-[66px] sm:w-[76px]" },
    { x: 88.5, y: 25, tiltClass: "[transform:perspective(640px)_rotateY(-12deg)_rotateZ(2deg)]", cardWidthClass: "w-[66px] sm:w-[76px]" },
    { x: 90.5, y: 57, tiltClass: "[transform:perspective(640px)_rotateY(-14deg)_rotateZ(3deg)]", cardWidthClass: "w-[66px] sm:w-[76px]" },
  ],
};

interface RoomPlayerDTO {
  id: string;
  nickname: string;
  sigilId: string;
  hasDiscord: boolean;
  usernameSlug?: string | null;
  grantedTitle?: string;
  grantedTitleColor?: string;
  wins?: number;
  bannerId?: string;
  bannerImageUrl?: string;
  avatarImageUrl?: string;
  accentColor?: string;
  isHost: boolean;
  isMe: boolean;
  isOnline?: boolean;
  livesRemaining: number;
  isReady: boolean;
  hasAssigned: boolean;
  finishedRank: number | null;
  assignedBy: string | null;
  character: PreviewCharacter | null;
}

interface RoomMessageDTO {
  id: string;
  senderPlayerId: string;
  senderName: string;
  kind: "question" | "guess" | "system" | "chat";
  body: string;
  votes: Record<string, QuickAnswer>;
  createdAt: string;
}

interface PokajanClientDTO {
  presetId: string;
  seriesList: string[];
  bonusCharacter: {
    id: string;
    name: string;
    series: string;
    imageUrl?: string;
    kanjiMark: string;
  };
  deckCount: number;
  activeSeatIndex: number;
  turnPhase: "WAIT_DRAW" | "WAIT_DISCARD" | "RON_WINDOW";
  lastDiscard: { seatId: string; card: PokajanCard } | null;
  ronEligibleSeatIds: string[];
  lastCallBanner: {
    winnerSeatId: string;
    winnerName: string;
    yakuName: string;
    totalScore: number;
    kind: "tsumo" | "ron";
    monoColor: boolean;
    bonusCount: number;
    cards: PokajanCard[];
  } | null;
  seats: Array<{
    seatId: string;
    nickname: string;
    isBot: boolean;
    coins: number;
    handCount: number;
    discards: PokajanCard[];
  }>;
  myHand: PokajanCard[];
  myEval: PokajanYakuResult | null;
  myTenpai?: PokajanTenpaiInfo | null;
  canRon: boolean;
  myRonEval: PokajanYakuResult | null;
}

const POKAJAN_COLOR_STYLES: Record<
  PokajanCardColor,
  { badge: string; ring: string; label: string }
> = {
  gold: {
    badge: "bg-[#F0C457] text-[#0D111C]",
    ring: "ring-[#F0C457]/75",
    label: "Gold",
  },
  mint: {
    badge: "bg-[#41DFB3] text-[#091512]",
    ring: "ring-[#41DFB3]/75",
    label: "Mint",
  },
  rose: {
    badge: "bg-[#F47C87] text-[#1A090D]",
    ring: "ring-[#F47C87]/75",
    label: "Rose",
  },
};

interface RoomStateDTO {
  joined: boolean;
  spectating?: boolean;
  serverNow?: string;
  canReconnectDiscord?: boolean;
  myPlayerId?: string;
  isHost?: boolean;
  myTargetPlayerId?: string | null;
  myHint?: string | null;
  callouts?: Record<string, { text: string; at: number }>;
  myDraftPool?: PreviewCharacter[];
  myDraftPicks?: string[];
  reverseSecretCharacter?: PreviewCharacter | null;
  draftStandings?: DraftStanding[];
  pokajan?: PokajanClientDTO | null;
  impostor?: ImpostorClientDTO | null;
  trivia?: TriviaClientDTO | null;
  room: {
    code: string;
    status: "LOBBY" | "ASSIGNING" | "PLAYING" | "FINISHED";
    hostPlayerId?: string;
    stateVersion?: number;
    playerCount?: number;
    activeTurnPlayerId?: string | null;
    turnStartedAt?: string | null;
    settings?: {
      rhythm: "turn-based" | "free-flow";
      maxLives: number;
      turnTimer: number;
      partyFinish: "first-winner" | "full-ranking";
      gameMode?: RoomGameMode;
      pokajanPresetId?: string;
      responderPlayerId?: string | null;
      tournamentId?: string | null;
      tournamentThemeLabel?: string | null;
      allowedCategories?: CategoryId[];
      allowedCharacterIds?: string[];
      tabooMode?: boolean;
      tabooWords?: string[];
    };
  };
  players?: RoomPlayerDTO[];
  messagesMode?: "full" | "delta";
  lastMessageSyncAt?: string | null;
  messages?: RoomMessageDTO[];
}

export const ACTIVE_ROOM_STORAGE_KEY = "isu_active_room";

export function roomTokenStorageKey(code: string) {
  return `isu_room_token_${code.toUpperCase()}`;
}

export function saveActiveRoomCode(code: string) {
  if (typeof window === "undefined") return;
  try {
    const clean = code.toUpperCase().trim();
    if (!clean) return;
    window.localStorage.setItem(
      ACTIVE_ROOM_STORAGE_KEY,
      JSON.stringify({ code: clean, updatedAt: Date.now() })
    );
  } catch {
    // ignore storage quota errors
  }
}

export function readActiveRoomCode(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(ACTIVE_ROOM_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { code?: string; updatedAt?: number };
    if (!parsed?.code || typeof parsed.code !== "string") return null;
    // Expire stale pointer after 6 hours
    if (
      typeof parsed.updatedAt === "number" &&
      Date.now() - parsed.updatedAt > 6 * 60 * 60 * 1000
    ) {
      window.localStorage.removeItem(ACTIVE_ROOM_STORAGE_KEY);
      return null;
    }
    return parsed.code.toUpperCase().trim();
  } catch {
    return null;
  }
}

export function clearActiveRoomCode(matchCode?: string) {
  if (typeof window === "undefined") return;
  try {
    if (matchCode) {
      const current = readActiveRoomCode();
      if (current && current !== matchCode.toUpperCase().trim()) return;
    }
    window.localStorage.removeItem(ACTIVE_ROOM_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export default function LiveRoomClient({
  code,
  initialSpectate = false,
}: {
  code: string;
  initialSpectate?: boolean;
}) {
  const router = useRouter();
  const normalizedCode = decodeURIComponent(code).toUpperCase().trim();
  const [themeIndex, setThemeIndex] = useState(0);
  const [playerToken, setPlayerToken] = useState<string>("");
  const [tokenReady, setTokenReady] = useState(false);

  const [state, setState] = useState<RoomStateDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [roomError, setRoomError] = useState("");
  const [actionError, setActionError] = useState("");
  const [actionBusy, setActionBusy] = useState(false);
  const [confirmAction, setConfirmAction] = useState<
    null | "forfeit" | "cancel_game" | "leave_room"
  >(null);

  // Join gate state
  const [joinNickname, setJoinNickname] = useState("");
  const [joinSigil, setJoinSigil] = useState(HOUSE_SIGILS[0].id);
  const [copiedLink, setCopiedLink] = useState(false);

  // Assign catalog state (server-side searched across 2,000+ DB characters)
  const [catalog, setCatalog] = useState<PreviewCharacter[]>([]);
  const [totalInDatabase, setTotalInDatabase] = useState(0);
  const [catalogTotalMatched, setCatalogTotalMatched] = useState(0);
  const [catalogHasMore, setCatalogHasMore] = useState(false);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [catalogLoadingMore, setCatalogLoadingMore] = useState(false);
  const [uniqueSeries, setUniqueSeries] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [seriesQuery, setSeriesQuery] = useState("");
  const [filterCategory, setFilterCategory] = useState<CategoryId | "all">(
    "all"
  );
  const [filterDrawerOpen, setFilterDrawerOpen] = useState(false);
  const [pickedChar, setPickedChar] = useState<PreviewCharacter | null>(null);

  // Play state
  const [questionInput, setQuestionInput] = useState("");
  const [guessInput, setGuessInput] = useState("");
  const [guessFeedback, setGuessFeedback] = useState<{
    tone: "error" | "success";
    text: string;
  } | null>(null);
  const [notes, setNotes] = useState("");
  const [arenaDrawer, setArenaDrawer] = useState<null | "qa" | "chat" | "notes">(
    null
  );
  const [chatInput, setChatInput] = useState("");
  const [tableFeltTheme, setTableFeltTheme] = useState<"emerald" | "night">(
    "emerald"
  );
  const [portraitDismissed, setPortraitDismissed] = useState(false);
  const [isNarrowPortrait, setIsNarrowPortrait] = useState(false);
  const [justSolvedImpact, setJustSolvedImpact] = useState(false);
  const tableStageRef = useRef<HTMLDivElement | null>(null);
  const [tutorialOpen, setTutorialOpen] = useState(false);
  const [factSheetTarget, setFactSheetTarget] =
    useState<CardInspectTarget | null>(null);
  const [isCardFlipped, setIsCardFlipped] = useState(true);
  const [awardedPointsBanner, setAwardedPointsBanner] = useState<number | null>(
    null
  );
  const [unrankedReasonBanner, setUnrankedReasonBanner] = useState<
    string | null
  >(null);

  // Local Lobby draft settings (0ms clicks; sent once on Start)
  const draftStorageKey = `isu_room_draft_${normalizedCode}`;
  const [draftSettings, setDraftSettings] = useState<{
    gameMode: RoomGameMode;
    pokajanPresetId: string;
    rhythm: "turn-based" | "free-flow";
    maxLives: number;
    turnTimer: number;
    partyFinish: "first-winner" | "full-ranking";
    allowedCategories: CategoryId[];
    allowedCharacterIds: string[];
    tabooMode: boolean;
  }>({
    gameMode: "classic",
    pokajanPresetId: "gacha",
    rhythm: "turn-based",
    maxLives: 3,
    turnTimer: 120,
    partyFinish: "full-ranking",
    allowedCategories: [],
    allowedCharacterIds: [],
    tabooMode: false,
  });
  const [draftBattlePickIds, setDraftBattlePickIds] = useState<string[]>([]);
  const draftHydratedRef = useRef(false);

  // Sound effects, server-synced countdown timer, random picker, Custom Pack, Taboo, and Spectator
  const [sfxMuted, setSfxMutedState] = useState(false);
  const [secondsRemaining, setSecondsRemaining] = useState<number | null>(null);
  const [randomPicking, setRandomPicking] = useState(false);
  const [spectating, setSpectating] = useState<boolean>(() =>
    Boolean(initialSpectate)
  );
  const [customPackOpen, setCustomPackOpen] = useState(false);
  const [tabooNotice, setTabooNotice] = useState("");

  const stateVersionRef = useRef<number | null>(null);
  const lastMessageSyncAtRef = useRef<string | null>(null);
  const liveStatusRef = useRef<string>("LOBBY");
  const isTournamentRoomRef = useRef(false);
  const finishedSinceMsRef = useRef<number | null>(null);
  const assignCatalogCacheRef = useRef<
    Map<
      string,
      {
        characters: PreviewCharacter[];
        uniqueSeries: string[];
        totalInDatabase: number;
        totalMatched: number;
        hasMore: boolean;
        expiresAt: number;
      }
    >
  >(new Map());
  const pollInFlightRef = useRef(false);
  const pollTickRef = useRef(0);
  const serverOffsetMsRef = useRef(0);
  const expiredPollSentRef = useRef<string | null>(null);
  const prevStatusRef = useRef<string | null>(null);
  const prevTurnIdRef = useRef<string | null>(null);
  const prevQuestionIdRef = useRef<string | null>(null);

  function toggleSfxMuted() {
    setSfxMutedState((prev) => {
      const next = !prev;
      setSfxMuted(next);
      if (!next) playPhaseReady();
      return next;
    });
  }

  function updateDraftSettings(
    patch: Partial<{
      gameMode: RoomGameMode;
      pokajanPresetId: string;
      rhythm: "turn-based" | "free-flow";
      maxLives: number;
      turnTimer: number;
      partyFinish: "first-winner" | "full-ranking";
      allowedCategories: CategoryId[];
      allowedCharacterIds: string[];
      tabooMode: boolean;
    }>
  ) {
    setDraftSettings((prev) => {
      const next = { ...prev, ...patch };
      try {
        window.sessionStorage.setItem(draftStorageKey, JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
  }

  function toggleDraftCategory(catId: CategoryId) {
    const validAll: CategoryId[] = ["anime-japan", "game-anime", "vtuber"];
    const current = draftSettings.allowedCategories;
    let next: CategoryId[];
    if (current.length === 0) {
      next = [catId];
    } else if (current.includes(catId)) {
      next = current.filter((c) => c !== catId);
    } else {
      next = [...current, catId];
    }
    if (next.length >= validAll.length) {
      next = [];
    }
    updateDraftSettings({ allowedCategories: next });
  }

  useEffect(() => {
    setThemeIndex(Math.floor(Math.random() * BACKGROUND_THEMES.length));
    setSfxMutedState(isSfxMuted());
    try {
      const rawDraft = window.sessionStorage.getItem(draftStorageKey);
      if (rawDraft) {
        const parsed = JSON.parse(rawDraft) as Partial<typeof draftSettings>;
        const validCatSet = new Set<string>([
          "anime-japan",
          "game-anime",
          "vtuber",
        ]);
        const parsedCats = Array.isArray(parsed.allowedCategories)
          ? parsed.allowedCategories.filter(
              (c): c is CategoryId => typeof c === "string" && validCatSet.has(c)
            )
          : [];
        const parsedIds = Array.isArray(parsed.allowedCharacterIds)
          ? parsed.allowedCharacterIds
              .filter((id): id is string => typeof id === "string" && id.length > 0)
              .slice(0, 60)
          : [];
        setDraftSettings((prev) => ({
          gameMode: isValidRoomGameMode(parsed.gameMode)
            ? parsed.gameMode
            : prev.gameMode,
          pokajanPresetId:
            typeof parsed.pokajanPresetId === "string"
              ? parsed.pokajanPresetId
              : prev.pokajanPresetId,
          rhythm:
            parsed.rhythm === "free-flow" || parsed.rhythm === "turn-based"
              ? parsed.rhythm
              : prev.rhythm,
          maxLives: [0, 1, 3, 5].includes(Number(parsed.maxLives))
            ? Number(parsed.maxLives)
            : prev.maxLives,
          turnTimer: [0, 120, 150].includes(Number(parsed.turnTimer))
            ? Number(parsed.turnTimer)
            : prev.turnTimer,
          partyFinish:
            parsed.partyFinish === "first-winner" ||
            parsed.partyFinish === "full-ranking"
              ? parsed.partyFinish
              : prev.partyFinish,
          allowedCategories: parsedCats.length >= 3 ? [] : parsedCats,
          allowedCharacterIds: parsedIds,
          tabooMode: Boolean(parsed.tabooMode),
        }));
        draftHydratedRef.current = true;
      }
    } catch {
      // ignore invalid sessionStorage JSON
    }
    try {
      const sp = new URLSearchParams(window.location.search);
      if (sp.get("spectate") === "1" || sp.get("spectate") === "true") {
        setSpectating(true);
      }
    } catch {
      // ignore URL parse errors
    }
    const saved = window.localStorage.getItem(
      roomTokenStorageKey(normalizedCode)
    );
    if (saved) {
      setPlayerToken(saved);
    }
    setTokenReady(true);
  }, [normalizedCode]);

  // Pre-fill Join Gate nickname & sigil from Discord profile whenever unjoined (fresh visit or stale/kicked token cleared)
  const mePrefilledRef = useRef(false);
  useEffect(() => {
    if (!tokenReady || playerToken || mePrefilledRef.current) return;
    mePrefilledRef.current = true;
    fetch("/api/me")
      .then((r) => r.json())
      .then(
        (data: { user?: { nickname?: string; sigilId?: string } | null }) => {
          if (data.user?.nickname) {
            setJoinNickname((prev) => (prev.trim() ? prev : data.user!.nickname!));
          }
          if (data.user?.sigilId) setJoinSigil(data.user.sigilId);
        }
      )
      .catch(() => {});
  }, [tokenReady, playerToken]);

  const fetchRoomState = useCallback(
    async (force = false, heartbeat = false) => {
      if (pollInFlightRef.current && !force) return;
      pollInFlightRef.current = true;
      try {
        if (force) {
          lastMessageSyncAtRef.current = null;
        }
        const params = new URLSearchParams();
        if (
          !force &&
          (playerToken || spectating) &&
          stateVersionRef.current !== null
        ) {
          params.set("v", String(stateVersionRef.current));
        }
        if (
          !force &&
          lastMessageSyncAtRef.current &&
          liveStatusRef.current === "PLAYING"
        ) {
          params.set("after", lastMessageSyncAtRef.current);
        }
        if (heartbeat && playerToken) {
          params.set("hb", "1");
        }
        if (spectating) {
          params.set("spectate", "1");
        }
        const query = params.toString() ? `?${params.toString()}` : "";
        const res = await fetch(
          `/api/rooms/${encodeURIComponent(normalizedCode)}${query}`,
          {
            headers: playerToken ? { "x-player-token": playerToken } : {},
            cache: "no-store",
          }
        );
        const data = (await res.json()) as RoomStateDTO & {
          error?: string;
          unchanged?: boolean;
          stateVersion?: number;
        };
        if (data.serverNow) {
          const parsedNow = Date.parse(data.serverNow);
          if (Number.isFinite(parsedNow)) {
            serverOffsetMsRef.current = parsedNow - Date.now();
          }
        }
        if (res.ok && data.unchanged) {
          return;
        }
        if (!res.ok) {
          stateVersionRef.current = null;
          lastMessageSyncAtRef.current = null;
          setRoomError(data.error ?? "Room tidak ditemukan.");
          setState(null);
          if (res.status === 404) {
            clearActiveRoomCode(normalizedCode);
          }
        } else {
          stateVersionRef.current = data.room?.stateVersion ?? null;
          const prevStatus = liveStatusRef.current;
          const nextStatus = data.room?.status ?? "LOBBY";
          liveStatusRef.current = nextStatus;
          if (nextStatus !== prevStatus || nextStatus !== "PLAYING") {
            lastMessageSyncAtRef.current =
              nextStatus === "PLAYING" ? (data.lastMessageSyncAt ?? null) : null;
          } else if (data.lastMessageSyncAt !== undefined) {
            lastMessageSyncAtRef.current = data.lastMessageSyncAt;
          }
          isTournamentRoomRef.current = Boolean(data.room?.settings?.tournamentId);
          if (nextStatus === "FINISHED") {
            if (finishedSinceMsRef.current === null) {
              finishedSinceMsRef.current = Date.now();
            }
          } else {
            finishedSinceMsRef.current = null;
          }
          if (!draftHydratedRef.current && data.room?.settings) {
            setDraftSettings({
              gameMode: data.room.settings.gameMode ?? "classic",
              pokajanPresetId: data.room.settings.pokajanPresetId ?? "gacha",
              rhythm: data.room.settings.rhythm,
              maxLives: data.room.settings.maxLives,
              turnTimer: [0, 120, 150].includes(
                Number(data.room.settings.turnTimer)
              )
                ? Number(data.room.settings.turnTimer)
                : 120,
              partyFinish: data.room.settings.partyFinish,
              allowedCategories: data.room.settings.allowedCategories ?? [],
              allowedCharacterIds: data.room.settings.allowedCharacterIds ?? [],
              tabooMode: Boolean(data.room.settings.tabooMode),
            });
            draftHydratedRef.current = true;
          }
          if (data.joined) {
            if (data.room?.status === "FINISHED") {
              clearActiveRoomCode(normalizedCode);
            } else {
              saveActiveRoomCode(normalizedCode);
            }
          } else if (playerToken) {
            // Clear stale or kicked session token so Join Gate & Spectator work cleanly
            try {
              window.localStorage.removeItem(
                roomTokenStorageKey(normalizedCode)
              );
            } catch {
              // ignore
            }
            clearActiveRoomCode(normalizedCode);
            setPlayerToken("");
          }
          setRoomError("");
          setState((prev) => {
            if (data.messagesMode === "delta" && prev?.messages) {
              const byId = new Map<string, RoomMessageDTO>();
              for (const m of prev.messages) {
                byId.set(m.id, m);
              }
              for (const m of data.messages ?? []) {
                byId.set(m.id, m);
              }
              const merged = Array.from(byId.values())
                .sort((a, b) => {
                  const ta = Date.parse(a.createdAt);
                  const tb = Date.parse(b.createdAt);
                  if (ta !== tb) return ta - tb;
                  return a.id.localeCompare(b.id);
                })
                .slice(-60);
              return {
                ...data,
                messages: merged,
              };
            }
            return data;
          });
        }
      } catch {
        setRoomError("Gagal menyambung ke server room.");
      } finally {
        pollInFlightRef.current = false;
        setLoading(false);
      }
    },
    [normalizedCode, playerToken, spectating]
  );

  useEffect(() => {
    if (!tokenReady) return;
    stateVersionRef.current = null;
    lastMessageSyncAtRef.current = null;
    pollTickRef.current = 0;
    fetchRoomState(true, true);

    // Do not auto-poll Neon while unjoined on the Join Gate (no token & not spectating)
    if (!playerToken && !spectating) return;

    const FINISHED_POLL_IDLE_CAP_MS = 10 * 60_000;
    const isFinishedPollingStopped = () =>
      liveStatusRef.current === "FINISHED" &&
      (isTournamentRoomRef.current ||
        (finishedSinceMsRef.current !== null &&
          Date.now() - finishedSinceMsRef.current > FINISHED_POLL_IDLE_CAP_MS));

    const timer = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      if (isFinishedPollingStopped()) return;
      pollTickRef.current += 1;
      const st = liveStatusRef.current;
      if (st === "FINISHED" && pollTickRef.current % 5 !== 0) return;
      if ((st === "LOBBY" || st === "ASSIGNING") && pollTickRef.current % 2 !== 0) {
        return;
      }
      const shouldHeartbeat = pollTickRef.current % 10 === 0;
      fetchRoomState(false, shouldHeartbeat);
    }, 2000);

    const onVisibilityChange = () => {
      if (
        document.visibilityState === "visible" &&
        !isFinishedPollingStopped()
      ) {
        void fetchRoomState(false, true);
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [tokenReady, playerToken, spectating, fetchRoomState]);

  const allowedCategoriesKey = (
    state?.room.settings?.allowedCategories ?? []
  ).join(",");
  const allowedCharacterIdsKey = (
    state?.room.settings?.allowedCharacterIds ?? []
  ).join(",");

  // Warm IndexedDB + Web Worker catalog index while in LOBBY/ASSIGNING so card search runs locally (0 Neon egress)
  useEffect(() => {
    if (
      state?.joined &&
      (state.room.status === "LOBBY" || state.room.status === "ASSIGNING")
    ) {
      void warmClientCatalogIndex();
    }
  }, [state?.joined, state?.room.status]);

  // Load & filter DB character catalog during ASSIGNING phase (IndexedDB/Worker first, API fallback)
  useEffect(() => {
    if (state?.room.status !== "ASSIGNING" || !state?.joined) return;
    const trimmedSearch = searchQuery.trim();
    const trimmedSeries = seriesQuery.trim();
    if (
      (trimmedSearch.length === 1 && /^[\x00-\x7F]$/.test(trimmedSearch)) ||
      (trimmedSeries.length === 1 && /^[\x00-\x7F]$/.test(trimmedSeries))
    ) {
      return;
    }
    let cancelled = false;
    const isDefault =
      !trimmedSearch && !trimmedSeries && filterCategory === "all";
    const allowedIdsArr = allowedCharacterIdsKey
      ? allowedCharacterIdsKey.split(",").filter(Boolean)
      : [];
    const allowedCatsArr = allowedCategoriesKey
      ? allowedCategoriesKey.split(",").filter(Boolean)
      : [];
    const pageLimit = allowedCharacterIdsKey
      ? 60
      : isDefault
        ? TOP_DEFAULT_LIMIT
        : 150;
    const params = new URLSearchParams();
    if (trimmedSearch) params.set("search", trimmedSearch);
    if (trimmedSeries) params.set("series", trimmedSeries);
    if (filterCategory !== "all") params.set("category", filterCategory);
    if (allowedCharacterIdsKey) {
      params.set("ids", allowedCharacterIdsKey);
    } else if (allowedCategoriesKey) {
      params.set("categories", allowedCategoriesKey);
    }
    params.set("offset", "0");
    params.set("limit", String(pageLimit));
    const queryKey = params.toString();

    const applyCatalogPayload = (
      list: PreviewCharacter[],
      totalDb: number | undefined,
      totalMatch: number | undefined,
      hasMoreFlag: boolean,
      seriesList: string[] | undefined
    ) => {
      setCatalog(list);
      setCatalogTotalMatched(totalMatch ?? list.length);
      setCatalogHasMore(hasMoreFlag);
      if (typeof totalDb === "number") {
        setTotalInDatabase(totalDb);
      }
      if (seriesList && seriesList.length > 0) {
        setUniqueSeries(seriesList);
      }
      setPickedChar((prev) => {
        if (!prev) return list[0] ?? null;
        if (
          allowedCharacterIdsKey &&
          !allowedCharacterIdsKey.split(",").includes(prev.id)
        ) {
          return list[0] ?? null;
        }
        if (
          !allowedCharacterIdsKey &&
          allowedCategoriesKey &&
          !allowedCategoriesKey.split(",").includes(prev.category)
        ) {
          return list[0] ?? null;
        }
        return prev;
      });
    };

    const cached = assignCatalogCacheRef.current.get(queryKey);
    if (cached && Date.now() < cached.expiresAt) {
      applyCatalogPayload(
        cached.characters,
        cached.totalInDatabase,
        cached.totalMatched,
        cached.hasMore,
        cached.uniqueSeries
      );
      setCatalogLoading(false);
      return;
    }

    const localReady = isClientCatalogReady();
    const delay = isDefault && catalog.length === 0 ? 0 : localReady ? 60 : 300;

    const timer = window.setTimeout(() => {
      const runQuery = async () => {
        setCatalogLoading(true);
        try {
          const localRes = await queryClientCatalog({
            search: trimmedSearch || undefined,
            series: trimmedSeries || undefined,
            category: filterCategory !== "all" ? filterCategory : undefined,
            allowedCategories:
              !allowedCharacterIdsKey && allowedCatsArr.length > 0
                ? allowedCatsArr
                : undefined,
            ids: allowedIdsArr.length > 0 ? allowedIdsArr : undefined,
            offset: 0,
            limit: pageLimit,
          });
          if (localRes) {
            if (cancelled) return;
            const list = localRes.characters;
            const nextHasMore = list.length < localRes.totalMatched;
            if (assignCatalogCacheRef.current.size >= 40) {
              const oldest = assignCatalogCacheRef.current.keys().next().value;
              if (oldest !== undefined) {
                assignCatalogCacheRef.current.delete(oldest);
              }
            }
            assignCatalogCacheRef.current.set(queryKey, {
              characters: list,
              uniqueSeries: localRes.uniqueSeries,
              totalInDatabase: localRes.totalInDatabase,
              totalMatched: localRes.totalMatched,
              hasMore: nextHasMore,
              expiresAt: Date.now() + 2 * 60_000,
            });
            applyCatalogPayload(
              list,
              localRes.totalInDatabase,
              localRes.totalMatched,
              nextHasMore,
              localRes.uniqueSeries
            );
            return;
          }

          const r = await fetch(`/api/characters?${queryKey}`);
          const data = (await r.json()) as {
            characters?: PreviewCharacter[];
            uniqueSeries?: string[];
            totalInDatabase?: number;
            totalMatched?: number;
            hasMore?: boolean;
          };
          if (cancelled) return;
          const list = data.characters ?? [];
          const nextTotalDb =
            typeof data.totalInDatabase === "number"
              ? data.totalInDatabase
              : totalInDatabase;
          const nextMatched = data.totalMatched ?? list.length;
          const nextHasMore = Boolean(data.hasMore);
          const nextSeries = data.uniqueSeries ?? [];
          if (assignCatalogCacheRef.current.size >= 40) {
            const oldest = assignCatalogCacheRef.current.keys().next().value;
            if (oldest !== undefined) {
              assignCatalogCacheRef.current.delete(oldest);
            }
          }
          assignCatalogCacheRef.current.set(queryKey, {
            characters: list,
            uniqueSeries: nextSeries,
            totalInDatabase: nextTotalDb,
            totalMatched: nextMatched,
            hasMore: nextHasMore,
            expiresAt: Date.now() + 2 * 60_000,
          });
          applyCatalogPayload(
            list,
            data.totalInDatabase,
            data.totalMatched,
            nextHasMore,
            data.uniqueSeries
          );
        } catch {
          // ignore
        } finally {
          if (!cancelled) setCatalogLoading(false);
        }
      };
      void runQuery();
    }, delay);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    state?.room.status,
    state?.joined,
    searchQuery,
    seriesQuery,
    filterCategory,
    allowedCategoriesKey,
    allowedCharacterIdsKey,
  ]);

  useEffect(() => {
    try {
      const savedFelt = window.localStorage.getItem("isu_table_felt");
      if (savedFelt === "night" || savedFelt === "emerald") {
        setTableFeltTheme(savedFelt);
      }
    } catch {
      // ignore
    }
    const updateOrientationState = () => {
      setIsNarrowPortrait(
        window.innerWidth < 600 && window.innerHeight > window.innerWidth
      );
    };
    updateOrientationState();
    window.addEventListener("resize", updateOrientationState);
    return () => {
      window.removeEventListener("resize", updateOrientationState);
    };
  }, []);

  const currentTheme = BACKGROUND_THEMES[themeIndex];
  const players = state?.players ?? [];
  const me = players.find((p) => p.isMe) ?? null;
  const opponents = players.filter((p) => !p.isMe);
  const messages = state?.messages ?? [];
  const settings = state?.room.settings ?? {
    rhythm: "turn-based" as const,
    maxLives: 3,
    turnTimer: 120,
    partyFinish: "full-ranking" as const,
    gameMode: "classic" as RoomGameMode,
    responderPlayerId: null as string | null,
    tournamentId: null as string | null,
    tournamentThemeLabel: null as string | null,
    allowedCategories: [] as CategoryId[],
    allowedCharacterIds: [] as string[],
    tabooMode: false,
    tabooWords: [] as string[],
  };
  const activeGameMode: RoomGameMode = settings.gameMode ?? "classic";
  const isPartyMode =
    activeGameMode === "pokajan" ||
    activeGameMode === "impostor" ||
    activeGameMode === "trivia";
  const gameModeLabel =
    activeGameMode === "draft"
      ? "Draft Battle"
      : activeGameMode === "reverse"
        ? "Reverse"
        : activeGameMode === "pokajan"
          ? "Pokajan"
          : activeGameMode === "impostor"
            ? "Undercover"
            : activeGameMode === "trivia"
              ? "Speed Trivia"
              : "Klasik";
  const isMeResponder = Boolean(
    activeGameMode === "reverse" &&
      me &&
      settings.responderPlayerId === me.id
  );
  const responderPlayer =
    activeGameMode === "reverse" && settings.responderPlayerId
      ? players.find((p) => p.id === settings.responderPlayerId) ?? null
      : null;
  const roomAllowedCategories = settings.allowedCategories ?? [];
  const roomCustomPackIds = settings.allowedCharacterIds ?? [];
  const roomTabooWords = settings.tabooWords ?? [];

  const isDefaultTop20 =
    !searchQuery.trim() && !seriesQuery.trim() && filterCategory === "all";

  const filteredCatalog = catalog;

  const latestQuestion = useMemo(() => {
    const qs = messages.filter((m) => m.kind === "question");
    return qs[qs.length - 1] ?? null;
  }, [messages]);

  // Real-time countdown synced with server turn_started_at; auto-polls on 0 so server advances turn
  useEffect(() => {
    const status = state?.room.status;
    const turnStartedAt = state?.room.turnStartedAt;
    const activeId = state?.room.activeTurnPlayerId;
    const timerSec = Number(settings.turnTimer ?? 0);

    if (
      status !== "PLAYING" ||
      settings.rhythm !== "turn-based" ||
      timerSec <= 0 ||
      !turnStartedAt ||
      !activeId
    ) {
      setSecondsRemaining(null);
      return;
    }

    const startMs = Date.parse(turnStartedAt);
    if (!Number.isFinite(startMs)) {
      setSecondsRemaining(null);
      return;
    }
    const turnKey = `${activeId}_${turnStartedAt}`;

    const tick = () => {
      const approxServerNow = Date.now() + serverOffsetMsRef.current;
      const elapsedSec = Math.floor((approxServerNow - startMs) / 1000);
      const rem = Math.max(0, timerSec - elapsedSec);
      setSecondsRemaining(rem);
      if (rem === 0 && expiredPollSentRef.current !== turnKey) {
        expiredPollSentRef.current = turnKey;
        void fetchRoomState(true);
      }
    };

    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [
    state?.room.status,
    state?.room.turnStartedAt,
    state?.room.activeTurnPlayerId,
    settings.rhythm,
    settings.turnTimer,
    fetchRoomState,
  ]);

  // Reset stale per-round client state whenever room returns to LOBBY or starts ASSIGNING
  const prevRoomPhaseForResetRef = useRef<string | null>(null);
  useEffect(() => {
    const status = state?.room.status ?? null;
    if (!status) return;
    const prev = prevRoomPhaseForResetRef.current;
    prevRoomPhaseForResetRef.current = status;
    if (prev && prev !== status) {
      if (status === "LOBBY") {
        setGuessFeedback(null);
        setAwardedPointsBanner(null);
        setUnrankedReasonBanner(null);
        setTabooNotice("");
        setDraftBattlePickIds([]);
        setPickedChar(null);
        setQuestionInput("");
        setGuessInput("");
        setConfirmAction(null);
        setArenaDrawer(null);
        setIsCardFlipped(true);
      } else if (status === "ASSIGNING") {
        setDraftBattlePickIds([]);
        setPickedChar(null);
        setGuessFeedback(null);
        setAwardedPointsBanner(null);
        setUnrankedReasonBanner(null);
        setTabooNotice("");
        setConfirmAction(null);
      }
    }
  }, [state?.room.status]);

  // Speed Trivia timed progressive clues & 35s skip threshold: force fresh fetch (bypassing ?v= fast-path) right when a new stage unlocks
  const triviaRoundNum = state?.trivia?.roundNumber;
  const triviaEffStage = state?.trivia?.effectiveStage;
  const triviaStartedAt = state?.trivia?.questionStartedAtMs;
  const triviaCanSkip = state?.trivia?.canAnyoneSkip;
  useEffect(() => {
    if (
      state?.room.status !== "PLAYING" ||
      activeGameMode !== "trivia" ||
      typeof triviaStartedAt !== "number" ||
      typeof triviaEffStage !== "number"
    ) {
      return;
    }
    const nextThresholdMs =
      triviaEffStage < 4
        ? triviaStartedAt + triviaEffStage * 10_000
        : !triviaCanSkip
          ? triviaStartedAt + 35_000
          : null;
    if (nextThresholdMs === null) return;

    const approxServerNow = Date.now() + serverOffsetMsRef.current;
    const delayMs = Math.max(250, nextThresholdMs - approxServerNow + 150);
    const id = window.setTimeout(() => {
      void fetchRoomState(true);
    }, delayMs);
    return () => window.clearTimeout(id);
  }, [
    state?.room.status,
    activeGameMode,
    triviaRoundNum,
    triviaEffStage,
    triviaStartedAt,
    triviaCanSkip,
    fetchRoomState,
  ]);

  // Subtle sound cues for phase change, your turn, and new questions
  useEffect(() => {
    if (!state?.joined) return;
    const status = state.room.status;
    const activeTurnId = state.room.activeTurnPlayerId ?? null;
    const latestQId = latestQuestion?.id ?? null;

    if (prevStatusRef.current && prevStatusRef.current !== status) {
      if (status === "ASSIGNING" || status === "PLAYING") {
        playPhaseReady();
      }
    }
    prevStatusRef.current = status;

    if (
      status === "PLAYING" &&
      settings.rhythm === "turn-based" &&
      activeTurnId &&
      prevTurnIdRef.current !== null &&
      prevTurnIdRef.current !== activeTurnId &&
      activeTurnId === state.myPlayerId
    ) {
      playTurnAlert();
    }
    prevTurnIdRef.current = activeTurnId;

    if (
      status === "PLAYING" &&
      latestQId &&
      prevQuestionIdRef.current !== null &&
      prevQuestionIdRef.current !== latestQId &&
      latestQuestion?.senderPlayerId !== state.myPlayerId
    ) {
      playQuestionPing();
    }
    prevQuestionIdRef.current = latestQId;
  }, [
    state?.joined,
    state?.room.status,
    state?.room.activeTurnPlayerId,
    state?.myPlayerId,
    settings.rhythm,
    latestQuestion?.id,
    latestQuestion?.senderPlayerId,
  ]);

  async function handleLoadMoreAssignCatalog() {
    if (catalogLoadingMore || !catalogHasMore) return;
    setCatalogLoadingMore(true);
    try {
      const allowedIdsArr = allowedCharacterIdsKey
        ? allowedCharacterIdsKey.split(",").filter(Boolean)
        : [];
      const allowedCatsArr = allowedCategoriesKey
        ? allowedCategoriesKey.split(",").filter(Boolean)
        : [];
      const localRes = await queryClientCatalog({
        search: searchQuery.trim() || undefined,
        series: seriesQuery.trim() || undefined,
        category: filterCategory !== "all" ? filterCategory : undefined,
        allowedCategories:
          !allowedCharacterIdsKey && allowedCatsArr.length > 0
            ? allowedCatsArr
            : undefined,
        ids: allowedIdsArr.length > 0 ? allowedIdsArr : undefined,
        offset: catalog.length,
        limit: 150,
      });
      if (localRes) {
        const incoming = localRes.characters;
        const nextTotalLen = catalog.length + incoming.length;
        setCatalog((prev) => {
          const seen = new Set(prev.map((c) => c.id));
          return [...prev, ...incoming.filter((c) => !seen.has(c.id))];
        });
        setCatalogTotalMatched(localRes.totalMatched);
        setCatalogHasMore(
          incoming.length > 0 && nextTotalLen < localRes.totalMatched
        );
        return;
      }

      const params = new URLSearchParams({
        offset: String(catalog.length),
        limit: "150",
      });
      if (searchQuery.trim()) params.set("search", searchQuery.trim());
      if (seriesQuery.trim()) params.set("series", seriesQuery.trim());
      if (filterCategory !== "all") params.set("category", filterCategory);
      if (allowedCharacterIdsKey) {
        params.set("ids", allowedCharacterIdsKey);
      } else if (allowedCategoriesKey) {
        params.set("categories", allowedCategoriesKey);
      }
      const res = await fetch(`/api/characters?${params.toString()}`);
      if (!res.ok) return;
      const data = (await res.json()) as {
        characters?: PreviewCharacter[];
        totalMatched?: number;
        hasMore?: boolean;
      };
      const incoming = data.characters ?? [];
      setCatalog((prev) => {
        const seen = new Set(prev.map((c) => c.id));
        return [...prev, ...incoming.filter((c) => !seen.has(c.id))];
      });
      if (typeof data.totalMatched === "number") {
        setCatalogTotalMatched(data.totalMatched);
      }
      setCatalogHasMore(Boolean(data.hasMore));
    } catch {
      // ignore
    } finally {
      setCatalogLoadingMore(false);
    }
  }

  async function handleRandomPick() {
    if (randomPicking) return;
    setRandomPicking(true);
    try {
      const allowedIdsArr = allowedCharacterIdsKey
        ? allowedCharacterIdsKey.split(",").filter(Boolean)
        : [];
      const allowedCatsArr = allowedCategoriesKey
        ? allowedCategoriesKey.split(",").filter(Boolean)
        : [];
      const localCount = await queryClientCatalog({
        series: seriesQuery.trim() || undefined,
        category:
          !allowedCharacterIdsKey && filterCategory !== "all"
            ? filterCategory
            : undefined,
        allowedCategories:
          !allowedCharacterIdsKey &&
          filterCategory === "all" &&
          allowedCatsArr.length > 0
            ? allowedCatsArr
            : undefined,
        ids: allowedIdsArr.length > 0 ? allowedIdsArr : undefined,
        offset: 0,
        limit: 1,
      });
      if (localCount && localCount.totalMatched > 0) {
        const randOffset = Math.floor(Math.random() * localCount.totalMatched);
        const localPicked = await queryClientCatalog({
          series: seriesQuery.trim() || undefined,
          category:
            !allowedCharacterIdsKey && filterCategory !== "all"
              ? filterCategory
              : undefined,
          allowedCategories:
            !allowedCharacterIdsKey &&
            filterCategory === "all" &&
            allowedCatsArr.length > 0
              ? allowedCatsArr
              : undefined,
          ids: allowedIdsArr.length > 0 ? allowedIdsArr : undefined,
          offset: randOffset,
          limit: 1,
        });
        if (localPicked?.characters[0]) {
          setPickedChar(localPicked.characters[0]);
          return;
        }
      }

      const params = new URLSearchParams({ random: "1", limit: "1" });
      if (allowedCharacterIdsKey) {
        params.set("ids", allowedCharacterIdsKey);
      } else if (filterCategory !== "all") {
        params.set("category", filterCategory);
      } else if (allowedCategoriesKey) {
        params.set("categories", allowedCategoriesKey);
      }
      if (seriesQuery.trim()) {
        params.set("series", seriesQuery.trim());
      }
      const res = await fetch(`/api/characters?${params.toString()}`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const data = (await res.json()) as { characters?: PreviewCharacter[] };
      const picked = data.characters?.[0];
      if (picked) {
        setPickedChar(picked);
      }
    } catch {
      // ignore network error
    } finally {
      setRandomPicking(false);
    }
  }

  async function runAction(payload: Record<string, unknown>) {
    if (!playerToken) return null;
    setActionError("");
    setActionBusy(true);

    // Instant optimistic UI feedback for frequent clicks
    if (payload.type === "toggle_ready") {
      setState((prev) =>
        prev?.players
          ? {
              ...prev,
              players: prev.players.map((p) =>
                p.isMe ? { ...p, isReady: !p.isReady } : p
              ),
            }
          : prev
      );
    } else if (
      payload.type === "vote_message" &&
      typeof payload.messageId === "string" &&
      typeof payload.vote === "string"
    ) {
      const msgId = payload.messageId;
      const voteVal = payload.vote as QuickAnswer;
      setState((prev) =>
        prev?.messages && prev.myPlayerId
          ? {
              ...prev,
              messages: prev.messages.map((m) =>
                m.id === msgId
                  ? { ...m, votes: { ...m.votes, [prev.myPlayerId!]: voteVal } }
                  : m
              ),
            }
          : prev
      );
    }

    try {
      const res = await fetch(
        `/api/rooms/${encodeURIComponent(normalizedCode)}/action`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-player-token": playerToken,
          },
          body: JSON.stringify(payload),
        }
      );
      const data = (await res.json()) as Record<string, unknown>;
      if (!res.ok) {
        setActionError(String(data.error ?? "Aksi gagal diproses."));
        await fetchRoomState(true);
        return null;
      }
      await fetchRoomState(true);
      return data;
    } catch {
      setActionError("Gagal menghubungi server.");
      await fetchRoomState(true);
      return null;
    } finally {
      setActionBusy(false);
    }
  }

  async function handleJoinRoom(event: React.FormEvent) {
    event.preventDefault();
    if (!joinNickname.trim()) {
      setActionError("Isi nama panggilan terlebih dahulu.");
      return;
    }
    setActionError("");
    setActionBusy(true);
    try {
      const res = await fetch(
        `/api/rooms/${encodeURIComponent(normalizedCode)}/join`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            nickname: joinNickname.trim(),
            sigilId: joinSigil,
          }),
        }
      );
      const data = (await res.json()) as {
        playerToken?: string;
        error?: string;
      };
      if (!res.ok || !data.playerToken) {
        setActionError(data.error ?? "Gagal bergabung ke room.");
      } else {
        window.localStorage.setItem(
          roomTokenStorageKey(normalizedCode),
          data.playerToken
        );
        saveActiveRoomCode(normalizedCode);
        setPlayerToken(data.playerToken);
      }
    } catch {
      setActionError("Koneksi gagal saat masuk room.");
    } finally {
      setActionBusy(false);
    }
  }

  async function handleReconnectDiscord() {
    setActionError("");
    setActionBusy(true);
    try {
      const res = await fetch(
        `/api/rooms/${encodeURIComponent(normalizedCode)}/join`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            nickname: joinNickname.trim() || "Sensei",
            sigilId: joinSigil,
          }),
        }
      );
      const data = (await res.json()) as {
        playerToken?: string;
        error?: string;
      };
      if (!res.ok || !data.playerToken) {
        setActionError(data.error ?? "Gagal menyambung kembali ke kursi.");
      } else {
        window.localStorage.setItem(
          roomTokenStorageKey(normalizedCode),
          data.playerToken
        );
        saveActiveRoomCode(normalizedCode);
        setPlayerToken(data.playerToken);
      }
    } catch {
      setActionError("Koneksi gagal saat menyambung kembali.");
    } finally {
      setActionBusy(false);
    }
  }

  async function handleLeaveRoom() {
    setConfirmAction(null);
    await runAction({ type: "leave_room" });
    window.localStorage.removeItem(roomTokenStorageKey(normalizedCode));
    clearActiveRoomCode(normalizedCode);
    router.push("/");
  }

  async function handleCancelGame() {
    setConfirmAction(null);
    const res = await runAction({ type: "cancel_game" });
    if (res) {
      setGuessFeedback(null);
      setAwardedPointsBanner(null);
      setUnrankedReasonBanner(null);
    }
  }

  async function handleForfeit() {
    setConfirmAction(null);
    const res = (await runAction({ type: "forfeit" })) as {
      forfeited?: boolean;
      revealedCharacter?: PreviewCharacter | null;
    } | null;
    if (res?.forfeited) {
      playErrorThud();
      setGuessFeedback({
        tone: "error",
        text: res.revealedCharacter
          ? `Kamu menyerah di ronde ini. Kartu rahasiamu adalah "${res.revealedCharacter.name}".`
          : "Kamu menyerah di ronde ini. Kartu rahasiamu sekarang terbuka.",
      });
    }
  }

  async function handleCopyInvite() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1800);
    }
  }

  async function handleAskQuestion(event: React.FormEvent) {
    event.preventDefault();
    if (!questionInput.trim() || !canChatQuestion) return;
    setTabooNotice("");
    const res = (await runAction({
      type: "ask_question",
      text: questionInput.trim(),
    })) as { ok?: boolean; tabooViolation?: string; error?: string } | null;
    if (res?.tabooViolation) {
      playErrorThud();
      setTabooNotice(
        res.error ??
          `Kata Terlarang "${res.tabooViolation}" terdeteksi! Giliranmu hangus.`
      );
      setQuestionInput("");
      return;
    }
    if (res) setQuestionInput("");
  }

  async function handleSubmitGuess(event: React.FormEvent) {
    event.preventDefault();
    if (!guessInput.trim()) {
      setGuessFeedback({
        tone: "error",
        text: "Ketik nama karakter dulu sebelum mengunci tebakan.",
      });
      return;
    }
    const res = (await runAction({
      type: "submit_guess",
      guess: guessInput.trim(),
    })) as {
      matched?: boolean;
      livesRemaining?: number;
      awardedPoints?: number;
      unrankedReason?: string | null;
      revealedCharacter?: PreviewCharacter;
    } | null;

    if (!res) return;
    setGuessInput("");

    if (res.matched) {
      playVictoryChime();
      setJustSolvedImpact(true);
      window.setTimeout(() => setJustSolvedImpact(false), 1200);
      setAwardedPointsBanner(res.awardedPoints ?? 0);
      setUnrankedReasonBanner(res.unrankedReason ?? null);
      setGuessFeedback({
        tone: "success",
        text: `Tepat! Karaktermu adalah "${res.revealedCharacter?.name}".${
          res.awardedPoints
            ? ` (+${res.awardedPoints} pt)`
            : res.unrankedReason
              ? ` (${res.unrankedReason})`
              : ""
        }`,
      });
    } else {
      playErrorThud();
      setGuessFeedback({
        tone: "error",
        text:
          settings.maxLives > 0
            ? `Belum tepat. Kesempatan tersisa ${res.livesRemaining} nyawa.`
            : "Belum tepat. Gali petunjuk lagi di meja!",
      });
    }
  }

  async function handleSendChat(event: React.FormEvent) {
    event.preventDefault();
    const trimmed = chatInput.trim();
    if (!trimmed) return;
    const res = await runAction({ type: "send_chat", text: trimmed });
    if (res) setChatInput("");
  }

  async function handleRequestHint() {
    if (actionBusy || state?.myHint) return;
    await runAction({ type: "use_hint" });
  }

  function handleSelectTableFelt(next: "emerald" | "night") {
    setTableFeltTheme(next);
    try {
      window.localStorage.setItem("isu_table_felt", next);
    } catch {
      // ignore
    }
  }

  async function handleEnterFullscreenLandscape() {
    try {
      const el = tableStageRef.current;
      if (el?.requestFullscreen) await el.requestFullscreen();
      if (screen.orientation && "lock" in screen.orientation) {
        await (
          screen.orientation as unknown as { lock: (o: string) => Promise<void> }
        ).lock("landscape");
      }
    } catch {
      // Browser may disallow orientation lock outside supported mobile fullscreen
    }
    setPortraitDismissed(true);
  }

  const themeStyle = {
    "--bg-canvas": currentTheme.canvas,
    "--bg-surface": currentTheme.surface,
    "--bg-card": currentTheme.card,
    "--bg-felt": currentTheme.felt,
    "--bg-rail": currentTheme.rail,
  } as React.CSSProperties;

  const seatFormation =
    SEAT_FORMATIONS[Math.min(7, Math.max(1, opponents.length))] ??
    SEAT_FORMATIONS[1];
  const officialMessages = useMemo(
    () => messages.filter((m) => m.kind !== "chat"),
    [messages]
  );
  const liveChatMessages = useMemo(
    () => messages.filter((m) => m.kind === "chat"),
    [messages]
  );
  const assignTargetPlayer = players.find(
    (p) => p.id === state?.myTargetPlayerId
  );
  const isTurnBased = settings.rhythm === "turn-based";
  const activeTurnPlayer =
    players.find((p) => p.id === state?.room.activeTurnPlayerId) ?? null;
  const activeOppCoordIdx = opponents.findIndex(
    (o) => o.id === state?.room.activeTurnPlayerId
  );
  const activeTurnCoord =
    activeOppCoordIdx >= 0
      ? (seatFormation[activeOppCoordIdx] ?? seatFormation[0])
      : { x: 50, y: 86 };
  const isMyTurn =
    !isTurnBased ||
    !state?.room.activeTurnPlayerId ||
    state.room.activeTurnPlayerId === me?.id;
  const meForfeited = Boolean(me && me.livesRemaining < 0);
  const meStillPlayable =
    Boolean(me) &&
    !isMeResponder &&
    me!.finishedRank === null &&
    !meForfeited &&
    (settings.maxLives === 0 || me!.livesRemaining > 0);
  const canChatQuestion = isMyTurn && meStillPlayable;
  const canVoteCurrentQuestion = Boolean(
    latestQuestion &&
      latestQuestion.senderPlayerId !== me?.id &&
      (activeGameMode !== "reverse" || isMeResponder)
  );

  function toggleDraftBattlePick(charId: string) {
    setDraftBattlePickIds((prev) => {
      if (prev.includes(charId)) return prev.filter((id) => id !== charId);
      if (prev.length >= 3) return [...prev.slice(1), charId];
      return [...prev, charId];
    });
  }

  function countVotes(votes: Record<string, QuickAnswer>, choice: QuickAnswer) {
    return Object.values(votes).filter((v) => v === choice).length;
  }

  return (
    <div
      style={themeStyle}
      className="relative flex min-h-screen flex-col bg-[#0D1019] text-[#ECEAE4]"
    >
      <ThemeBackdrop themeId="matte" />

      <header className="sticky top-[var(--demo-nav-h,0px)] z-40 border-b border-[#252B3B] bg-[#0D1019]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Link
            href="/"
            className="flex min-h-[44px] items-center gap-2.5 pr-2 transition-opacity hover:opacity-85"
          >
            <ToriiCrestIcon className="h-8 w-8" />
            <span>
              <span className="block font-display text-sm font-bold leading-tight tracking-tight text-[#ECEAE4]">
                Isekai University
              </span>
              <span className="block text-[11px] font-normal tabular-nums text-[#8EB0EC]">
                Room {normalizedCode}
              </span>
            </span>
          </Link>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleSfxMuted}
              title={sfxMuted ? "Aktifkan efek suara" : "Bisukan efek suara"}
              aria-label={sfxMuted ? "Aktifkan efek suara" : "Bisukan efek suara"}
              aria-pressed={sfxMuted}
              className={`flex h-10 w-10 items-center justify-center rounded-lg border border-[#2B303C] bg-[#181B22] transition-colors ${
                sfxMuted
                  ? "text-[#949BA8] hover:text-[#ECEAE4]"
                  : "text-[#8EB0EC] hover:border-[#4A5366] hover:bg-[#1F232C]"
              }`}
            >
              <SoundToggleIcon muted={sfxMuted} className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setTutorialOpen(true)}
              title="Panduan cara main"
              aria-label="Buka panduan cara main"
              className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#2B303C] bg-[#181B22] text-[#8EB0EC] transition-colors hover:border-[#3D67B5] hover:bg-[#1F232C]"
            >
              <HelpGuideIcon className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={handleCopyInvite}
              title={copiedLink ? "Link room tersalin" : "Salin link undangan"}
              aria-label={
                copiedLink ? "Link room tersalin" : "Salin link undangan"
              }
              className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#2B303C] bg-[#181B22] text-[#8EB0EC] transition-colors hover:border-[#3D67B5] hover:bg-[#1F232C]"
            >
              {copiedLink ? (
                <CheckSealIcon className="h-4 w-4" />
              ) : (
                <CopyDocIcon className="h-4 w-4" />
              )}
            </button>
            <button
              type="button"
              onClick={() =>
                setThemeIndex((prev) => (prev + 1) % BACKGROUND_THEMES.length)
              }
              title={`Ganti tema (${themeIndex + 1}/10)`}
              aria-label="Ganti tema latar"
              className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#2B303C] bg-[#181B22] text-[#CFA861] transition-colors hover:border-[#5E4E2E] hover:bg-[#2B2418]"
            >
              <ShuffleThemeIcon className="h-4 w-4" />
            </button>
            {state?.joined ? (
              confirmAction === "leave_room" ? (
                <div className="flex items-center gap-1.5 rounded-lg border border-[#6E3843] bg-[#331F25] p-1 pl-3">
                  <span className="text-[11px] font-semibold text-[#E68A95]">
                    Keluar?
                  </span>
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={handleLeaveRoom}
                    className="min-h-[34px] rounded-md bg-[#D96B78] px-3 text-[11px] font-bold text-[#121318] hover:bg-[#E68A95] disabled:opacity-50"
                  >
                    Ya
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmAction(null)}
                    className="min-h-[34px] rounded-md border border-[#2B303C] bg-[#181B22] px-2.5 text-[11px] font-semibold text-[#ECEAE4]"
                  >
                    Batal
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmAction("leave_room")}
                  className="inline-flex min-h-[40px] items-center rounded-lg border border-[#6E3843] bg-[#331F25] px-3.5 text-xs font-semibold text-[#E68A95] transition-colors hover:bg-[#442830]"
                >
                  Keluar
                </button>
              )
            ) : null}
          </div>
        </div>
      </header>

      <main className="relative z-10 mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
        {loading ? (
          <div className="mx-auto max-w-md rounded-xl border border-[#2B303C] bg-[#181B22] p-8 text-center">
            <p className="font-display text-xl font-bold tracking-tight text-[#ECEAE4]">
              Menyambung ke Room {normalizedCode}...
            </p>
            <p className="mt-2 text-xs text-[#949BA8]">
              Menyinkronkan status server...
            </p>
          </div>
        ) : roomError ? (
          <div className="mx-auto max-w-md rounded-xl border border-[#6E3843] bg-[#181B22] p-8 text-center">
            <h1 className="font-display text-2xl font-bold text-[#E68A95]">
              Room Tidak Tersedia
            </h1>
            <p className="mt-2 text-sm text-[#B8BDC8]">{roomError}</p>
            <Link
              href="/"
              className="mt-5 inline-flex min-h-[44px] items-center rounded-lg bg-[#3D67B5] px-6 text-xs font-semibold text-white hover:bg-[#4974C4]"
            >
              Kembali ke Beranda
            </Link>
          </div>
        ) : state && !state.joined && state.spectating ? (
          /* BROADCAST SPECTATOR HUD (READ-ONLY, ANTI-SPOILER, ALL MODES) */
          <div className="space-y-5">
            {/* Top Broadcast Control Strip */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#2B303C] bg-[#181B22] px-4 py-3">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-md border border-[#6E3843] bg-[#331F25] px-2.5 py-0.5 text-[11px] font-semibold text-[#E68A95]">
                    <span className="h-2 w-2 rounded-full bg-[#D96B78]" />
                    Penonton Live · {normalizedCode}
                  </span>
                  {settings.tournamentThemeLabel ? (
                    <span className="rounded-md border border-[#5E4E2E] bg-[#2B2418] px-2.5 py-0.5 text-[11px] font-semibold text-[#CFA861]">
                      Mappool: {settings.tournamentThemeLabel}
                    </span>
                  ) : null}
                  <span className="rounded-md border border-[#2B303C] bg-[#111318] px-2 py-0.5 text-[10px] font-semibold text-[#8EB0EC]">
                    Mode: {activeGameMode}
                  </span>
                </div>
                <p className="text-xs text-[#949BA8]">
                  Status: <strong className="text-[#ECEAE4]">{state.room.status}</strong> ·{" "}
                  {players.length} peserta · Kartu aktif tersegel otomatis agar siaran bebas spoiler.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {settings.tournamentId ? (
                  <Link
                    href="/tournaments"
                    className="inline-flex min-h-[40px] items-center rounded-lg border border-[#5E4E2E] bg-[#2B2418] px-3.5 text-xs font-semibold text-[#CFA861] hover:bg-[#CFA861] hover:text-[#121318]"
                  >
                    Bracket Turnamen
                  </Link>
                ) : null}
                {state.room.status === "LOBBY" ? (
                  <button
                    type="button"
                    onClick={() => setSpectating(false)}
                    className="min-h-[40px] rounded-lg bg-[#3D67B5] px-4 text-xs font-semibold text-white hover:bg-[#4974C4]"
                  >
                    Gabung Lobby
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => setSpectating(false)}
                  className="min-h-[40px] rounded-lg border border-[#2B303C] bg-[#111318] px-4 text-xs font-semibold text-[#ECEAE4] hover:border-[#6E3843]"
                >
                  Tutup Stream
                </button>
              </div>
            </div>

            {/* Symmetrical 1v1 Scoreboard Strip when 2 players are competing */}
            {players.length === 2 ? (
              <div className="grid grid-cols-1 items-center gap-2 rounded-xl border border-[#2B303C] bg-[#181B22] p-3 sm:grid-cols-11">
                <div className="flex items-center justify-between rounded-lg border-l-4 border-[#3D67B5] bg-[#111318] px-3.5 py-2.5 sm:col-span-5">
                  <div className="min-w-0">
                    <span className="text-[10px] font-semibold text-[#8EB0EC]">
                      Side A {players[0].id === state.room.activeTurnPlayerId ? "· Giliran Aktif" : ""}
                    </span>
                    <p className="truncate font-display text-base font-bold text-[#ECEAE4]">
                      {players[0].nickname}
                    </p>
                  </div>
                  <PixelHeartRow
                    lives={players[0].livesRemaining}
                    maxLives={settings.maxLives}
                    sizePx={14}
                  />
                </div>

                <div className="flex flex-col items-center justify-center py-1 text-center sm:col-span-1">
                  <span className="font-display text-sm font-bold text-[#CFA861]">
                    VS
                  </span>
                  {isTurnBased && secondsRemaining !== null ? (
                    <span className="mt-0.5 text-xs font-bold tabular-nums text-[#ECEAE4]">
                      {String(Math.floor(secondsRemaining / 60)).padStart(2, "0")}:
                      {String(secondsRemaining % 60).padStart(2, "0")}
                    </span>
                  ) : null}
                </div>

                <div className="flex items-center justify-between rounded-lg border-r-4 border-[#D96B78] bg-[#111318] px-3.5 py-2.5 sm:col-span-5">
                  <PixelHeartRow
                    lives={players[1].livesRemaining}
                    maxLives={settings.maxLives}
                    sizePx={14}
                  />
                  <div className="min-w-0 text-right">
                    <span className="text-[10px] font-semibold text-[#E68A95]">
                      {players[1].id === state.room.activeTurnPlayerId ? "Giliran Aktif · " : ""}Side B
                    </span>
                    <p className="truncate font-display text-base font-bold text-[#ECEAE4]">
                      {players[1].nickname}
                    </p>
                  </div>
                </div>
              </div>
            ) : null}

            {state.room.status === "LOBBY" ? (
              <section className="rounded-xl border border-[#2B303C] bg-[#181B22] p-6">
                <h2 className="font-display text-lg font-bold tracking-tight text-[#ECEAE4]">
                  Roster Pemain di Lobby
                </h2>
                <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {players.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between rounded-lg border border-[#2B303C] bg-[#111318] px-4 py-3"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-display text-sm font-bold text-[#ECEAE4]">
                          {p.nickname}
                        </p>
                        <p className="text-[11px] text-[#949BA8]">
                          {p.isHost
                            ? "Host"
                            : p.hasDiscord
                              ? `${p.wins ?? 0} menang`
                              : "Tamu"}
                        </p>
                      </div>
                      <span
                        className={`rounded-md border px-2.5 py-0.5 text-[10px] font-semibold ${
                          p.isReady
                            ? "border-[#3D67B5] bg-[#1F232C] text-[#8EB0EC]"
                            : "border-[#2B303C] bg-[#181B22] text-[#949BA8]"
                        }`}
                      >
                        {p.isReady ? "Siap" : "Menunggu"}
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            ) : state.room.status === "ASSIGNING" ? (
              <section className="mx-auto max-w-lg rounded-xl border border-[#2B303C] bg-[#181B22] p-8 text-center">
                <p className="text-xs font-semibold text-[#8EB0EC]">
                  Fase Pilih Kartu
                </p>
                <h2 className="mt-1 font-display text-2xl font-bold text-[#CFA861]">
                  Pemain Sedang Mengunci Kartu
                </h2>
                <p className="mt-2 text-sm text-[#B8BDC8]">
                  <strong className="tabular-nums text-[#ECEAE4]">
                    {players.filter((p) => p.hasAssigned).length}/{players.length}
                  </strong>{" "}
                  pemain sudah menyegel target rahasia. Siaran arena terbuka otomatis begitu semua siap.
                </p>
              </section>
            ) : state.room.status === "PLAYING" ? (
              <section className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#2B303C] bg-[#181B22] px-4 py-2.5">
                  <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#949BA8]">
                    <span className="font-semibold text-[#8EB0EC]">
                      {settings.rhythm === "turn-based" ? "Turn-Based" : "Free-Flow"}
                    </span>
                    <span className="text-[#4A5366]">·</span>
                    <span>
                      Giliran aktif:{" "}
                      <strong className="text-[#8EB0EC]">
                        {activeTurnPlayer?.nickname ?? "-"}
                      </strong>
                    </span>
                    {isTurnBased && secondsRemaining !== null ? (
                      <>
                        <span className="text-[#4A5366]">·</span>
                        <span className="rounded-md border border-[#2B303C] bg-[#111318] px-2 py-0.5 text-xs font-bold tabular-nums text-[#CFA861]">
                          {String(Math.floor(secondsRemaining / 60)).padStart(2, "0")}
                          :{String(secondsRemaining % 60).padStart(2, "0")}
                        </span>
                      </>
                    ) : null}
                  </p>
                  {settings.tabooMode && roomTabooWords.length > 0 ? (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-semibold text-[#E68A95]">
                        Taboo:
                      </span>
                      {roomTabooWords.map((w) => (
                        <span
                          key={w}
                          className="rounded-md border border-[#6E3843] bg-[#331F25] px-2 py-0.5 text-[11px] font-semibold text-[#E68A95]"
                        >
                          {w}
                        </span>
                      ))}
                    </div>
                  ) : null}
                </div>

                <article className="overflow-hidden rounded-xl border border-[#2B303C] bg-[#181B22]">
                  <div className="grid lg:grid-cols-12">
                    <div className="p-4 sm:p-5 lg:col-span-8">
                      <div className="poker-table-felt flex min-h-[380px] flex-col justify-between gap-5 rounded-xl border border-[#2B303C] px-4 py-5 sm:px-6">
                        {activeGameMode === "trivia" && state.trivia ? (
                          <div className="space-y-4">
                            <div className="flex items-center justify-between border-b border-[#2B303C] pb-2">
                              <span className="font-display text-sm font-bold text-[#8EB0EC]">
                                Speed Trivia · Soal {state.trivia.roundNumber}/{state.trivia.totalQuestions}
                              </span>
                              <span className="text-xs font-bold tabular-nums text-[#CFA861]">
                                Clue {state.trivia.effectiveStage}/4
                              </span>
                            </div>
                            <div className="space-y-2">
                              {state.trivia.clues.map((cl, idx) => (
                                <div
                                  key={idx}
                                  className="rounded-lg border border-[#2B303C] bg-[#111318] px-3.5 py-2.5 text-xs font-semibold text-[#ECEAE4]"
                                >
                                  <span className="mr-2 tabular-nums text-[#CFA861]">0{idx + 1}</span>
                                  {cl}
                                </div>
                              ))}
                            </div>
                            <div className="grid gap-2 sm:grid-cols-2">
                              {state.trivia.scores.map((sc, idx) => (
                                <div
                                  key={sc.playerId}
                                  className="flex items-center justify-between rounded-lg border border-[#2B303C] bg-[#181B22] px-3 py-2 text-xs"
                                >
                                  <span className="font-bold text-[#ECEAE4]">
                                    #{idx + 1} {sc.nickname}
                                  </span>
                                  <span className="font-bold tabular-nums text-[#8EB0EC]">
                                    {sc.score} pt
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>
                        ) : activeGameMode === "impostor" && state.impostor ? (
                          <div className="space-y-4">
                            <div className="flex items-center justify-between border-b border-[#2B303C] pb-2">
                              <span className="font-display text-sm font-bold text-[#8EB0EC]">
                                Undercover · Ronde {state.impostor.round}/{state.impostor.maxRounds}
                              </span>
                              <span className="text-xs font-bold text-[#E68A95]">
                                Fase {state.impostor.phase}
                              </span>
                            </div>
                            <div className="grid gap-2.5 sm:grid-cols-2">
                              {state.impostor.seats.map((seat) => {
                                const clue = state.impostor?.clues.find(
                                  (c) =>
                                    c.round === state.impostor?.round &&
                                    c.seatId === seat.seatId
                                );
                                return (
                                  <div
                                    key={seat.seatId}
                                    className={`rounded-lg border p-3 ${
                                      seat.alive
                                        ? "border-[#2B303C] bg-[#181B22]"
                                        : "border-[#2B303C] bg-[#111318] opacity-55"
                                    }`}
                                  >
                                    <div className="flex items-center justify-between text-xs font-bold">
                                      <span className="text-[#ECEAE4]">{seat.nickname}</span>
                                      <span className="text-[11px] font-semibold text-[#949BA8]">
                                        {seat.alive ? "Aktif" : "Tereliminasi"}
                                      </span>
                                    </div>
                                    <p className="mt-1.5 rounded-md bg-[#111318] px-2.5 py-1.5 text-xs text-[#949BA8]">
                                      {clue ? `"${clue.text}"` : "Menunggu petunjuk..."}
                                    </p>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        ) : activeGameMode === "pokajan" && state.pokajan ? (
                          <div className="space-y-4">
                            <div className="flex items-center justify-between border-b border-[#2B303C] pb-2">
                              <span className="font-display text-sm font-bold text-[#8EB0EC]">
                                Meja Pokajan · Sisa Dek {state.pokajan.deckCount}
                              </span>
                              <span className="text-xs font-bold text-[#CFA861]">
                                Bonus: {state.pokajan.bonusCharacter.name}
                              </span>
                            </div>
                            <div className="grid gap-2.5 sm:grid-cols-2">
                              {state.pokajan.seats.map((seat, sIdx) => (
                                <div
                                  key={seat.seatId}
                                  className={`rounded-lg border p-3 ${
                                    state.pokajan?.activeSeatIndex === sIdx
                                      ? "border-[#5682D4] bg-[#1F232C]"
                                      : "border-[#2B303C] bg-[#181B22]"
                                  }`}
                                >
                                  <div className="flex items-center justify-between text-xs font-bold">
                                    <span className="text-[#ECEAE4]">{seat.nickname}</span>
                                    <span className="tabular-nums text-[#CFA861]">{seat.coins} Koin</span>
                                  </div>
                                  <p className="mt-1 text-[11px] text-[#949BA8]">
                                    Tangan: {seat.handCount} kartu · Buangan: {seat.discards.length}
                                  </p>
                                </div>
                              ))}
                            </div>
                          </div>
                        ) : (
                          <>
                            <div className="grid grid-cols-2 items-start justify-items-center gap-3 sm:grid-cols-3 lg:grid-cols-4">
                              {players.map((p) =>
                                p.character ? (
                                  <RevealedIdentityCard
                                    key={p.id}
                                    ownerName={p.nickname}
                                    assignedBy={p.assignedBy ?? undefined}
                                    character={p.character}
                                    isActiveTurn={
                                      p.id === state.room.activeTurnPlayerId
                                    }
                                    finishedRank={p.finishedRank ?? undefined}
                                    size="xs"
                                  />
                                ) : (
                                  <SealedIdentityCard
                                    key={p.id}
                                    ownerName={p.nickname}
                                    livesRemaining={p.livesRemaining}
                                    maxLives={settings.maxLives}
                                    size="xs"
                                  />
                                )
                              )}
                            </div>

                            <div className="mx-auto w-full max-w-lg rounded-xl border border-[#2B303C] bg-[#111318] px-4 py-3.5 text-center">
                              <p className="text-[11px] font-semibold text-[#8EB0EC]">
                                Pertanyaan Aktif
                              </p>
                              {latestQuestion ? (
                                <>
                                  <p className="mt-1 text-sm font-bold text-[#ECEAE4]">
                                    {latestQuestion.senderName}: &ldquo;
                                    {latestQuestion.body}&rdquo;
                                  </p>
                                  <div className="mt-2.5 flex flex-wrap justify-center gap-1.5 text-[11px] font-bold tabular-nums">
                                    <span className="rounded-md border border-[#3D67B5] bg-[#1F232C] px-2.5 py-0.5 text-[#8EB0EC]">
                                      Ya · {countVotes(latestQuestion.votes, "Ya")}
                                    </span>
                                    <span className="rounded-md border border-[#5E4E2E] bg-[#2B2418] px-2.5 py-0.5 text-[#CFA861]">
                                      Dekat ·{" "}
                                      {countVotes(latestQuestion.votes, "Mendekati")}
                                    </span>
                                    <span className="rounded-md border border-[#6E3843] bg-[#331F25] px-2.5 py-0.5 text-[#E68A95]">
                                      Tidak ·{" "}
                                      {countVotes(latestQuestion.votes, "Tidak")}
                                    </span>
                                    <span className="rounded-md border border-[#2B303C] bg-[#1F232C] px-2.5 py-0.5 text-[#949BA8]">
                                      ? ·{" "}
                                      {countVotes(latestQuestion.votes, "Tidak Tahu")}
                                    </span>
                                  </div>
                                </>
                              ) : (
                                <p className="mt-1 text-xs text-[#949BA8]">
                                  Menunggu pertanyaan pertama diajukan di meja...
                                </p>
                              )}
                            </div>
                          </>
                        )}
                      </div>
                    </div>

                    <aside className="flex flex-col border-t border-[#2B303C] bg-[#111318] p-4 lg:col-span-4 lg:h-[520px] lg:border-l lg:border-t-0">
                      <p className="mb-3 text-xs font-bold text-[#8EB0EC]">
                        Log Tanya-Jawab
                      </p>
                      <ul className="flex-1 space-y-2 overflow-y-auto pr-1 text-xs">
                        {messages.length === 0 ? (
                          <li className="rounded-lg border border-[#2B303C] bg-[#181B22] p-3 text-[#949BA8]">
                            Belum ada log tanya-jawab.
                          </li>
                        ) : (
                          messages.map((m) => (
                            <li
                              key={m.id}
                              className="rounded-lg border border-[#2B303C] bg-[#181B22] p-2.5"
                            >
                              <p className="text-[11px] font-bold text-[#8EB0EC]">
                                {m.senderName}
                              </p>
                              <p className="mt-0.5 text-[#ECEAE4]">{m.body}</p>
                            </li>
                          ))
                        )}
                      </ul>
                    </aside>
                  </div>
                </article>
              </section>
            ) : (
              <section className="rounded-xl border border-[#2B303C] bg-[#181B22] p-6">
                {activeGameMode === "impostor" || activeGameMode === "trivia" ? (
                  <PartyFinishedSummary
                    impostor={activeGameMode === "impostor" ? state.impostor : null}
                    trivia={activeGameMode === "trivia" ? state.trivia : null}
                  />
                ) : null}
                {activeGameMode === "pokajan" && state.pokajan ? (
                  <div className="mb-6 space-y-3">
                    <h2 className="font-display text-lg font-bold text-[#CFA861]">
                      Klasemen Akhir Pokajan
                    </h2>
                    <div className="grid gap-2.5 sm:grid-cols-2">
                      {state.pokajan.seats
                        .slice()
                        .sort((a, b) => b.coins - a.coins)
                        .map((seat, idx) => (
                          <div
                            key={seat.seatId}
                            className="flex items-center justify-between rounded-lg border border-[#2B303C] bg-[#111318] px-4 py-3"
                          >
                            <span className="text-sm font-bold text-[#ECEAE4]">
                              #{idx + 1} · {seat.nickname}
                              {seat.isBot ? " · Bot" : ""}
                            </span>
                            <span className="rounded-md border border-[#5E4E2E] bg-[#2B2418] px-3 py-1 text-xs font-bold tabular-nums text-[#CFA861]">
                              {seat.coins} Koin
                            </span>
                          </div>
                        ))}
                    </div>
                  </div>
                ) : null}
                {activeGameMode === "draft" &&
                (state.draftStandings ?? []).length > 0 ? (
                  <div className="mb-6 space-y-3">
                    <h2 className="font-display text-lg font-bold text-[#CFA861]">
                      Klasemen Akhir Draft Battle
                    </h2>
                    <div className="space-y-2.5">
                      {(state.draftStandings ?? []).map((st) => (
                        <div
                          key={st.playerId}
                          className="flex items-center justify-between rounded-lg border border-[#2B303C] bg-[#111318] px-4 py-3 text-xs"
                        >
                          <span className="font-bold text-[#ECEAE4]">
                            #{st.rank} · {st.nickname} ({st.synergyLabel})
                          </span>
                          <span className="rounded-md border border-[#3D67B5] bg-[#1F232C] px-3 py-1 font-bold tabular-nums text-[#8EB0EC]">
                            {st.totalScore} Skor
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}
                <h2 className="font-display text-xl font-bold text-[#8EB0EC]">
                  Hasil Akhir · Semua Identitas Terbuka
                </h2>
                <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {players.map((p) => (
                    <div
                      key={p.id}
                      className="rounded-lg border border-[#2B303C] bg-[#111318] p-4"
                    >
                      <p className="text-xs font-bold text-[#CFA861]">
                        {p.nickname}
                        {p.finishedRank
                          ? ` · #${p.finishedRank}`
                          : p.livesRemaining < 0
                            ? " · Menyerah"
                            : ""}
                      </p>
                      <p className="mt-1 font-display text-lg font-bold text-[#ECEAE4]">
                        {p.character?.name ?? "-"}
                      </p>
                      <p className="text-xs text-[#949BA8]">
                        {p.character
                          ? `${p.character.mediaType} · ${p.character.origin}`
                          : ""}
                      </p>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        ) : state && !state.joined ? (
          /* JOIN GATE */
          <div className="mx-auto max-w-md rounded-xl border border-[#2B303C] bg-[#181B22] p-6 sm:p-8">
            <p className="text-xs font-semibold text-[#8EB0EC]">
              Masuk Room
            </p>
            <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-[#ECEAE4]">
              Gabung Room <span className="text-[#CFA861]">{normalizedCode}</span>
            </h1>
            <p className="mt-1.5 text-xs tabular-nums text-[#949BA8]">
              Status: <strong className="text-[#ECEAE4]">{state.room.status}</strong> ·{" "}
              {state.room.playerCount ?? 0}/8 slot
            </p>

            {state.canReconnectDiscord ? (
              <div className="mt-5 rounded-lg border border-[#3D67B5] bg-[#1F232C] p-4">
                <p className="text-xs font-bold text-[#8EB0EC]">
                  Slot Discord-mu masih aktif di room ini
                </p>
                <p className="mt-1 text-xs text-[#ECEAE4]">
                  Klik tombol di bawah untuk mengambil alih kembali kursimu.
                </p>
                {actionError ? (
                  <p role="alert" className="mt-2 text-xs font-semibold text-[#E68A95]">
                    {actionError}
                  </p>
                ) : null}
                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={handleReconnectDiscord}
                  className="mt-3 min-h-[46px] w-full rounded-lg bg-[#3D67B5] px-5 text-xs font-bold text-white transition-colors hover:bg-[#4974C4] disabled:opacity-60"
                >
                  {actionBusy ? "Menyambung..." : "Sambung Kembali"}
                </button>
              </div>
            ) : null}

            <form onSubmit={handleJoinRoom} className="mt-5 space-y-4">
              <div>
                <label
                  htmlFor="live-join-name"
                  className="block text-xs font-semibold text-[#B8BDC8]"
                >
                  Nama Panggilan
                </label>
                <input
                  id="live-join-name"
                  type="text"
                  maxLength={20}
                  value={joinNickname}
                  onChange={(e) => setJoinNickname(e.target.value)}
                  placeholder="Ketik nama kamu"
                  className="mt-1.5 min-h-[46px] w-full rounded-lg border border-[#2B303C] bg-[#111318] px-4 text-sm text-[#ECEAE4] placeholder:text-[#949BA8] focus:border-[#5682D4] focus:outline-none"
                />
              </div>

              <fieldset>
                <legend className="text-xs font-semibold text-[#B8BDC8]">
                  Divisi Fakultas
                </legend>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {HOUSE_SIGILS.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setJoinSigil(s.id)}
                      aria-pressed={joinSigil === s.id}
                      className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors ${
                        joinSigil === s.id
                          ? "border-[#3D67B5] bg-[#3D67B5] text-white"
                          : "border-[#2B303C] bg-[#111318] text-[#B8BDC8] hover:border-[#4A5366] hover:text-[#ECEAE4]"
                      }`}
                    >
                      <span>{s.kanji}</span>
                      <span>{s.shortLabel}</span>
                    </button>
                  ))}
                </div>
              </fieldset>

              {actionError ? (
                <p role="alert" className="text-xs font-semibold text-[#E68A95]">
                  {actionError}
                </p>
              ) : null}

              <button
                type="submit"
                disabled={actionBusy}
                className="min-h-[48px] w-full rounded-lg bg-[#3D67B5] px-6 text-xs font-semibold text-white transition-colors hover:bg-[#4974C4] disabled:opacity-60"
              >
                {actionBusy ? "Masuk..." : "Masuk ke Room"}
              </button>

              <button
                type="button"
                onClick={() => setSpectating(true)}
                className="min-h-[44px] w-full rounded-lg border border-[#6E3843] bg-[#331F25] px-6 text-xs font-semibold text-[#E68A95] transition-colors hover:bg-[#442830]"
              >
                Tonton Sebagai Spectator
              </button>
            </form>
          </div>
        ) : state && me ? (
          <div className="space-y-6">
            {actionError ? (
              <p
                role="alert"
                className="rounded-xl border border-[#6E3843] bg-[#331F25] px-4 py-2.5 text-xs font-semibold text-[#E68A95]"
              >
                {actionError}
              </p>
            ) : null}

            {/* ==================== LIVE LOBBY (BANNER PENNANT PARTY CARDS) ==================== */}
            {state.room.status === "LOBBY" ? (
              <section className="space-y-5">
                {/* Slim Room Phase Header */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <Link
                      href="/"
                      aria-label="Kembali ke Beranda"
                      title="Kembali ke Beranda"
                      className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#2B303C] bg-[#181B22] text-[#ECEAE4] transition-colors hover:border-[#4A5366] hover:bg-[#1F232C]"
                    >
                      <ChevronLeftIcon className="h-4 w-4" />
                    </Link>
                    <div>
                      <div className="flex items-center gap-2">
                        <h1 className="font-display text-lg font-bold tracking-tight text-[#ECEAE4]">
                          Room {normalizedCode}
                        </h1>
                        <button
                          type="button"
                          onClick={handleCopyInvite}
                          aria-label={
                            copiedLink
                              ? "Link room tersalin"
                              : "Salin link undangan room"
                          }
                          title={
                            copiedLink
                              ? "Link tersalin"
                              : "Salin link undangan"
                          }
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#2B303C] bg-[#181B22] text-[#8EB0EC] transition-colors hover:border-[#3D67B5] hover:bg-[#1F232C]"
                        >
                          {copiedLink ? (
                            <CheckSealIcon className="h-3.5 w-3.5" />
                          ) : (
                            <CopyDocIcon className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                      <p className="text-xs tabular-nums text-[#949BA8]">
                        {players.length} / 8 pemain di room
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 text-xs font-semibold">
                    <span className="rounded-md bg-[#3D67B5] px-3 py-1 text-white">
                      1. Lobby
                    </span>
                    <span className="text-[#4A5366]">/</span>
                    <span className="text-[#949BA8]">2. Mappool</span>
                    <span className="text-[#4A5366]">/</span>
                    <span className="text-[#949BA8]">3. Meja</span>
                  </div>
                </div>

                {/* Matte Slate Roster Cards Grid (Centered 1–4 cols) */}
                <div className="flex flex-wrap justify-center gap-3.5 sm:gap-4">
                  {players.map((p) => {
                    const sig =
                      HOUSE_SIGILS.find((s) => s.id === p.sigilId) ??
                      HOUSE_SIGILS[0];
                    const presetBanner =
                      PROFILE_BANNERS.find((b) => b.id === p.bannerId) ??
                      PROFILE_BANNERS[
                        HOUSE_SIGILS.findIndex((s) => s.id === sig.id) %
                          PROFILE_BANNERS.length
                      ];
                    const accent = p.accentColor || "#5682D4";
                    const frameBorder = p.isHost
                      ? "border-[#CFA861]/85 shadow-[0_0_0_1px_rgba(207,168,97,0.2)]"
                      : p.isReady
                        ? "border-[#3D67B5] shadow-[0_0_0_1px_rgba(61,103,181,0.2)]"
                        : "border-[#2B303C]";

                    return (
                      <div
                        key={p.id}
                        className="party-card-shell hover-zone w-[calc(50%-7.5px)] sm:w-[calc(33.333%-11px)] lg:w-[calc(25%-12.5px)]"
                      >
                        <article
                          style={{ background: presetBanner.background }}
                          className={`relative flex h-[264px] w-full flex-col overflow-hidden rounded-xl border bg-[#181B22] transition-colors sm:h-[300px] ${frameBorder}`}
                        >
                          {/* Reused Player Profile Banner */}
                          {p.bannerImageUrl ? (
                            <img
                              src={p.bannerImageUrl}
                              alt=""
                              width={260}
                              height={340}
                              referrerPolicy="no-referrer"
                              className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-75"
                            />
                          ) : (
                            <span
                              aria-hidden="true"
                              className="pointer-events-none absolute inset-0 flex items-center justify-center select-none font-display text-[104px] text-white/[0.06]"
                            >
                              {sig.kanji}
                            </span>
                          )}
                          <div
                            aria-hidden="true"
                            className={`pointer-events-none absolute inset-0 ${
                              p.bannerImageUrl
                                ? "bg-gradient-to-b from-[#111318]/80 via-[#111318]/35 to-[#111318]/95"
                                : "bg-gradient-to-b from-[#111318]/30 via-transparent to-[#111318]/90"
                            }`}
                          />

                          {/* Top Row: Online dot + Host badge / Wins + Hover-only Kick */}
                          <div className="relative z-10 flex shrink-0 items-center justify-between px-3 pt-3 sm:px-3.5">
                            <div className="flex items-center gap-1.5">
                              <span
                                title={
                                  p.isOnline !== false
                                    ? "Online"
                                    : "Tidak aktif sementara"
                                }
                                className={`h-2 w-2 shrink-0 rounded-full ${
                                  p.isOnline !== false
                                    ? "bg-[#3D67B5]"
                                    : "bg-[#CFA861]"
                                }`}
                              />
                              {p.isHost ? (
                                <span className="rounded-md bg-[#CFA861] px-2 py-0.5 text-[10px] font-bold text-[#121318]">
                                  Host
                                </span>
                              ) : (
                                <span className="text-[10px] font-semibold tabular-nums text-[#ECEAE4]/85">
                                  {p.isOnline === false
                                    ? "AFK"
                                    : p.hasDiscord
                                      ? `${p.wins ?? 0} menang`
                                      : "Tamu"}
                                </span>
                              )}
                            </div>

                            {state.isHost && !p.isMe ? (
                              <button
                                type="button"
                                onClick={() =>
                                  runAction({
                                    type: "kick_player",
                                    targetPlayerId: p.id,
                                  })
                                }
                                title={`Kick ${p.nickname}`}
                                aria-label={`Kick ${p.nickname}`}
                                className="hover-reveal flex h-7 w-7 items-center justify-center rounded-md border border-[#6E3843] bg-[#331F25] text-[#E68A95] transition-colors hover:bg-[#D96B78] hover:text-[#121318]"
                              >
                                <CrossSealIcon className="h-3.5 w-3.5" />
                              </button>
                            ) : (
                              <span className="h-7" />
                            )}
                          </div>

                          {/* Center: Clickable Avatar + Name + Custom Title */}
                          <div className="relative z-10 flex flex-1 flex-col items-center justify-center px-3 py-2 text-center">
                            {p.usernameSlug ? (
                              <Link
                                href={`/u/${p.usernameSlug}`}
                                target="_blank"
                                rel="noreferrer"
                                title={`Lihat profil ${p.nickname}`}
                                style={{ color: accent }}
                                className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-xl border-2 border-[#2B303C] bg-[#111318] font-display text-2xl font-bold shadow-lg transition-colors hover:border-[#5682D4] sm:h-[72px] sm:w-[72px]"
                              >
                                {p.avatarImageUrl ? (
                                  <img
                                    src={p.avatarImageUrl}
                                    alt={p.nickname}
                                    width={72}
                                    height={72}
                                    referrerPolicy="no-referrer"
                                    className="h-full w-full object-cover"
                                  />
                                ) : (
                                  sig.kanji
                                )}
                              </Link>
                            ) : (
                              <span
                                style={{ color: accent }}
                                className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-xl border-2 border-[#2B303C] bg-[#111318] font-display text-2xl font-bold shadow-lg sm:h-[72px] sm:w-[72px]"
                              >
                                {p.avatarImageUrl ? (
                                  <img
                                    src={p.avatarImageUrl}
                                    alt={p.nickname}
                                    width={72}
                                    height={72}
                                    referrerPolicy="no-referrer"
                                    className="h-full w-full object-cover"
                                  />
                                ) : (
                                  sig.kanji
                                )}
                              </span>
                            )}

                            <h2 className="mt-2.5 w-full truncate font-display text-sm font-bold text-[#ECEAE4] drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)] sm:text-base">
                              {p.nickname}
                            </h2>
                            {p.grantedTitle ? (
                              <span
                                style={getGrantedTitleStyle(p.grantedTitleColor)}
                                className={`mt-1 max-w-full truncate rounded-md border px-2.5 py-0.5 text-[10px] font-semibold ${
                                  getGrantedTitleStyle(p.grantedTitleColor)
                                    ? ""
                                    : "border-[#5E4E2E] bg-[#2B2418]/95 text-[#CFA861]"
                                }`}
                              >
                                {p.grantedTitle}
                              </span>
                            ) : (
                              <span className="mt-1 max-w-full truncate rounded-md border border-[#2B303C] bg-[#111318]/95 px-2.5 py-0.5 text-[10px] font-semibold text-[#B8BDC8]">
                                {sig.shortLabel}
                              </span>
                            )}
                          </div>

                          {/* Bottom READY Button / Status */}
                          <div className="relative z-10 shrink-0 px-2.5 pb-2.5 sm:px-3 sm:pb-3">
                            {p.isMe ? (
                              <button
                                type="button"
                                onClick={() =>
                                  runAction({ type: "toggle_ready" })
                                }
                                className={`flex h-9 w-full items-center justify-center rounded-lg border text-xs font-bold uppercase tracking-wider transition-colors sm:h-10 ${
                                  p.isReady
                                    ? "border-[#5682D4] bg-[#3D67B5] text-white hover:bg-[#4974C4]"
                                    : "border-[#2B303C] bg-[#181B22]/95 text-[#ECEAE4] hover:border-[#5682D4] hover:bg-[#1F232C]"
                                }`}
                              >
                                {p.isReady ? "SIAP" : "BELUM SIAP"}
                              </button>
                            ) : (
                              <div
                                className={`flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border text-[11px] font-bold uppercase tracking-wider sm:h-10 ${
                                  p.isReady
                                    ? "border-[#3D67B5]/65 bg-[#1F232C]/95 text-[#8EB0EC]"
                                    : "border-[#2B303C] bg-[#111318]/90 text-[#949BA8]"
                                }`}
                              >
                                <span
                                  className={`h-1.5 w-1.5 rounded-full ${
                                    p.isReady ? "bg-[#5682D4]" : "bg-[#4A5366]"
                                  }`}
                                />
                                <span>
                                  {p.isReady ? "SIAP" : "BELUM SIAP"}
                                </span>
                              </div>
                            )}
                          </div>
                        </article>
                      </div>
                    );
                  })}

                  {/* Empty Matte Invite Slot (while < 8 players) */}
                  {players.length < 8 ? (
                    <div className="party-card-shell w-[calc(50%-7.5px)] sm:w-[calc(33.333%-11px)] lg:w-[calc(25%-12.5px)]">
                      <button
                        type="button"
                        onClick={handleCopyInvite}
                        className="group flex h-[264px] w-full flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-[#2B303C] bg-[#181B22]/75 p-4 text-center transition-colors hover:border-[#5682D4] hover:bg-[#1F232C] sm:h-[300px]"
                      >
                        <span className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#2B303C] bg-[#111318] text-[#949BA8] transition-colors group-hover:border-[#5682D4] group-hover:bg-[#3D67B5] group-hover:text-white">
                          <PlusInviteIcon className="h-5 w-5" />
                        </span>
                        <div>
                          <p className="font-display text-sm font-bold text-[#ECEAE4]">
                            {copiedLink ? "Link Tersalin" : "Undang Teman"}
                          </p>
                          <p className="mt-0.5 text-[11px] text-[#949BA8]">
                            Klik untuk salin link
                          </p>
                        </div>
                      </button>
                    </div>
                  ) : null}
                </div>

                {/* Structured Bottom Command Dock */}
                <div className="flex flex-col gap-4 rounded-xl border border-[#2B303C] bg-[#181B22] p-4 sm:p-5 lg:flex-row lg:items-center lg:justify-between">
                  {state.isHost ? (
                    <div className="min-w-0 flex-1 space-y-3">
                      {/* Row 1: Game Mode + Pokajan Series */}
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5 border-b border-[#2B303C] pb-3">
                        {settings.tournamentId ? (
                          <span className="inline-flex items-center rounded-lg border border-[#5E4E2E] bg-[#2B2418] px-3 py-1.5 text-xs font-semibold text-[#CFA861]">
                            Match Turnamen · {settings.tournamentThemeLabel ?? "Utama"}
                          </span>
                        ) : (
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-semibold text-[#949BA8]">
                              Mode
                            </span>
                            <div className="inline-flex flex-wrap rounded-lg border border-[#2B303C] bg-[#111318] p-1">
                              {(
                                [
                                  { id: "classic" as const, label: "Klasik" },
                                  { id: "reverse" as const, label: "Reverse" },
                                  { id: "draft" as const, label: "Draft Battle" },
                                  { id: "pokajan" as const, label: "Pokajan" },
                                  { id: "impostor" as const, label: "Undercover" },
                                  { id: "trivia" as const, label: "Speed Trivia" },
                                ] as const
                              ).map((mOpt) => (
                                <button
                                  key={mOpt.id}
                                  type="button"
                                  aria-pressed={draftSettings.gameMode === mOpt.id}
                                  onClick={() =>
                                    updateDraftSettings({ gameMode: mOpt.id })
                                  }
                                  className={`min-h-[34px] rounded-md px-2.5 text-xs font-semibold transition-colors ${
                                    draftSettings.gameMode === mOpt.id
                                      ? "bg-[#CFA861] text-[#121318]"
                                      : "text-[#949BA8] hover:text-[#ECEAE4]"
                                  }`}
                                >
                                  {mOpt.label}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                        {!settings.tournamentId &&
                        draftSettings.gameMode === "pokajan" ? (
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-semibold text-[#949BA8]">
                              Dek Series
                            </span>
                            <div className="inline-flex flex-wrap rounded-lg border border-[#2B303C] bg-[#111318] p-1">
                              {POKAJAN_SERIES_PRESETS.map((pr) => (
                                <button
                                  key={pr.id}
                                  type="button"
                                  aria-pressed={draftSettings.pokajanPresetId === pr.id}
                                  onClick={() =>
                                    updateDraftSettings({ pokajanPresetId: pr.id })
                                  }
                                  className={`min-h-[34px] rounded-md px-2.5 text-xs font-semibold transition-colors ${
                                    draftSettings.pokajanPresetId === pr.id
                                      ? "bg-[#3D67B5] text-white"
                                      : "text-[#949BA8] hover:text-[#ECEAE4]"
                                  }`}
                                >
                                  {pr.label}
                                </button>
                              ))}
                            </div>
                          </div>
                        ) : null}
                      </div>

                      {/* Row 2: Match Rules */}
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-[#949BA8]">
                            Ritme
                          </span>
                          <div className="inline-flex rounded-lg border border-[#2B303C] bg-[#111318] p-1">
                            {(["turn-based", "free-flow"] as const).map((r) => (
                              <button
                                key={r}
                                type="button"
                                aria-pressed={draftSettings.rhythm === r}
                                onClick={() => updateDraftSettings({ rhythm: r })}
                                className={`min-h-[34px] rounded-md px-3 text-xs font-semibold transition-colors ${
                                  draftSettings.rhythm === r
                                    ? "bg-[#3D67B5] text-white"
                                    : "text-[#949BA8] hover:text-[#ECEAE4]"
                                }`}
                              >
                                {r === "turn-based" ? "Turn-Based" : "Free-Flow"}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-[#949BA8]">
                            Nyawa
                          </span>
                          <div className="inline-flex rounded-lg border border-[#2B303C] bg-[#111318] p-1">
                            {[
                              { val: 1, label: "1" },
                              { val: 3, label: "3" },
                              { val: 5, label: "5" },
                              { val: 0, label: "Bebas" },
                            ].map((opt) => (
                              <button
                                key={opt.val}
                                type="button"
                                aria-pressed={draftSettings.maxLives === opt.val}
                                onClick={() =>
                                  updateDraftSettings({ maxLives: opt.val })
                                }
                                className={`min-h-[34px] rounded-md px-2.5 text-xs font-semibold transition-colors ${
                                  draftSettings.maxLives === opt.val
                                    ? "bg-[#3D67B5] text-white"
                                    : "text-[#949BA8] hover:text-[#ECEAE4]"
                                }`}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-[#949BA8]">
                            Waktu
                          </span>
                          <div className="inline-flex rounded-lg border border-[#2B303C] bg-[#111318] p-1">
                            {[
                              { val: 120, label: "2 mnt" },
                              { val: 150, label: "2.5 mnt" },
                              { val: 0, label: "Bebas" },
                            ].map((opt) => (
                              <button
                                key={opt.val}
                                type="button"
                                aria-pressed={draftSettings.turnTimer === opt.val}
                                onClick={() =>
                                  updateDraftSettings({ turnTimer: opt.val })
                                }
                                className={`min-h-[34px] rounded-md px-2.5 text-xs font-semibold transition-colors ${
                                  draftSettings.turnTimer === opt.val
                                    ? "bg-[#3D67B5] text-white"
                                    : "text-[#949BA8] hover:text-[#ECEAE4]"
                                }`}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-[#949BA8]">
                            Paket
                          </span>
                          <div className="inline-flex flex-wrap rounded-lg border border-[#2B303C] bg-[#111318] p-1">
                            <button
                              type="button"
                              aria-pressed={
                                draftSettings.allowedCategories.length === 0
                              }
                              onClick={() =>
                                updateDraftSettings({ allowedCategories: [] })
                              }
                              className={`min-h-[34px] rounded-md px-2.5 text-xs font-semibold transition-colors ${
                                draftSettings.allowedCategories.length === 0
                                  ? "bg-[#3D67B5] text-white"
                                  : "text-[#949BA8] hover:text-[#ECEAE4]"
                              }`}
                            >
                              Semua
                            </button>
                            {(
                              [
                                { id: "anime-japan" as const, label: "Anime" },
                                { id: "game-anime" as const, label: "Game" },
                                { id: "vtuber" as const, label: "VTuber" },
                              ] as const
                            ).map((cat) => {
                              const active =
                                draftSettings.allowedCategories.includes(cat.id);
                              return (
                                <button
                                  key={cat.id}
                                  type="button"
                                  aria-pressed={active}
                                  onClick={() => toggleDraftCategory(cat.id)}
                                  className={`min-h-[34px] rounded-md px-2.5 text-xs font-semibold transition-colors ${
                                    active
                                      ? "bg-[#3D67B5] text-white"
                                      : "text-[#949BA8] hover:text-[#ECEAE4]"
                                  }`}
                                >
                                  {cat.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-[#949BA8]">
                            Taboo
                          </span>
                          <div className="inline-flex rounded-lg border border-[#2B303C] bg-[#111318] p-1">
                            {[
                              { val: false, label: "Off" },
                              { val: true, label: "Aktif" },
                            ].map((opt) => (
                              <button
                                key={String(opt.val)}
                                type="button"
                                aria-pressed={draftSettings.tabooMode === opt.val}
                                onClick={() =>
                                  updateDraftSettings({ tabooMode: opt.val })
                                }
                                className={`min-h-[34px] rounded-md px-2.5 text-xs font-semibold transition-colors ${
                                  draftSettings.tabooMode === opt.val
                                    ? opt.val
                                      ? "bg-[#D96B78] text-[#1A0D10]"
                                      : "bg-[#CFA861] text-[#121318]"
                                    : "text-[#949BA8] hover:text-[#ECEAE4]"
                                }`}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => setCustomPackOpen(true)}
                          className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border px-3.5 text-xs font-semibold transition-colors ${
                            draftSettings.allowedCharacterIds.length >= 12
                              ? "border-[#3D67B5] bg-[#1F232C] text-[#8EB0EC] hover:bg-[#3D67B5] hover:text-white"
                              : draftSettings.allowedCharacterIds.length > 0
                                ? "border-[#5E4E2E] bg-[#2B2418] text-[#CFA861]"
                                : "border-[#2B303C] bg-[#111318] text-[#949BA8] hover:border-[#5682D4] hover:text-[#ECEAE4]"
                          }`}
                        >
                          <span>
                            {draftSettings.allowedCharacterIds.length > 0
                              ? `Custom Pack · ${draftSettings.allowedCharacterIds.length}`
                              : "Custom Pack"}
                          </span>
                        </button>

                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-[#949BA8]">
                            Selesai
                          </span>
                          <div className="inline-flex rounded-lg border border-[#2B303C] bg-[#111318] p-1">
                            {[
                              { id: "first-winner" as const, label: "Juara 1" },
                              {
                                id: "full-ranking" as const,
                                label: "Full Ranking",
                              },
                            ].map((opt) => (
                              <button
                                key={opt.id}
                                type="button"
                                aria-pressed={
                                  draftSettings.partyFinish === opt.id
                                }
                                onClick={() =>
                                  updateDraftSettings({ partyFinish: opt.id })
                                }
                                className={`min-h-[34px] rounded-md px-3 text-xs font-semibold transition-colors ${
                                  draftSettings.partyFinish === opt.id
                                    ? "bg-[#3D67B5] text-white"
                                    : "text-[#949BA8] hover:text-[#ECEAE4]"
                                }`}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs text-[#B8BDC8]">
                      Klik tombol <strong className="text-[#8EB0EC]">Siap</strong>{" "}
                      di kartumu, lalu tunggu Host memulai ronde.
                    </p>
                  )}

                  {state.isHost ? (
                    <div className="flex shrink-0 flex-col justify-center lg:border-l lg:border-[#2B303C] lg:pl-5">
                      <button
                        type="button"
                        disabled={
                          draftSettings.gameMode === "pokajan"
                            ? players.length < 1 || players.length > 4 || actionBusy
                            : draftSettings.gameMode === "trivia"
                              ? players.length < 1 || actionBusy
                              : players.length < 2 || actionBusy
                        }
                        onClick={() =>
                          runAction({
                            type: "start_assign",
                            settings: draftSettings,
                          })
                        }
                        className="min-h-[48px] w-full shrink-0 rounded-lg bg-[#CFA861] px-6 text-xs font-bold text-[#121318] transition-colors hover:bg-[#DFBF7D] disabled:opacity-45 lg:w-auto lg:min-w-[196px]"
                      >
                        {draftSettings.gameMode === "pokajan"
                          ? players.length > 4
                            ? "Maksimal 4 Pemain"
                            : actionBusy
                              ? "Menyiapkan Dek..."
                              : "Mulai Pokajan!"
                          : draftSettings.gameMode === "trivia"
                            ? actionBusy
                              ? "Menyiapkan Soal..."
                              : "Mulai Speed Trivia!"
                            : draftSettings.gameMode === "impostor"
                              ? players.length < 2
                                ? "Tunggu Minimal 2 Pemain"
                                : actionBusy
                                  ? "Membagi Peran..."
                                  : "Mulai Undercover!"
                              : players.length < 2
                                ? "Tunggu Minimal 2 Pemain"
                                : actionBusy
                                  ? "Memulai Ronde..."
                                  : "Mulai Pilih Kartu"}
                      </button>
                    </div>
                  ) : null}
                </div>
              </section>
            ) : null}

            {/* ==================== LIVE ASSIGNING (UNIFIED MAPPOOL SHEET) ==================== */}
            {state.room.status === "ASSIGNING" ? (
              <section>
                {me.hasAssigned ? (
                  <div className="mx-auto max-w-lg rounded-xl border border-[#2B303C] bg-[#181B22] p-8 text-center">
                    <h2 className="font-display text-2xl font-bold text-[#8EB0EC]">
                      {activeGameMode === "reverse" && !isMeResponder
                        ? "Menunggu Pemegang Kartu Rahasia"
                        : "Kartumu Sudah Disegel!"}
                    </h2>
                    <p className="mt-2 text-sm text-[#949BA8]">
                      {activeGameMode === "reverse" && !isMeResponder
                        ? `${responderPlayer?.nickname ?? "Pemegang Kartu"} sedang memilih 1 karakter rahasia untuk ditebak semua pemain.`
                        : `${players.filter((p) => p.hasAssigned).length}/${players.length} pemain sudah siap. Permainan segera dibuka otomatis.`}
                    </p>
                    {state.isHost ? (
                      <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                        <button
                          type="button"
                          disabled={actionBusy}
                          onClick={() => runAction({ type: "auto_assign_afk" })}
                          className="min-h-[40px] rounded-lg border border-[#5E4E2E] bg-[#2B2418] px-4 text-xs font-bold text-[#CFA861] transition-colors hover:bg-[#CFA861] hover:text-[#121318] disabled:opacity-45"
                        >
                          Auto-Assign Acak
                        </button>
                        {confirmAction === "cancel_game" ? (
                          <div className="flex items-center gap-1.5 rounded-lg border border-[#6E3843] bg-[#331F25] p-1 pl-3">
                            <span className="text-[11px] font-semibold text-[#E68A95]">
                              Batalkan ronde?
                            </span>
                            <button
                              type="button"
                              disabled={actionBusy}
                              onClick={handleCancelGame}
                              className="min-h-[32px] rounded-md bg-[#D96B78] px-3 text-[11px] font-bold text-[#1A0D10] hover:bg-[#E68A95] disabled:opacity-50"
                            >
                              Ya
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmAction(null)}
                              className="min-h-[32px] rounded-md border border-[#2B303C] bg-[#181B22] px-2.5 text-[11px] font-semibold text-[#ECEAE4] hover:border-[#5682D4]"
                            >
                              Tidak
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={actionBusy}
                            onClick={() => setConfirmAction("cancel_game")}
                            className="min-h-[40px] rounded-lg border border-[#6E3843] bg-[#331F25] px-4 text-xs font-semibold text-[#E68A95] transition-colors hover:bg-[#D96B78] hover:text-[#1A0D10] disabled:opacity-45"
                          >
                            Batalkan Game
                          </button>
                        )}
                      </div>
                    ) : null}
                  </div>
                ) : activeGameMode === "draft" ? (
                  <article className="overflow-hidden rounded-xl border border-[#2B303C] bg-[#181B22] p-5 sm:p-7">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2B303C] pb-4">
                      <div>
                        <p className="text-xs font-semibold text-[#CFA861]">
                          Draft Battle · Anime &gt; VTuber &gt; Game &gt; Anime
                        </p>
                        <h1 className="mt-1 font-display text-xl font-bold text-[#ECEAE4]">
                          Pilih 3 Karakter Terbaik dari 9 Kandidat ({draftBattlePickIds.length}/3)
                        </h1>
                        <p className="mt-0.5 text-xs text-[#949BA8]">
                          Kartu pertama menjadi Kapten untuk bonus Counter +6. Kumpulkan 3 kategori berbeda untuk Tri-Fakultas +12 atau series kembar untuk Ikatan Series +10.
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={draftBattlePickIds.length !== 3 || actionBusy}
                        onClick={() =>
                          runAction({
                            type: "submit_draft",
                            characterIds: draftBattlePickIds,
                          })
                        }
                        className="min-h-[46px] rounded-lg bg-[#CFA861] px-6 text-xs font-bold text-[#121318] transition-colors hover:bg-[#DFBF7D] disabled:opacity-45"
                      >
                        {actionBusy ? "Mengunci Skuad..." : "Kunci 3 Kartu Draft"}
                      </button>
                    </div>

                    <div className="mt-5 grid gap-3 sm:grid-cols-3">
                      {(state.myDraftPool ?? []).map((card) => {
                        const pickIdx = draftBattlePickIds.indexOf(card.id);
                        const isPicked = pickIdx !== -1;
                        return (
                          <div key={card.id} className="relative">
                            <CharacterBannerTile
                              character={card}
                              selected={isPicked}
                              onSelect={() => toggleDraftBattlePick(card.id)}
                            />
                            {isPicked ? (
                              <span className="pointer-events-none absolute right-2.5 top-2.5 rounded-md bg-[#CFA861] px-2 py-0.5 text-[10px] font-bold text-[#121318]">
                                {pickIdx === 0 ? "Kapten #1" : `Slot #${pickIdx + 1}`}
                              </span>
                            ) : null}
                          </div>
                        );
                      })}
                    </div>
                  </article>
                ) : (
                  <article className="overflow-hidden rounded-xl border border-[#2B303C] bg-[#181B22]">
                    {/* Top Strip */}
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2B303C] bg-[#111318] px-5 py-4 sm:px-7">
                      <div>
                        <h1 className="font-display text-lg font-bold text-[#ECEAE4]">
                          {activeGameMode === "reverse" ? (
                            <>
                              Reverse Mode · Pilihkan 1 Kartu Rahasia untuk{" "}
                              <span className="text-[#CFA861]">Semua Penebak</span>
                            </>
                          ) : (
                            <>
                              Pilihkan Kartu untuk{" "}
                              <span className="text-[#CFA861]">
                                {assignTargetPlayer?.nickname ?? "Lawan"}
                              </span>
                            </>
                          )}
                        </h1>
                        <p className="mt-0.5 text-xs tabular-nums text-[#949BA8]">
                          {players.filter((p) => p.hasAssigned).length} /{" "}
                          {players.length} pemain sudah menyegel
                        </p>
                      </div>
                      {state.isHost ? (
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={actionBusy}
                            onClick={() =>
                              runAction({ type: "auto_assign_afk" })
                            }
                            className="min-h-[40px] rounded-lg border border-[#5E4E2E] bg-[#181B22] px-4 text-xs font-bold text-[#CFA861] transition-colors hover:bg-[#CFA861] hover:text-[#121318] disabled:opacity-45"
                          >
                            Auto-Assign Acak
                          </button>
                          {confirmAction === "cancel_game" ? (
                            <div className="flex items-center gap-1.5 rounded-lg border border-[#6E3843] bg-[#331F25] p-1 pl-3">
                              <span className="text-[11px] font-semibold text-[#E68A95]">
                                Batalkan ronde?
                              </span>
                              <button
                                type="button"
                                disabled={actionBusy}
                                onClick={handleCancelGame}
                                className="min-h-[32px] rounded-md bg-[#D96B78] px-3 text-[11px] font-bold text-[#1A0D10] hover:bg-[#E68A95] disabled:opacity-50"
                              >
                                Ya
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmAction(null)}
                                className="min-h-[32px] rounded-md border border-[#2B303C] bg-[#181B22] px-2.5 text-[11px] font-semibold text-[#ECEAE4] hover:border-[#5682D4]"
                              >
                                Tidak
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={actionBusy}
                              onClick={() => setConfirmAction("cancel_game")}
                              className="min-h-[40px] rounded-lg border border-[#6E3843] bg-[#331F25] px-4 text-xs font-semibold text-[#E68A95] transition-colors hover:bg-[#D96B78] hover:text-[#1A0D10] disabled:opacity-45"
                            >
                              Batalkan Game
                            </button>
                          )}
                        </div>
                      ) : null}
                    </div>

                    {/* Attached 8/4 Body */}
                    <div className="grid lg:grid-cols-12">
                      {/* Left 8 Cols: Wide Search + On-Demand Filter Drawer + 2-Col Grid */}
                      <div className="space-y-3.5 p-5 sm:p-6 lg:col-span-8">
                        <div className="relative">
                          <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
                            <div className="flex min-w-[200px] flex-1 items-center gap-2 rounded-lg border border-[#2B303C] bg-[#111318] px-3.5 focus-within:border-[#5682D4]">
                              <SearchGlassIcon className="h-4 w-4 shrink-0 text-[#949BA8]" />
                              <label
                                htmlFor="live-char-search"
                                className="sr-only"
                              >
                                Cari nama karakter atau series
                              </label>
                              <input
                                id="live-char-search"
                                type="search"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                placeholder="Cari nama karakter atau series..."
                                className="min-h-[42px] w-full bg-transparent text-sm text-[#ECEAE4] placeholder:text-[#949BA8] focus:outline-none"
                              />
                            </div>

                            <button
                              type="button"
                              disabled={randomPicking}
                              onClick={handleRandomPick}
                              title="Pilih karakter acak dari katalog"
                              className="flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-lg border border-[#3D67B5] bg-[#1F232C] px-3.5 text-xs font-bold text-[#8EB0EC] transition-colors hover:bg-[#3D67B5] hover:text-white disabled:opacity-50"
                            >
                              <ShuffleThemeIcon className="h-3.5 w-3.5" />
                              <span>
                                {randomPicking ? "Mengacak..." : "Acak Kartu"}
                              </span>
                            </button>

                            <button
                              type="button"
                              aria-expanded={filterDrawerOpen}
                              onClick={() => setFilterDrawerOpen((v) => !v)}
                              className={`relative flex min-h-[42px] shrink-0 items-center gap-2 rounded-lg border px-3.5 text-xs font-semibold transition-colors ${
                                filterDrawerOpen ||
                                filterCategory !== "all" ||
                                seriesQuery.trim()
                                  ? "border-[#5E4E2E] bg-[#2B2418] text-[#CFA861]"
                                  : "border-[#2B303C] bg-[#111318] text-[#949BA8] hover:border-[#5682D4] hover:text-[#ECEAE4]"
                              }`}
                            >
                              <FilterSlidersIcon className="h-4 w-4" />
                              <span>Filter</span>
                              {filterCategory !== "all" ||
                              seriesQuery.trim() ? (
                                <span className="h-2 w-2 rounded-full bg-[#CFA861]" />
                              ) : null}
                            </button>
                          </div>

                          {/* On-Demand Filter Drawer */}
                          {filterDrawerOpen ? (
                            <div className="mt-2.5 space-y-3 rounded-xl border border-[#2B303C] bg-[#111318] p-3.5">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="text-[11px] font-semibold text-[#949BA8]">
                                  Filter Kategori &amp; Series
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setFilterCategory("all");
                                    setSeriesQuery("");
                                    setFilterDrawerOpen(false);
                                  }}
                                  className="ui-text-link text-[11px] font-semibold"
                                >
                                  Reset ke Top Karakter
                                </button>
                              </div>

                              <div className="flex flex-wrap gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setFilterCategory("all");
                                    setFilterDrawerOpen(false);
                                  }}
                                  className={`min-h-[36px] rounded-md px-3 text-xs font-semibold ${
                                    filterCategory === "all"
                                      ? "bg-[#3D67B5] text-white"
                                      : "border border-[#2B303C] bg-[#181B22] text-[#949BA8] hover:text-[#ECEAE4]"
                                  }`}
                                >
                                  {roomAllowedCategories.length > 0
                                    ? "Semua Paket"
                                    : "Semua"}
                                </button>
                                {CATEGORIES.filter(
                                  (cat) =>
                                    roomAllowedCategories.length === 0 ||
                                    roomAllowedCategories.includes(cat.id)
                                ).map((cat) => (
                                  <button
                                    key={cat.id}
                                    type="button"
                                    onClick={() => {
                                      setFilterCategory(cat.id);
                                      setFilterDrawerOpen(false);
                                    }}
                                    className={`min-h-[36px] rounded-md px-3 text-xs font-semibold ${
                                      filterCategory === cat.id
                                        ? "bg-[#3D67B5] text-white"
                                        : "border border-[#2B303C] bg-[#181B22] text-[#949BA8] hover:text-[#ECEAE4]"
                                    }`}
                                  >
                                    {cat.id === "anime-japan"
                                      ? "Anime"
                                      : cat.id === "game-anime"
                                        ? "Game"
                                        : "VTuber"}
                                  </button>
                                ))}
                              </div>

                              <div>
                                <label
                                  htmlFor="live-series-search"
                                  className="sr-only"
                                >
                                  Filter berdasarkan series
                                </label>
                                <input
                                  id="live-series-search"
                                  type="search"
                                  list="live-series-list"
                                  value={seriesQuery}
                                  onChange={(e) =>
                                    setSeriesQuery(e.target.value)
                                  }
                                  placeholder="Filter series tertentu (opsional): Blue Archive, Genshin, Hololive..."
                                  className="min-h-[38px] w-full rounded-lg border border-[#2B303C] bg-[#181B22] px-3 text-xs text-[#ECEAE4] placeholder:text-[#949BA8] focus:border-[#5682D4] focus:outline-none"
                                />
                                <datalist id="live-series-list">
                                  {uniqueSeries.map((s) => (
                                    <option key={s} value={s} />
                                  ))}
                                </datalist>
                              </div>
                            </div>
                          ) : null}
                        </div>

                        {/* Quiet Status Line + Active Filter Chips */}
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-[#949BA8]">
                            {catalogLoading
                              ? "Mencari di database..."
                              : isDefaultTop20
                                ? `Menampilkan Top ${filteredCatalog.length} Karakter`
                                : `Menampilkan ${filteredCatalog.length} dari ${catalogTotalMatched || filteredCatalog.length} karakter cocok`}
                          </span>

                          <div className="flex flex-wrap items-center gap-1.5">
                            {roomCustomPackIds.length >= 12 ? (
                              <span className="inline-flex items-center rounded-md border border-[#5E4E2E] bg-[#2B2418] px-2.5 py-0.5 text-[11px] font-semibold text-[#CFA861]">
                                Custom Pack · {roomCustomPackIds.length} kartu
                              </span>
                            ) : roomAllowedCategories.length > 0 ? (
                              <span className="inline-flex items-center rounded-md border border-[#3D67B5] bg-[#1F232C] px-2.5 py-0.5 text-[11px] font-semibold text-[#8EB0EC]">
                                Paket:{" "}
                                {roomAllowedCategories
                                  .map((c) =>
                                    c === "anime-japan"
                                      ? "Anime"
                                      : c === "game-anime"
                                        ? "Game"
                                        : "VTuber"
                                  )
                                  .join(" · ")}
                              </span>
                            ) : null}
                            {filterCategory !== "all" ? (
                              <button
                                type="button"
                                onClick={() => setFilterCategory("all")}
                                className="inline-flex items-center gap-1.5 rounded-md border border-[#3D67B5] bg-[#1F232C] px-2.5 py-0.5 text-[11px] font-semibold text-[#8EB0EC] hover:border-[#5682D4]"
                              >
                                <span>
                                  Kategori:{" "}
                                  {filterCategory === "anime-japan"
                                    ? "Anime"
                                    : filterCategory === "game-anime"
                                      ? "Game"
                                      : "VTuber"}
                                </span>
                                <span aria-hidden="true">&times;</span>
                              </button>
                            ) : null}
                            {seriesQuery.trim() ? (
                              <button
                                type="button"
                                onClick={() => setSeriesQuery("")}
                                className="inline-flex items-center gap-1.5 rounded-md border border-[#3D67B5] bg-[#1F232C] px-2.5 py-0.5 text-[11px] font-semibold text-[#8EB0EC] hover:border-[#5682D4]"
                              >
                                <span>Series: {seriesQuery.trim()}</span>
                                <span aria-hidden="true">&times;</span>
                              </button>
                            ) : null}
                          </div>
                        </div>

                        <div className="grid gap-2.5 sm:grid-cols-2">
                          {filteredCatalog.map((item) => (
                            <CharacterBannerTile
                              key={item.id}
                              character={item}
                              selected={pickedChar?.id === item.id}
                              onSelect={() => setPickedChar(item)}
                            />
                          ))}
                        </div>

                        {catalogHasMore ? (
                          <div className="flex justify-center pt-2">
                            <button
                              type="button"
                              onClick={handleLoadMoreAssignCatalog}
                              disabled={catalogLoadingMore}
                              className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-[#2B303C] bg-[#111318] px-5 py-2 text-xs font-semibold text-[#8EB0EC] transition-colors hover:border-[#5682D4] hover:bg-[#3D67B5] hover:text-white disabled:opacity-50"
                            >
                              {catalogLoadingMore ? "Memuat..." : "Muat Lebih Banyak"}
                            </button>
                          </div>
                        ) : null}
                      </div>

                      {/* Right 4 Cols: Attached Preview Pedestal */}
                      <aside className="flex flex-col items-center justify-between gap-4 border-t border-[#2B303C] bg-[#111318] p-5 sm:p-6 lg:col-span-4 lg:border-l lg:border-t-0">
                        <div className="flex w-full flex-col items-center">
                          {pickedChar ? (
                            <>
                              <RevealedIdentityCard
                                ownerName={
                                  assignTargetPlayer?.nickname ?? "Target"
                                }
                                character={pickedChar}
                                highlightSelected
                                inspectOnCardClick
                                onInspectFacts={(rect, sourceEl) =>
                                  setFactSheetTarget({
                                    character: pickedChar,
                                    originRect: rect ?? null,
                                    sourceEl: sourceEl ?? null,
                                  })
                                }
                                size="md"
                              />
                              <p className="mt-3.5 w-full rounded-lg border border-[#2B303C] bg-[#181B22] p-3 text-xs leading-relaxed text-[#B8BDC8]">
                                {pickedChar.factSheet}
                              </p>
                            </>
                          ) : null}
                        </div>

                        <button
                          type="button"
                          disabled={!pickedChar || actionBusy}
                          onClick={() =>
                            pickedChar &&
                            runAction({
                              type: "assign_character",
                              characterId: pickedChar.id,
                            })
                          }
                          className="min-h-[48px] w-full rounded-lg bg-[#CFA861] px-5 text-xs font-bold text-[#121318] transition-colors hover:bg-[#DFBF7D] disabled:opacity-50"
                        >
                          Segel Kartu Ini
                        </button>
                      </aside>
                    </div>
                  </article>
                )}
              </section>
            ) : null}

            {/* ==================== LIVE PLAYING (ZERO-SCROLL UNIFIED SPLIT ARENA) ==================== */}
            {state.room.status === "PLAYING" ? (
              <section className="space-y-4 pb-24 lg:pb-0">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#2B303C] bg-[#181B22] px-4 py-2.5">
                  <div>
                    <h1 className="font-display text-lg font-bold text-[#ECEAE4] sm:text-xl">
                      Meja Permainan{" "}
                      <span className="text-[#CFA861]">{normalizedCode}</span>
                    </h1>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#949BA8]">
                      <span>
                        {isPartyMode
                          ? `Mode ${gameModeLabel}`
                          : settings.rhythm === "turn-based"
                            ? "Turn-Based"
                            : "Free-Flow"}
                      </span>
                      {activeGameMode !== "impostor" &&
                      activeGameMode !== "trivia" ? (
                        <>
                          <span className="text-[#4A5366]">·</span>
                          <span>
                            Giliran:{" "}
                            <strong className="text-[#8EB0EC]">
                              {activeGameMode === "pokajan"
                                ? (state.pokajan?.seats[
                                    state.pokajan.activeSeatIndex
                                  ]?.nickname ?? "-")
                                : (activeTurnPlayer?.nickname ?? "-")}
                            </strong>
                            {activeGameMode !== "pokajan" &&
                            activeTurnPlayer &&
                            activeTurnPlayer.isOnline === false ? (
                              <span className="ml-1.5 rounded-md border border-[#5E4E2E] bg-[#2B2418] px-1.5 py-0.5 text-[10px] font-bold text-[#CFA861]">
                                AFK
                              </span>
                            ) : null}
                          </span>
                        </>
                      ) : null}
                      {isTurnBased &&
                      activeGameMode !== "impostor" &&
                      activeGameMode !== "trivia" &&
                      secondsRemaining !== null ? (
                        <>
                          <span className="text-[#4A5366]">·</span>
                          <span
                            className={`rounded-md border px-2 py-0.5 text-[11px] font-bold tabular-nums ${
                              secondsRemaining <= 10
                                ? "border-[#6E3843] bg-[#331F25] text-[#E68A95]"
                                : secondsRemaining <= 25
                                  ? "border-[#5E4E2E] bg-[#2B2418] text-[#CFA861]"
                                  : "border-[#2B303C] bg-[#111318] text-[#ECEAE4]"
                            }`}
                          >
                            {String(Math.floor(secondsRemaining / 60)).padStart(
                              2,
                              "0"
                            )}
                            :{String(secondsRemaining % 60).padStart(2, "0")}
                          </span>
                        </>
                      ) : null}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {!isPartyMode && isTurnBased && isMyTurn && meStillPlayable ? (
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={() => runAction({ type: "skip_turn" })}
                        className="min-h-[38px] rounded-lg border border-[#3D67B5] bg-[#1F232C] px-3.5 text-xs font-bold text-[#8EB0EC] transition-colors hover:bg-[#3D67B5] hover:text-white disabled:opacity-45"
                      >
                        Akhiri Giliran
                      </button>
                    ) : !isPartyMode && isTurnBased && state.isHost ? (
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={() => runAction({ type: "skip_turn" })}
                        className="min-h-[38px] rounded-lg border border-[#5E4E2E] bg-[#2B2418] px-3.5 text-xs font-bold text-[#CFA861] transition-colors hover:bg-[#CFA861] hover:text-[#121318] disabled:opacity-45"
                      >
                        Skip Giliran
                      </button>
                    ) : null}

                    {!isPartyMode && meStillPlayable ? (
                      confirmAction === "forfeit" ? (
                        <div className="flex items-center gap-1.5 rounded-lg border border-[#5E4E2E] bg-[#2B2418] p-1 pl-3">
                          <span className="text-[11px] font-semibold text-[#CFA861]">
                            Yakin menyerah?
                          </span>
                          <button
                            type="button"
                            disabled={actionBusy}
                            onClick={handleForfeit}
                            className="min-h-[30px] rounded-md bg-[#CFA861] px-3 text-[11px] font-bold text-[#121318] hover:bg-[#DFBF7D] disabled:opacity-50"
                          >
                            Ya
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmAction(null)}
                            className="min-h-[30px] rounded-md border border-[#2B303C] bg-[#181B22] px-2.5 text-[11px] font-semibold text-[#ECEAE4] hover:border-[#5682D4]"
                          >
                            Batal
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={actionBusy}
                          onClick={() => setConfirmAction("forfeit")}
                          className="min-h-[38px] rounded-lg border border-[#2B303C] bg-[#111318] px-3.5 text-xs font-semibold text-[#CFA861] transition-colors hover:border-[#CFA861] disabled:opacity-45"
                        >
                          Menyerah
                        </button>
                      )
                    ) : null}

                    {state.isHost ? (
                      confirmAction === "cancel_game" ? (
                        <div className="flex items-center gap-1.5 rounded-lg border border-[#6E3843] bg-[#331F25] p-1 pl-3">
                          <span className="text-[11px] font-semibold text-[#E68A95]">
                            Batalkan ronde?
                          </span>
                          <button
                            type="button"
                            disabled={actionBusy}
                            onClick={handleCancelGame}
                            className="min-h-[30px] rounded-md bg-[#D96B78] px-3 text-[11px] font-bold text-[#1A0D10] hover:bg-[#E68A95] disabled:opacity-50"
                          >
                            Ya
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmAction(null)}
                            className="min-h-[30px] rounded-md border border-[#2B303C] bg-[#181B22] px-2.5 text-[11px] font-semibold text-[#ECEAE4] hover:border-[#5682D4]"
                          >
                            Tidak
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={actionBusy}
                          onClick={() => setConfirmAction("cancel_game")}
                          className="min-h-[38px] rounded-lg border border-[#6E3843] bg-[#331F25] px-3.5 text-xs font-semibold text-[#E68A95] transition-colors hover:bg-[#D96B78] hover:text-[#1A0D10] disabled:opacity-45"
                        >
                          Batalkan Game
                        </button>
                      )
                    ) : null}
                  </div>
                </div>

                  {/* 16:9 Perspective Tabletop Arena */}
                <div
                  ref={tableStageRef}
                  className={`relative w-full overflow-hidden rounded-xl border border-[#2B303C] min-[600px]:aspect-[16/9] min-[600px]:max-h-[calc(100dvh-145px)] ${
                    tableFeltTheme === "emerald"
                      ? "table-felt-emerald"
                      : "table-felt-night"
                  }`}
                >
                  {/* Matte Broadcast Arch, Center Hexagon & Focus Arrow */}
                  <svg
                    viewBox="0 0 1280 720"
                    preserveAspectRatio="none"
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 hidden h-full w-full min-[600px]:block"
                  >
                    <defs>
                      <linearGradient id="liveWoodGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop
                          offset="0%"
                          stopColor={
                            tableFeltTheme === "emerald" ? "#1F232C" : "#181B22"
                          }
                        />
                        <stop
                          offset="55%"
                          stopColor={
                            tableFeltTheme === "emerald" ? "#111318" : "#0D1019"
                          }
                        />
                        <stop offset="100%" stopColor="#0D1019" />
                      </linearGradient>
                    </defs>
                    <path
                      d="M 0 0 L 1280 0 L 1280 104 L 1060 22 L 220 22 L 0 104 Z"
                      fill="url(#liveWoodGrad)"
                    />
                    <path
                      d="M 0 104 L 220 22 L 640 22"
                      fill="none"
                      stroke="rgba(86, 130, 212, 0.5)"
                      strokeWidth="2.5"
                    />
                    <path
                      d="M 640 22 L 1060 22 L 1280 104"
                      fill="none"
                      stroke="rgba(207, 168, 97, 0.45)"
                      strokeWidth="2.5"
                    />
                    <polygon
                      points="110,136 1170,136 1218,392 1170,646 110,646 62,392"
                      fill="none"
                      stroke="rgba(184, 189, 200, 0.1)"
                      strokeWidth="1.5"
                    />
                    <text
                      x="640"
                      y="244"
                      textAnchor="middle"
                      fill="rgba(236, 234, 228, 0.12)"
                      fontFamily="var(--font-display), sans-serif"
                      fontSize="20"
                      letterSpacing="7"
                    >
                      ISEKAI UNIVERSITY
                    </text>
                    <text
                      x="640"
                      y="514"
                      textAnchor="middle"
                      fill="rgba(142, 176, 236, 0.14)"
                      fontFamily="var(--font-sans), sans-serif"
                      fontSize="13"
                      fontWeight="700"
                      letterSpacing="5"
                    >
                      MEJA DEDUKSI IDENTITAS
                    </text>
                    <polygon
                      points="384,264 896,264 924,292 924,452 896,480 384,480 356,452 356,292"
                      fill="rgba(17, 19, 24, 0.85)"
                      stroke="rgba(61, 103, 181, 0.45)"
                      strokeWidth="2"
                    />
                    <polygon
                      points="394,274 886,274 912,300 912,444 886,470 394,470 368,444 368,300"
                      fill="none"
                      stroke="rgba(236, 234, 228, 0.06)"
                      strokeWidth="1"
                    />
                    <line
                      x1="924"
                      y1="296"
                      x2="924"
                      y2="448"
                      stroke={
                        isTurnBased && secondsRemaining !== null && secondsRemaining <= 10
                          ? "#D96B78"
                          : "#5682D4"
                      }
                      strokeWidth="4"
                      strokeLinecap="round"
                    />
                    {activeGameMode !== "pokajan" &&
                    activeGameMode !== "impostor" &&
                    activeGameMode !== "trivia" ? (
                      <CenterTurnArrowSvg
                        targetX={activeTurnCoord.x}
                        targetY={activeTurnCoord.y}
                      />
                    ) : null}
                  </svg>

                  {/* Top-Left & Top-Right Compact Table HUD */}
                  <div className="relative z-20 flex flex-wrap items-center justify-between gap-2 px-3.5 pt-3 min-[600px]:absolute min-[600px]:inset-x-4 min-[600px]:top-2.5 min-[600px]:p-0">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setTutorialOpen(true)}
                        aria-label="Buka panduan cara main"
                        className="flex h-9 w-9 items-center justify-center rounded-md border border-[#2B303C] bg-[#111318] text-xs font-bold text-[#8EB0EC] hover:border-[#5682D4] hover:text-[#ECEAE4]"
                      >
                        ?
                      </button>
                      <div
                        role="group"
                        aria-label="Tema permukaan arena"
                        className="inline-flex rounded-md border border-[#2B303C] bg-[#111318] p-0.5 text-[10px]"
                      >
                        <button
                          type="button"
                          aria-pressed={tableFeltTheme === "emerald"}
                          onClick={() => handleSelectTableFelt("emerald")}
                          className={`rounded-sm px-2.5 py-1 font-semibold ${
                            tableFeltTheme === "emerald"
                              ? "bg-[#3D67B5] text-white"
                              : "text-[#949BA8] hover:text-[#ECEAE4]"
                          }`}
                        >
                          Carbon
                        </button>
                        <button
                          type="button"
                          aria-pressed={tableFeltTheme === "night"}
                          onClick={() => handleSelectTableFelt("night")}
                          className={`rounded-sm px-2.5 py-1 font-semibold ${
                            tableFeltTheme === "night"
                              ? "border border-[#3D67B5] bg-[#1F232C] text-[#8EB0EC]"
                              : "text-[#949BA8] hover:text-[#ECEAE4]"
                          }`}
                        >
                          Cobalt
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {settings.tournamentThemeLabel ? (
                        <span className="rounded-md border border-[#5E4E2E] bg-[#2B2418] px-2.5 py-1 text-[11px] font-semibold text-[#CFA861]">
                          {settings.tournamentThemeLabel}
                        </span>
                      ) : null}
                      {settings.tabooMode && roomTabooWords.length > 0 ? (
                        <span className="rounded-md border border-[#6E3843] bg-[#331F25] px-2.5 py-1 text-[11px] font-semibold text-[#E68A95]">
                          Taboo: {roomTabooWords.join(" · ")}
                        </span>
                      ) : null}
                      {activeTurnPlayer ? (
                        <span className="rounded-md border border-[#2B303C] bg-[#111318] px-2.5 py-1 text-[11px] font-bold tabular-nums text-[#8EB0EC]">
                          Giliran: {activeTurnPlayer.nickname}
                          {isTurnBased && secondsRemaining !== null
                            ? ` · ${String(Math.floor(secondsRemaining / 60)).padStart(2, "0")}:${String(secondsRemaining % 60).padStart(2, "0")}`
                            : ""}
                        </span>
                      ) : null}
                    </div>
                  </div>

                  {/* Pokajan Mode 4-Seat Tabletop vs Party Modes vs Classic/Reverse/Draft Tabletop */}

                  {activeGameMode === "pokajan" && state.pokajan ? (
                    (() => {
                      const pk = state.pokajan;
                      const myIdx = Math.max(
                        0,
                        pk.seats.findIndex((s) => !s.isBot && s.seatId === me.id)
                      );
                      const bottomSeat = pk.seats[myIdx];
                      const leftSeat = pk.seats[(myIdx + 1) % 4];
                      const topSeat = pk.seats[(myIdx + 2) % 4];
                      const rightSeat = pk.seats[(myIdx + 3) % 4];
                      const isMyPokajanTurn = pk.activeSeatIndex === myIdx;
                      const canTsumo = Boolean(
                        isMyPokajanTurn &&
                          pk.turnPhase === "WAIT_DISCARD" &&
                          pk.myEval?.matched
                      );
                      const canCallPokajan = canTsumo || pk.canRon;
                      const activeYaku = pk.canRon ? pk.myRonEval : pk.myEval;
                      const glowUidSet = new Set(activeYaku?.yakuCardUids ?? []);
                      const sortedRanks = pk.seats
                        .map((s) => ({ seatId: s.seatId, coins: s.coins }))
                        .sort((a, b) => b.coins - a.coins);
                      const getRankLabel = (seatId: string) => {
                        const r = sortedRanks.findIndex((x) => x.seatId === seatId);
                        return r === 0 ? "1st" : r === 1 ? "2nd" : r === 2 ? "3rd" : "4th";
                      };

                      const renderFloatingBadge = (
                        seat: PokajanClientDTO["seats"][number],
                        seatIndex: number,
                        alignRight = false,
                        showDiscards = true
                      ) => {
                        const isSeatActive = pk.activeSeatIndex === seatIndex;
                        const rankLbl = getRankLabel(seat.seatId);
                        return (
                          <div
                            className={`flex flex-col gap-0.5 drop-shadow-[0_2px_6px_rgba(0,0,0,0.85)] ${
                              alignRight ? "items-end text-right" : "items-start"
                            }`}
                          >
                            <div className="flex items-center gap-1.5">
                              <span
                                className={`flex h-9 w-9 items-center justify-center rounded-full border-2 bg-[#161f36] text-xs font-black ${
                                  isSeatActive
                                    ? "border-[#F0C457] text-[#F0C457] shadow-[0_0_12px_rgba(240,196,87,0.65)]"
                                    : "border-white text-[#F6F3EC]"
                                }`}
                              >
                                {seat.nickname.slice(0, 2).toUpperCase()}
                              </span>
                              <span
                                className={`font-display text-lg font-black italic leading-none ${
                                  rankLbl === "1st"
                                    ? "text-[#ffe052]"
                                    : "text-[#a6e3ff]"
                                }`}
                              >
                                {rankLbl}
                              </span>
                            </div>
                            <span className="text-[11px] font-black text-[#F6F3EC]">
                              {seat.nickname}
                              {seat.isBot ? " · Bot" : ""}
                            </span>
                            <span className="flex items-center gap-1 text-sm font-black tabular-nums text-[#F6F3EC]">
                              <span className="inline-flex h-4 w-4 items-center justify-center rounded-full border border-[#fff3b0] bg-[#f0c457] text-[9px] font-black text-[#5c3200]">
                                P
                              </span>
                              {seat.coins}
                            </span>
                            {showDiscards && seat.discards.length > 0 ? (
                              <div className="mt-0.5 flex flex-wrap gap-1">
                                {seat.discards.slice(-5).map((d) => (
                                  <span
                                    key={d.uid}
                                    title={`${d.name} · ${d.series}`}
                                    className={`inline-flex h-6 w-5 items-center justify-center overflow-hidden rounded border border-white/85 bg-[#161f36] text-[8px] font-black ring-1 ${POKAJAN_COLOR_STYLES[d.color].ring}`}
                                  >
                                    {d.imageUrl ? (
                                      <img
                                        src={d.imageUrl}
                                        alt={d.name}
                                        className="h-full w-full object-cover object-top"
                                      />
                                    ) : (
                                      d.kanjiMark
                                    )}
                                  </span>
                                ))}
                              </div>
                            ) : null}
                          </div>
                        );
                      };

                      const renderCardBacks = (
                        count: number,
                        variant: "top" | "left" | "right"
                      ) => {
                        const cls =
                          variant === "left"
                            ? "[transform:perspective(460px)_rotateY(48deg)_skewY(-28deg)]"
                            : variant === "right"
                              ? "[transform:perspective(460px)_rotateY(-48deg)_skewY(28deg)]"
                              : "";
                        const sizeCls = "aspect-[734/1024] w-8";
                        return (
                          <div className={`flex items-center gap-0.5 ${cls}`}>
                            {Array.from({
                              length: Math.min(8, Math.max(0, count)),
                            }).map((_, idx) => (
                              <span
                                key={idx}
                                className={`relative ${sizeCls} shrink-0 overflow-hidden rounded-md border border-[#2B303C] bg-black shadow-md`}
                              >
                                <img
                                  src={cardBackImg.src}
                                  alt=""
                                  width={734}
                                  height={1024}
                                  draggable={false}
                                  className="absolute inset-0 h-full w-full object-cover"
                                />
                              </span>
                            ))}
                          </div>
                        );
                      };

                      return (
                        <div className="relative z-10 flex h-full flex-col justify-between gap-3 p-3.5 min-[600px]:absolute min-[600px]:inset-0 min-[600px]:p-5">
                          {/* Floating Watermark on Felt */}
                          <div
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-x-0 top-[20%] hidden text-center font-display text-5xl font-black italic tracking-widest text-black/15 min-[600px]:block [transform:rotate(180deg)]"
                          >
                            POKAJAN!
                          </div>
                          <div
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-x-0 bottom-[26%] hidden text-center font-display text-5xl font-black italic tracking-widest text-black/15 min-[600px]:block"
                          >
                            POKAJAN!
                          </div>

                          {/* Top Opponent Hand + Floating Badge */}
                          <div className="relative z-10 flex flex-wrap items-start justify-center gap-4 pt-1 min-[600px]:pt-3">
                            {topSeat
                              ? renderCardBacks(topSeat.handCount, "top")
                              : null}
                            {topSeat
                              ? renderFloatingBadge(
                                  topSeat,
                                  (myIdx + 2) % 4,
                                  false,
                                  false
                                )
                              : null}
                          </div>

                          {/* Middle Row: Left Badge + Cards | Center Oval Pit | Right Cards + Badge */}
                          <div className="relative z-10 grid grid-cols-1 items-center gap-3 min-[600px]:grid-cols-[190px_1fr_190px]">
                            <div className="flex items-center justify-between gap-2 min-[600px]:justify-start">
                              {leftSeat
                                ? renderFloatingBadge(leftSeat, (myIdx + 1) % 4)
                                : null}
                              {leftSeat
                                ? renderCardBacks(leftSeat.handCount, "left")
                                : null}
                            </div>

                            <div className="mx-auto flex w-full max-w-[460px] flex-col items-center gap-2">
                              {pk.lastCallBanner ? (
                                <div className="w-full rounded-2xl border-2 border-[#F0C457] bg-[#0a111e]/92 px-3 py-2 text-center shadow-2xl">
                                  <p className="font-display text-sm font-black italic text-[#F0C457]">
                                    POKAJAN! · {pk.lastCallBanner.winnerName}
                                  </p>
                                  <p className="text-[11px] font-bold text-[#41DFB3]">
                                    {pk.lastCallBanner.yakuName} · +{pk.lastCallBanner.totalScore} Koin
                                  </p>
                                </div>
                              ) : null}

                              <div className="grid w-full grid-cols-[74px_1fr_74px] items-center gap-3 rounded-full border-2 border-[#b9e060]/55 bg-black/30 px-5 py-3 shadow-inner">
                                <div className="flex flex-col items-center gap-1">
                                  <button
                                    type="button"
                                    disabled={
                                      actionBusy ||
                                      !isMyPokajanTurn ||
                                      pk.turnPhase !== "WAIT_DRAW"
                                    }
                                    onClick={() =>
                                      runAction({ type: "pokajan_draw" })
                                    }
                                    aria-label={`Tarik kartu dari dek Pokajan (sisa ${pk.deckCount})`}
                                    className={`relative aspect-[734/1024] w-14 overflow-hidden rounded-lg border-2 bg-black transition-all ${
                                      isMyPokajanTurn &&
                                      pk.turnPhase === "WAIT_DRAW"
                                        ? "animate-bounce border-[#F0C457] shadow-[0_0_20px_rgba(240,196,87,0.85)]"
                                        : "border-[#2B303C] opacity-90"
                                    }`}
                                  >
                                    <img
                                      src={cardBackImg.src}
                                      alt="Dek Pokajan"
                                      width={734}
                                      height={1024}
                                      draggable={false}
                                      className="absolute inset-0 h-full w-full object-cover"
                                    />
                                  </button>
                                  <span className="text-[11px] font-black text-[#F6F3EC] drop-shadow">
                                    Sisa {pk.deckCount}
                                  </span>
                                </div>

                                <div className="space-y-1">
                                  {pk.seriesList.map((sr, i) => (
                                    <div
                                      key={sr}
                                      className="flex items-center justify-between gap-2 rounded bg-black/35 px-2.5 py-0.5 text-[10px] font-extrabold text-[#F6F3EC]"
                                    >
                                      <span className="truncate">{sr}</span>
                                      <span className="text-[#F0C457]">
                                        S{i + 1}
                                      </span>
                                    </div>
                                  ))}
                                </div>

                                <div className="flex flex-col items-center gap-1">
                                  <div
                                    title={`Bonus Card: ${pk.bonusCharacter.name} (+100)`}
                                    className="relative aspect-[734/1024] w-14 overflow-hidden rounded-lg border-2 border-white bg-white shadow-lg"
                                  >
                                    {pk.bonusCharacter.imageUrl ? (
                                      <img
                                        src={pk.bonusCharacter.imageUrl}
                                        alt={pk.bonusCharacter.name}
                                        className="absolute inset-0 h-full w-full object-cover object-top"
                                      />
                                    ) : (
                                      <div className="absolute inset-0 flex h-full w-full items-center justify-center bg-[#161f36] font-display text-lg font-black text-[#41DFB3]">
                                        {pk.bonusCharacter.kanjiMark}
                                      </div>
                                    )}
                                    <span className="absolute left-0.5 top-0.5 rounded bg-white/90 px-1 text-[8px] font-black text-[#161f36]">
                                      +100
                                    </span>
                                  </div>
                                  <span className="text-[9px] font-black tracking-widest text-[#a8d994]">
                                    BONUS
                                  </span>
                                </div>
                              </div>

                              {pk.lastDiscard ? (
                                <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-[#0a101c]/85 px-3 py-1 text-[11px] font-bold text-[#F6F3EC]">
                                  <span>
                                    Buangan: {pk.lastDiscard.card.name}
                                  </span>
                                </div>
                              ) : null}
                              <p className="rounded-md border border-[#2B303C] bg-[#111318]/90 px-3 py-1 text-[11px] font-semibold text-[#CFA861]">
                                {pk.canRon
                                  ? "Peluang Ron! Klik POKAJAN! atau Lewati"
                                  : pk.turnPhase === "RON_WINDOW"
                                    ? "Menunggu pemain lain merespons Ron..."
                                    : isMyPokajanTurn &&
                                        pk.turnPhase === "WAIT_DRAW"
                                      ? "Giliranmu · Klik Dek untuk tarik kartu"
                                      : isMyPokajanTurn &&
                                          pk.turnPhase === "WAIT_DISCARD"
                                        ? canTsumo
                                          ? "Tsumo siap! Klik POKAJAN! atau buang 1 kartu"
                                          : "Giliranmu · Klik 1 kartu di tangan untuk dibuang"
                                        : `Menunggu giliran ${pk.seats[pk.activeSeatIndex]?.nickname ?? "pemain lain"}...`}
                              </p>
                            </div>

                            <div className="flex items-center justify-between gap-2 min-[600px]:justify-end">
                              {rightSeat
                                ? renderCardBacks(rightSeat.handCount, "right")
                                : null}
                              {rightSeat
                                ? renderFloatingBadge(
                                    rightSeat,
                                    (myIdx + 3) % 4,
                                    true
                                  )
                                : null}
                            </div>
                          </div>

                          {/* Bottom: Floating My Badge + Full-Art Hand Directly on Felt + Call Buttons */}
                          <div className="relative z-10 flex flex-wrap items-end justify-between gap-3 pb-1">
                            {bottomSeat
                              ? renderFloatingBadge(
                                  bottomSeat,
                                  myIdx,
                                  false,
                                  false
                                )
                              : null}

                            <div className="flex max-w-full flex-1 items-end justify-center gap-1 overflow-x-auto px-2 py-2">
                              {pk.myHand.map((card) => {
                                const cStyle = POKAJAN_COLOR_STYLES[card.color];
                                const canDiscard =
                                  isMyPokajanTurn &&
                                  pk.turnPhase === "WAIT_DISCARD" &&
                                  !actionBusy;
                                const isBonus =
                                  card.characterId === pk.bonusCharacter.id;
                                const isGlow = glowUidSet.has(card.uid);
                                return (
                                  <button
                                    key={card.uid}
                                    type="button"
                                    disabled={!canDiscard}
                                    onClick={() =>
                                      runAction({
                                        type: "pokajan_discard",
                                        cardUid: card.uid,
                                      })
                                    }
                                    className={`group relative aspect-[734/1024] w-[82px] shrink-0 overflow-hidden rounded-lg border-[3px] bg-white text-left shadow-xl transition-all sm:w-[90px] ${
                                      isGlow
                                        ? "border-[#ffe866] shadow-[0_0_18px_rgba(255,232,102,0.9)]"
                                        : canDiscard
                                          ? "cursor-pointer border-white hover:-translate-y-2.5 hover:border-[#F0C457]"
                                          : "cursor-default border-white"
                                    }`}
                                  >
                                    {card.imageUrl ? (
                                      <img
                                        src={card.imageUrl}
                                        alt={card.name}
                                        className="absolute inset-0 h-full w-full object-cover object-top"
                                      />
                                    ) : (
                                      <div className="absolute inset-0 flex h-full w-full items-center justify-center bg-[#161f36] font-display text-2xl font-black text-[#F0C457]">
                                        {card.kanjiMark}
                                      </div>
                                    )}
                                    <span
                                      className={`absolute left-1 top-1 rounded px-1 py-0.5 text-[8px] font-black uppercase ${cStyle.badge}`}
                                    >
                                      {cStyle.label}
                                    </span>
                                    {isBonus ? (
                                      <span className="absolute right-1 top-1 rounded bg-[#0D111C]/90 px-1 py-0.5 text-[8px] font-black text-[#41DFB3] ring-1 ring-[#41DFB3]/70">
                                        +100
                                      </span>
                                    ) : null}
                                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-white/95 via-white/85 to-transparent px-1.5 pb-1 pt-3">
                                      <p className="truncate text-[9px] font-black text-[#16243d]">
                                        {card.name}
                                      </p>
                                    </div>
                                  </button>
                                );
                              })}
                            </div>

                            <div className="flex flex-col items-end gap-1.5">
                              {pk.myTenpai?.isTenpai && !canCallPokajan ? (
                                <span
                                  title={`Menunggu: ${pk.myTenpai.waitingNames.join(", ")}`}
                                  className="rounded-lg border border-[#F0C457]/60 bg-[#0d111c]/90 px-2.5 py-1 text-[10px] font-black text-[#F0C457]"
                                >
                                  TENPAI · Tunggu {pk.myTenpai.waitingNames.slice(0, 2).join(" / ")}
                                </span>
                              ) : null}
                              {canCallPokajan ? (
                                <button
                                  type="button"
                                  disabled={actionBusy}
                                  onClick={() =>
                                    runAction({ type: "pokajan_call" })
                                  }
                                  className="min-h-[40px] animate-pulse rounded-xl border-2 border-white bg-gradient-to-r from-[#ffe259] to-[#ffa726] px-4 text-sm font-black italic text-[#261200] shadow-[0_0_24px_rgba(255,214,70,0.85)]"
                                >
                                  POKAJAN! · {activeYaku?.totalScore ?? 0}
                                </button>
                              ) : null}
                              {pk.canRon ? (
                                <button
                                  type="button"
                                  disabled={actionBusy}
                                  onClick={() =>
                                    runAction({ type: "pokajan_pass" })
                                  }
                                  className="min-h-[34px] rounded-full border border-white/40 bg-[#0d111c]/85 px-3 text-xs font-bold text-white hover:bg-white/20"
                                >
                                  Lewati
                                </button>
                              ) : null}
                            </div>
                          </div>
                        </div>
                      );
                    })()
                  ) : activeGameMode === "impostor" && state.impostor ? (
                    <ImpostorArenaPanel
                      data={state.impostor}
                      myPlayerId={me.id}
                      actionBusy={actionBusy}
                      onRunAction={runAction}
                    />
                  ) : activeGameMode === "trivia" && state.trivia ? (
                    <TriviaArenaPanel
                      data={state.trivia}
                      isHost={Boolean(state.isHost)}
                      actionBusy={actionBusy}
                      onRunAction={runAction}
                    />
                  ) : (
                    <>
                  {/* Perimeter Opponent Seats (Dedicated 2P..8P coordinates) */}
                  <div className="relative z-10 grid grid-cols-2 gap-3 p-3.5 min-[600px]:pointer-events-none min-[600px]:absolute min-[600px]:inset-0 min-[600px]:block min-[600px]:p-0">
                    {opponents.map((opp, idx) => {
                      const coord = seatFormation[idx] ?? seatFormation[0];
                      const isActive = opp.id === state.room.activeTurnPlayerId;
                      const oppOut =
                        opp.livesRemaining < 0 ||
                        (settings.maxLives > 0 && opp.livesRemaining <= 0);
                      const oppStatus: "active" | "solved" | "forfeit" | "eliminated" =
                        opp.finishedRank !== null
                          ? "solved"
                          : opp.livesRemaining < 0
                            ? "forfeit"
                            : settings.maxLives > 0 && opp.livesRemaining <= 0
                              ? "eliminated"
                              : "active";
                      const badgeBorder = isActive
                        ? "border-[#CFA861]"
                        : opp.finishedRank !== null
                          ? "border-[#5682D4]"
                          : oppOut
                            ? "border-[#6E3843]"
                            : "border-[#2B303C]";
                      const avatarBg = isActive
                        ? "bg-[#CFA861] text-[#121318]"
                        : opp.finishedRank !== null
                          ? "bg-[#3D67B5] text-white"
                          : "bg-[#1F232C] text-[#ECEAE4]";
                      const callout = state.callouts?.[opp.id];

                      return (
                        <div
                          key={opp.id}
                          style={{ left: `${coord.x}%`, top: `${coord.y}%` }}
                          className={`relative flex flex-col items-center gap-1 transition-all duration-300 min-[600px]:pointer-events-auto min-[600px]:absolute min-[600px]:-translate-x-1/2 min-[600px]:-translate-y-1/2 ${
                            isActive ? "z-20" : "z-10"
                          }`}
                        >
                          {isActive ? (
                            <TurnFocusArrow
                              className={
                                callout ? "-top-[54px]" : "-top-[32px]"
                              }
                            />
                          ) : null}
                          {callout ? (
                            <span className="absolute -top-7 z-30 whitespace-nowrap rounded-md bg-[#CFA861] px-2 py-0.5 text-[11px] font-bold text-[#121318]">
                              {callout.text}
                            </span>
                          ) : null}

                          <div
                            className={`flex items-center gap-1.5 rounded-md border bg-[#111318] py-0.5 pl-1 pr-2 transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${badgeBorder} ${
                              isActive
                                ? "-translate-y-1.5 ring-2 ring-[#CFA861]/60"
                                : ""
                            }`}
                          >
                            <span
                              className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-sm text-[10px] font-bold ${avatarBg}`}
                            >
                              {opp.nickname.charAt(0).toUpperCase()}
                            </span>
                            <span
                              className={`max-w-[74px] truncate text-[11px] font-bold ${
                                isActive
                                  ? "text-[#CFA861]"
                                  : opp.finishedRank !== null
                                    ? "text-[#8EB0EC]"
                                    : "text-[#ECEAE4]"
                              }`}
                            >
                              {opp.nickname}
                            </span>
                            <PixelHeartRow
                              lives={opp.livesRemaining}
                              maxLives={settings.maxLives}
                              sizePx={10}
                            />
                          </div>

                          <div className={`${coord.cardWidthClass} ${coord.tiltClass}`}>
                            <div
                              className={`relative transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                                isActive
                                  ? "-translate-y-1 scale-[1.09]"
                                  : "translate-y-0 scale-100"
                              }`}
                            >
                              {isActive ? <TurnCardAura /> : null}
                              {opp.character ? (
                                <RevealedIdentityCard
                                  ownerName={opp.nickname}
                                  assignedBy={opp.assignedBy ?? undefined}
                                  character={opp.character}
                                  isActiveTurn={isActive}
                                  finishedRank={opp.finishedRank ?? undefined}
                                  playerStatus={oppStatus}
                                  neutralIdleBorder
                                  hideOwnerHeader
                                  onInspectFacts={(rect, sourceEl) =>
                                    setFactSheetTarget({
                                      character: opp.character!,
                                      originRect: rect ?? null,
                                      sourceEl: sourceEl ?? null,
                                    })
                                  }
                                  size="xs"
                                />
                              ) : (
                                <SealedIdentityCard
                                  ownerName={opp.nickname}
                                  size="xs"
                                  hideHeader
                                />
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Center Interrogator Question & Votes */}
                  <div className="relative z-20 mx-3 my-2 rounded-lg border border-[#2B303C] bg-[#111318] p-3 text-center min-[600px]:absolute min-[600px]:left-1/2 min-[600px]:top-[51.5%] min-[600px]:m-0 min-[600px]:w-[41%] min-[600px]:-translate-x-1/2 min-[600px]:-translate-y-1/2 min-[600px]:border-0 min-[600px]:bg-transparent min-[600px]:p-0">
                    <div className="flex items-center justify-center gap-2 text-[11px] font-semibold">
                      <span className="text-[#CFA861]">Pertanyaan Meja</span>
                      {latestQuestion ? (
                        <>
                          <span className="text-[#4A5366]" aria-hidden="true">
                            ·
                          </span>
                          <span className="tabular-nums text-[#8EB0EC]">
                            {Object.keys(latestQuestion.votes).length}/
                            {activeGameMode === "reverse"
                              ? 1
                              : Math.max(1, players.length - 1)}{" "}
                            dijawab
                          </span>
                        </>
                      ) : null}
                    </div>

                    {latestQuestion ? (
                      <>
                        <p className="mt-1 text-xs font-bold leading-snug text-[#ECEAE4] sm:text-sm">
                          {latestQuestion.senderName}: &ldquo;
                          {latestQuestion.body}&rdquo;
                        </p>

                        {canVoteCurrentQuestion ? (
                          <div className="mt-2.5 flex flex-wrap justify-center gap-1.5">
                            {(
                              [
                                "Ya",
                                "Mendekati",
                                "Tidak",
                                "Tidak Tahu",
                              ] as QuickAnswer[]
                            ).map((choice) => {
                              const picked =
                                latestQuestion.votes[me.id] === choice;
                              const tally = countVotes(
                                latestQuestion.votes,
                                choice
                              );
                              return (
                                <button
                                  key={choice}
                                  type="button"
                                  onClick={() =>
                                    runAction({
                                      type: "vote_message",
                                      messageId: latestQuestion.id,
                                      vote: choice,
                                    })
                                  }
                                  className={`min-h-[36px] rounded-md border px-2.5 text-[11px] font-semibold transition-colors ${
                                    picked
                                      ? "border-[#5682D4] bg-[#3D67B5] text-white"
                                      : "border-[#2B303C] bg-[#181B22] text-[#ECEAE4] hover:border-[#5682D4] hover:bg-[#1F232C]"
                                  }`}
                                >
                                  {choice}
                                  {tally > 0 ? ` · ${tally}` : ""}
                                </button>
                              );
                            })}
                          </div>
                        ) : (
                          <div className="mt-2 flex flex-wrap justify-center gap-1.5 text-[11px] font-semibold tabular-nums">
                            {(
                              [
                                {
                                  key: "Ya" as const,
                                  cls: "bg-[#1F232C] text-[#8EB0EC] border-[#3D67B5]",
                                },
                                {
                                  key: "Mendekati" as const,
                                  cls: "bg-[#2B2418] text-[#CFA861] border-[#5E4E2E]",
                                },
                                {
                                  key: "Tidak" as const,
                                  cls: "bg-[#331F25] text-[#E68A95] border-[#6E3843]",
                                },
                                {
                                  key: "Tidak Tahu" as const,
                                  cls: "bg-[#181B22] text-[#B8BDC8] border-[#2B303C]",
                                },
                              ] as const
                            ).map((opt) => {
                              const cnt = countVotes(
                                latestQuestion.votes,
                                opt.key
                              );
                              return (
                                <span
                                  key={opt.key}
                                  className={`rounded-md border px-2 py-0.5 ${opt.cls} ${
                                    cnt === 0 ? "opacity-55" : ""
                                  }`}
                                >
                                  {opt.key} · {cnt}
                                </span>
                              );
                            })}
                          </div>
                        )}
                      </>
                    ) : (
                      <p className="mt-1.5 text-xs text-[#949BA8]">
                        Belum ada pertanyaan. Klik Tanya-Jawab di kiri bawah untuk
                        mulai bertanya.
                      </p>
                    )}
                  </div>

                  {/* Bottom Local Player HUD */}
                  <div className="relative z-20 flex flex-col gap-2.5 p-3.5 min-[600px]:absolute min-[600px]:inset-x-4 min-[600px]:bottom-3 min-[600px]:flex-row min-[600px]:items-end min-[600px]:justify-between min-[600px]:p-0">
                    {/* Bottom-Left: Profile + Pixel Hearts + Drawers */}
                    <div className="space-y-2">
                      <div className="relative flex items-center gap-2.5">
                        {state.callouts?.[me.id] ? (
                          <span className="absolute -top-8 left-0 z-30 whitespace-nowrap rounded-md bg-[#CFA861] px-2.5 py-0.5 text-xs font-bold text-[#121318]">
                            {state.callouts[me.id].text}
                          </span>
                        ) : null}
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#CFA861] bg-[#CFA861] text-sm font-bold text-[#121318]">
                          {me.nickname.charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="font-display text-sm font-bold leading-tight text-[#ECEAE4]">
                              {me.nickname}
                            </span>
                            {me.finishedRank ? (
                              <span className="rounded-sm bg-[#3D67B5] px-1.5 py-0.5 text-[10px] font-bold text-white">
                                #{me.finishedRank}
                              </span>
                            ) : null}
                          </div>
                          <div className="mt-0.5">
                            <PixelHeartRow
                              lives={me.livesRemaining}
                              maxLives={settings.maxLives}
                              sizePx={13}
                            />
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          data-drawer-toggle="true"
                          onClick={() =>
                            setArenaDrawer((prev) =>
                              prev === "qa" ? null : "qa"
                            )
                          }
                          className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors ${
                            arenaDrawer === "qa"
                              ? "border-[#3D67B5] bg-[#3D67B5] text-white"
                              : "border-[#2B303C] bg-[#111318] text-[#ECEAE4] hover:border-[#4A5366]"
                          }`}
                        >
                          <span>Tanya-Jawab</span>
                          <span className="rounded-sm bg-[#D96B78] px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-[#121318]">
                            {officialMessages.length}
                          </span>
                        </button>
                        <button
                          type="button"
                          data-drawer-toggle="true"
                          onClick={() =>
                            setArenaDrawer((prev) =>
                              prev === "chat" ? null : "chat"
                            )
                          }
                          className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors ${
                            arenaDrawer === "chat"
                              ? "border-[#5682D4] bg-[#3D67B5] text-white"
                              : "border-[#3D67B5] bg-[#111318] text-[#8EB0EC] hover:bg-[#1F232C]"
                          }`}
                        >
                          <span>Live Chat</span>
                          <span className="rounded-sm border border-[#3D67B5] bg-[#1F232C] px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-[#8EB0EC]">
                            {liveChatMessages.length}
                          </span>
                        </button>
                        <button
                          type="button"
                          data-drawer-toggle="true"
                          onClick={() =>
                            setArenaDrawer((prev) =>
                              prev === "notes" ? null : "notes"
                            )
                          }
                          className={`inline-flex min-h-[38px] items-center rounded-lg border px-2.5 text-xs font-semibold transition-colors ${
                            arenaDrawer === "notes"
                              ? "border-[#CFA861] bg-[#CFA861] text-[#121318]"
                              : "border-[#2B303C] bg-[#111318] text-[#B8BDC8] hover:border-[#CFA861]"
                          }`}
                        >
                          Catatan
                        </button>
                      </div>
                    </div>

                    {/* Center-Bottom: 3D Flip Local Card + Card-Only Impact + Inline Guess */}
                    {isMeResponder ? (
                      <div className="flex items-center gap-3 rounded-lg border border-[#3D67B5] bg-[#111318] p-2.5">
                        {state.reverseSecretCharacter ? (
                          <div className="w-[74px] shrink-0">
                            <RevealedIdentityCard
                              ownerName="Target"
                              character={state.reverseSecretCharacter}
                              highlightSelected
                              hideOwnerHeader
                              onInspectFacts={(rect, sourceEl) =>
                                setFactSheetTarget({
                                  character: state.reverseSecretCharacter!,
                                  originRect: rect ?? null,
                                  sourceEl: sourceEl ?? null,
                                })
                              }
                              size="xs"
                            />
                          </div>
                        ) : null}
                        <div className="max-w-[260px] text-xs">
                          <span className="inline-block rounded-md border border-[#3D67B5] bg-[#1F232C] px-2 py-0.5 text-[10px] font-bold text-[#8EB0EC]">
                            Pemegang Kartu Rahasia
                          </span>
                          <p className="mt-1 font-semibold text-[#ECEAE4]">
                            Jawab pertanyaan penebak lewat tombol di tengah meja.
                          </p>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-end gap-2.5">
                        <div className="card-flip-scene relative w-[78px] shrink-0 sm:w-[84px]">
                          {isMyTurn && isTurnBased && meStillPlayable ? (
                            <TurnFocusArrow
                              label="Giliranmu"
                              className="-top-[48px]"
                            />
                          ) : null}
                          <div
                            className={`relative transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                              isMyTurn && isTurnBased && meStillPlayable
                                ? "-translate-y-1.5 scale-[1.08]"
                                : "translate-y-0 scale-100"
                            }`}
                          >
                            {isMyTurn && isTurnBased && meStillPlayable ? (
                              <TurnCardAura />
                            ) : null}
                            {justSolvedImpact ? (
                              <div
                                aria-hidden="true"
                                className="animate-impact-wave pointer-events-none absolute inset-0 z-10 rounded-xl border-4 border-[#5682D4]"
                              />
                            ) : null}
                            <div
                              className={`card-flip-inner grid ${
                                me.character ? "is-revealed" : ""
                              }`}
                            >
                              <div
                                className={`card-flip-face col-start-1 row-start-1 ${
                                  me.character ? "pointer-events-none" : ""
                                }`}
                              >
                                <SealedIdentityCard
                                  ownerName={me.nickname}
                                  size="xs"
                                  hideHeader
                                />
                              </div>
                              <div
                                className={`card-flip-face card-flip-back col-start-1 row-start-1 ${
                                  !me.character ? "pointer-events-none" : ""
                                }`}
                              >
                                {me.character ? (
                                  <div
                                    className={
                                      justSolvedImpact ? "animate-stamp-slam" : ""
                                    }
                                  >
                                    <RevealedIdentityCard
                                      ownerName={me.nickname}
                                      character={me.character}
                                      finishedRank={me.finishedRank ?? undefined}
                                      highlightSelected
                                      hideOwnerHeader
                                      onInspectFacts={(rect, sourceEl) =>
                                        setFactSheetTarget({
                                          character: me.character!,
                                          originRect: rect ?? null,
                                          sourceEl: sourceEl ?? null,
                                        })
                                      }
                                      size="xs"
                                    />
                                  </div>
                                ) : null}
                              </div>
                            </div>
                          </div>
                        </div>

                        <form
                          onSubmit={handleSubmitGuess}
                          className="flex-1 rounded-xl border border-[#2B303C] bg-[#111318] p-2.5 min-[600px]:w-[310px]"
                        >
                          <div className="mb-1 flex items-center justify-between gap-2 text-[11px] font-semibold">
                            <label
                              htmlFor="live-guess-input"
                              className="text-[#ECEAE4]"
                            >
                              Tebak Karaktermu
                            </label>
                            <button
                              type="button"
                              disabled={
                                actionBusy || !meStillPlayable || Boolean(state.myHint)
                              }
                              onClick={handleRequestHint}
                              className="rounded-md border border-[#5E4E2E] bg-[#2B2418] px-2 py-0.5 text-[10px] font-semibold text-[#CFA861] hover:bg-[#CFA861] hover:text-[#121318] disabled:opacity-55"
                            >
                              {state.myHint ? "Hint Terbuka" : "1x Hint Trait"}
                            </button>
                          </div>
                          <div className="flex gap-1.5">
                            <input
                              id="live-guess-input"
                              type="text"
                              disabled={!meStillPlayable}
                              value={guessInput}
                              onChange={(e) => setGuessInput(e.target.value)}
                              placeholder={
                                meForfeited
                                  ? "Kamu menyerah"
                                  : "Ketik nama karakter..."
                              }
                              className="min-h-[38px] min-w-0 flex-1 rounded-lg border border-[#2B303C] bg-[#181B22] px-2.5 text-xs text-[#ECEAE4] placeholder:text-[#949BA8] focus:border-[#5682D4] focus:outline-none disabled:opacity-45"
                            />
                            <button
                              type="submit"
                              disabled={actionBusy || !meStillPlayable}
                              className="min-h-[38px] shrink-0 rounded-lg bg-[#CFA861] px-3.5 text-xs font-bold text-[#121318] transition-colors hover:bg-[#DFBF7D] disabled:opacity-45"
                            >
                              Tebak
                            </button>
                          </div>
                          {state.myHint ? (
                            <p className="mt-1.5 rounded-md border border-[#5E4E2E] bg-[#2B2418] px-2 py-1 text-[11px] font-semibold text-[#CFA861]">
                              {state.myHint}
                            </p>
                          ) : null}
                          {guessFeedback ? (
                            <p
                              role="status"
                              className={`mt-1.5 rounded-md border px-2 py-1 text-[11px] font-semibold ${
                                guessFeedback.tone === "success"
                                  ? "border-[#3D67B5] bg-[#1F232C] text-[#8EB0EC]"
                                  : "border-[#6E3843] bg-[#331F25] text-[#E68A95]"
                              }`}
                            >
                              {guessFeedback.text}
                            </p>
                          ) : null}
                        </form>
                      </div>
                    )}

                    {/* Bottom-Right: Quick Table Callouts */}
                    <div
                      role="group"
                      aria-label="Reaksi cepat di meja"
                      className="flex flex-wrap items-center gap-1 min-[600px]:justify-end"
                    >
                      {(["Sus", "Hampir!", "Waduh", "GG"] as const).map(
                        (label) => (
                          <button
                            key={label}
                            type="button"
                            disabled={actionBusy}
                            onClick={() =>
                              runAction({ type: "send_callout", callout: label })
                            }
                            className="min-h-[36px] rounded-md border border-[#2B303C] bg-[#111318] px-2.5 text-[11px] font-semibold text-[#ECEAE4] hover:border-[#CFA861] disabled:opacity-50"
                          >
                            {label}
                          </button>
                        )
                      )}
                    </div>
                  </div>
                    </>
                  )}

                  {/* Animated Slide-Up Drawer (Tanya-Jawab / Live Chat / Catatan) */}
                  <TabletopDrawer<"qa" | "chat" | "notes">
                    activeKey={arenaDrawer}
                    onClose={() => setArenaDrawer(null)}
                    getTitle={(key) =>
                      key === "qa"
                        ? "Tanya-Jawab Resmi"
                        : key === "chat"
                          ? "Live Chat Meja"
                          : "Catatan Deduksi"
                    }
                    className="absolute bottom-20 left-3 right-3 z-30 flex max-h-[calc(100%-108px)] max-w-md flex-col rounded-xl border border-[#2B303C] bg-[#181B22] p-3.5"
                    renderContent={(key) =>
                      key === "qa" ? (
                        <div className="space-y-2.5">
                          <ul className="max-h-52 space-y-1.5 overflow-y-auto pr-1 text-xs">
                            {officialMessages.length === 0 ? (
                              <li className="rounded-lg bg-[#111318] p-2.5 text-[#949BA8]">
                                Belum ada pertanyaan di meja ini.
                              </li>
                            ) : (
                              officialMessages.map((m) => (
                                <li
                                  key={m.id}
                                  className="rounded-lg bg-[#111318] px-2.5 py-1.5"
                                >
                                  <span className="font-semibold text-[#CFA861]">
                                    {m.senderName}:{" "}
                                  </span>
                                  <span className="text-[#ECEAE4]">{m.body}</span>
                                </li>
                              ))
                            )}
                          </ul>
                          {tabooNotice ? (
                            <p
                              role="alert"
                              className="rounded-lg border border-[#6E3843] bg-[#331F25] px-2.5 py-1.5 text-[11px] font-semibold text-[#E68A95]"
                            >
                              {tabooNotice}
                            </p>
                          ) : null}
                          <form
                            onSubmit={handleAskQuestion}
                            className="flex gap-1.5"
                          >
                            <label htmlFor="live-ask-input" className="sr-only">
                              Ajukan pertanyaan resmi
                            </label>
                            <input
                              id="live-ask-input"
                              type="text"
                              disabled={!canChatQuestion}
                              value={questionInput}
                              onChange={(e) => setQuestionInput(e.target.value)}
                              placeholder={
                                !meStillPlayable
                                  ? "Ronde kamu sudah selesai"
                                  : !canChatQuestion
                                    ? `Menunggu giliran ${activeTurnPlayer?.nickname ?? "..."}`
                                    : "Tulis pertanyaan..."
                              }
                              className="min-h-[40px] min-w-0 flex-1 rounded-lg border border-[#2B303C] bg-[#111318] px-3 text-xs text-[#ECEAE4] focus:border-[#5682D4] focus:outline-none disabled:opacity-45"
                            />
                            <button
                              type="submit"
                              disabled={actionBusy || !canChatQuestion}
                              className="min-h-[40px] shrink-0 rounded-lg bg-[#CFA861] px-3.5 text-xs font-bold text-[#121318] disabled:opacity-45"
                            >
                              Kirim
                            </button>
                          </form>
                        </div>
                      ) : key === "chat" ? (
                        <div className="space-y-2.5">
                          <ul className="max-h-52 space-y-1.5 overflow-y-auto pr-1 text-xs">
                            {liveChatMessages.length === 0 ? (
                              <li className="rounded-lg bg-[#111318] p-2.5 text-[#949BA8]">
                                Belum ada obrolan santai. Sapa teman semeja!
                              </li>
                            ) : (
                              liveChatMessages.map((m) => (
                                <li
                                  key={m.id}
                                  className="rounded-lg bg-[#111318] px-2.5 py-1.5"
                                >
                                  <span className="font-semibold text-[#8EB0EC]">
                                    {m.senderName}:{" "}
                                  </span>
                                  <span className="text-[#ECEAE4]">{m.body}</span>
                                </li>
                              ))
                            )}
                          </ul>
                          <form
                            onSubmit={handleSendChat}
                            className="flex gap-1.5"
                          >
                            <label htmlFor="live-chat-input" className="sr-only">
                              Kirim pesan live chat
                            </label>
                            <input
                              id="live-chat-input"
                              type="text"
                              maxLength={160}
                              value={chatInput}
                              onChange={(e) => setChatInput(e.target.value)}
                              placeholder="Ngobrol bebas di meja..."
                              className="min-h-[40px] min-w-0 flex-1 rounded-lg border border-[#2B303C] bg-[#111318] px-3 text-xs text-[#ECEAE4] focus:border-[#5682D4] focus:outline-none"
                            />
                            <button
                              type="submit"
                              disabled={actionBusy || !chatInput.trim()}
                              className="min-h-[40px] shrink-0 rounded-lg bg-[#3D67B5] px-3.5 text-xs font-bold text-white disabled:opacity-45"
                            >
                              Kirim
                            </button>
                          </form>
                        </div>
                      ) : (
                        <div className="space-y-2">
                          <div className="flex flex-wrap gap-1.5">
                            {[
                              "Anime",
                              "Game",
                              "VTuber",
                              "Rambut Terang",
                              "Rambut Gelap",
                              "Senjata",
                            ].map((tag) => (
                              <button
                                key={tag}
                                type="button"
                                onClick={() =>
                                  setNotes((prev) =>
                                    prev ? `${prev} · ${tag}` : tag
                                  )
                                }
                                className="rounded-md border border-[#2B303C] bg-[#111318] px-2 py-1 text-[11px] font-semibold text-[#ECEAE4] hover:border-[#CFA861]"
                              >
                                + {tag}
                              </button>
                            ))}
                          </div>
                          <label htmlFor="live-notes" className="sr-only">
                            Catatan Pribadi
                          </label>
                          <textarea
                            id="live-notes"
                            rows={4}
                            value={notes}
                            onChange={(e) => setNotes(e.target.value)}
                            placeholder="Catat petunjuk yang sudah kamu temukan..."
                            className="w-full resize-none rounded-lg border border-[#2B303C] bg-[#111318] p-2.5 text-xs leading-relaxed text-[#ECEAE4] focus:border-[#CFA861] focus:outline-none"
                          />
                        </div>
                      )
                    }
                  />

                  {/* Portrait Mobile Rotate Prompt Overlay */}
                  {isNarrowPortrait && !portraitDismissed ? (
                    <div className="absolute inset-0 z-40 flex flex-col items-center justify-center bg-[#06080D]/92 p-6 text-center">
                      <div className="max-w-xs space-y-3.5 rounded-xl border border-[#5E4E2E] bg-[#181B22] p-5">
                        <div className="mx-auto flex h-12 w-18 items-center justify-center rounded-lg border border-[#CFA861] bg-[#111318] text-xs font-bold text-[#CFA861]">
                          16:9
                        </div>
                        <h2 className="font-display text-lg font-bold text-[#ECEAE4]">
                          Putar HP ke Mode Horizontal
                        </h2>
                        <p className="text-xs leading-relaxed text-[#B8BDC8]">
                          Meja 2 sampai 8 pemain dirancang untuk layar landscape agar posisi seluruh kursi dan kartu tetap lega.
                        </p>
                        <div className="space-y-2 pt-1">
                          <button
                            type="button"
                            onClick={handleEnterFullscreenLandscape}
                            className="min-h-[44px] w-full rounded-lg bg-[#CFA861] px-4 text-xs font-bold text-[#121318] hover:bg-[#DFBF7D]"
                          >
                            Masuk Fullscreen Landscape
                          </button>
                          <button
                            type="button"
                            onClick={() => setPortraitDismissed(true)}
                            className="min-h-[42px] w-full rounded-lg border border-[#2B303C] bg-[#111318] px-4 text-xs font-semibold text-[#ECEAE4] hover:border-[#4A5366]"
                          >
                            Tetap Lanjut di Portrait
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : null}
                </div>
              </section>
            ) : null}

            {/* ==================== LIVE FINISHED (REVEAL) ==================== */}
            {state.room.status === "FINISHED" ? (
              <section className="mx-auto max-w-4xl space-y-8">
                <div className="text-center">
                  <h1 className="font-display text-3xl font-bold tracking-tight text-[#ECEAE4] sm:text-4xl">
                    Ronde Selesai!{" "}
                    <span className="text-[#8EB0EC]">Semua Segel Dibuka</span>
                  </h1>
                  {awardedPointsBanner !== null ? (
                    <p
                      className={`mt-2 text-xs font-semibold ${
                        awardedPointsBanner > 0
                          ? "text-[#8EB0EC]"
                          : "text-[#CFA861]"
                      }`}
                    >
                      {awardedPointsBanner > 0
                        ? `+${awardedPointsBanner} pt telah disimpan ke Leaderboard Musim Ini!`
                        : unrankedReasonBanner ??
                          "Login Discord agar kemenangan berikutnya tercatat ke Leaderboard."}
                    </p>
                  ) : null}
                </div>

                {me.character ? (
                  <div className="mx-auto flex max-w-sm flex-col items-center space-y-4">
                    <div className="card-flip-scene">
                      <div
                        className={`card-flip-inner grid ${
                          isCardFlipped ? "is-revealed" : ""
                        }`}
                      >
                        <div
                          className={`card-flip-face col-start-1 row-start-1 flex justify-center ${
                            isCardFlipped ? "pointer-events-none" : ""
                          }`}
                        >
                          <SealedIdentityCard ownerName={me.nickname} size="lg" />
                        </div>
                        <div
                          className={`card-flip-face card-flip-back col-start-1 row-start-1 flex justify-center ${
                            !isCardFlipped ? "pointer-events-none" : ""
                          }`}
                        >
                          <RevealedIdentityCard
                            ownerName={`${me.nickname} (Kartumu)`}
                            assignedBy={me.assignedBy ?? undefined}
                            character={me.character}
                            highlightSelected
                            inspectOnCardClick
                            onInspectFacts={(rect, sourceEl) =>
                              setFactSheetTarget({
                                character: me.character!,
                                originRect: rect ?? null,
                                sourceEl: sourceEl ?? null,
                              })
                            }
                            size="lg"
                          />
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsCardFlipped((p) => !p)}
                      className="min-h-[42px] rounded-lg border border-[#2B303C] bg-[#181B22] px-5 text-xs font-semibold text-[#ECEAE4] transition-colors hover:border-[#4A5366] hover:bg-[#1F232C]"
                    >
                      {isCardFlipped ? "Balik ke ???" : "Buka Segel"}
                    </button>
                  </div>
                ) : null}

                <div className="rounded-xl border border-[#2B303C] bg-[#181B22] p-6">
                  {activeGameMode === "impostor" || activeGameMode === "trivia" ? (
                    <PartyFinishedSummary
                      impostor={activeGameMode === "impostor" ? state.impostor : null}
                      trivia={activeGameMode === "trivia" ? state.trivia : null}
                    />
                  ) : null}

                  {activeGameMode === "pokajan" && state.pokajan ? (
                    <div className="mb-6 space-y-3">
                      <h2 className="font-display text-lg font-bold text-[#CFA861]">
                        Klasemen Akhir Pokajan
                      </h2>
                      <div className="grid gap-2.5 sm:grid-cols-2">
                        {state.pokajan.seats
                          .slice()
                          .sort((a, b) => b.coins - a.coins)
                          .map((seat, idx) => (
                            <div
                              key={seat.seatId}
                              className="flex items-center justify-between rounded-lg border border-[#2B303C] bg-[#111318] px-4 py-3"
                            >
                              <span className="text-sm font-bold text-[#ECEAE4]">
                                #{idx + 1} · {seat.nickname}
                                {seat.isBot ? " · Bot" : ""}
                              </span>
                              <span className="rounded-md border border-[#5E4E2E] bg-[#2B2418] px-3 py-1 text-xs font-bold tabular-nums text-[#CFA861]">
                                {seat.coins} Koin
                              </span>
                            </div>
                          ))}
                      </div>
                    </div>
                  ) : null}

                  {activeGameMode === "draft" &&
                  (state.draftStandings ?? []).length > 0 ? (
                    <div className="mb-6 space-y-3">
                      <h2 className="font-display text-lg font-bold text-[#CFA861]">
                        Klasemen Akhir Draft Battle
                      </h2>
                      <div className="space-y-3">
                        {(state.draftStandings ?? []).map((st) => (
                          <div
                            key={st.playerId}
                            className="rounded-lg border border-[#2B303C] bg-[#111318] p-4"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div>
                                <span className="text-sm font-bold text-[#CFA861]">
                                  Juara #{st.rank} · {st.nickname}
                                </span>
                                <p className="text-xs text-[#949BA8]">
                                  Dasar {st.baseScore} + {st.synergyLabel} + Counter {st.counterBonus}
                                </p>
                              </div>
                              <span className="rounded-md border border-[#3D67B5] bg-[#1F232C] px-3 py-1 text-sm font-bold tabular-nums text-[#8EB0EC]">
                                {st.totalScore} Skor
                              </span>
                            </div>
                            <div className="mt-3 grid gap-2 sm:grid-cols-3">
                              {st.cards.map((c, idx) => (
                                <div
                                  key={c.id}
                                  className="rounded-md border border-[#2B303C] bg-[#181B22] px-3 py-2 text-xs"
                                >
                                  <div className="font-bold text-[#ECEAE4]">
                                    {idx === 0 ? `Kapten: ${c.name}` : c.name}
                                  </div>
                                  <div className="text-[11px] tabular-nums text-[#949BA8]">
                                    {c.origin} · RT {c.previewRating}
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : null}

                  <h2 className="font-display text-lg font-bold text-[#ECEAE4]">
                    Hasil Seluruh Pemain ({players.length} Peserta)
                  </h2>
                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    {players.map((p) => (
                      <div
                        key={p.id}
                        className="rounded-lg border border-[#2B303C] bg-[#111318] p-4"
                      >
                        <p className="text-xs font-semibold text-[#CFA861]">
                          {p.nickname}
                          {p.finishedRank
                            ? ` · Juara #${p.finishedRank}`
                            : p.livesRemaining < 0
                              ? " · Menyerah"
                              : ""}
                        </p>
                        <p className="mt-1 font-display text-lg font-bold text-[#ECEAE4]">
                          {p.character?.name ?? "-"}
                        </p>
                        <p className="text-xs text-[#949BA8]">
                          {p.character
                            ? `${p.character.mediaType} · ${p.character.origin}`
                            : ""}
                        </p>
                      </div>
                    ))}
                  </div>

                  <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap gap-3">
                      {state.isHost && !settings.tournamentId ? (
                        <button
                          type="button"
                          onClick={() => {
                            setDraftBattlePickIds([]);
                            void runAction({ type: "rematch" });
                          }}
                          className="min-h-[46px] rounded-lg bg-[#CFA861] px-6 text-xs font-bold text-[#121318] hover:bg-[#DFBF7D]"
                        >
                          Main Ronde Baru
                        </button>
                      ) : null}
                      {settings.tournamentId ? (
                        <Link
                          href="/tournaments"
                          className="inline-flex min-h-[46px] items-center rounded-lg bg-[#CFA861] px-6 text-xs font-bold text-[#121318] hover:bg-[#DFBF7D]"
                        >
                          Kembali ke Bracket Turnamen
                        </Link>
                      ) : null}
                      <Link
                        href="/"
                        className="inline-flex min-h-[46px] items-center rounded-lg border border-[#2B303C] bg-[#111318] px-6 text-xs font-semibold text-[#ECEAE4] hover:border-[#4A5366] hover:bg-[#1F232C]"
                      >
                        Kembali ke Beranda
                      </Link>
                    </div>

                    <ShareResultButton
                      spec={{
                        modeLabel: `Room ${normalizedCode} · Mode ${gameModeLabel}`,
                        headline: me.finishedRank
                          ? `${me.nickname} · Juara #${me.finishedRank}`
                          : `${me.nickname} · Ronde Selesai`,
                        subline: me.character
                          ? `Identitas: ${me.character.name} · ${me.character.origin}`
                          : `Total ${players.length} Pemain di Meja`,
                        stats: [
                          {
                            label: "Peringkat",
                            value: me.finishedRank
                              ? `#${me.finishedRank}`
                              : "Selesai",
                          },
                          {
                            label: "Pemain",
                            value: `${players.length} Orang`,
                          },
                          {
                            label: "Mode",
                            value: gameModeLabel,
                          },
                        ],
                        shareText: [
                          `Isekai University · Room ${normalizedCode}`,
                          me.finishedRank
                            ? `${me.nickname} meraih Juara #${me.finishedRank}!`
                            : `${me.nickname} menyelesaikan ronde!`,
                          me.character
                            ? `Karakter: ${me.character.name} · ${me.character.origin}`
                            : "",
                        ]
                          .filter(Boolean)
                          .join("\n"),
                        filename: `isekai-room-${normalizedCode}.png`,
                      }}
                    />
                  </div>
                </div>
              </section>
            ) : null}
          </div>
        ) : null}
      </main>

      {/* Fact Sheet Modal with Origin-to-Center 3D Card Flip */}
      <CardDetailFlipModal
        target={factSheetTarget}
        onClose={() => setFactSheetTarget(null)}
      />

      <CustomPackModal
        open={customPackOpen}
        onClose={() => setCustomPackOpen(false)}
        selectedIds={draftSettings.allowedCharacterIds}
        onChangeSelectedIds={(nextIds) =>
          updateDraftSettings({ allowedCharacterIds: nextIds })
        }
      />

      <HowToPlayModal
        open={tutorialOpen}
        onClose={() => setTutorialOpen(false)}
        initialStep={
          state?.room.status === "ASSIGNING"
            ? 2
            : state?.room.status === "PLAYING"
              ? 3
              : state?.room.status === "FINISHED"
                ? 4
                : 1
        }
      />
    </div>
  );
}
