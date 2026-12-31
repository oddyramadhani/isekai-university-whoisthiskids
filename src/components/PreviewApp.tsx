"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BACKGROUND_THEMES,
  CATEGORIES,
  HOUSE_SIGILS,
  PREVIEW_CHARACTERS,
  TOP_DEFAULT_LIMIT,
  checkPreviewFuzzyGuess,
  type CategoryId,
  type PreviewCharacter,
} from "@/data/preview-data";
import { sanitizeBannerUrl } from "@/lib/safe-bbcode-parser";
import { matchesCharacterSearch } from "@/lib/character-search";
import type { UserProgressionSummary } from "@/lib/progression";
import {
  clearActiveRoomCode,
  readActiveRoomCode,
  roomTokenStorageKey,
  saveActiveRoomCode,
} from "./LiveRoomClient";
import {
  buildRankedLeaderboard,
  getCombinedCatalog,
  getDefaultPersistedState,
  loadPersistedState,
  savePersistedState,
  slugifyUsername,
  type PersistedAppState,
} from "@/lib/preview-store";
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
  ToriiCrestIcon,
  TrophyRankIcon,
} from "./Icons";
import { HowToPlayModal } from "./HowToPlayModal";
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
  DEFAULT_PROFILE_CONFIG,
  PROFILE_BANNERS,
  ProfileStudioModal,
  UserProfileCard,
  UserProfileFullPage,
  type UserProfileConfig,
} from "./ProfileStudio";
import {
  CharacterBannerTile,
  PixelHeartRow,
  RevealedIdentityCard,
  SealedIdentityCard,
} from "./StudentTarotCard";
import { ThemeBackdrop } from "./ThemeBackdrop";

export type StageId = "landing" | "profile" | "lobby" | "assign" | "play" | "reveal";
type RhythmMode = "turn-based" | "free-flow";
type PartyFinishMode = "first-winner" | "full-ranking";
type QuickAnswer = "Ya" | "Tidak" | "Mendekati" | "Tidak Tahu";
type MobilePlayTab = "table" | "qa" | "notes";

interface QAEntry {
  id: string;
  sender: string;
  isOpponent: boolean;
  kind: "question" | "guess";
  text: string;
  answer?: QuickAnswer;
}

const STAGE_NAV: { id: StageId; label: string }[] = [
  { id: "landing", label: "Beranda" },
  { id: "lobby", label: "Lobby" },
  { id: "assign", label: "Pilih Kartu" },
  { id: "play", label: "Meja Poker" },
  { id: "reveal", label: "Buka Segel" },
];

const INITIAL_QA: QAEntry[] = [
  {
    id: "q-1",
    sender: "Kamu",
    isOpponent: false,
    kind: "question",
    text: "Apakah karakterku berasal dari game anime style?",
    answer: "Ya",
  },
  {
    id: "q-2",
    sender: "Raka (Contoh)",
    isOpponent: true,
    kind: "question",
    text: "Apakah karakter yang aku pegang seorang Streamer / VTuber?",
  },
  {
    id: "q-3",
    sender: "Kamu",
    isOpponent: false,
    kind: "question",
    text: "Apakah dia memakai senjata api dan punya rambut pink?",
    answer: "Ya",
  },
];

export interface LiveUserDTO {
  id: string;
  discordId: string | null;
  usernameSlug: string;
  nickname: string;
  sigilId: string;
  role: "USER" | "SUPER_ADMIN";
  grantedTitle: string;
  profileConfig: Record<string, unknown>;
  wins: number;
  points: number;
  oshiCharacters?: PreviewCharacter[];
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
}

export interface LiveLeaderboardRow {
  rank: number;
  slug: string;
  nickname: string;
  sigilId: string;
  grantedTitle: string;
  wins: number;
  points: number;
  avatarImageUrl?: string;
  bannerImageUrl?: string;
  bannerId?: string;
}

interface PreviewAppProps {
  initialBackendMode?: "preview" | "live";
  initialStage?: StageId;
  initialLiveUser?: LiveUserDTO | null;
  initialLiveLeaderboard?: LiveLeaderboardRow[];
  initialLiveCatalog?: PreviewCharacter[];
  initialTotalCharacters?: number;
}

const AUTH_ERROR_MESSAGES: Record<string, string> = {
  discord_denied: "Login Discord dibatalkan.",
  discord_env_missing:
    "ENV Discord OAuth di Vercel belum lengkap (DISCORD_CLIENT_ID / SECRET).",
  state_mismatch:
    "Sesi login Discord kadaluarsa atau tidak cocok. Coba klik Login Discord lagi.",
  token_exchange:
    "Gagal menukar token Discord. Pastikan Redirect URI di Discord Developer Portal sudah sesuai domain Vercel.",
  discord_profile: "Gagal membaca profil dari Discord API.",
  server_error: "Terjadi kendala server saat login Discord. Coba lagi sebentar.",
};

function mergeLiveProfileConfig(
  raw: Record<string, unknown> | null | undefined,
  grantedTitle: string
): UserProfileConfig {
  const src = raw && typeof raw === "object" ? raw : {};
  return {
    ...DEFAULT_PROFILE_CONFIG,
    layout:
      src.layout === "banner-hero" ||
      src.layout === "oshi-spotlight" ||
      src.layout === "compact-card"
        ? src.layout
        : DEFAULT_PROFILE_CONFIG.layout,
    bannerId:
      typeof src.bannerId === "string" && src.bannerId
        ? src.bannerId
        : DEFAULT_PROFILE_CONFIG.bannerId,
    bannerImageUrl:
      typeof src.bannerImageUrl === "string" ? src.bannerImageUrl : "",
    avatarImageUrl:
      typeof src.avatarImageUrl === "string" ? src.avatarImageUrl : "",
    accentColor:
      typeof src.accentColor === "string" && src.accentColor
        ? src.accentColor
        : DEFAULT_PROFILE_CONFIG.accentColor,
    bioBBCode:
      typeof src.bioBBCode === "string"
        ? src.bioBBCode
        : DEFAULT_PROFILE_CONFIG.bioBBCode,
    oshiIds: Array.isArray(src.oshiIds)
      ? src.oshiIds.filter((x): x is string => typeof x === "string").slice(0, 3)
      : DEFAULT_PROFILE_CONFIG.oshiIds,
    tags: Array.isArray(src.tags)
      ? src.tags.filter((x): x is string => typeof x === "string").slice(0, 5)
      : DEFAULT_PROFILE_CONFIG.tags,
    blocks: Array.isArray(src.blocks)
      ? (src.blocks as UserProfileConfig["blocks"])
      : DEFAULT_PROFILE_CONFIG.blocks,
    customTitle: grantedTitle,
  };
}

export default function PreviewApp({
  initialBackendMode = "preview",
  initialStage = "landing",
  initialLiveUser = null,
  initialLiveLeaderboard = [],
  initialLiveCatalog = [],
  initialTotalCharacters = 0,
}: PreviewAppProps) {
  const router = useRouter();
  const pathname = usePathname();
  const isDemoRoute = pathname?.startsWith("/demo") ?? false;
  const [stage, setStage] = useState<StageId>(initialStage);
  const [backendMode, setBackendMode] = useState<"preview" | "live">(
    initialBackendMode
  );
  const [liveUser, setLiveUser] = useState<LiveUserDTO | null>(initialLiveUser);
  const [liveLeaderboard, setLiveLeaderboard] = useState<LiveLeaderboardRow[]>(
    initialLiveLeaderboard
  );
  const [liveCatalog, setLiveCatalog] = useState<PreviewCharacter[] | null>(
    initialLiveCatalog.length > 0 ? initialLiveCatalog : null
  );
  const [roomSubmitting, setRoomSubmitting] = useState(false);
  const [authNotice, setAuthNotice] = useState("");

  // 10 simple random background themes (randomized once on client mount)
  const [themeIndex, setThemeIndex] = useState<number>(0);

  useEffect(() => {
    setThemeIndex(Math.floor(Math.random() * BACKGROUND_THEMES.length));
    if (initialBackendMode !== "live") {
      setShowcaseIndex(Math.floor(Math.random() * PREVIEW_CHARACTERS.length));
    }
  }, [initialBackendMode]);

  const currentTheme = BACKGROUND_THEMES[themeIndex];

  // Player profile & Discord state
  const [hydrated, setHydrated] = useState(false);
  const [reconnectedBanner, setReconnectedBanner] = useState(false);
  const [discordConnected, setDiscordConnected] = useState(
    Boolean(initialLiveUser)
  );
  const [nickname, setNickname] = useState(
    initialLiveUser?.nickname || "Sensei"
  );
  const [selectedSigil, setSelectedSigil] = useState(
    initialLiveUser?.sigilId || HOUSE_SIGILS[0].id
  );
  const [profileConfig, setProfileConfig] = useState<UserProfileConfig>(() =>
    initialLiveUser
      ? mergeLiveProfileConfig(
          initialLiveUser.profileConfig,
          initialLiveUser.grantedTitle
        )
      : DEFAULT_PROFILE_CONFIG
  );
  const [grantedTitlesBySlug, setGrantedTitlesBySlug] = useState<
    Record<string, string>
  >(() => getDefaultPersistedState().grantedTitlesBySlug);
  const [customCatalog, setCustomCatalog] = useState<PreviewCharacter[]>([]);
  const [userWins, setUserWins] = useState(initialLiveUser?.wins ?? 0);
  const [userPoints, setUserPoints] = useState(initialLiveUser?.points ?? 0);
  const [roundScoreStatus, setRoundScoreStatus] = useState<
    "none" | "awarded" | "guest-blocked"
  >("none");
  const [studioOpen, setStudioOpen] = useState(false);
  const [tutorialOpen, setTutorialOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const accountMenuRef = useRef<HTMLDivElement | null>(null);
  const [reconnectRoom, setReconnectRoom] = useState<{
    code: string;
    status: "LOBBY" | "ASSIGNING" | "PLAYING";
    playerCount: number;
  } | null>(null);
  const [leavingReconnectRoom, setLeavingReconnectRoom] = useState(false);
  const [navAvatarFailed, setNavAvatarFailed] = useState(false);
  const safeNavAvatarUrl = sanitizeBannerUrl(profileConfig.avatarImageUrl);

  useEffect(() => {
    setNavAvatarFailed(false);
  }, [safeNavAvatarUrl]);

  // Close account menu on outside click or Escape
  useEffect(() => {
    if (!accountMenuOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (
        accountMenuRef.current &&
        !accountMenuRef.current.contains(event.target as Node)
      ) {
        setAccountMenuOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setAccountMenuOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [accountMenuOpen]);

  // Check if player has an active live room they can reconnect to
  useEffect(() => {
    if (backendMode !== "live") return;
    const savedCode = readActiveRoomCode();
    if (!savedCode) return;

    let cancelled = false;
    async function verifyActiveRoom(codeToCheck: string) {
      try {
        const token = window.localStorage.getItem(roomTokenStorageKey(codeToCheck));
        const headers: HeadersInit = token ? { "x-player-token": token } : {};
        const res = await fetch(
          `/api/rooms/${encodeURIComponent(codeToCheck)}`,
          { headers, cache: "no-store" }
        );
        if (!res.ok) {
          clearActiveRoomCode(codeToCheck);
          return;
        }
        const data = (await res.json()) as {
          joined?: boolean;
          canReconnectDiscord?: boolean;
          room?: {
            code: string;
            status: "LOBBY" | "ASSIGNING" | "PLAYING" | "FINISHED";
            playerCount?: number;
          };
          players?: unknown[];
        };
        if (cancelled) return;
        const status = data.room?.status;
        if (
          (data.joined || data.canReconnectDiscord) &&
          status &&
          status !== "FINISHED"
        ) {
          setReconnectRoom({
            code: data.room?.code ?? codeToCheck,
            status,
            playerCount: data.players?.length ?? data.room?.playerCount ?? 0,
          });
        } else {
          clearActiveRoomCode(codeToCheck);
        }
      } catch {
        // ignore network hiccup
      }
    }

    void verifyActiveRoom(savedCode);
    return () => {
      cancelled = true;
    };
  }, [backendMode, liveUser?.id]);

  const [joinCode, setJoinCode] = useState("");
  const [entryError, setEntryError] = useState("");
  const [roomCode] = useState("ISU-742");
  const [copiedCode, setCopiedCode] = useState(false);

  // Landing showcase state
  const [showcaseIndex, setShowcaseIndex] = useState(0);

  // Lobby & Host Anti-AFK settings
  const [playerMode, setPlayerMode] = useState<"duel" | "party4" | "party8">(
    "party8"
  );
  const [rhythm, setRhythm] = useState<RhythmMode>("turn-based");
  const [turnTimer, setTurnTimer] = useState<number>(45);
  const [secondsLeft, setSecondsLeft] = useState<number>(45);
  const [timerPaused, setTimerPaused] = useState<boolean>(false);
  const [activeTurnIdx, setActiveTurnIdx] = useState<number>(0);
  const [kickedNames, setKickedNames] = useState<string[]>([]);
  const [hostActionNotice, setHostActionNotice] = useState<string>("");
  const [maxLives, setMaxLives] = useState<number>(3);
  const [partyFinish, setPartyFinish] =
    useState<PartyFinishMode>("full-ranking");
  const [myReady, setMyReady] = useState<boolean>(true);

  // Assign stage state (100% DB / API character catalog)
  const [searchQuery, setSearchQuery] = useState("");
  const [seriesQuery, setSeriesQuery] = useState("");
  const [filterCategory, setFilterCategory] = useState<CategoryId | "all">(
    "all"
  );
  const [filterDrawerOpen, setFilterDrawerOpen] = useState(false);
  const [selectedOpponentCard, setSelectedOpponentCard] =
    useState<PreviewCharacter>(
      PREVIEW_CHARACTERS.find((c) => c.id === "vt-kobo") ??
        PREVIEW_CHARACTERS[0]
    );

  // Live play state
  const [mySecretTarget] = useState<PreviewCharacter>(PREVIEW_CHARACTERS[0]); // Takanashi Hoshino
  const [showDevPeek, setShowDevPeek] = useState(false);
  const [livesLeft, setLivesLeft] = useState(3);
  const [qaList, setQaList] = useState<QAEntry[]>(INITIAL_QA);
  const [questionInput, setQuestionInput] = useState("");
  const [questionError, setQuestionError] = useState("");
  const [guessInput, setGuessInput] = useState("");
  const [guessFeedback, setGuessFeedback] = useState<{
    tone: "error" | "success" | "info";
    text: string;
  } | null>(null);
  const [notes, setNotes] = useState(
    "- Game anime style\n- Rambut pink, pakai senjata api\n- Kemungkinan murid Blue Archive?"
  );
  const [mobileTab, setMobileTab] = useState<MobilePlayTab>("table");
  const [tableFeltTheme, setTableFeltTheme] = useState<"emerald" | "night">(
    "emerald"
  );
  const [demoDrawer, setDemoDrawer] = useState<"none" | "qa" | "notes">("none");
  const [factSheetTarget, setFactSheetTarget] =
    useState<CardInspectTarget | null>(null);

  // Reveal stage state
  const [isCardFlipped, setIsCardFlipped] = useState(true);
  const [matchOutcome, setMatchOutcome] = useState<"won" | "out-of-lives">(
    "won"
  );
  const [guessesUsed, setGuessesUsed] = useState(1);

  const fullCatalog = useMemo(
    () => (liveCatalog && liveCatalog.length > 0 ? liveCatalog : getCombinedCatalog(customCatalog)),
    [liveCatalog, customCatalog]
  );

  const uniqueSeries = useMemo(
    () => Array.from(new Set(fullCatalog.map((c) => c.origin))),
    [fullCatalog]
  );

  const showcaseCard = fullCatalog[showcaseIndex % fullCatalog.length];
  const activeSigil =
    HOUSE_SIGILS.find((s) => s.id === selectedSigil) ?? HOUSE_SIGILS[0];
  const activePlayerName = nickname.trim() || "Sensei";
  const currentUserSlug =
    liveUser?.usernameSlug || slugifyUsername(activePlayerName);
  const effectiveProfileConfig: UserProfileConfig = useMemo(
    () => ({
      ...profileConfig,
      customTitle:
        backendMode === "live"
          ? liveUser?.grantedTitle ?? ""
          : grantedTitlesBySlug[currentUserSlug] ?? profileConfig.customTitle,
    }),
    [profileConfig, backendMode, liveUser, grantedTitlesBySlug, currentUserSlug]
  );

  const sortedByRating = useMemo(
    () => [...fullCatalog].sort((a, b) => b.previewRating - a.previewRating),
    [fullCatalog]
  );

  // Hydrate persisted state on client mount (preview mode only for fake room reconnect)
  useEffect(() => {
    const isDemoRoute = window.location.pathname.startsWith("/demo");
    const saved = loadPersistedState();
    if (initialBackendMode !== "live") {
      setNickname(saved.nickname);
      setSelectedSigil(saved.sigilId);
      setDiscordConnected(saved.discordConnected);
      setProfileConfig(saved.profileConfig);
      setGrantedTitlesBySlug(saved.grantedTitlesBySlug);
      setCustomCatalog(saved.customCatalog);
      setUserWins(saved.userWins);
      setUserPoints(saved.userPoints);
      setPlayerMode(saved.activeRoom.playerMode);
      setLivesLeft(saved.activeRoom.livesLeft);
      setMaxLives(saved.activeRoom.maxLives);
      const catalog = getCombinedCatalog(saved.customCatalog);
      const foundOpp = catalog.find(
        (c) => c.id === saved.activeRoom.selectedOpponentId
      );
      if (foundOpp) setSelectedOpponentCard(foundOpp);
      if (
        !isDemoRoute &&
        (saved.activeRoom.stage === "lobby" ||
          saved.activeRoom.stage === "assign" ||
          saved.activeRoom.stage === "play")
      ) {
        setStage(saved.activeRoom.stage);
        setReconnectedBanner(true);
      }
    } else if (!initialLiveUser) {
      // Live guest: keep saved guest nickname & sigil preference only, NEVER restore fake preview lobby
      setNickname(saved.nickname);
      setSelectedSigil(saved.sigilId);
    }
    setHydrated(true);

    // Inspect OAuth callback errors if redirected back from Discord
    const params = new URLSearchParams(window.location.search);
    const errCode = params.get("authError");
    if (errCode) {
      setAuthNotice(
        AUTH_ERROR_MESSAGES[errCode] ??
          "Terjadi kesalahan saat proses login Discord."
      );
      params.delete("authError");
      const cleanSearch = params.toString();
      window.history.replaceState(
        {},
        "",
        `${window.location.pathname}${cleanSearch ? `?${cleanSearch}` : ""}`
      );
    }

    // Always refresh live user & leaderboard in background on Home mount so returning from /room shows fresh scores immediately
    let cancelled = false;
    async function loadLiveBackend() {
      try {
        const shouldFetchCatalog = !(
          initialBackendMode === "live" && initialLiveCatalog.length > 0
        );
        const [meRes, charRes] = await Promise.all([
          isDemoRoute
            ? Promise.resolve(null)
            : fetch("/api/me", { cache: "no-store" }),
          shouldFetchCatalog ? fetch("/api/characters?limit=30") : Promise.resolve(null),
        ]);

        if (!cancelled && charRes && charRes.ok) {
          const charData = (await charRes.json()) as {
            characters?: PreviewCharacter[];
          };
          if (
            Array.isArray(charData.characters) &&
            charData.characters.length > 0
          ) {
            setLiveCatalog(charData.characters);
          }
        }

        if (!cancelled && meRes && meRes.ok) {
          const meData = (await meRes.json()) as {
            mode?: "live" | "preview";
            user?: LiveUserDTO | null;
            leaderboard?: LiveLeaderboardRow[];
          };

          if (meData.mode === "live") {
            setBackendMode("live");
            setStage((prev) =>
              prev === "profile" ? "profile" : "landing"
            );
            setReconnectedBanner(false);
            setLiveLeaderboard(meData.leaderboard ?? []);
            if (meData.user) {
              setLiveUser(meData.user);
              setDiscordConnected(true);
              setNickname(meData.user.nickname);
              setSelectedSigil(meData.user.sigilId || HOUSE_SIGILS[0].id);
              setUserWins(meData.user.wins);
              setUserPoints(meData.user.points);
              setProfileConfig(
                mergeLiveProfileConfig(
                  meData.user.profileConfig,
                  meData.user.grantedTitle
                )
              );
            } else {
              setLiveUser(null);
              setDiscordConnected(false);
            }
          }
        }
      } catch {
        // Stay cleanly on local preview fallback if offline or unconfigured
      }
    }

    loadLiveBackend();
    return () => {
      cancelled = true;
    };
  }, [initialBackendMode, initialLiveUser, initialLiveCatalog.length]);

  // Persist changes cleanly to localStorage for Reconnect & cross-route sync
  useEffect(() => {
    if (!hydrated) return;
    const snapshot: PersistedAppState = {
      nickname,
      sigilId: selectedSigil,
      discordConnected,
      profileConfig: effectiveProfileConfig,
      userWins,
      userPoints,
      grantedTitlesBySlug,
      customCatalog,
      activeRoom: {
        roomCode,
        stage,
        playerMode,
        livesLeft,
        maxLives,
        selectedOpponentId: selectedOpponentCard.id,
      },
    };
    savePersistedState(snapshot);
  }, [
    hydrated,
    nickname,
    selectedSigil,
    discordConnected,
    effectiveProfileConfig,
    userWins,
    userPoints,
    grantedTitlesBySlug,
    customCatalog,
    roomCode,
    stage,
    playerMode,
    livesLeft,
    maxLives,
    selectedOpponentCard.id,
  ]);

  // Turn countdown timer in Meja Poker (with pause control, R-39)
  useEffect(() => {
    if (stage !== "play" || turnTimer <= 0 || timerPaused) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setActiveTurnIdx((t) => t + 1);
          setHostActionNotice("Waktu habis! Giliran otomatis dilewati.");
          return turnTimer;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [stage, turnTimer, timerPaused]);

  useEffect(() => {
    setSecondsLeft(turnTimer);
  }, [turnTimer, stage]);

  const isDefaultTop20View =
    !searchQuery.trim() && !seriesQuery.trim() && filterCategory === "all";

  const filteredCatalog = useMemo(() => {
    const matched = sortedByRating.filter((item) => {
      const catMatch =
        filterCategory === "all" || item.category === filterCategory;
      if (!catMatch) return false;
      return matchesCharacterSearch(item, searchQuery, seriesQuery);
    });

    return isDefaultTop20View ? matched.slice(0, TOP_DEFAULT_LIMIT) : matched;
  }, [
    sortedByRating,
    searchQuery,
    seriesQuery,
    filterCategory,
    isDefaultTop20View,
  ]);

  const activeOpponentQuestion = useMemo(() => {
    const opponentQs = qaList.filter((entry) => entry.isOpponent);
    return opponentQs[opponentQs.length - 1] ?? null;
  }, [qaList]);

  function handleCycleTheme() {
    setThemeIndex((prev) => (prev + 1) % BACKGROUND_THEMES.length);
  }

  async function handleToggleDiscordPreview() {
    if (backendMode === "live") {
      if (liveUser) {
        try {
          await fetch("/api/auth/logout", { method: "POST" });
        } finally {
          setLiveUser(null);
          setDiscordConnected(false);
          setUserWins(0);
          setUserPoints(0);
          setAuthNotice("Berhasil keluar dari akun Discord.");
        }
      } else {
        window.location.href = "/api/auth/discord";
      }
      return;
    }

    setDiscordConnected((prev) => {
      const next = !prev;
      if (next && nickname === "Sensei") {
        setNickname("OddySensei");
      }
      return next;
    });
  }

  async function handleCloseStudio() {
    setStudioOpen(false);
    if (backendMode === "live" && liveUser) {
      try {
        const res = await fetch("/api/me", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            nickname: nickname.trim() || liveUser.nickname,
            sigilId: selectedSigil,
            profileConfig,
          }),
        });
        if (res.ok) {
          const data = (await res.json()) as { user?: LiveUserDTO | null };
          if (data.user) {
            const incomingUser = data.user;
            setLiveUser((prev) => ({
              ...incomingUser,
              collectionCharacters:
                incomingUser.collectionCharacters ?? prev?.collectionCharacters,
            }));
            setProfileConfig(
              mergeLiveProfileConfig(
                incomingUser.profileConfig,
                incomingUser.grantedTitle
              )
            );
          }
        }
      } catch {
        // Non-fatal: keep local UI responsive
      }
    }
  }

  async function handleCreateRoom(event: React.FormEvent) {
    event.preventDefault();
    if (!nickname.trim()) {
      setEntryError("Isi nama panggilan dulu sebelum membuka room.");
      return;
    }
    setEntryError("");

    if (backendMode === "live") {
      setRoomSubmitting(true);
      try {
        const res = await fetch("/api/rooms", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            nickname: nickname.trim(),
            sigilId: selectedSigil,
          }),
        });
        const data = (await res.json()) as {
          code?: string;
          playerToken?: string;
          error?: string;
        };
        if (!res.ok || !data.code || !data.playerToken) {
          setEntryError(data.error ?? "Gagal membuat room di server.");
          return;
        }
        window.localStorage.setItem(
          roomTokenStorageKey(data.code),
          data.playerToken
        );
        saveActiveRoomCode(data.code);
        router.push(`/room/${data.code}`);
      } catch {
        setEntryError("Koneksi server gagal saat membuat room.");
      } finally {
        setRoomSubmitting(false);
      }
      return;
    }

    setStage("lobby");
  }

  async function handleJoinRoom(event: React.FormEvent) {
    event.preventDefault();
    if (!nickname.trim()) {
      setEntryError("Isi nama panggilan dulu sebelum masuk room.");
      return;
    }
    const cleanCode = joinCode.trim().toUpperCase();
    if (cleanCode.length < 4) {
      setEntryError("Masukkan kode room minimal 4 karakter, contoh: ISU-742.");
      return;
    }
    setEntryError("");

    if (backendMode === "live") {
      setRoomSubmitting(true);
      try {
        const existingToken = window.localStorage.getItem(
          roomTokenStorageKey(cleanCode)
        );
        if (existingToken) {
          saveActiveRoomCode(cleanCode);
          router.push(`/room/${cleanCode}`);
          return;
        }

        const res = await fetch(
          `/api/rooms/${encodeURIComponent(cleanCode)}/join`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              nickname: nickname.trim(),
              sigilId: selectedSigil,
            }),
          }
        );
        const data = (await res.json()) as {
          code?: string;
          playerToken?: string;
          error?: string;
        };
        if (!res.ok || !data.playerToken) {
          setEntryError(data.error ?? "Gagal masuk ke room tersebut.");
          return;
        }
        const joinedCode = data.code ?? cleanCode;
        window.localStorage.setItem(
          roomTokenStorageKey(joinedCode),
          data.playerToken
        );
        saveActiveRoomCode(joinedCode);
        router.push(`/room/${joinedCode}`);
      } catch {
        setEntryError("Koneksi server gagal saat masuk room.");
      } finally {
        setRoomSubmitting(false);
      }
      return;
    }

    setStage("lobby");
  }

  async function handleLeaveReconnectRoom() {
    if (!reconnectRoom || leavingReconnectRoom) return;
    setLeavingReconnectRoom(true);
    const codeToLeave = reconnectRoom.code;
    try {
      const token = window.localStorage.getItem(roomTokenStorageKey(codeToLeave));
      if (token) {
        await fetch(`/api/rooms/${encodeURIComponent(codeToLeave)}/action`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-player-token": token,
          },
          body: JSON.stringify({ type: "leave_room" }),
        });
      }
    } catch {
      // Ignore network errors when cleaning up local pointer
    } finally {
      window.localStorage.removeItem(roomTokenStorageKey(codeToLeave));
      clearActiveRoomCode(codeToLeave);
      setReconnectRoom(null);
      setLeavingReconnectRoom(false);
    }
  }

  async function handleCopyCode() {
    try {
      await navigator.clipboard.writeText(roomCode);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    }
  }

  function handleStartMatchFromAssign() {
    setLivesLeft(maxLives);
    setGuessesUsed(0);
    setGuessFeedback(null);
    setMatchOutcome("won");
    setStage("play");
  }

  function handleSendQuestion(event: React.FormEvent) {
    event.preventDefault();
    if (!questionInput.trim()) {
      setQuestionError("Tulis pertanyaan dulu sebelum mengirim.");
      return;
    }
    setQuestionError("");
    const nextEntry: QAEntry = {
      id: `q-${Date.now()}`,
      sender: activePlayerName,
      isOpponent: false,
      kind: "question",
      text: questionInput.trim(),
    };
    setQaList((prev) => [...prev, nextEntry]);
    setQuestionInput("");
  }

  function handleQuickAnswer(entryId: string, answer: QuickAnswer) {
    setQaList((prev) =>
      prev.map((item) => (item.id === entryId ? { ...item, answer } : item))
    );
  }

  function handleSubmitGuess(event: React.FormEvent) {
    event.preventDefault();
    if (!guessInput.trim()) {
      setGuessFeedback({
        tone: "error",
        text: "Ketik nama karakter yang ingin ditebak dulu.",
      });
      return;
    }

    const result = checkPreviewFuzzyGuess(guessInput, mySecretTarget);
    const nextCount = guessesUsed + 1;
    setGuessesUsed(nextCount);

    if (result.matched) {
      setGuessFeedback({
        tone: "success",
        text: `Tebakan cocok dengan "${mySecretTarget.name}". Membuka segel kartu...`,
      });
      setMatchOutcome("won");
      if (discordConnected) {
        setUserWins((prev) => prev + 1);
        setUserPoints((prev) => prev + 100);
        setRoundScoreStatus("awarded");
      } else {
        setRoundScoreStatus("guest-blocked");
      }
      setIsCardFlipped(false);
      setStage("reveal");
      setTimeout(() => setIsCardFlipped(true), 120);
      setGuessInput("");
      return;
    }

    setQaList((prev) => [
      ...prev,
      {
        id: `g-${Date.now()}`,
        sender: activePlayerName,
        isOpponent: false,
        kind: "guess",
        text: `Menebak: "${guessInput.trim()}" (Belum tepat)`,
      },
    ]);

    if (maxLives > 0) {
      const remaining = Math.max(0, livesLeft - 1);
      setLivesLeft(remaining);
      if (remaining === 0) {
        setMatchOutcome("out-of-lives");
        setIsCardFlipped(false);
        setStage("reveal");
        setTimeout(() => setIsCardFlipped(true), 120);
        setGuessInput("");
        return;
      }
      setGuessFeedback({
        tone: "error",
        text: `Belum tepat. Kesempatan tersisa ${remaining} dari ${maxLives} nyawa.`,
      });
    } else {
      setGuessFeedback({
        tone: "error",
        text: "Belum tepat. Coba gali petunjuk lagi di panel tanya-jawab.",
      });
    }

    setGuessInput("");
  }

  const allOpponentsForMode: {
    name: string;
    assignedBy: string;
    character: PreviewCharacter;
    finishedRank?: number;
  }[] = useMemo(() => {
    const byId = (id: string, fallbackIdx: number) =>
      fullCatalog.find((c) => c.id === id) ??
      fullCatalog[fallbackIdx % fullCatalog.length];

    const base: {
      name: string;
      assignedBy: string;
      character: PreviewCharacter;
      finishedRank?: number;
    }[] = [
      {
        name: "Raka",
        assignedBy: activePlayerName,
        character: selectedOpponentCard,
      },
    ];

    if (playerMode === "party4" || playerMode === "party8") {
      base.push(
        {
          name: "Mina",
          assignedBy: "Sora",
          character: byId("meme-truck", 7),
        },
        {
          name: "Sora",
          assignedBy: "Raka",
          character: byId("gi-furina", 1),
        }
      );
    }

    if (playerMode === "party8") {
      base.push(
        {
          name: "Yuki",
          assignedBy: "Hana",
          character: byId("an-frieren", 2),
        },
        {
          name: "Kaito",
          assignedBy: "Renji",
          character: byId("an-gojo", 3),
          finishedRank: 1,
        },
        {
          name: "Hana",
          assignedBy: "Mina",
          character: byId("hsr-kafka", 5),
        },
        {
          name: "Renji",
          assignedBy: "Yuki",
          character: byId("meme-bocchi", 9),
        }
      );
    }

    return base;
  }, [activePlayerName, playerMode, selectedOpponentCard, fullCatalog]);

  const partyOpponents = useMemo(() => {
    const remaining = allOpponentsForMode.filter(
      (opp) => !kickedNames.includes(opp.name)
    );
    const activeName =
      remaining.length > 0
        ? remaining[activeTurnIdx % remaining.length].name
        : "";
    return remaining.map((opp) => ({
      ...opp,
      isActiveTurn: opp.name === activeName,
    }));
  }, [allOpponentsForMode, kickedNames, activeTurnIdx]);

  const activeTurnOpponent = useMemo(
    () => partyOpponents.find((opp) => opp.isActiveTurn) ?? null,
    [partyOpponents]
  );

  const rankedLeaderboard = useMemo(
    () =>
      buildRankedLeaderboard({
        nickname,
        sigilId: selectedSigil,
        discordConnected,
        profileConfig: effectiveProfileConfig,
        userWins,
        userPoints,
        grantedTitlesBySlug,
        customCatalog,
        activeRoom: {
          roomCode,
          stage,
          playerMode,
          livesLeft,
          maxLives,
          selectedOpponentId: selectedOpponentCard.id,
        },
      }),
    [
      nickname,
      selectedSigil,
      discordConnected,
      effectiveProfileConfig,
      userWins,
      userPoints,
      grantedTitlesBySlug,
      customCatalog,
      roomCode,
      stage,
      playerMode,
      livesLeft,
      maxLives,
      selectedOpponentCard.id,
    ]
  );

  function handleKickPlayer(name: string) {
    if (partyOpponents.length <= 1) {
      setHostActionNotice("Minimal 1 lawan harus tersisa di meja.");
      return;
    }
    setKickedNames((prev) => (prev.includes(name) ? prev : [...prev, name]));
    setHostActionNotice(`${name} dikeluarkan oleh Host (Anti-AFK).`);
  }

  function handleSkipTurn() {
    setActiveTurnIdx((prev) => prev + 1);
    setSecondsLeft(turnTimer);
    setHostActionNotice("Giliran aktif dilewati oleh Host.");
  }

  function handleAutoAssignAfk() {
    const randomPick =
      fullCatalog[Math.floor(Math.random() * fullCatalog.length)];
    setSelectedOpponentCard(randomPick);
    setHostActionNotice(
      `Auto-Assign Acak aktif: kartu "${randomPick.name}" disegel otomatis untuk pemain AFK.`
    );
  }

  // Live vote tally for multi-player room (base sample votes + your live selection)
  const tableVoteTally = useMemo(() => {
    const baseCounts: Record<QuickAnswer, number> =
      playerMode === "party8"
        ? { Ya: 4, Tidak: 1, Mendekati: 1, "Tidak Tahu": 0 }
        : playerMode === "party4"
          ? { Ya: 1, Tidak: 0, Mendekati: 1, "Tidak Tahu": 0 }
          : { Ya: 0, Tidak: 0, Mendekati: 0, "Tidak Tahu": 0 };

    if (activeOpponentQuestion?.answer) {
      baseCounts[activeOpponentQuestion.answer] += 1;
    }
    return baseCounts;
  }, [playerMode, activeOpponentQuestion]);

  const themeStyle = {
    "--bg-canvas": currentTheme.canvas,
    "--bg-surface": currentTheme.surface,
    "--bg-card": currentTheme.card,
    "--bg-felt": currentTheme.felt,
    "--bg-rail": currentTheme.rail,
  } as React.CSSProperties;

  return (
    <div
      style={themeStyle}
      className={`relative flex flex-col bg-[var(--bg-canvas)] text-[#F4F6FA] transition-colors duration-300 ${
        stage === "play"
          ? isDemoRoute
            ? "min-h-[calc(100dvh-45px)] lg:h-[calc(100dvh-45px)] lg:overflow-hidden"
            : "min-h-screen lg:h-dvh lg:overflow-hidden"
          : "min-h-screen"
      }`}
    >
      <ThemeBackdrop themeId={currentTheme.id} />

      {/* Skip Link for Keyboard Users */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-sm focus:bg-[#2979FF] focus:px-4 focus:py-2 focus:font-mono focus:text-sm focus:font-bold focus:text-white"
      >
        Langsung ke konten utama
      </a>

      {/* VCT x Endfield Tactical Broadcast Header */}
      <header
        className={`${
          isDemoRoute && stage === "play"
            ? "hidden"
            : isDemoRoute
              ? "hud-header-bar sticky top-[45px] z-40 backdrop-blur-md"
              : "hud-header-bar sticky top-0 z-40 backdrop-blur-md"
        }`}
      >
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          {/* Zone 1: Tactical Brand Mark */}
          <button
            type="button"
            onClick={() => setStage("landing")}
            className="flex min-h-[44px] items-center gap-3 pr-2 text-left transition-transform hover:scale-[1.01]"
          >
            <span className="esports-chamfer-sm flex h-10 w-10 items-center justify-center bg-[#2979FF] text-white shadow-[0_6px_18px_rgba(41,121,255,0.35)]">
              <ToriiCrestIcon className="h-5 w-5" />
            </span>
            <span>
              <span className="block font-display text-base uppercase tracking-wider text-[#F4F6FA]">
                Isekai University
              </span>
              <span className="block font-mono text-[10.5px] font-bold uppercase tracking-widest text-[#9BA7C2]">
                Tactical Deduction // Arena
              </span>
            </span>
          </button>

          {/* Zone 2: Preview Switcher */}
          {backendMode === "preview" ? (
            <nav
              aria-label="Navigasi layar preview"
              className="order-3 flex w-full flex-wrap items-center justify-center gap-1 border border-[#2B354B] bg-[#13161F] p-1 lg:order-2 lg:w-auto"
            >
              {STAGE_NAV.map((item) => {
                const isActive = stage === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setStage(item.id)}
                    aria-current={isActive ? "page" : undefined}
                    className={`esports-chamfer-sm min-h-[38px] px-3.5 py-1.5 font-mono text-xs font-bold uppercase transition-all ${
                      isActive
                        ? "bg-[#2979FF] text-white"
                        : "text-[#9BA7C2] hover:bg-white/8 hover:text-[#F4F6FA]"
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </nav>
          ) : null}

          {/* Zone 3: Tactical Nav + HUD Theme + Account */}
          <div className="order-2 flex items-center gap-2 lg:order-3">
            <Link
              href="/tournaments"
              className="esports-chamfer-sm hidden min-h-[40px] items-center border border-[#FF3355]/55 bg-[#FF3355]/14 px-3.5 font-mono text-xs font-extrabold uppercase tracking-wider text-[#FF3355] transition-colors hover:bg-[#FF3355] hover:text-white md:inline-flex"
            >
              Turnamen
            </Link>
            <Link
              href="/daily"
              className="esports-chamfer-sm hidden min-h-[40px] items-center border border-[#18E299]/45 bg-[#18E299]/12 px-3.5 font-mono text-xs font-extrabold uppercase tracking-wider text-[#18E299] transition-colors hover:bg-[#18E299] hover:text-[#07150F] sm:inline-flex"
            >
              Daily
            </Link>
            <Link
              href="/characters"
              className="esports-chamfer-sm hidden min-h-[40px] items-center border border-[#2B354B] bg-[#13161F] px-3.5 font-mono text-xs font-bold uppercase tracking-wider text-[#C8D3EA] transition-colors hover:border-[#2979FF] hover:text-white lg:inline-flex"
            >
              Mappool
            </Link>
            <button
              type="button"
              onClick={() => setTutorialOpen(true)}
              title="Panduan cara main"
              aria-label="Buka panduan cara main"
              className="esports-chamfer-sm flex h-10 w-10 items-center justify-center border border-[#2B354B] bg-[#13161F] text-[#2979FF] transition-colors hover:border-[#2979FF] hover:bg-[#2979FF] hover:text-white"
            >
              <HelpGuideIcon className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={handleCycleTheme}
              title={`HUD Palette: ${currentTheme.name} (${themeIndex + 1}/10). Klik untuk ganti`}
              className="esports-chamfer-sm inline-flex min-h-[40px] items-center gap-1.5 border border-[#2B354B] bg-[#13161F] px-2.5 py-1.5 font-mono text-xs font-bold text-[#9BA7C2] transition-colors hover:border-[#2979FF] hover:text-[#F4F6FA]"
            >
              <ShuffleThemeIcon className="h-3.5 w-3.5 text-[#2979FF]" />
              <span className="tabular-nums text-[#F4F6FA]">
                {themeIndex + 1}/10
              </span>
            </button>

            <div ref={accountMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setAccountMenuOpen((prev) => !prev)}
                aria-expanded={accountMenuOpen}
                aria-haspopup="menu"
                aria-label={`Menu akun ${activePlayerName}`}
                title={`Akun ${activePlayerName}`}
                className={`esports-chamfer-sm inline-flex min-h-[44px] items-center gap-2 border py-1 pl-1.5 pr-3 text-xs font-bold transition-all ${
                  accountMenuOpen || stage === "profile"
                    ? "border-[#2979FF] bg-[#2979FF]/18 text-white"
                    : "border-[#2B354B] bg-[#13161F] text-[#F4F6FA] hover:border-[#2979FF]"
                }`}
              >
                <span
                  style={{
                    borderColor: profileConfig.accentColor,
                    color: profileConfig.accentColor,
                  }}
                  className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-sm border bg-[#0B0C10] font-display text-sm"
                >
                  {safeNavAvatarUrl && !navAvatarFailed ? (
                    <img
                      src={safeNavAvatarUrl}
                      alt=""
                      width={32}
                      height={32}
                      referrerPolicy="no-referrer"
                      onError={() => setNavAvatarFailed(true)}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    activeSigil.kanji
                  )}
                </span>
                <span className="hidden max-w-[96px] truncate sm:inline">
                  {activePlayerName}
                </span>
              </button>

              {accountMenuOpen ? (
                <div
                  role="menu"
                  aria-label="Menu akun"
                  className="esports-chamfer-sm absolute right-0 mt-2 w-56 overflow-hidden border border-[#2D3852] bg-[#13161F] p-1.5 shadow-2xl"
                >
                  <div className="border-b border-[#283248] px-3 py-2">
                    <p className="truncate font-display text-sm text-[#F4F6FA]">
                      {activePlayerName}
                    </p>
                    <p className="font-mono text-[10.5px] font-bold uppercase text-[#9BA7C2]">
                      {discordConnected ? "DISCORD // LINKED" : "GUEST // MODE"}
                    </p>
                  </div>

                  <div className="py-1">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setAccountMenuOpen(false);
                        setStage("profile");
                      }}
                      className="flex min-h-[42px] w-full items-center rounded-sm px-3 text-left text-xs font-bold text-[#F4F6FA] transition-colors hover:bg-white/10"
                    >
                      Lihat Profil
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setAccountMenuOpen(false);
                        setStudioOpen(true);
                      }}
                      className="flex min-h-[42px] w-full items-center rounded-sm px-3 text-left text-xs font-bold text-[#F4F6FA] transition-colors hover:bg-white/10"
                    >
                      Edit Profil Studio
                    </button>
                    <Link
                      href="/tournaments"
                      role="menuitem"
                      onClick={() => setAccountMenuOpen(false)}
                      className="flex min-h-[42px] w-full items-center rounded-sm px-3 text-left text-xs font-bold text-[#FF3355] transition-colors hover:bg-white/10"
                    >
                      Turnamen Mingguan
                    </Link>
                    <Link
                      href="/daily"
                      role="menuitem"
                      onClick={() => setAccountMenuOpen(false)}
                      className="flex min-h-[42px] w-full items-center rounded-sm px-3 text-left text-xs font-bold text-[#18E299] transition-colors hover:bg-white/10"
                    >
                      Daily Challenge
                    </Link>
                    <Link
                      href="/characters"
                      role="menuitem"
                      onClick={() => setAccountMenuOpen(false)}
                      className="flex min-h-[42px] w-full items-center rounded-sm px-3 text-left text-xs font-bold text-[#2979FF] transition-colors hover:bg-white/10"
                    >
                      Arsip Karakter
                    </Link>
                    {backendMode === "preview" ||
                    liveUser?.role === "SUPER_ADMIN" ? (
                      <Link
                        href="/admin"
                        role="menuitem"
                        onClick={() => setAccountMenuOpen(false)}
                        className="flex min-h-[42px] w-full items-center rounded-sm px-3 text-left text-xs font-bold text-[#FFC83B] transition-colors hover:bg-white/10"
                      >
                        Admin Console
                      </Link>
                    ) : null}
                  </div>

                  <div className="border-t border-[#283248] pt-1">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setAccountMenuOpen(false);
                        void handleToggleDiscordPreview();
                      }}
                      className={`flex min-h-[42px] w-full items-center rounded-sm px-3 text-left text-xs font-extrabold transition-colors ${
                        discordConnected
                          ? "text-[#FF3355] hover:bg-[#FF3355]/14"
                          : "text-[#6EA6FF] hover:bg-[#2979FF]/20"
                      }`}
                    >
                      {discordConnected ? "Keluar Akun" : "Login Discord"}
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </header>

      <main
        id="main-content"
        className={`relative z-10 mx-auto w-full flex-1 ${
          stage === "play"
            ? "max-w-none px-3 py-2 sm:px-4 lg:flex lg:min-h-0 lg:flex-col"
            : "max-w-6xl px-4 py-8 sm:px-6 sm:py-10"
        }`}
      >
        {authNotice ? (
          <div
            role="status"
            className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#F0C457]/14 px-4 py-2.5 text-xs font-bold text-[#F0C457] ring-1 ring-[#F0C457]/45"
          >
            <span>{authNotice}</span>
            <button
              type="button"
              onClick={() => setAuthNotice("")}
              className="min-h-[30px] rounded-full bg-white/10 px-3 text-[11px] font-bold text-[#F6F3EC] hover:bg-white/20"
            >
              Tutup
            </button>
          </div>
        ) : null}

        {/* Live Active Room Reconnect Banner */}
        {backendMode === "live" && reconnectRoom ? (
          <div
            role="status"
            className="esports-chamfer-sm mb-6 flex flex-wrap items-center justify-between gap-3 border border-[#18E299]/50 bg-[#131A26] px-4 py-3 shadow-lg"
          >
            <div className="min-w-0">
              <p className="font-mono text-xs font-extrabold uppercase tracking-wider text-[#18E299]">
                ACTIVE SESSION // ROOM {reconnectRoom.code}
              </p>
              <p className="mt-0.5 text-xs font-medium text-[#C8D3EA]">
                Status:{" "}
                {reconnectRoom.status === "PLAYING"
                  ? "Pertandingan Berlangsung"
                  : reconnectRoom.status === "ASSIGNING"
                    ? "Fase Pemilihan Kartu"
                    : "Standby di Lobby"}
                {reconnectRoom.playerCount > 0
                  ? ` · ${reconnectRoom.playerCount} pemain`
                  : ""}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={leavingReconnectRoom}
                onClick={handleLeaveReconnectRoom}
                className="esports-chamfer-sm min-h-[42px] border border-[#2D3852] bg-[#0B0C10] px-3.5 font-mono text-xs font-bold uppercase text-[#F4F6FA] transition-colors hover:border-[#FF3355] hover:text-[#FF3355] disabled:opacity-60"
              >
                {leavingReconnectRoom ? "Keluar..." : "Putuskan"}
              </button>
              <Link
                href={`/room/${reconnectRoom.code}`}
                className="esports-chamfer-sm inline-flex min-h-[42px] items-center bg-[#18E299] px-4 font-mono text-xs font-extrabold uppercase text-[#06150E] transition-colors hover:bg-[#3CEBB0]"
              >
                Sambung Kembali
              </Link>
            </div>
          </div>
        ) : null}

        {/* Auto-Reconnect Banner after browser refresh mid-match */}
        {reconnectedBanner && stage !== "landing" && stage !== "profile" ? (
          <div
            role="status"
            className="esports-chamfer-sm mb-5 flex flex-wrap items-center justify-between gap-2 border border-[#18E299]/45 bg-[#18E299]/12 px-4 py-2.5 text-xs font-bold text-[#18E299]"
          >
            <span>
              Sesi tersambung kembali ke Room {roomCode} setelah refresh.
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setReconnectedBanner(false);
                  setStage("landing");
                }}
                className="min-h-[36px] rounded-sm bg-white/10 px-3 text-[11px] font-bold text-[#F4F6FA] hover:bg-white/20"
              >
                Keluar Room
              </button>
              <button
                type="button"
                onClick={() => setReconnectedBanner(false)}
                className="min-h-[36px] rounded-sm bg-[#18E299] px-3 text-[11px] font-extrabold text-[#06150E]"
              >
                Tutup
              </button>
            </div>
          </div>
        ) : null}
        {/* ==================== STAGE 1: TACTICAL ESPORTS COMMAND DECK + LEADERBOARD ==================== */}
        {stage === "landing" ? (
          <div className="space-y-8">
            {/* Hero Stage */}
            <section className="relative grid items-center gap-8 lg:grid-cols-12">
              {/* Left 7 Cols: Tactical Headline + Split Play Command Console */}
              <div className="relative z-10 space-y-5 lg:col-span-7">
                <div>
                  <h1 className="font-display text-4xl uppercase leading-[1.04] tracking-wide text-[#F4F6FA] sm:text-5xl">
                    Isekai <span className="text-[#2979FF]">University</span>
                  </h1>
                  <p className="mt-1.5 font-mono text-base font-extrabold uppercase tracking-[0.14em] text-[#FF3355] sm:text-lg">
                    Who Is This Kids?? // Tactical Arena
                  </p>
                  <p className="mt-2.5 max-w-[54ch] text-sm leading-relaxed text-[#9BA7C2]">
                    Masuk ke meja deduksi kartu multiplayer real-time: segel
                    karakter lawan, interogasi giliran cepat, adu strategi Draft
                    Battle, Pokajan, Undercover, hingga bracket Turnamen 1v1
                    siap-broadcast.
                  </p>
                </div>

                {/* Split Command Console: Separate Create Form & Join Code Form (Fixes Enter Bug!) */}
                <div className="hud-panel esports-chamfer space-y-3 p-3.5 sm:p-4">
                  <div className="flex flex-col gap-2.5 sm:flex-row sm:items-stretch">
                    <form onSubmit={handleCreateRoom} className="shrink-0">
                      <button
                        type="submit"
                        disabled={roomSubmitting}
                        className="esports-chamfer-sm min-h-[48px] w-full bg-[#2979FF] px-6 font-mono text-xs font-extrabold uppercase tracking-wider text-white shadow-[0_8px_22px_rgba(41,121,255,0.32)] transition-colors hover:bg-[#4D91FF] active:translate-y-[1px] disabled:opacity-60 sm:w-auto"
                      >
                        {roomSubmitting ? "MEMBUKA..." : "+ BUAT LOBBY DUEL"}
                      </button>
                    </form>

                    <form
                      onSubmit={handleJoinRoom}
                      className="flex flex-1 items-center gap-1.5 border border-[#2C3750] bg-[#0B0C10] p-1 focus-within:border-[#FF3355]"
                    >
                      <label htmlFor="room-code-input" className="sr-only">
                        Kode Room
                      </label>
                      <input
                        id="room-code-input"
                        type="text"
                        value={joinCode}
                        onChange={(e) => {
                          setJoinCode(e.target.value.toUpperCase());
                          if (entryError) setEntryError("");
                        }}
                        placeholder="MASUKKAN KODE: ISU-742"
                        className="min-h-[40px] w-full bg-transparent px-3 font-mono text-xs font-bold uppercase tracking-widest text-[#F4F6FA] placeholder:font-normal placeholder:tracking-normal placeholder:text-[#9BA7C2]/65 focus:outline-none sm:text-sm"
                      />
                      <button
                        type="submit"
                        disabled={roomSubmitting}
                        className="esports-chamfer-sm min-h-[40px] shrink-0 bg-[#FF3355] px-4 font-mono text-xs font-extrabold uppercase tracking-wider text-white transition-colors hover:bg-[#FF526F] disabled:opacity-60"
                      >
                        CONNECT
                      </button>
                    </form>
                  </div>

                  {entryError ? (
                    <p
                      role="alert"
                      className="inline-block rounded-sm border border-[#FF3355]/55 bg-[#FF3355]/15 px-3 py-1.5 font-mono text-xs font-bold text-[#FF6B84]"
                    >
                      {entryError}
                    </p>
                  ) : null}
                </div>

                {/* Quick Telemetry Feature Strip */}
                <div className="flex flex-wrap items-center gap-2 font-mono text-xs font-bold">
                  <Link
                    href="/tournaments"
                    className="esports-chamfer-sm inline-flex min-h-[38px] items-center gap-1.5 border border-[#FF3355]/45 bg-[#FF3355]/12 px-3 text-[#FF6B84] transition-colors hover:bg-[#FF3355] hover:text-white"
                  >
                    BRACKET TURNAMEN 1V1
                  </Link>
                  <Link
                    href="/daily"
                    className="esports-chamfer-sm inline-flex min-h-[38px] items-center gap-1.5 border border-[#18E299]/40 bg-[#18E299]/10 px-3 text-[#18E299] transition-colors hover:bg-[#18E299] hover:text-[#07150F]"
                  >
                    DAILY DECRYPT
                  </Link>
                  <Link
                    href="/characters"
                    className="esports-chamfer-sm inline-flex min-h-[38px] items-center gap-1.5 border border-[#2B354B] bg-[#13161F] px-3 text-[#C8D3EA] transition-colors hover:border-[#2979FF] hover:text-white"
                  >
                    <strong className="tabular-nums text-[#2979FF]">
                      {initialTotalCharacters > 0
                        ? `${initialTotalCharacters.toLocaleString("id-ID")}+`
                        : `${fullCatalog.length}+`}
                    </strong>{" "}
                    MAPPOOL
                  </Link>
                  <button
                    type="button"
                    onClick={() => setTutorialOpen(true)}
                    className="esports-chamfer-sm inline-flex min-h-[38px] items-center gap-1 border border-[#2B354B] bg-[#13161F] px-3 text-[#9BA7C2] transition-colors hover:border-[#2979FF] hover:text-[#F4F6FA]"
                  >
                    <HelpGuideIcon className="h-3.5 w-3.5 text-[#2979FF]" />
                    BRIEFING
                  </button>
                </div>
              </div>

              {/* Right 5 Cols: Tactical Dual-Card Telemetry Display */}
              <div className="hover-zone relative z-10 flex items-center justify-center gap-3.5 lg:col-span-5">
                <button
                  type="button"
                  onClick={() =>
                    setShowcaseIndex((prev) => (prev + 1) % fullCatalog.length)
                  }
                  title="Ganti sampel unit karakter"
                  aria-label="Ganti sampel unit karakter"
                  className="hover-reveal esports-chamfer-sm absolute right-2 top-0 z-20 flex h-10 w-10 items-center justify-center border border-[#2979FF]/60 bg-[#0B0C10]/90 text-[#2979FF] transition-colors hover:bg-[#2979FF] hover:text-white"
                >
                  <ShuffleThemeIcon className="h-4 w-4" />
                </button>

                <div className="transition-transform duration-300 sm:-rotate-2 sm:hover:rotate-0">
                  <SealedIdentityCard
                    ownerName={activePlayerName}
                    livesRemaining={3}
                    maxLives={3}
                    size="sm"
                  />
                </div>
                <div className="transition-transform duration-300 sm:translate-y-2.5 sm:rotate-2 sm:hover:rotate-0">
                  <RevealedIdentityCard
                    ownerName="TARGET // LAWAN"
                    character={showcaseCard}
                    highlightSelected
                    size="sm"
                  />
                </div>
              </div>
            </section>

            {/* Second Band: Player Telemetry Card (4 cols) + Championship Standings (8 cols) */}
            <section className="grid items-stretch gap-5 lg:grid-cols-12">
              <div className="lg:col-span-4">
                <UserProfileCard
                  id="profile-card"
                  nickname={nickname}
                  sigilId={selectedSigil}
                  discordConnected={discordConnected}
                  discordLabel={
                    liveUser ? `@${liveUser.usernameSlug}` : undefined
                  }
                  wins={userWins}
                  points={userPoints}
                  catalog={fullCatalog}
                  oshiCharactersOverride={liveUser?.oshiCharacters}
                  config={effectiveProfileConfig}
                  onOpenProfilePage={() => setStage("profile")}
                  onToggleDiscord={handleToggleDiscordPreview}
                />
              </div>

              {/* Tactical Esports Season Leaderboard */}
              <div className="hud-panel esports-chamfer flex flex-col justify-between p-5 sm:p-6 lg:col-span-8">
                {(() => {
                  const displayRows =
                    backendMode === "live"
                      ? liveLeaderboard.map((row) => {
                          const rowSigil =
                            HOUSE_SIGILS.find((s) => s.id === row.sigilId) ??
                            HOUSE_SIGILS[0];
                          return {
                            key: row.slug,
                            rank: row.rank,
                            slug: row.slug,
                            name: row.nickname,
                            kanji: rowSigil.kanji,
                            avatarUrl: sanitizeBannerUrl(row.avatarImageUrl ?? ""),
                            bannerUrl: sanitizeBannerUrl(row.bannerImageUrl ?? ""),
                            bannerId: row.bannerId ?? "",
                            wins: row.wins,
                            points: row.points,
                            isMe: liveUser?.usernameSlug === row.slug,
                          };
                        })
                      : rankedLeaderboard
                          .filter((r) => r.rank > 0)
                          .map((row) => ({
                            key: `${row.slug}-${row.isCurrentUser ? "me" : "s"}`,
                            rank: row.rank,
                            slug: row.slug,
                            name: row.name,
                            kanji: row.kanji,
                            avatarUrl:
                              row.isCurrentUser && safeNavAvatarUrl
                                ? safeNavAvatarUrl
                                : "",
                            bannerUrl: row.isCurrentUser
                              ? sanitizeBannerUrl(profileConfig.bannerImageUrl)
                              : "",
                            bannerId: row.isCurrentUser
                              ? profileConfig.bannerId
                              : "",
                            wins: row.wins,
                            points: row.points,
                            isMe: row.isCurrentUser,
                          }));

                  const top1 = displayRows[0] ?? null;
                  const top2 = displayRows[1] ?? null;
                  const top3 = displayRows[2] ?? null;
                  const podiumSlots = [top2, top1, top3].filter(
                    (x): x is NonNullable<typeof x> => Boolean(x)
                  );
                  const restRows = displayRows.slice(3);

                  return (
                    <div>
                      <div className="flex items-center justify-between border-b border-[#263046] pb-4 mb-4">
                        <h2 className="flex items-center gap-2 font-display text-lg uppercase tracking-wider text-[#F4F6FA]">
                          <TrophyRankIcon className="h-5 w-5 text-[#FFC83B]" />
                          Season Standings // Top Ranking
                        </h2>
                        <span className="font-mono text-[11px] font-bold uppercase text-[#2979FF]">
                          LIVE LADDER
                        </span>
                      </div>

                      {displayRows.length === 0 ? (
                        <div className="esports-chamfer-sm border border-[#263046] bg-[#0B0C10]/80 p-6 text-center">
                          <p className="text-sm font-bold text-[#F4F6FA]">
                            Belum ada pemenang tercatat di musim ini.
                          </p>
                          <p className="mt-1 text-xs text-[#9BA7C2]">
                            Login Discord lalu menangkan duel multiplayer untuk
                            mencatat skor di papan klasemen.
                          </p>
                        </div>
                      ) : (
                        <>
                          {/* Top 3 Tactical Podium */}
                          <div
                            className={`grid items-end gap-2.5 sm:gap-3 ${
                              podiumSlots.length === 1
                                ? "mx-auto max-w-xs grid-cols-1"
                                : podiumSlots.length === 2
                                  ? "grid-cols-2"
                                  : "grid-cols-3"
                            }`}
                          >
                            {podiumSlots.map((slot) => {
                              const isFirst = slot.rank === 1;
                              const presetBanner =
                                PROFILE_BANNERS.find(
                                  (b) => b.id === slot.bannerId
                                ) ??
                                PROFILE_BANNERS[
                                  (slot.rank - 1) % PROFILE_BANNERS.length
                                ];
                              return (
                                <Link
                                  key={slot.key}
                                  href={`/u/${slot.slug}`}
                                  style={{
                                    background: presetBanner.background,
                                  }}
                                  className={`esports-chamfer-sm group relative flex flex-col items-center overflow-hidden px-3 text-center transition-transform hover:-translate-y-0.5 ${
                                    isFirst
                                      ? "py-5 ring-2 ring-[#FFC83B] shadow-[0_14px_30px_rgba(255,200,59,0.18)]"
                                      : slot.rank === 2
                                        ? "py-4 ring-1 ring-[#2979FF]/60 hover:ring-[#2979FF]"
                                        : "py-4 ring-1 ring-[#FF3355]/50 hover:ring-[#FF3355]"
                                  }`}
                                >
                                  {slot.bannerUrl ? (
                                    <img
                                      src={slot.bannerUrl}
                                      alt=""
                                      width={320}
                                      height={200}
                                      loading="lazy"
                                      decoding="async"
                                      referrerPolicy="no-referrer"
                                      className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-70 transition-transform duration-300 group-hover:scale-105"
                                    />
                                  ) : null}
                                  <span
                                    aria-hidden="true"
                                    className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0B0C10]/95 via-[#0B0C10]/72 to-[#0B0C10]/45"
                                  />

                                  <span
                                    className={`relative z-10 rounded-sm px-2 py-0.5 font-mono text-[11px] font-black tabular-nums ${
                                      isFirst
                                        ? "bg-[#FFC83B] text-[#0B0C10]"
                                        : slot.rank === 2
                                          ? "bg-[#2979FF] text-white"
                                          : "bg-[#FF3355] text-white"
                                    }`}
                                  >
                                    #{slot.rank}
                                  </span>

                                  <span
                                    className={`relative z-10 mt-2.5 flex items-center justify-center overflow-hidden rounded-sm bg-[#0B0C10]/95 font-display shadow-lg ${
                                      isFirst
                                        ? "h-12 w-12 text-base text-[#FFC83B] ring-2 ring-[#FFC83B]"
                                        : "h-10 w-10 text-sm text-[#2979FF] ring-1 ring-white/25"
                                    }`}
                                  >
                                    {slot.avatarUrl ? (
                                      <img
                                        src={slot.avatarUrl}
                                        alt=""
                                        width={48}
                                        height={48}
                                        loading="lazy"
                                        decoding="async"
                                        referrerPolicy="no-referrer"
                                        className="h-full w-full object-cover"
                                      />
                                    ) : (
                                      slot.kanji
                                    )}
                                  </span>

                                  <p
                                    className={`relative z-10 mt-2 w-full truncate font-bold text-white group-hover:text-[#6EA6FF] ${
                                      isFirst ? "text-base" : "text-sm"
                                    }`}
                                  >
                                    {slot.name}
                                  </p>
                                  <p className="relative z-10 mt-0.5 font-mono text-[10.5px] font-bold uppercase tabular-nums text-[#9BA7C2]">
                                    {slot.wins}W
                                  </p>
                                  <p
                                    className={`relative z-10 mt-1 font-mono font-extrabold tabular-nums ${
                                      isFirst
                                        ? "text-base text-[#FFC83B]"
                                        : "text-sm text-[#F4F6FA]"
                                    }`}
                                  >
                                    {slot.points.toLocaleString("id-ID")} PT
                                  </p>
                                </Link>
                              );
                            })}
                          </div>

                          {/* Mobile-Friendly Column-Aligned Ranks #4+ */}
                          {restRows.length > 0 ? (
                            <div className="mt-5">
                              <div className="grid grid-cols-[40px_minmax(0,1fr)_54px_76px] sm:grid-cols-[48px_minmax(0,1fr)_84px_92px] items-center border-b border-[#263046] pb-2 font-mono text-[10.5px] font-bold uppercase tracking-wider text-[#9BA7C2]">
                                <span>RK</span>
                                <span>OPERATOR</span>
                                <span className="text-right">WIN</span>
                                <span className="text-right">PTS</span>
                              </div>
                              <div className="divide-y divide-[#222A3D] text-xs">
                                {restRows.map((row) => (
                                  <div
                                    key={row.key}
                                    className={`grid grid-cols-[40px_minmax(0,1fr)_54px_76px] sm:grid-cols-[48px_minmax(0,1fr)_84px_92px] items-center py-2.5 ${
                                      row.isMe ? "text-[#2979FF]" : ""
                                    }`}
                                  >
                                    <span className="font-mono font-bold tabular-nums text-[#9BA7C2]">
                                      #{row.rank}
                                    </span>
                                    <Link
                                      href={`/u/${row.slug}`}
                                      className="truncate pr-2 font-bold text-[#F4F6FA] transition-colors hover:text-[#2979FF]"
                                    >
                                      {row.name}
                                    </Link>
                                    <span className="text-right font-mono tabular-nums text-[#9BA7C2]">
                                      {row.wins}W
                                    </span>
                                    <span className="text-right font-mono font-extrabold tabular-nums text-[#F4F6FA]">
                                      {row.points.toLocaleString("id-ID")}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          ) : null}
                        </>
                      )}
                    </div>
                  );
                })()}
              </div>
            </section>
          </div>
        ) : null}

        {/* ==================== STAGE 1B: DEDICATED FULL USER PROFILE PAGE ==================== */}
        {stage === "profile" ? (
          <UserProfileFullPage
            nickname={nickname}
            sigilId={selectedSigil}
            discordConnected={discordConnected}
            discordLabel={liveUser ? `@${liveUser.usernameSlug}` : undefined}
            usernameSlug={currentUserSlug}
            wins={userWins}
            points={userPoints}
            catalog={fullCatalog}
            oshiCharactersOverride={liveUser?.oshiCharacters}
            collectionCharacters={liveUser?.collectionCharacters}
            progression={liveUser?.progression}
            recentMatches={liveUser?.recentMatches}
            config={effectiveProfileConfig}
            onOpenStudio={() => setStudioOpen(true)}
            onToggleDiscord={handleToggleDiscordPreview}
            onBackHome={() => setStage("landing")}
          />
        ) : null}

        {/* ==================== STAGE 2: LOBBY (PENNANT PARTY CARDS + TEMA 1 V2 HUD) ==================== */}
        {stage === "lobby" ? (
          <section className="space-y-5">
            {/* Slim Room Phase Header */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setStage("landing")}
                  aria-label="Kembali ke Beranda"
                  title="Kembali ke Beranda"
                  className="esports-chamfer-sm flex h-10 w-10 items-center justify-center border border-[#2B354B] bg-[#13161F] text-[#F4F6FA] transition-colors hover:border-[#2979FF] hover:text-white"
                >
                  <ChevronLeftIcon className="h-4 w-4" />
                </button>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="font-display text-lg uppercase tracking-wider text-[#F4F6FA]">
                      Room {roomCode}
                    </h1>
                    <button
                      type="button"
                      onClick={handleCopyCode}
                      aria-label={
                        copiedCode ? "Kode room tersalin" : "Salin kode room"
                      }
                      title={copiedCode ? "Kode tersalin" : "Salin kode room"}
                      className="esports-chamfer-sm flex h-8 w-8 items-center justify-center border border-[#283248] bg-[#13161F] text-[#18E299] transition-colors hover:border-[#18E299] hover:bg-[#18E299] hover:text-[#071510]"
                    >
                      {copiedCode ? (
                        <CheckSealIcon className="h-3.5 w-3.5" />
                      ) : (
                        <CopyDocIcon className="h-3.5 w-3.5" />
                      )}
                    </button>
                    <div className="ml-1 inline-flex border border-[#283248] bg-[#13161F] p-0.5">
                      {[
                        { id: "duel" as const, label: "1v1" },
                        { id: "party4" as const, label: "4 Pemain" },
                        { id: "party8" as const, label: "8 Pemain" },
                      ].map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setPlayerMode(opt.id)}
                          aria-pressed={playerMode === opt.id}
                          className={`min-h-[28px] px-2.5 font-mono text-[11px] font-bold uppercase transition-colors ${
                            playerMode === opt.id
                              ? "bg-[#2979FF] text-white"
                              : "text-[#9BA7C2] hover:text-[#F4F6FA]"
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <p className="font-mono text-xs text-[#9BA7C2]">
                    {1 + partyOpponents.length} / 8 UNIT IN SQUAD
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-wider">
                <span className="esports-chamfer-sm bg-[#2979FF] px-3 py-1 text-white">
                  01 // Lobby
                </span>
                <span className="text-[#283248]">/</span>
                <span className="text-[#9BA7C2]">02 // Mappool</span>
                <span className="text-[#283248]">/</span>
                <span className="text-[#9BA7C2]">03 // Arena</span>
              </div>
            </div>

            {kickedNames.length > 0 || hostActionNotice ? (
              <div className="esports-chamfer-sm flex flex-wrap items-center justify-between gap-2 border border-[#FFC83B]/45 bg-[#13161F] px-4 py-2.5 text-xs">
                <span className="font-bold text-[#FFC83B]">
                  {hostActionNotice || `${kickedNames.length} pemain dikeluarkan.`}
                </span>
                {kickedNames.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => {
                      setKickedNames([]);
                      setHostActionNotice("Semua kursi preview dipulihkan.");
                    }}
                    className="esports-chamfer-sm min-h-[32px] border border-[#2D3852] bg-[#0B0C10] px-3 font-mono text-[11px] font-bold uppercase text-[#F4F6FA] hover:border-[#2979FF]"
                  >
                    Pulihkan Kursi
                  </button>
                ) : null}
              </div>
            ) : null}

            {/* Banner Pennant Party Cards Grid (Synced with LiveRoomClient & Tema 1 V2) */}
            <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-5">
              {[
                {
                  id: "me",
                  rawName: activePlayerName,
                  nickname: activePlayerName,
                  isMe: true,
                  isHost: true,
                  isReady: myReady,
                  sigilId: selectedSigil,
                  bannerId: effectiveProfileConfig.bannerId,
                  bannerImageUrl: sanitizeBannerUrl(
                    effectiveProfileConfig.bannerImageUrl
                  ),
                  avatarImageUrl: safeNavAvatarUrl,
                  accentColor: effectiveProfileConfig.accentColor || "#18E299",
                  grantedTitle:
                    liveUser?.grantedTitle ??
                    grantedTitlesBySlug[currentUserSlug] ??
                    "",
                  wins: userWins,
                  hasDiscord: discordConnected,
                },
                ...partyOpponents.map((opp, idx) => {
                  const sig = HOUSE_SIGILS[(idx + 1) % HOUSE_SIGILS.length];
                  return {
                    id: opp.name,
                    rawName: opp.name,
                    nickname: opp.name,
                    isMe: false,
                    isHost: false,
                    isReady: idx !== partyOpponents.length - 1,
                    sigilId: sig.id,
                    bannerId:
                      PROFILE_BANNERS[(idx + 1) % PROFILE_BANNERS.length].id,
                    bannerImageUrl: "",
                    avatarImageUrl: "",
                    accentColor: "#18E299",
                    grantedTitle: "",
                    wins: Math.max(0, 4 - idx),
                    hasDiscord: true,
                  };
                }),
              ].map((p) => {
                const sig =
                  HOUSE_SIGILS.find((s) => s.id === p.sigilId) ??
                  HOUSE_SIGILS[0];
                const presetBanner =
                  PROFILE_BANNERS.find((b) => b.id === p.bannerId) ??
                  PROFILE_BANNERS[
                    HOUSE_SIGILS.findIndex((s) => s.id === sig.id) %
                      PROFILE_BANNERS.length
                  ];
                const accent = p.accentColor || "#18E299";
                const frameBg = p.isHost
                  ? "bg-gradient-to-b from-[#FFC83B] via-[#FFC83B]/70 to-[#FFC83B]/35"
                  : p.isReady
                    ? "bg-gradient-to-b from-[#18E299]/80 via-[#18E299]/35 to-[#283248]"
                    : "bg-[#283248]";
                const dropGlow = p.isHost
                  ? "drop-shadow-[0_14px_24px_rgba(255,200,59,0.16)]"
                  : "drop-shadow-[0_14px_24px_rgba(0,0,0,0.5)]";

                return (
                  <div
                    key={p.id}
                    className={`party-card-shell hover-zone ${dropGlow}`}
                  >
                    <div
                      className={`shape-pennant ${frameBg} h-[306px] p-[2px] sm:h-[330px]`}
                    >
                      <article
                        style={{ background: presetBanner.background }}
                        className="shape-pennant relative flex h-full w-full flex-col justify-between overflow-hidden bg-[#0D1018]"
                      >
                        {p.bannerImageUrl ? (
                          <img
                            src={p.bannerImageUrl}
                            alt=""
                            width={260}
                            height={340}
                            referrerPolicy="no-referrer"
                            className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-80"
                          />
                        ) : (
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-0 flex items-center justify-center select-none font-display text-[112px] text-white/[0.08]"
                          >
                            {sig.kanji}
                          </span>
                        )}
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0B0C10] via-[#0B0C10]/50 to-black/40"
                        />

                        {/* Top Row */}
                        <div className="relative z-10 flex items-center justify-between px-3.5 pt-3">
                          <div className="flex items-center gap-1.5">
                            <span
                              title="Online"
                              className="h-2 w-2 shrink-0 rounded-full bg-[#18E299] shadow-[0_0_8px_rgba(24,226,153,0.75)]"
                            />
                            {p.isHost ? (
                              <span className="rounded-sm bg-[#FFC83B] px-2 py-0.5 font-mono text-[10px] font-black uppercase tracking-wider text-[#0B0C10]">
                                Host
                              </span>
                            ) : (
                              <span className="font-mono text-[10px] font-bold tabular-nums text-[#C8D3EA]">
                                {p.hasDiscord ? `${p.wins} WIN` : "GUEST"}
                              </span>
                            )}
                          </div>

                          {!p.isMe ? (
                            <button
                              type="button"
                              onClick={() => handleKickPlayer(p.rawName)}
                              title={`Kick ${p.nickname}`}
                              aria-label={`Kick ${p.nickname}`}
                              className="hover-reveal flex h-7 w-7 items-center justify-center rounded-sm border border-[#FF3355]/45 bg-[#0B0C10]/85 text-[#FF5C77] transition-colors hover:bg-[#FF3355] hover:text-white"
                            >
                              <CrossSealIcon className="h-3.5 w-3.5" />
                            </button>
                          ) : (
                            <span />
                          )}
                        </div>

                        {/* Center: Avatar + Name + Sigil/Title */}
                        <div className="relative z-10 flex flex-col items-center px-3 text-center">
                          <span
                            style={{ color: accent }}
                            className="esports-chamfer-sm flex h-[72px] w-[72px] items-center justify-center overflow-hidden border border-[#2D3852] bg-[#13161F]/95 font-display text-2xl shadow-2xl"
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

                          <h2 className="mt-3 w-full truncate font-display text-base uppercase tracking-wide text-[#F4F6FA]">
                            {p.nickname}
                          </h2>
                          {p.grantedTitle ? (
                            <span
                              style={{
                                backgroundColor: accent,
                                color: "#071510",
                              }}
                              className="mt-1 rounded-sm px-2.5 py-0.5 font-mono text-[10px] font-black uppercase"
                            >
                              {p.grantedTitle}
                            </span>
                          ) : (
                            <span className="mt-1 rounded-sm border border-[#283248] bg-[#13161F]/90 px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase text-[#C8D3EA]">
                              {sig.shortLabel}
                            </span>
                          )}
                        </div>

                        {/* Bottom Heraldic Pennant-Crest READY Button / Status */}
                        <div className="relative z-10 px-2.5 pb-2 pt-1">
                          {p.isMe ? (
                            <div
                              className={`pennant-crest p-[1.5px] transition hover:brightness-110 ${
                                p.isReady ? "bg-[#18E299]" : "bg-[#2D3852]"
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => setMyReady((prev) => !prev)}
                                className={`pennant-crest flex h-[54px] w-full items-start justify-center pt-2.5 font-mono text-xs font-black uppercase tracking-[0.14em] transition-colors ${
                                  p.isReady
                                    ? "bg-[#18E299] text-[#071510]"
                                    : "bg-[#13161F] text-[#F4F6FA] hover:bg-[#192136]"
                                }`}
                              >
                                {p.isReady ? "READY" : "NOT READY"}
                              </button>
                            </div>
                          ) : (
                            <div
                              className={`pennant-crest p-[1.5px] ${
                                p.isReady ? "bg-[#18E299]/55" : "bg-[#283248]"
                              }`}
                            >
                              <div
                                className={`pennant-crest flex h-[54px] w-full items-start justify-center gap-1.5 pt-2.5 font-mono text-[11px] font-black uppercase tracking-[0.12em] ${
                                  p.isReady
                                    ? "bg-[#0B221D] text-[#18E299]"
                                    : "bg-[#0D1018]/95 text-[#9BA7C2]"
                                }`}
                              >
                                <span
                                  className={`mt-1 h-1.5 w-1.5 rounded-full ${
                                    p.isReady ? "bg-[#18E299]" : "bg-[#4A556E]"
                                  }`}
                                />
                                <span>{p.isReady ? "READY" : "NOT READY"}</span>
                              </div>
                            </div>
                          )}
                        </div>
                      </article>
                    </div>
                  </div>
                );
              })}

              {/* Empty Pennant Invite Slot */}
              {1 + partyOpponents.length < 8 ? (
                <div className="party-card-shell">
                  <div className="shape-pennant h-[306px] bg-[#283248] p-[2px] transition-colors hover:bg-[#2979FF] sm:h-[330px]">
                    <button
                      type="button"
                      onClick={handleCopyCode}
                      className="shape-pennant group flex h-full w-full flex-col items-center justify-center gap-3 bg-[#13161F] p-4 pb-10 text-center transition-colors hover:bg-[#171E2E]"
                    >
                      <span className="esports-chamfer-sm flex h-12 w-12 items-center justify-center border border-[#2D3852] bg-[#0D1018] text-[#9BA7C2] transition-colors group-hover:border-[#2979FF] group-hover:bg-[#2979FF] group-hover:text-white">
                        <PlusInviteIcon className="h-5 w-5" />
                      </span>
                      <div>
                        <p className="font-display text-sm uppercase tracking-wider text-[#F4F6FA]">
                          {copiedCode ? "Kode Tersalin" : "Undang Teman"}
                        </p>
                        <p className="mt-0.5 font-mono text-[11px] text-[#9BA7C2]">
                          Klik untuk salin kode
                        </p>
                      </div>
                    </button>
                  </div>
                </div>
              ) : null}
            </div>

            {/* Horizontal Bottom Command Dock (Tema 1 V2 HUD) */}
            <div className="hud-panel esports-chamfer-sm flex flex-col gap-4 p-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#9BA7C2]">
                    Ritme
                  </span>
                  <div className="inline-flex border border-[#283248] bg-[#0B0C10] p-1">
                    {(["turn-based", "free-flow"] as const).map((r) => (
                      <button
                        key={r}
                        type="button"
                        aria-pressed={rhythm === r}
                        onClick={() => setRhythm(r)}
                        className={`min-h-[34px] rounded-sm px-3 font-mono text-xs transition-colors ${
                          rhythm === r
                            ? "bg-[#2979FF] font-black text-white"
                            : "font-bold text-[#9BA7C2] hover:text-[#F4F6FA]"
                        }`}
                      >
                        {r === "turn-based" ? "Turn-Based" : "Free-Flow"}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#9BA7C2]">
                    Nyawa
                  </span>
                  <div className="inline-flex border border-[#283248] bg-[#0B0C10] p-1">
                    {[
                      { val: 1, label: "1" },
                      { val: 3, label: "3" },
                      { val: 5, label: "5" },
                      { val: 0, label: "Bebas" },
                    ].map((opt) => (
                      <button
                        key={opt.val}
                        type="button"
                        aria-pressed={maxLives === opt.val}
                        onClick={() => setMaxLives(opt.val)}
                        className={`min-h-[34px] rounded-sm px-2.5 font-mono text-xs transition-colors ${
                          maxLives === opt.val
                            ? "bg-[#2979FF] font-black text-white"
                            : "font-bold text-[#9BA7C2] hover:text-[#F4F6FA]"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {playerMode !== "duel" ? (
                  <>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#9BA7C2]">
                        Waktu
                      </span>
                      <div className="inline-flex border border-[#283248] bg-[#0B0C10] p-1">
                        {[
                          { val: 0, label: "Bebas" },
                          { val: 30, label: "30 dtk" },
                          { val: 45, label: "45 dtk" },
                        ].map((opt) => (
                          <button
                            key={opt.val}
                            type="button"
                            aria-pressed={turnTimer === opt.val}
                            onClick={() => setTurnTimer(opt.val)}
                            className={`min-h-[34px] rounded-sm px-2.5 font-mono text-xs transition-colors ${
                              turnTimer === opt.val
                                ? "bg-[#2979FF] font-black text-white"
                                : "font-bold text-[#9BA7C2] hover:text-[#F4F6FA]"
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#9BA7C2]">
                        Selesai
                      </span>
                      <div className="inline-flex border border-[#283248] bg-[#0B0C10] p-1">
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
                            aria-pressed={partyFinish === opt.id}
                            onClick={() => setPartyFinish(opt.id)}
                            className={`min-h-[34px] rounded-sm px-3 font-mono text-xs transition-colors ${
                              partyFinish === opt.id
                                ? "bg-[#18E299] font-black text-[#071510]"
                                : "font-bold text-[#9BA7C2] hover:text-[#F4F6FA]"
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </>
                ) : null}
              </div>

              <button
                type="button"
                onClick={() => setStage("assign")}
                className="esports-chamfer-sm min-h-[46px] shrink-0 bg-[#FFC83B] px-7 font-mono text-xs font-black uppercase tracking-wider text-[#0B0C10] shadow-lg transition-colors hover:bg-[#FFD866]"
              >
                Mulai Pilih Kartu
              </button>
            </div>
          </section>
        ) : null}

        {/* ==================== STAGE 3: DB-ONLY CHARACTER PICKER (UNIFIED MAPPOOL SHEET 8/4 + TEMA 1 V2) ==================== */}
        {stage === "assign" ? (
          <section className="space-y-4">
            {hostActionNotice ? (
              <p
                role="status"
                className="esports-chamfer-sm border border-[#FFC83B]/45 bg-[#FFC83B]/12 px-4 py-2.5 font-mono text-xs font-bold text-[#FFC83B]"
              >
                {hostActionNotice}
              </p>
            ) : null}

            <article className="hud-panel esports-chamfer overflow-hidden">
              {/* Top Strip */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#252D40] bg-[#0D1018]/90 px-5 py-4 sm:px-7">
                <div>
                  <h1 className="font-display text-lg uppercase tracking-wider text-[#F4F6FA]">
                    Pilihkan Kartu untuk{" "}
                    <span className="text-[#FFC83B]">Raka</span>
                  </h1>
                  <p className="mt-0.5 font-mono text-xs text-[#9BA7C2]">
                    {partyOpponents.length} / {1 + partyOpponents.length} UNIT LOCKED // MAPPOOL ({fullCatalog.length} ENTRI)
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleAutoAssignAfk}
                    className="esports-chamfer-sm min-h-[40px] border border-[#FFC83B]/45 bg-[#13161F] px-4 font-mono text-xs font-extrabold uppercase tracking-wider text-[#FFC83B] transition-colors hover:bg-[#FFC83B] hover:text-[#0B0C10]"
                  >
                    Auto-Assign Acak
                  </button>
                </div>
              </div>

              {/* Attached 8/4 Body */}
              <div className="grid lg:grid-cols-12">
                {/* Left 8 Cols: Wide Search + Acak Kartu + On-Demand Filter Drawer + 2-Col Mappool Grid */}
                <div className="space-y-3.5 p-5 sm:p-6 lg:col-span-8">
                  <div className="relative">
                    <div className="flex items-center gap-2">
                      <div className="esports-chamfer-sm flex flex-1 items-center gap-2 border border-[#2B354B] bg-[#0B0C10] px-3.5 focus-within:border-[#2979FF]">
                        <SearchGlassIcon className="h-4 w-4 shrink-0 text-[#9BA7C2]" />
                        <label htmlFor="catalog-search" className="sr-only">
                          Cari nama karakter atau series
                        </label>
                        <input
                          id="catalog-search"
                          type="search"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="Cari nama karakter atau series..."
                          className="min-h-[42px] w-full bg-transparent text-sm text-[#F4F6FA] placeholder:text-[#7A87A3] focus:outline-none"
                        />
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          if (filteredCatalog.length > 0) {
                            const pick =
                              filteredCatalog[
                                Math.floor(
                                  Math.random() * filteredCatalog.length
                                )
                              ];
                            setSelectedOpponentCard(pick);
                          }
                        }}
                        title="Pilih karakter acak dari katalog"
                        className="esports-chamfer-sm flex min-h-[42px] shrink-0 items-center gap-1.5 border border-[#18E299]/50 bg-[#18E299]/14 px-3.5 font-mono text-xs font-extrabold uppercase tracking-wider text-[#18E299] transition-colors hover:bg-[#18E299] hover:text-[#071510]"
                      >
                        <ShuffleThemeIcon className="h-3.5 w-3.5" />
                        <span>Acak Kartu</span>
                      </button>

                      <button
                        type="button"
                        aria-expanded={filterDrawerOpen}
                        onClick={() => setFilterDrawerOpen((v) => !v)}
                        className={`esports-chamfer-sm relative flex min-h-[42px] shrink-0 items-center gap-2 border px-3.5 font-mono text-xs font-bold uppercase tracking-wider transition-colors ${
                          filterDrawerOpen ||
                          filterCategory !== "all" ||
                          seriesQuery.trim()
                            ? "border-[#FFC83B]/60 bg-[#FFC83B]/14 text-[#FFC83B]"
                            : "border-[#2B354B] bg-[#0B0C10] text-[#9BA7C2] hover:border-[#2979FF] hover:text-[#F4F6FA]"
                        }`}
                      >
                        <FilterSlidersIcon className="h-4 w-4" />
                        <span>Filter</span>
                        {filterCategory !== "all" || seriesQuery.trim() ? (
                          <span className="h-2 w-2 rounded-full bg-[#FFC83B]" />
                        ) : null}
                      </button>
                    </div>

                    {/* On-Demand Filter Drawer */}
                    {filterDrawerOpen ? (
                      <div className="esports-chamfer-sm mt-2.5 space-y-3 border border-[#2D3852] bg-[#0B0C10] p-3.5 shadow-2xl">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#9BA7C2]">
                            Filter Kategori &amp; Series
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setFilterCategory("all");
                              setSeriesQuery("");
                              setFilterDrawerOpen(false);
                            }}
                            className="font-mono text-[11px] font-bold text-[#68A3FF] hover:underline"
                          >
                            Reset ke Top {TOP_DEFAULT_LIMIT}
                          </button>
                        </div>

                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setFilterCategory("all");
                              setFilterDrawerOpen(false);
                            }}
                            className={`min-h-[36px] rounded-sm px-3 font-mono text-xs ${
                              filterCategory === "all"
                                ? "bg-[#2979FF] font-black text-white"
                                : "border border-[#283248] bg-[#13161F] font-bold text-[#9BA7C2] hover:text-[#F4F6FA]"
                            }`}
                          >
                            Semua
                          </button>
                          {CATEGORIES.map((cat) => (
                            <button
                              key={cat.id}
                              type="button"
                              onClick={() => {
                                setFilterCategory(cat.id);
                                setFilterDrawerOpen(false);
                              }}
                              className={`min-h-[36px] rounded-sm px-3 font-mono text-xs ${
                                filterCategory === cat.id
                                  ? "bg-[#2979FF] font-black text-white"
                                  : "border border-[#283248] bg-[#13161F] font-bold text-[#9BA7C2] hover:text-[#F4F6FA]"
                              }`}
                            >
                              {cat.label}
                            </button>
                          ))}
                        </div>

                        <div>
                          <label
                            htmlFor="series-search"
                            className="mb-1 block font-mono text-[11px] font-bold uppercase text-[#9BA7C2]"
                          >
                            Series / Agensi
                          </label>
                          <input
                            id="series-search"
                            type="search"
                            list="series-suggestions"
                            value={seriesQuery}
                            onChange={(e) => setSeriesQuery(e.target.value)}
                            placeholder="Contoh: Blue Archive, Genshin, Hololive..."
                            className="esports-chamfer-sm min-h-[38px] w-full border border-[#2B354B] bg-[#13161F] px-3 text-xs text-[#F4F6FA] placeholder:text-[#7A87A3] focus:border-[#2979FF] focus:outline-none"
                          />
                          <datalist id="series-suggestions">
                            {uniqueSeries.map((series) => (
                              <option key={series} value={series} />
                            ))}
                          </datalist>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {[
                            "Blue Archive",
                            "Genshin Impact",
                            "Honkai: Star Rail",
                            "Hololive ID",
                            "Jujutsu Kaisen",
                          ].map((series) => {
                            const active =
                              seriesQuery.trim().toLowerCase() ===
                              series.toLowerCase();
                            return (
                              <button
                                key={series}
                                type="button"
                                onClick={() =>
                                  setSeriesQuery(active ? "" : series)
                                }
                                className={`min-h-[30px] rounded-sm px-2.5 font-mono text-[11px] font-bold transition-colors ${
                                  active
                                    ? "bg-[#FFC83B] text-[#0B0C10]"
                                    : "border border-[#283248] bg-[#13161F] text-[#9BA7C2] hover:text-[#F4F6FA]"
                                }`}
                              >
                                {series}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ) : null}
                  </div>

                  {/* Result Summary Bar */}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <p className="text-[#9BA7C2]">
                      {isDefaultTop20View ? (
                        <>
                          Default:{" "}
                          <strong className="font-mono text-[#FFC83B]">
                            Top {filteredCatalog.length} karakter rating tertinggi
                          </strong>{" "}
                          (urutan contoh preview).
                        </>
                      ) : (
                        <>
                          Menampilkan{" "}
                          <strong className="text-[#F4F6FA]">
                            {filteredCatalog.length} karakter
                          </strong>
                          {seriesQuery.trim()
                            ? ` dari series "${seriesQuery.trim()}"`
                            : ""}
                          .
                        </>
                      )}
                    </p>
                    {!isDefaultTop20View ? (
                      <button
                        type="button"
                        onClick={() => {
                          setSearchQuery("");
                          setSeriesQuery("");
                          setFilterCategory("all");
                        }}
                        className="font-mono text-xs font-bold text-[#68A3FF] hover:underline"
                      >
                        Reset ke Top {TOP_DEFAULT_LIMIT}
                      </button>
                    ) : null}
                  </div>

                  {filteredCatalog.length === 0 ? (
                    <div className="esports-chamfer-sm border border-[#252D40] bg-[#0B0C10] p-8 text-center">
                      <p className="font-display text-lg uppercase text-[#F4F6FA]">
                        Belum ketemu di katalog preview
                      </p>
                      <p className="mt-1 text-xs text-[#9BA7C2]">
                        Coba kata kunci karakter atau nama series lain, atau
                        kembali ke daftar Top {TOP_DEFAULT_LIMIT}.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setSearchQuery("");
                          setSeriesQuery("");
                          setFilterCategory("all");
                        }}
                        className="esports-chamfer-sm mt-4 min-h-[40px] bg-[#2979FF] px-5 font-mono text-xs font-extrabold uppercase text-white hover:bg-[#448AFF]"
                      >
                        Kembali ke Top {TOP_DEFAULT_LIMIT}
                      </button>
                    </div>
                  ) : (
                    <div className="grid max-h-[520px] gap-2.5 overflow-y-auto pr-1 sm:grid-cols-2">
                      {filteredCatalog.map((item) => (
                        <CharacterBannerTile
                          key={item.id}
                          character={item}
                          selected={selectedOpponentCard.id === item.id}
                          onSelect={() => setSelectedOpponentCard(item)}
                        />
                      ))}
                    </div>
                  )}
                </div>

                {/* Right 4 Cols: Attached Preview Pedestal (with 3D FLIP Inspect!) */}
                <aside className="flex flex-col items-center justify-between gap-4 border-t border-[#252D40] bg-[#0D1018]/75 p-5 sm:p-6 lg:col-span-4 lg:border-l lg:border-t-0">
                  <div className="flex w-full flex-col items-center">
                    <RevealedIdentityCard
                      ownerName="Raka (Target)"
                      character={selectedOpponentCard}
                      highlightSelected
                      inspectOnCardClick
                      onInspectFacts={(rect, sourceEl) =>
                        setFactSheetTarget({
                          character: selectedOpponentCard,
                          originRect: rect ?? null,
                          sourceEl: sourceEl ?? null,
                        })
                      }
                      size="md"
                    />
                    <p className="esports-chamfer-sm mt-3.5 w-full border border-[#252D40] bg-[#0B0C10] p-3 text-xs leading-relaxed text-[#C8D3EA]">
                      {selectedOpponentCard.factSheet}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handleStartMatchFromAssign}
                    className="esports-chamfer-sm min-h-[48px] w-full bg-[#FFC83B] px-6 py-3 font-mono text-xs font-black uppercase tracking-wider text-[#0B0C10] shadow-lg transition-colors hover:bg-[#FFD866]"
                  >
                    Segel Kartu &amp; Duduk di Meja
                  </button>
                </aside>
              </div>
            </article>
          </section>
        ) : null}

        {/* ==================== STAGE 4: 16:9 PERSPECTIVE TABLETOP + TEMA 1 V2 TACTICAL ARENA ==================== */}
        {stage === "play" ? (
          <section className="space-y-3 pb-20 lg:flex lg:min-h-0 lg:flex-1 lg:flex-col lg:gap-2 lg:space-y-0 lg:overflow-hidden lg:pb-0">
            {/* Compact Single-Row Demo Controls Toolbar (Tema 1 V2) */}
            <div className="hud-header-bar esports-chamfer-sm mx-auto flex w-full max-w-[1240px] shrink-0 flex-wrap items-center justify-between gap-2 border border-[#283248] px-3 py-1.5">
              <div className="flex items-center gap-2 text-xs">
                <span className="font-display uppercase tracking-wider text-[#F4F6FA]">
                  Meja Permainan
                </span>
                <span className="rounded-sm border border-[#2979FF]/45 bg-[#2979FF]/16 px-1.5 py-0.5 font-mono text-[10.5px] font-bold text-[#68A3FF]">
                  {roomCode}
                </span>
                <span className="hidden font-mono text-[11px] text-[#9BA7C2] sm:inline">
                  // {rhythm === "turn-based" ? "TURN-BASED" : "FREE-FLOW"} · Klik kartu lawan untuk Dossier
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <div className="inline-flex border border-[#283248] bg-[#0B0C10] p-0.5">
                  {[
                    { id: "duel" as const, label: "1v1" },
                    { id: "party4" as const, label: "4P" },
                    { id: "party8" as const, label: "8P" },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setPlayerMode(opt.id)}
                      aria-pressed={playerMode === opt.id}
                      className={`min-h-[26px] rounded-sm px-2.5 font-mono text-[11px] font-bold uppercase transition-colors ${
                        playerMode === opt.id
                          ? "bg-[#2979FF] text-white"
                          : "text-[#9BA7C2] hover:text-[#F4F6FA]"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={handleSkipTurn}
                  className="esports-chamfer-sm min-h-[28px] border border-[#FFC83B]/45 bg-[#FFC83B]/12 px-2.5 font-mono text-[11px] font-bold uppercase text-[#FFC83B] transition-colors hover:bg-[#FFC83B] hover:text-[#0B0C10]"
                >
                  Skip Giliran
                </button>

                {activeTurnOpponent ? (
                  <button
                    type="button"
                    onClick={() => handleKickPlayer(activeTurnOpponent.name)}
                    className="esports-chamfer-sm min-h-[28px] border border-[#FF3355]/45 bg-[#FF3355]/12 px-2.5 font-mono text-[11px] font-bold uppercase text-[#FF5C77] transition-colors hover:bg-[#FF3355] hover:text-white"
                  >
                    Kick {activeTurnOpponent.name}
                  </button>
                ) : null}

                <button
                  type="button"
                  onClick={() => setShowDevPeek((prev) => !prev)}
                  aria-pressed={showDevPeek}
                  className="esports-chamfer-sm min-h-[28px] border border-[#2D3852] bg-[#13161F] px-2.5 font-mono text-[11px] font-bold uppercase text-[#F4F6FA] transition-colors hover:border-[#2979FF]"
                >
                  {showDevPeek ? "Tutup Kunci" : "Intip Jawaban"}
                </button>
              </div>
            </div>

            {/* 16:9 PERSPECTIVE TABLETOP ARENA */}
            {(() => {
              const DEMO_SEAT_FORMATIONS: Record<
                number,
                { x: number; y: number; tiltClass: string; cardWidthClass: string }[]
              > = {
                1: [{ x: 50, y: 21, tiltClass: "", cardWidthClass: "w-[92px] sm:w-[106px]" }],
                2: [
                  { x: 24, y: 23, tiltClass: "[transform:perspective(640px)_rotateY(12deg)_rotateZ(-2deg)]", cardWidthClass: "w-[88px] sm:w-[102px]" },
                  { x: 76, y: 23, tiltClass: "[transform:perspective(640px)_rotateY(-12deg)_rotateZ(2deg)]", cardWidthClass: "w-[88px] sm:w-[102px]" },
                ],
                3: [
                  { x: 14, y: 49, tiltClass: "[transform:perspective(640px)_rotateY(14deg)_rotateZ(-3deg)]", cardWidthClass: "w-[86px] sm:w-[98px]" },
                  { x: 50, y: 20, tiltClass: "", cardWidthClass: "w-[86px] sm:w-[98px]" },
                  { x: 86, y: 49, tiltClass: "[transform:perspective(640px)_rotateY(-14deg)_rotateZ(3deg)]", cardWidthClass: "w-[86px] sm:w-[98px]" },
                ],
                4: [
                  { x: 13, y: 51, tiltClass: "[transform:perspective(640px)_rotateY(14deg)_rotateZ(-3deg)]", cardWidthClass: "w-[80px] sm:w-[92px]" },
                  { x: 33, y: 20, tiltClass: "", cardWidthClass: "w-[80px] sm:w-[92px]" },
                  { x: 67, y: 20, tiltClass: "", cardWidthClass: "w-[80px] sm:w-[92px]" },
                  { x: 87, y: 51, tiltClass: "[transform:perspective(640px)_rotateY(-14deg)_rotateZ(3deg)]", cardWidthClass: "w-[80px] sm:w-[92px]" },
                ],
                5: [
                  { x: 12, y: 53, tiltClass: "[transform:perspective(640px)_rotateY(14deg)_rotateZ(-3deg)]", cardWidthClass: "w-[76px] sm:w-[88px]" },
                  { x: 24, y: 22, tiltClass: "[transform:perspective(640px)_rotateY(10deg)_rotateZ(-2deg)]", cardWidthClass: "w-[76px] sm:w-[88px]" },
                  { x: 50, y: 19, tiltClass: "", cardWidthClass: "w-[76px] sm:w-[88px]" },
                  { x: 76, y: 22, tiltClass: "[transform:perspective(640px)_rotateY(-10deg)_rotateZ(2deg)]", cardWidthClass: "w-[76px] sm:w-[88px]" },
                  { x: 88, y: 53, tiltClass: "[transform:perspective(640px)_rotateY(-14deg)_rotateZ(3deg)]", cardWidthClass: "w-[76px] sm:w-[88px]" },
                ],
                6: [
                  { x: 11, y: 58, tiltClass: "[transform:perspective(640px)_rotateY(14deg)_rotateZ(-3deg)]", cardWidthClass: "w-[72px] sm:w-[84px]" },
                  { x: 15, y: 26, tiltClass: "[transform:perspective(640px)_rotateY(10deg)_rotateZ(-2deg)]", cardWidthClass: "w-[72px] sm:w-[84px]" },
                  { x: 37, y: 19, tiltClass: "", cardWidthClass: "w-[72px] sm:w-[84px]" },
                  { x: 63, y: 19, tiltClass: "", cardWidthClass: "w-[72px] sm:w-[84px]" },
                  { x: 85, y: 26, tiltClass: "[transform:perspective(640px)_rotateY(-10deg)_rotateZ(2deg)]", cardWidthClass: "w-[72px] sm:w-[84px]" },
                  { x: 89, y: 58, tiltClass: "[transform:perspective(640px)_rotateY(-14deg)_rotateZ(3deg)]", cardWidthClass: "w-[72px] sm:w-[84px]" },
                ],
                7: [
                  { x: 11, y: 59, tiltClass: "[transform:perspective(640px)_rotateY(14deg)_rotateZ(-3deg)]", cardWidthClass: "w-[70px] sm:w-[82px]" },
                  { x: 15, y: 27, tiltClass: "[transform:perspective(640px)_rotateY(10deg)_rotateZ(-2deg)]", cardWidthClass: "w-[70px] sm:w-[82px]" },
                  { x: 32, y: 19, tiltClass: "", cardWidthClass: "w-[70px] sm:w-[82px]" },
                  { x: 50, y: 18, tiltClass: "", cardWidthClass: "w-[70px] sm:w-[82px]" },
                  { x: 68, y: 19, tiltClass: "", cardWidthClass: "w-[70px] sm:w-[82px]" },
                  { x: 85, y: 27, tiltClass: "[transform:perspective(640px)_rotateY(-10deg)_rotateZ(2deg)]", cardWidthClass: "w-[70px] sm:w-[82px]" },
                  { x: 89, y: 59, tiltClass: "[transform:perspective(640px)_rotateY(-14deg)_rotateZ(3deg)]", cardWidthClass: "w-[70px] sm:w-[82px]" },
                ],
              };
              const visibleOpps = partyOpponents.slice(0, 7);
              const formation =
                DEMO_SEAT_FORMATIONS[Math.max(1, visibleOpps.length)] ??
                DEMO_SEAT_FORMATIONS[7];
              const activeOppIdx = visibleOpps.findIndex((o) =>
                Boolean(o.isActiveTurn)
              );
              const activeTurnCoord =
                activeOppIdx >= 0
                  ? (formation[activeOppIdx] ?? formation[0])
                  : { x: 50, y: 86 };
              const isMyTurnDemo = activeOppIdx < 0;
              const maxTableWidthClass = isDemoRoute
                ? "min-[600px]:w-[min(100%,calc((100dvh-108px)*16/9))]"
                : "min-[600px]:w-[min(100%,calc((100dvh-165px)*16/9))]";

              return (
                <div className="relative flex min-h-0 flex-1 items-center justify-center">
                  <div
                    className={`relative mx-auto w-full max-w-[1240px] overflow-hidden rounded-xl border border-[#283248] shadow-[0_24px_60px_rgba(0,0,0,0.7)] min-[600px]:aspect-[16/9] ${maxTableWidthClass} ${
                      tableFeltTheme === "emerald"
                        ? "table-felt-emerald"
                        : "table-felt-night"
                    }`}
                  >
                    {/* Tema 1 V2 Tactical Broadcast Arch, Telemetry Grid, Center Interrogator Hexagon & Rotating Focus Arrow */}
                    <svg
                      viewBox="0 0 1280 720"
                      preserveAspectRatio="none"
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 hidden h-full w-full min-[600px]:block"
                    >
                      <defs>
                        <linearGradient id="demoWoodGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop
                            offset="0%"
                            stopColor={
                              tableFeltTheme === "emerald" ? "#161E2E" : "#111A2E"
                            }
                          />
                          <stop
                            offset="55%"
                            stopColor={
                              tableFeltTheme === "emerald" ? "#0F1420" : "#0C1324"
                            }
                          />
                          <stop offset="100%" stopColor="#090B10" />
                        </linearGradient>
                      </defs>
                      <path
                        d="M 0 0 L 1280 0 L 1280 104 L 1060 22 L 220 22 L 0 104 Z"
                        fill="url(#demoWoodGrad)"
                      />
                      <path
                        d="M 0 104 L 220 22 L 640 22"
                        fill="none"
                        stroke="rgba(41, 121, 255, 0.55)"
                        strokeWidth="3"
                      />
                      <path
                        d="M 640 22 L 1060 22 L 1280 104"
                        fill="none"
                        stroke="rgba(255, 51, 85, 0.55)"
                        strokeWidth="3"
                      />
                      <polygon
                        points="110,136 1170,136 1218,392 1170,646 110,646 62,392"
                        fill="none"
                        stroke="rgba(155, 167, 194, 0.11)"
                        strokeWidth="1.5"
                      />
                      <text
                        x="640"
                        y="244"
                        textAnchor="middle"
                        fill="rgba(155, 167, 194, 0.14)"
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
                        fill="rgba(41, 121, 255, 0.16)"
                        fontFamily="var(--font-mono), monospace"
                        fontSize="14"
                        fontWeight="700"
                        letterSpacing="6"
                      >
                        TACTICAL DEDUCTION ARENA
                      </text>
                      <polygon
                        points="384,264 896,264 924,292 924,452 896,480 384,480 356,452 356,292"
                        fill="rgba(11, 12, 16, 0.78)"
                        stroke="rgba(41, 121, 255, 0.45)"
                        strokeWidth="2"
                      />
                      <polygon
                        points="394,274 886,274 912,300 912,444 886,470 394,470 368,444 368,300"
                        fill="none"
                        stroke="rgba(255, 255, 255, 0.06)"
                        strokeWidth="1"
                      />
                      <line
                        x1="924"
                        y1="296"
                        x2="924"
                        y2="448"
                        stroke={
                          turnTimer > 0 && secondsLeft <= 10
                            ? "#FF3355"
                            : "#2979FF"
                        }
                        strokeWidth="5"
                        strokeLinecap="square"
                      />
                      <CenterTurnArrowSvg
                        targetX={activeTurnCoord.x}
                        targetY={activeTurnCoord.y}
                      />
                    </svg>

                    {/* Top-Left & Top-Right Compact Table HUD (Tema 1 V2) */}
                    <div className="relative z-20 flex flex-wrap items-center justify-between gap-2 px-3.5 pt-3 min-[600px]:absolute min-[600px]:inset-x-4 min-[600px]:top-2.5 min-[600px]:p-0">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setTutorialOpen(true)}
                          aria-label="Buka panduan cara main"
                          className="flex h-8 w-8 items-center justify-center rounded-sm border border-[#283248] bg-[#0B0C10]/94 font-mono text-xs font-black text-[#68A3FF] transition-colors hover:border-[#2979FF] hover:text-white"
                        >
                          ?
                        </button>
                        <div
                          role="group"
                          aria-label="Tema permukaan arena"
                          className="inline-flex rounded-sm border border-[#283248] bg-[#0B0C10]/94 p-0.5 font-mono text-[10px]"
                        >
                          <button
                            type="button"
                            aria-pressed={tableFeltTheme === "emerald"}
                            onClick={() => setTableFeltTheme("emerald")}
                            className={`rounded-sm px-2.5 py-0.5 font-extrabold uppercase ${
                              tableFeltTheme === "emerald"
                                ? "bg-[#2979FF] text-white"
                                : "text-[#9BA7C2] hover:text-white"
                            }`}
                          >
                            Carbon
                          </button>
                          <button
                            type="button"
                            aria-pressed={tableFeltTheme === "night"}
                            onClick={() => setTableFeltTheme("night")}
                            className={`rounded-sm px-2.5 py-0.5 font-extrabold uppercase ${
                              tableFeltTheme === "night"
                                ? "bg-[#18E299] text-[#071510]"
                                : "text-[#9BA7C2] hover:text-white"
                            }`}
                          >
                            Cobalt
                          </button>
                        </div>
                      </div>

                      <div className="rounded-sm border border-[#2979FF]/50 bg-[#0B0C10]/94 px-3 py-1 font-mono text-[11px] font-extrabold uppercase text-[#78ACFF] tabular-nums">
                        TURN: {activeTurnOpponent?.name ?? activePlayerName}
                        {turnTimer > 0
                          ? ` // 00:${String(secondsLeft).padStart(2, "0")}`
                          : ""}
                      </div>
                    </div>

                    {/* Non-Shifting Floating Toast for Timer / Dev Peek */}
                    {hostActionNotice || showDevPeek ? (
                      <div className="relative z-30 mx-3 mt-2 flex flex-col items-center gap-1.5 min-[600px]:pointer-events-none min-[600px]:absolute min-[600px]:inset-x-0 min-[600px]:top-11 min-[600px]:m-0">
                        {hostActionNotice ? (
                          <p
                            role="status"
                            className="esports-chamfer-sm border border-[#FFC83B]/60 bg-[#0B0C10]/94 px-3.5 py-1 font-mono text-[11px] font-bold text-[#FFC83B] shadow-lg"
                          >
                            {hostActionNotice}
                          </p>
                        ) : null}
                        {showDevPeek ? (
                          <div className="esports-chamfer-sm pointer-events-auto max-w-md border border-[#FFC83B]/65 bg-[#0B0C10]/96 px-3.5 py-1.5 text-center text-[11px] text-[#F4F6FA] shadow-xl">
                            <strong className="font-mono text-[#FFC83B]">Jawaban Kartu Kamu:</strong>{" "}
                            <strong>{mySecretTarget.name}</strong> ({mySecretTarget.origin})
                          </div>
                        ) : null}
                      </div>
                    ) : null}

                    {/* Opponent Seats Around Horseshoe */}
                    <div className="relative z-10 grid grid-cols-2 gap-2 p-3 min-[600px]:pointer-events-none min-[600px]:absolute min-[600px]:inset-0 min-[600px]:block min-[600px]:p-0">
                      {visibleOpps.map((opp, idx) => {
                        const coord = formation[idx] ?? formation[0];
                        const isActive = Boolean(opp.isActiveTurn);
                        const badgeBorder = isActive
                          ? "border-[#FFC83B]"
                          : opp.finishedRank
                            ? "border-[#18E299]"
                            : "border-[#2D3852]";
                        const avatarBg = isActive
                          ? "bg-[#FFC83B] text-[#0B0C10]"
                          : opp.finishedRank
                            ? "bg-[#18E299] text-[#071510]"
                            : "bg-[#192136] text-[#F4F6FA]";

                        return (
                          <div
                            key={opp.name}
                            style={{ left: `${coord.x}%`, top: `${coord.y}%` }}
                            className={`relative flex flex-col items-center gap-1 transition-all duration-300 min-[600px]:pointer-events-auto min-[600px]:absolute min-[600px]:-translate-x-1/2 min-[600px]:-translate-y-1/2 ${
                              isActive ? "z-20" : "z-10"
                            }`}
                          >
                            {isActive ? (
                              <TurnFocusArrow className="-top-[32px]" />
                            ) : null}
                            <div
                              className={`flex items-center gap-1.5 rounded-sm border bg-[#0B0C10]/94 py-0.5 pl-1 pr-2 shadow transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${badgeBorder} ${
                                isActive
                                  ? "-translate-y-1.5 ring-2 ring-[#FFC83B]/75 shadow-[0_0_18px_rgba(255,200,59,0.48)]"
                                  : ""
                              }`}
                            >
                              <span
                                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-sm font-mono text-[10px] font-black ${avatarBg}`}
                              >
                                {opp.name.charAt(0).toUpperCase()}
                              </span>
                              <span
                                className={`max-w-[74px] truncate text-[11px] font-extrabold ${
                                  isActive
                                    ? "text-[#FFC83B]"
                                    : opp.finishedRank
                                      ? "text-[#18E299]"
                                      : "text-[#F4F6FA]"
                                }`}
                              >
                                {opp.name}
                              </span>
                              <PixelHeartRow
                                lives={3}
                                maxLives={maxLives}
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
                                <RevealedIdentityCard
                                  ownerName={opp.name}
                                  assignedBy={opp.assignedBy}
                                  character={opp.character}
                                  isActiveTurn={isActive}
                                  finishedRank={opp.finishedRank}
                                  neutralIdleBorder
                                  hideOwnerHeader
                                  onInspectFacts={(rect, sourceEl) =>
                                    setFactSheetTarget({
                                      character: opp.character,
                                      originRect: rect ?? null,
                                      sourceEl: sourceEl ?? null,
                                    })
                                  }
                                  size="xs"
                                />
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Center Interrogator Question & Votes */}
                    <div className="relative z-20 mx-3 my-2 rounded-sm border border-[#2979FF]/45 bg-[#0B0C10]/90 p-3 text-center min-[600px]:absolute min-[600px]:left-1/2 min-[600px]:top-[51.5%] min-[600px]:m-0 min-[600px]:w-[41%] min-[600px]:-translate-x-1/2 min-[600px]:-translate-y-1/2 min-[600px]:border-0 min-[600px]:bg-transparent min-[600px]:p-0">
                      <div className="flex items-center justify-center gap-2 font-mono text-[11px] font-bold uppercase">
                        <span className="text-[#FFC83B]">Pertanyaan Meja</span>
                        <span className="text-[#2D3852]" aria-hidden="true">
                          //
                        </span>
                        <span className="tabular-nums text-[#18E299]">
                          {qaList.filter((q) => Boolean(q.answer)).length}/
                          {Math.max(1, qaList.length)} dijawab
                        </span>
                      </div>

                      {activeOpponentQuestion ? (
                        <>
                          <p className="mt-1 text-xs font-extrabold leading-snug text-[#F4F6FA] sm:text-sm">
                            {activeOpponentQuestion.sender}: &ldquo;
                            {activeOpponentQuestion.text}&rdquo;
                          </p>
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
                                activeOpponentQuestion.answer === choice;
                              return (
                                <button
                                  key={choice}
                                  type="button"
                                  onClick={() =>
                                    handleQuickAnswer(
                                      activeOpponentQuestion.id,
                                      choice
                                    )
                                  }
                                  className={`esports-chamfer-sm min-h-[34px] border px-2.5 font-mono text-[11px] font-extrabold uppercase transition-colors ${
                                    picked
                                      ? "border-[#18E299] bg-[#18E299] text-[#071510]"
                                      : "border-[#2D3852] bg-[#13161F]/95 text-[#F4F6FA] hover:border-[#2979FF] hover:bg-[#192238]"
                                  }`}
                                >
                                  {choice}
                                </button>
                              );
                            })}
                          </div>
                        </>
                      ) : (
                        <p className="mt-1.5 text-xs text-[#9BA7C2]">
                          Belum ada pertanyaan. Klik Tanya-Jawab di kiri bawah untuk
                          mulai bertanya.
                        </p>
                      )}
                    </div>

                    {/* Bottom Local Player HUD (Tema 1 V2) */}
                    <div className="relative z-20 flex flex-col gap-2.5 p-3.5 min-[600px]:absolute min-[600px]:inset-x-4 min-[600px]:bottom-3 min-[600px]:flex-row min-[600px]:items-end min-[600px]:justify-between min-[600px]:p-0">
                      {/* Bottom-Left: Profile + Lives + Drawer Buttons */}
                      <div className="space-y-2">
                        <div className="relative flex items-center gap-2.5">
                          {isMyTurnDemo ? (
                            <TurnFocusArrow
                              alignClass="left-5 -translate-x-1/2"
                              className="-top-[26px] min-[600px]:hidden"
                            />
                          ) : null}
                          <div
                            className={`esports-chamfer-sm flex h-10 w-10 shrink-0 items-center justify-center border border-[#FFC83B] bg-[#FFC83B] font-mono text-sm font-black text-[#0B0C10] shadow ${
                              isMyTurnDemo
                                ? "ring-2 ring-[#FFC83B]/75 shadow-[0_0_16px_rgba(255,200,59,0.5)]"
                                : ""
                            }`}
                          >
                            {activePlayerName.charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <p className="font-display text-sm uppercase leading-tight tracking-wide text-[#F4F6FA]">
                              {activePlayerName}
                            </p>
                            <div className="mt-0.5 flex items-center gap-1.5">
                              <PixelHeartRow
                                lives={livesLeft}
                                maxLives={maxLives}
                                sizePx={12}
                              />
                              <span className="font-mono text-[10.5px] font-bold text-[#18E299]">
                                {livesLeft} HP
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            data-drawer-toggle="true"
                            onClick={() =>
                              setDemoDrawer((d) => (d === "qa" ? "none" : "qa"))
                            }
                            className={`esports-chamfer-sm inline-flex min-h-[36px] items-center gap-1.5 border px-3 font-mono text-xs font-bold uppercase transition-colors ${
                              demoDrawer === "qa"
                                ? "border-[#2979FF] bg-[#2979FF] text-white"
                                : "border-[#283248] bg-[#0B0C10]/94 text-[#F4F6FA] hover:border-[#2979FF]"
                            }`}
                          >
                            Tanya-Jawab
                            <span className="rounded-sm bg-[#FF3355] px-1.5 py-0.5 font-mono text-[10px] font-black text-white">
                              {qaList.length}
                            </span>
                          </button>
                          <button
                            type="button"
                            data-drawer-toggle="true"
                            onClick={() =>
                              setDemoDrawer((d) =>
                                d === "notes" ? "none" : "notes"
                              )
                            }
                            className={`esports-chamfer-sm inline-flex min-h-[36px] items-center border px-3 font-mono text-xs font-bold uppercase transition-colors ${
                              demoDrawer === "notes"
                                ? "border-[#FFC83B] bg-[#FFC83B] text-[#0B0C10]"
                                : "border-[#283248] bg-[#0B0C10]/94 text-[#C8D3EA] hover:border-[#FFC83B]"
                            }`}
                          >
                            Catatan
                          </button>
                        </div>
                      </div>

                      {/* Bottom-Center: Your Sealed Card with TurnFocusArrow + TurnCardAura */}
                      <div className="hidden min-[600px]:pointer-events-none min-[600px]:absolute min-[600px]:bottom-0 min-[600px]:left-1/2 min-[600px]:flex min-[600px]:-translate-x-1/2 min-[600px]:flex-col min-[600px]:items-center">
                        <div className="pointer-events-auto relative w-[76px] sm:w-[84px]">
                          {isMyTurnDemo ? (
                            <TurnFocusArrow
                              label="Giliranmu"
                              className="-top-[48px]"
                            />
                          ) : null}
                          <div
                            className={`relative transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                              isMyTurnDemo
                                ? "-translate-y-1.5 scale-[1.08]"
                                : "translate-y-0 scale-100"
                            }`}
                          >
                            {isMyTurnDemo ? <TurnCardAura /> : null}
                            <SealedIdentityCard
                              ownerName={activePlayerName}
                              size="xs"
                              hideHeader
                            />
                          </div>
                        </div>
                      </div>

                      {/* Bottom-Right: Tebak Identitasmu Box */}
                      <form
                        onSubmit={handleSubmitGuess}
                        className="esports-chamfer-sm w-full border border-[#283248] bg-[#0B0C10]/95 p-2.5 shadow-xl min-[600px]:w-[304px]"
                      >
                        <div className="mb-1.5 flex items-center justify-between font-mono text-[11px] font-bold uppercase">
                          <span className="text-[#F4F6FA]">Tebak Identitasmu</span>
                          <span className="text-[#FFC83B]">
                            {livesLeft} Nyawa
                          </span>
                        </div>
                        <div className="flex gap-1.5">
                          <input
                            id="guess-character-input"
                            type="text"
                            value={guessInput}
                            onChange={(e) => {
                              setGuessInput(e.target.value);
                              if (guessFeedback) setGuessFeedback(null);
                            }}
                            placeholder="Ketik nama karakter..."
                            className="min-h-[36px] min-w-0 flex-1 rounded-sm border border-[#2D3852] bg-[#13161F] px-2.5 text-xs text-[#F4F6FA] placeholder:text-[#7A87A3] focus:border-[#2979FF] focus:outline-none"
                          />
                          <button
                            type="submit"
                            className="esports-chamfer-sm min-h-[36px] shrink-0 bg-[#FFC83B] px-3.5 font-mono text-xs font-black uppercase text-[#0B0C10] transition-colors hover:bg-[#FFD866]"
                          >
                            Tebak
                          </button>
                        </div>
                        {guessFeedback ? (
                          <p
                            role="status"
                            className={`mt-1.5 rounded-sm px-2.5 py-1 font-mono text-[11px] font-bold ${
                              guessFeedback.tone === "success"
                                ? "bg-[#18E299]/16 text-[#18E299]"
                                : "bg-[#FF3355]/18 text-[#FF5C77]"
                            }`}
                          >
                            {guessFeedback.text}
                          </p>
                        ) : null}
                      </form>
                    </div>

                    {/* Animated Slide-Up Drawer for Tanya-Jawab & Catatan (Auto-Closes on Outside Click) */}
                    <TabletopDrawer<"qa" | "notes">
                      activeKey={demoDrawer === "none" ? null : demoDrawer}
                      onClose={() => setDemoDrawer("none")}
                      getTitle={(key) =>
                        key === "qa" ? "Log Tanya-Jawab Meja" : "Catatan Pribadi"
                      }
                      className="esports-chamfer-sm absolute bottom-20 left-3 z-30 flex max-h-[calc(100%-108px)] w-[340px] max-w-[calc(100%-24px)] flex-col border border-[#2979FF]/55 bg-[#0B0C10]/96 p-3.5 shadow-2xl"
                      renderContent={(key) =>
                        key === "qa" ? (
                          <>
                            <ul className="min-h-0 max-h-56 flex-1 space-y-2 overflow-y-auto pr-1">
                              {qaList.map((entry) => (
                                <li
                                  key={entry.id}
                                  className="rounded-sm border border-[#252D40] bg-[#13161F] p-2.5"
                                >
                                  <div className="flex items-center justify-between gap-2 text-[11px]">
                                    <span className="font-mono font-bold text-[#FFC83B]">
                                      {entry.sender}
                                    </span>
                                    {entry.answer ? (
                                      <span className="rounded-sm border border-[#18E299]/40 bg-[#18E299]/16 px-2 py-0.5 font-mono text-[10px] font-bold text-[#18E299]">
                                        {entry.answer}
                                      </span>
                                    ) : null}
                                  </div>
                                  <p className="mt-1 text-xs text-[#F4F6FA]">
                                    {entry.text}
                                  </p>
                                </li>
                              ))}
                            </ul>
                            <form
                              onSubmit={handleSendQuestion}
                              className="mt-2.5 flex shrink-0 gap-1.5"
                            >
                              <input
                                id="ask-question-input"
                                type="text"
                                value={questionInput}
                                onChange={(e) => {
                                  setQuestionInput(e.target.value);
                                  if (questionError) setQuestionError("");
                                }}
                                placeholder="Tanya ke meja..."
                                className="min-h-[36px] min-w-0 flex-1 rounded-sm border border-[#2D3852] bg-[#13161F] px-2.5 text-xs text-[#F4F6FA] focus:border-[#2979FF] focus:outline-none"
                              />
                              <button
                                type="submit"
                                className="esports-chamfer-sm min-h-[36px] shrink-0 bg-[#18E299] px-3 font-mono text-xs font-black uppercase text-[#071510] hover:bg-[#3CEBB0]"
                              >
                                Kirim
                              </button>
                            </form>
                          </>
                        ) : (
                          <textarea
                            id="grimoire-notes"
                            rows={5}
                            value={notes}
                            onChange={(e) => setNotes(e.target.value)}
                            placeholder="Catat petunjuk yang sudah kamu temukan..."
                            className="min-h-[140px] w-full flex-1 resize-none rounded-sm border border-[#2D3852] bg-[#13161F] p-3 text-xs leading-relaxed text-[#F4F6FA] focus:border-[#FFC83B] focus:outline-none"
                          />
                        )
                      }
                    />
                  </div>
                </div>
              );
            })()}

            {/* Mobile Bottom Tab Bar */}
            <nav
              aria-label="Tab layar permainan mobile"
              className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-3 border-t border-[#283248] bg-[#0B0C10]/96 lg:hidden"
            >
              {[
                {
                  id: "table" as const,
                  label: "Meja Poker",
                  icon: <SealedCardIcon className="h-4 w-4" />,
                },
                {
                  id: "qa" as const,
                  label: "Tanya-Jawab",
                  icon: <ChatBubbleIcon className="h-4 w-4" />,
                },
                {
                  id: "notes" as const,
                  label: "Catatan",
                  icon: <QuillNoteIcon className="h-4 w-4" />,
                },
              ].map((tab) => {
                const active =
                  tab.id === "table"
                    ? demoDrawer === "none"
                    : demoDrawer === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    data-drawer-toggle="true"
                    onClick={() => {
                      setMobileTab(tab.id);
                      setDemoDrawer(tab.id === "table" ? "none" : tab.id);
                    }}
                    aria-pressed={active}
                    className={`flex min-h-[56px] flex-col items-center justify-center gap-1 font-mono text-xs font-bold uppercase ${
                      active
                        ? "border-t-2 border-[#2979FF] bg-[#13161F] text-[#68A3FF]"
                        : "text-[#9BA7C2]"
                    }`}
                  >
                    {tab.icon}
                    {tab.label}
                  </button>
                );
              })}
            </nav>
          </section>
        ) : null}

        {/* ==================== STAGE 5: REVEAL / FINISHED (TEMA 1 V2 HUD + FLIP MODAL + SHARE) ==================== */}
        {stage === "reveal" ? (
          <section className="mx-auto max-w-4xl space-y-8">
            <div className="text-center">
              <h1 className="font-display text-3xl uppercase tracking-wider text-[#F4F6FA] sm:text-4xl">
                {matchOutcome === "won" ? (
                  <>
                    Segel Terbuka!{" "}
                    <span className="text-[#18E299]">Ketebak!</span>
                  </>
                ) : (
                  <>
                    Kesempatan Habis,{" "}
                    <span className="text-[#FFC83B]">Segel Dibuka</span>
                  </>
                )}
              </h1>
              <p className="mt-2 text-sm text-[#9BA7C2]">
                {matchOutcome === "won"
                  ? `${activePlayerName} menebak dengan tepat dalam ${Math.max(
                      1,
                      guessesUsed
                    )} percobaan.`
                  : "Semua nyawa tebakan terpakai. Lihat kartu Full-Art yang dipilihkan lawan."}
              </p>

              {matchOutcome === "won" && roundScoreStatus === "awarded" ? (
                <p
                  role="status"
                  className="esports-chamfer-sm mx-auto mt-3 inline-flex items-center gap-1.5 border border-[#18E299]/50 bg-[#18E299]/16 px-4 py-1.5 font-mono text-xs font-bold text-[#18E299]"
                >
                  <CheckSealIcon className="h-4 w-4" />
                  +100 PT RECORDED // LEADERBOARD VERIFIED
                </p>
              ) : matchOutcome === "won" &&
                roundScoreStatus === "guest-blocked" ? (
                <div className="esports-chamfer-sm mx-auto mt-3 inline-flex flex-wrap items-center justify-center gap-2 border border-[#FFC83B]/45 bg-[#FFC83B]/12 px-4 py-2 text-xs font-bold text-[#FFC83B]">
                  <span>
                    Menang sebagai Tamu! Login Discord agar +100 pt tercatat ke
                    Leaderboard (Anti-Farming).
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setDiscordConnected(true);
                      setUserWins((prev) => prev + 1);
                      setUserPoints((prev) => prev + 100);
                      setRoundScoreStatus("awarded");
                    }}
                    className="esports-chamfer-sm min-h-[32px] bg-[#FFC83B] px-3 font-mono text-[11px] font-black uppercase text-[#0B0C10]"
                  >
                    Login Discord &amp; Klaim +100 pt
                  </button>
                </div>
              ) : null}
            </div>

            {/* Signature Authored 3D Full-Art TCG Flip */}
            <div className="mx-auto flex max-w-sm flex-col items-center space-y-5">
              <div className="card-flip-scene">
                <div
                  className={`card-flip-inner grid ${
                    isCardFlipped ? "is-revealed" : ""
                  }`}
                >
                  <div
                    className={`card-flip-face col-start-1 row-start-1 flex items-center justify-center ${
                      isCardFlipped ? "pointer-events-none" : ""
                    }`}
                  >
                    <SealedIdentityCard
                      ownerName={`${activePlayerName} (Tersegel)`}
                      size="lg"
                    />
                  </div>
                  <div
                    className={`card-flip-face card-flip-back col-start-1 row-start-1 flex items-center justify-center ${
                      !isCardFlipped ? "pointer-events-none" : ""
                    }`}
                  >
                    <RevealedIdentityCard
                      ownerName={`${activePlayerName} (Identitasmu)`}
                      assignedBy="Raka (Contoh)"
                      character={mySecretTarget}
                      highlightSelected
                      inspectOnCardClick
                      onInspectFacts={(rect, sourceEl) =>
                        setFactSheetTarget({
                          character: mySecretTarget,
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
                onClick={() => setIsCardFlipped((prev) => !prev)}
                className="esports-chamfer-sm relative z-10 min-h-[44px] border border-[#2D3852] bg-[#13161F] px-5 py-2 font-mono text-xs font-bold uppercase tracking-wider text-[#F4F6FA] transition-colors hover:border-[#2979FF] hover:bg-[#2979FF]"
              >
                {isCardFlipped
                  ? "Balik ke Sisi Tersegel"
                  : "Buka Segel Kartu Sekarang"}
              </button>
            </div>

            {/* Full Room Reveal Summary */}
            <div className="hud-panel esports-chamfer p-6">
              <h2 className="font-display text-lg uppercase tracking-wider text-[#F4F6FA]">
                Ringkasan Semua Kartu di Meja ({partyOpponents.length + 1}{" "}
                Pemain)
              </h2>
              <div className="mt-4 grid gap-3.5 sm:grid-cols-2">
                <div className="esports-chamfer-sm border border-[#FFC83B]/55 bg-[#FFC83B]/10 p-4">
                  <p className="font-mono text-xs font-bold text-[#FFC83B]">
                    {activePlayerName} // ASSIGNED BY RAKA
                  </p>
                  <p className="mt-1 font-display text-lg text-[#F4F6FA]">
                    {mySecretTarget.name}
                  </p>
                  <p className="font-mono text-xs text-[#9BA7C2]">
                    {mySecretTarget.mediaType} · {mySecretTarget.origin}
                  </p>
                </div>
                {partyOpponents.map((opp) => (
                  <div
                    key={opp.name}
                    className="esports-chamfer-sm border border-[#252D40] bg-[#0B0C10]/80 p-4"
                  >
                    <p className="font-mono text-xs text-[#9BA7C2]">
                      {opp.name} // ASSIGNED BY {opp.assignedBy}
                    </p>
                    <p className="mt-1 font-display text-lg text-[#F4F6FA]">
                      {opp.character.name}
                    </p>
                    <p className="font-mono text-xs text-[#9BA7C2]">
                      {opp.character.mediaType} · {opp.character.origin}
                    </p>
                  </div>
                ))}
              </div>

              <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setLivesLeft(maxLives);
                      setGuessesUsed(0);
                      setGuessFeedback(null);
                      setStage("assign");
                    }}
                    className="esports-chamfer-sm min-h-[46px] bg-[#FFC83B] px-6 py-2.5 font-mono text-xs font-black uppercase tracking-wider text-[#0B0C10] hover:bg-[#FFD866]"
                  >
                    Main Ronde Baru
                  </button>
                  <button
                    type="button"
                    onClick={() => setStage("lobby")}
                    className="esports-chamfer-sm min-h-[46px] border border-[#2D3852] bg-[#13161F] px-6 py-2.5 font-mono text-xs font-bold uppercase tracking-wider text-[#F4F6FA] hover:border-[#2979FF] hover:bg-[#2979FF]"
                  >
                    Kembali ke Lobby
                  </button>
                </div>

                <ShareResultButton
                  spec={{
                    modeLabel: `Room ${roomCode} · Mode Klasik`,
                    headline:
                      matchOutcome === "won"
                        ? `${activePlayerName} · Segel Terbuka`
                        : `${activePlayerName} · Ronde Selesai`,
                    subline: `Identitas: ${mySecretTarget.name} · ${mySecretTarget.origin}`,
                    stats: [
                      {
                        label: "Status",
                        value: matchOutcome === "won" ? "Menang" : "Selesai",
                      },
                      {
                        label: "Pemain",
                        value: `${partyOpponents.length + 1} Orang`,
                      },
                      {
                        label: "Percobaan",
                        value: `${Math.max(1, guessesUsed)}x`,
                      },
                    ],
                    shareText: [
                      `Isekai University · Room ${roomCode}`,
                      `Identitas: ${mySecretTarget.name} (${mySecretTarget.origin})`,
                    ].join("\n"),
                    filename: `isekai-result-${roomCode}.png`,
                  }}
                />
              </div>
            </div>
          </section>
        ) : null}
      </main>

      {/* Fact Sheet Modal with Origin-to-Center 3D Card Flip */}
      <CardDetailFlipModal
        target={factSheetTarget}
        onClose={() => setFactSheetTarget(null)}
      />

      {/* Profile Studio Modal (Hybrid Visual Builder + Safe BBCode) */}
      <ProfileStudioModal
        open={studioOpen}
        onClose={handleCloseStudio}
        nickname={nickname}
        onChangeNickname={(val) => {
          setNickname(val);
          if (entryError) setEntryError("");
        }}
        sigilId={selectedSigil}
        onChangeSigil={setSelectedSigil}
        discordConnected={discordConnected}
        catalog={fullCatalog}
        initialOshiCharacters={liveUser?.oshiCharacters}
        bestDailyStreak={liveUser?.progression?.dailyStreak.bestStreak ?? 0}
        config={effectiveProfileConfig}
        onChangeConfig={setProfileConfig}
      />

      {/* Interactive Highlighted Tutorial (Desktop & Mobile) */}
      <HowToPlayModal
        open={tutorialOpen}
        onClose={() => setTutorialOpen(false)}
        initialStep={
          stage === "lobby"
            ? 1
            : stage === "assign"
              ? 2
              : stage === "play"
                ? 3
                : stage === "reveal"
                  ? 4
                  : 0
        }
      />

      {/* Minimal Footer */}
      <footer
        className={`relative z-10 mt-14 border-t border-[#252D40] bg-[var(--bg-canvas)]/90 ${
          stage === "play" ? "hidden" : ""
        }`}
      >
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-2 px-4 py-5 text-xs text-[#9BA7C2] sm:flex-row sm:items-center sm:px-6">
          <p className="font-display uppercase tracking-wider text-[#F4F6FA]">
            Isekai University - Who is this kids??
          </p>
          <div className="flex flex-wrap items-center gap-3 font-mono text-[11px]">
            <span>Tema {currentTheme.name}</span>
            <span className="text-[#283248]">|</span>
            <Link
              href="/daily"
              className="font-bold text-[#18E299] hover:underline"
            >
              Daily Challenge
            </Link>
            <span className="text-[#283248]">|</span>
            <Link
              href="/tournaments"
              className="font-bold text-[#FF3355] hover:underline"
            >
              Turnamen
            </Link>
            <span className="text-[#283248]">|</span>
            <Link
              href="/characters"
              className="font-bold text-[#9BA7C2] hover:text-[#68A3FF]"
            >
              Daftar Karakter
            </Link>
            <span className="text-[#283248]">|</span>
            <Link
              href={`/u/${currentUserSlug}`}
              className="font-bold text-[#9BA7C2] hover:text-[#68A3FF]"
            >
              Profil Publik
            </Link>
            {backendMode === "preview" || liveUser?.role === "SUPER_ADMIN" ? (
              <>
                <span className="text-[#283248]">|</span>
                <Link
                  href="/admin"
                  className="font-bold text-[#FFC83B] hover:underline"
                >
                  Super Admin
                </Link>
              </>
            ) : null}
          </div>
        </div>
      </footer>
    </div>
  );
}
