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
  CopyDocIcon,
  HelpGuideIcon,
  QuillNoteIcon,
  SealedCardIcon,
  SearchGlassIcon,
  ShuffleThemeIcon,
  ToriiCrestIcon,
  TrophyRankIcon,
} from "./Icons";
import { HowToPlayModal } from "./HowToPlayModal";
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
    text: "Karakterku berasal dari game anime style bukan?",
    answer: "Ya",
  },
  {
    id: "q-2",
    sender: "Raka",
    isOpponent: true,
    kind: "question",
    text: "Karakter yang aku pegang ini Streamer / VTuber ya?",
  },
  {
    id: "q-3",
    sender: "Kamu",
    isOpponent: false,
    kind: "question",
    text: "Dia pakai senjata api dan punya rambut pink?",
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
  discord_denied: "Login Discord-nya dibatalkan.",
  discord_env_missing:
    "ENV Discord OAuth di Vercel belum lengkap (DISCORD_CLIENT_ID / SECRET).",
  state_mismatch:
    "Sesi login Discord-nya udah kedaluwarsa atau nggak cocok. Yuk coba klik Login Discord lagi.",
  token_exchange:
    "Waduh, gagal tukar token Discord. Pastikan Redirect URI di Discord Developer Portal udah sesuai domain Vercel ya.",
  discord_profile: "Waduh, gagal baca profil dari Discord API.",
  server_error: "Lagi ada kendala server pas login Discord nih. Coba lagi bentar ya!",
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

  // Assign stage state (100% DB / API character catalog)
  const [searchQuery, setSearchQuery] = useState("");
  const [seriesQuery, setSeriesQuery] = useState("");
  const [filterCategory, setFilterCategory] = useState<CategoryId | "all">(
    "all"
  );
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

  useEffect(() => {
    if (!hostActionNotice) return;
    const t = window.setTimeout(() => setHostActionNotice(""), 3500);
    return () => window.clearTimeout(t);
  }, [hostActionNotice]);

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
          setAuthNotice("Sip, udah keluar dari akun Discord.");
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
            setLiveUser(data.user);
            setProfileConfig(
              mergeLiveProfileConfig(
                data.user.profileConfig,
                data.user.grantedTitle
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
          setEntryError(data.error ?? "Waduh, gagal bikin room di server.");
          return;
        }
        window.localStorage.setItem(
          roomTokenStorageKey(data.code),
          data.playerToken
        );
        saveActiveRoomCode(data.code);
        router.push(`/room/${data.code}`);
      } catch {
        setEntryError("Waduh, koneksi server putus pas lagi bikin room.");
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
      setEntryError("Masukin kode room minimal 4 karakter ya, contoh: ISU-742.");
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
          setEntryError(data.error ?? "Waduh, gagal masuk ke room itu.");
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
        setEntryError("Waduh, koneksi server putus pas lagi masuk room.");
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
      className={`relative flex flex-col bg-[var(--bg-canvas)] text-[#F6F3EC] transition-colors duration-300 ${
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
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-[#F0C457] focus:px-4 focus:py-2 focus:text-sm focus:font-bold focus:text-[#0D111C]"
      >
        Langsung ke konten utama
      </a>

      {/* Soft Floating Translucent Header: 3-Zone (Left: Brand | Center: Nav | Far-Right: Theme + PFP) */}
      <header
        className={`${
          isDemoRoute && stage === "play"
            ? "hidden"
            : isDemoRoute
              ? "sticky top-[45px] z-40"
              : "sticky top-0 z-40"
        } bg-[var(--bg-canvas)]/82 backdrop-blur-md`}
      >
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          {/* Zone 1: Brand */}
          <button
            type="button"
            onClick={() => setStage("landing")}
            className="flex min-h-[44px] items-center gap-2.5 rounded-full pr-2 text-left transition-transform hover:scale-[1.01]"
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#F0C457] text-[#0D111C] shadow-[0_6px_16px_rgba(240,196,87,0.28)]">
              <ToriiCrestIcon className="h-5 w-5" />
            </span>
            <span>
              <span className="block font-display text-base font-extrabold leading-tight text-[#F6F3EC]">
                Isekai University
              </span>
              <span className="block text-xs font-medium text-[#C4CADB]">
                Who is this kids??
              </span>
            </span>
          </button>

          {/* Zone 2: Centered Segmented Switcher (Preview mode only; live rooms run on /room/[code]) */}
          {backendMode === "preview" ? (
            <nav
              aria-label="Navigasi layar preview"
              className="order-3 flex w-full flex-wrap items-center justify-center gap-1 rounded-full bg-[var(--bg-surface)]/90 p-1 ring-1 ring-white/10 lg:order-2 lg:w-auto"
            >
              {STAGE_NAV.map((item) => {
                const isActive = stage === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setStage(item.id)}
                    aria-current={isActive ? "page" : undefined}
                    className={`min-h-[38px] rounded-full px-3.5 py-1.5 text-xs font-bold transition-all ${isActive
                      ? "bg-[#F0C457] text-[#0D111C]"
                      : "text-[#C4CADB] hover:bg-white/8 hover:text-[#F6F3EC]"
                      }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </nav>
          ) : null}

          {/* Zone 3: Far-Right Daily + Tournament + Tutorial + Theme Toggle + User PFP */}
          <div className="order-2 flex items-center gap-2 lg:order-3">
            <Link
              href="/daily"
              className="hidden min-h-[40px] items-center rounded-full bg-[#41DFB3]/14 px-3.5 text-xs font-extrabold text-[#41DFB3] ring-1 ring-[#41DFB3]/35 transition-colors hover:bg-[#41DFB3] hover:text-[#091512] sm:inline-flex"
            >
              Daily Challenge
            </Link>
            <Link
              href="/tournaments"
              className="hidden min-h-[40px] items-center rounded-full bg-[#F0C457]/14 px-3.5 text-xs font-extrabold text-[#F0C457] ring-1 ring-[#F0C457]/35 transition-colors hover:bg-[#F0C457] hover:text-[#0D111C] md:inline-flex"
            >
              Turnamen
            </Link>
            <button
              type="button"
              onClick={() => setTutorialOpen(true)}
              title="Panduan cara main"
              aria-label="Buka panduan cara main"
              className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--bg-surface)]/90 text-[#41DFB3] ring-1 ring-white/14 transition-colors hover:bg-[#41DFB3] hover:text-[#091512]"
            >
              <HelpGuideIcon className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={handleCycleTheme}
              title={`Tema: ${currentTheme.name} (${themeIndex + 1}/10). Klik untuk ganti`}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-[var(--bg-surface)]/90 px-3 py-1.5 text-xs font-semibold text-[#C4CADB] ring-1 ring-white/14 transition-colors hover:text-[#F6F3EC] hover:ring-[#F0C457]/60"
            >
              <ShuffleThemeIcon className="h-3.5 w-3.5 text-[#F0C457]" />
              <span className="tabular-nums text-[#F0C457]">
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
                className={`inline-flex min-h-[44px] items-center gap-2 rounded-full py-1 pl-1 pr-3 text-xs font-bold transition-all ${accountMenuOpen || stage === "profile"
                  ? "bg-[#F0C457]/18 text-[#F0C457] ring-2 ring-[#F0C457]"
                  : "bg-[var(--bg-surface)]/95 text-[#F6F3EC] ring-1 ring-white/18 hover:ring-[#F0C457]/75"
                  }`}
              >
                <span
                  style={{
                    borderColor: profileConfig.accentColor,
                    color: profileConfig.accentColor,
                  }}
                  className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 bg-[#0B0F1A] font-display text-sm font-extrabold"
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
                  className="absolute right-0 mt-2 w-56 overflow-hidden rounded-2xl bg-[#12192A] p-1.5 shadow-2xl ring-1 ring-white/16"
                >
                  <div className="border-b border-white/10 px-3 py-2">
                    <p className="truncate font-display text-sm font-extrabold text-[#F6F3EC]">
                      {activePlayerName}
                    </p>
                    <p className="text-[11px] font-semibold text-[#C4CADB]">
                      {discordConnected ? "Terhubung dengan Discord" : "Mode Tamu"}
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
                      className="flex min-h-[42px] w-full items-center rounded-xl px-3 text-left text-xs font-bold text-[#F6F3EC] transition-colors hover:bg-white/10"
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
                      className="flex min-h-[42px] w-full items-center rounded-xl px-3 text-left text-xs font-bold text-[#F6F3EC] transition-colors hover:bg-white/10"
                    >
                      Edit Profil
                    </button>
                    <Link
                      href="/daily"
                      role="menuitem"
                      onClick={() => setAccountMenuOpen(false)}
                      className="flex min-h-[42px] w-full items-center rounded-xl px-3 text-left text-xs font-bold text-[#41DFB3] transition-colors hover:bg-white/10"
                    >
                      Daily Challenge
                    </Link>
                    <Link
                      href="/tournaments"
                      role="menuitem"
                      onClick={() => setAccountMenuOpen(false)}
                      className="flex min-h-[42px] w-full items-center rounded-xl px-3 text-left text-xs font-bold text-[#F0C457] transition-colors hover:bg-white/10"
                    >
                      Turnamen Mingguan
                    </Link>
                    <Link
                      href="/characters"
                      role="menuitem"
                      onClick={() => setAccountMenuOpen(false)}
                      className="flex min-h-[42px] w-full items-center rounded-xl px-3 text-left text-xs font-bold text-[#F6F3EC] transition-colors hover:bg-white/10"
                    >
                      Daftar Karakter
                    </Link>
                    {backendMode === "preview" ||
                      liveUser?.role === "SUPER_ADMIN" ? (
                      <Link
                        href="/admin"
                        role="menuitem"
                        onClick={() => setAccountMenuOpen(false)}
                        className="flex min-h-[42px] w-full items-center rounded-xl px-3 text-left text-xs font-bold text-[#F0C457] transition-colors hover:bg-white/10"
                      >
                        Admin Panel
                      </Link>
                    ) : null}
                  </div>

                  <div className="border-t border-white/10 pt-1">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setAccountMenuOpen(false);
                        void handleToggleDiscordPreview();
                      }}
                      className={`flex min-h-[42px] w-full items-center rounded-xl px-3 text-left text-xs font-extrabold transition-colors ${discordConnected
                        ? "text-[#F47C87] hover:bg-[#F47C87]/14"
                        : "text-[#9EB3FF] hover:bg-[#5865F2]/20"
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
            className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#16273B]/95 px-4 py-3 ring-1 ring-[#41DFB3]/45 shadow-lg"
          >
            <div className="min-w-0">
              <p className="text-xs font-extrabold text-[#41DFB3]">
                Room Aktif Terdeteksi · {reconnectRoom.code}
              </p>
              <p className="mt-0.5 text-xs font-medium text-[#D6DCEB]">
                Status:{" "}
                {reconnectRoom.status === "PLAYING"
                  ? "Lagi Main"
                  : reconnectRoom.status === "ASSIGNING"
                    ? "Pilih Kartu"
                    : "Nunggu di Lobby"}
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
                className="min-h-[38px] rounded-full bg-white/10 px-3.5 text-xs font-bold text-[#F6F3EC] transition-colors hover:bg-[#F47C87]/25 hover:text-[#F47C87] disabled:opacity-60"
              >
                {leavingReconnectRoom ? "Keluar..." : "Keluar Room"}
              </button>
              <Link
                href={`/room/${reconnectRoom.code}`}
                className="inline-flex min-h-[38px] items-center rounded-full bg-[#41DFB3] px-4 text-xs font-extrabold text-[#0B1512] transition-colors hover:bg-[#62e9c2]"
              >
                Masuk Kembali
              </Link>
            </div>
          </div>
        ) : null}

        {/* Auto-Reconnect Banner after browser refresh mid-match */}
        {reconnectedBanner && stage !== "landing" && stage !== "profile" ? (
          <div
            role="status"
            className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#41DFB3]/14 px-4 py-2.5 text-xs font-bold text-[#41DFB3] ring-1 ring-[#41DFB3]/45"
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
                className="min-h-[32px] rounded-full bg-white/10 px-3 text-[11px] font-bold text-[#F6F3EC] hover:bg-white/20"
              >
                Keluar Room
              </button>
              <button
                type="button"
                onClick={() => setReconnectedBanner(false)}
                className="min-h-[32px] rounded-full bg-[#41DFB3] px-3 text-[11px] font-extrabold text-[#0B1512]"
              >
                Tutup
              </button>
            </div>
          </div>
        ) : null}
        {/* ==================== STAGE 1: HOME (COMPACT OSU! PLAYER CARD + PODIUM LEADERBOARD) ==================== */}
        {stage === "landing" ? (
          <div className="space-y-9">
            {/* Hero Stage */}
            <section className="relative grid items-center gap-8 lg:grid-cols-12">
              {/* Left 7 Cols: Headline + Unified Play Command Bar */}
              <div className="relative z-10 space-y-5 lg:col-span-7">
                <div>
                  <h1 className="font-display text-4xl font-extrabold leading-[1.05] text-[#F6F3EC] sm:text-5xl">
                    Isekai <span className="text-[#F0C457]">University</span>
                  </h1>
                  <p className="mt-1.5 font-display text-xl font-bold text-[#41DFB3]">
                    Who is this kids??
                  </p>
                  <p className="mt-2.5 max-w-[48ch] text-sm leading-relaxed text-[#C4CADB]">
                    Game tebak karakter rame-rame. Lawan nyegel karakter rahasia
                    buat kamu, terus kamu tebak lewat tanya-jawab cepat. Seru
                    buat mabar bareng temen!
                  </p>
                </div>

                {/* Unified Play Command Bar */}
                <form onSubmit={handleCreateRoom} className="space-y-3">
                  <div className="panel-soft flex flex-col gap-2 rounded-2xl p-2 ring-1 ring-white/8 sm:flex-row sm:items-center">
                    <button
                      type="submit"
                      disabled={roomSubmitting}
                      className="min-h-[46px] shrink-0 rounded-xl bg-[#F0C457] px-6 text-sm font-extrabold text-[#0D111C] shadow-[0_8px_20px_rgba(240,196,87,0.22)] transition-colors hover:bg-[#f7d57b] active:translate-y-[1px] disabled:opacity-60"
                    >
                      {roomSubmitting ? "Membuka Room..." : "Buat Room Privat"}
                    </button>

                    <div className="flex flex-1 items-center gap-1 rounded-xl bg-[var(--bg-canvas)]/90 p-1 ring-1 ring-white/10 focus-within:ring-2 focus-within:ring-[#F0C457]">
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
                        placeholder="Kode: ISU-742"
                        className="min-h-[38px] w-full bg-transparent px-3 text-xs font-bold uppercase tracking-wider text-[#F6F3EC] placeholder:font-normal placeholder:normal-case placeholder:tracking-normal placeholder:text-[#C4CADB]/65 focus:outline-none sm:text-sm"
                      />
                      <button
                        type="button"
                        disabled={roomSubmitting}
                        onClick={handleJoinRoom}
                        className="min-h-[38px] shrink-0 rounded-lg bg-white/12 px-4 text-xs font-extrabold text-[#F6F3EC] transition-colors hover:bg-white/20 disabled:opacity-60"
                      >
                        Masuk
                      </button>
                    </div>
                  </div>

                  {entryError ? (
                    <p
                      role="alert"
                      className="inline-block rounded-full bg-[#F47C87]/15 px-3.5 py-1.5 text-xs font-bold text-[#F47C87] ring-1 ring-[#F47C87]/50"
                    >
                      {entryError}
                    </p>
                  ) : null}
                </form>

                <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs font-semibold text-[#C4CADB]">
                  <Link
                    href="/characters"
                    className="inline-flex items-center gap-1 text-[#F0C457] underline-offset-4 hover:underline"
                  >
                    <strong className="tabular-nums text-[#F6F3EC]">
                      {initialTotalCharacters > 0
                        ? `${initialTotalCharacters.toLocaleString("id-ID")}+`
                        : `${fullCatalog.length}+`}
                    </strong>{" "}
                    Daftar Karakter
                  </Link>
                  <Link
                    href="/daily"
                    className="font-bold text-[#41DFB3] underline-offset-4 hover:underline"
                  >
                    Daily Challenge
                  </Link>
                  <Link
                    href="/tournaments"
                    className="font-bold text-[#F0C457] underline-offset-4 hover:underline"
                  >
                    Bracket Turnamen
                  </Link>
                  <span>Mode Klasik · Reverse · Draft Battle</span>
                  <button
                    type="button"
                    onClick={() => setTutorialOpen(true)}
                    className="inline-flex items-center gap-1 font-bold text-[#41DFB3] underline-offset-4 hover:underline"
                  >
                    <HelpGuideIcon className="h-3.5 w-3.5" />
                    Cara Main
                  </button>
                </div>
              </div>

              {/* Right 5 Cols: Fanned 2-Card Preview with Hover-Only Shuffle Icon */}
              <div className="hover-zone relative z-10 flex items-center justify-center gap-3.5 lg:col-span-5">
                <button
                  type="button"
                  onClick={() =>
                    setShowcaseIndex((prev) => (prev + 1) % fullCatalog.length)
                  }
                  title="Acak kartu contoh"
                  aria-label="Acak kartu contoh"
                  className="hover-reveal absolute right-3 top-0 z-20 flex h-10 w-10 items-center justify-center rounded-full bg-black/65 text-[#F0C457] ring-1 ring-white/15 backdrop-blur-md transition-colors hover:bg-[#F0C457] hover:text-[#0D111C]"
                >
                  <ShuffleThemeIcon className="h-4 w-4" />
                </button>

                <div className="transition-transform duration-300 sm:-rotate-3 sm:hover:rotate-0">
                  <SealedIdentityCard
                    ownerName={activePlayerName}
                    livesRemaining={3}
                    maxLives={3}
                    size="sm"
                  />
                </div>
                <div className="transition-transform duration-300 sm:translate-y-3 sm:rotate-3 sm:hover:rotate-0">
                  <RevealedIdentityCard
                    ownerName="Kartu Lawan"
                    character={showcaseCard}
                    inspectOnCardClick
                    onInspectFacts={(rect, sourceEl) =>
                      setFactSheetTarget({
                        character: showcaseCard,
                        originRect: rect ?? null,
                        sourceEl: sourceEl ?? null,
                      })
                    }
                    size="sm"
                  />
                </div>
              </div>
            </section>

            <OrnamentDivider label="Papan Pengumuman" />

            {/* Papan Pengumuman: stats strip */}
            <section
              aria-label="Statistik akademi"
              className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl bg-[#F0C457]/25 ring-1 ring-[#F0C457]/35 sm:grid-cols-4"
            >
              {[
                { value: "2–8", label: "Mahasiswa per room" },
                { value: "3", label: "Nyawa tiap ronde" },
                {
                  value:
                    initialTotalCharacters > 0
                      ? `${initialTotalCharacters.toLocaleString("id-ID")}+`
                      : `${fullCatalog.length}+`,
                  label: "Karakter terdaftar",
                },
                { value: "Anime · Game · VTuber", label: "Fakultas" },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="bg-[#141A2B] px-3 py-4 text-center"
                >
                  <p className="font-display text-base font-extrabold tabular-nums text-[#F0C457] sm:text-lg">
                    {stat.value}
                  </p>
                  <p className="mt-0.5 text-[11px] font-semibold text-[#F4EFE6]/70">
                    {stat.label}
                  </p>
                </div>
              ))}
            </section>

            <OrnamentDivider label="Kurikulum" />

            {/* Kurikulum: how to play roadmap */}
            <section aria-label="Cara main">
              <div className="mb-4 flex items-center justify-between gap-3">
                <h2 className="font-display text-xl font-extrabold text-[#F4EFE6]">
                  Cara main, gampang kok
                </h2>
                <button
                  type="button"
                  onClick={() => setTutorialOpen(true)}
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#41DFB3] underline-offset-4 hover:underline"
                >
                  <HelpGuideIcon className="h-3.5 w-3.5" />
                  Panduan lengkap
                </button>
              </div>
              <ol className="relative grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  {
                    title: "Pendaftaran",
                    desc: "Buat room privat atau masuk pakai kode dari temen.",
                  },
                  {
                    title: "Segel Kartu",
                    desc: "Pilih karakter rahasia buat lawanmu, kamu dapat dari lawan.",
                  },
                  {
                    title: "Sidang Tanya Jawab",
                    desc: "Tanya pertanyaan Ya/Tidak buat nebak identitas kartumu.",
                  },
                  {
                    title: "Wisuda",
                    desc: "Tebakan benar naik leaderboard, salah nyawa berkurang.",
                  },
                ].map((step, i) => (
                  <li
                    key={step.title}
                    className="relative rounded-2xl border border-dashed border-[#F0C457]/40 bg-[#141A2B]/80 p-4"
                  >
                    <span className="absolute -top-3 left-4 flex h-6 w-6 items-center justify-center rounded-full bg-[#F0C457] font-display text-xs font-extrabold text-[#0D111C]">
                      {i + 1}
                    </span>
                    <p className="mt-1 font-display text-sm font-extrabold text-[#F4EFE6]">
                      {step.title}
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-[#C4CADB]">
                      {step.desc}
                    </p>
                  </li>
                ))}
              </ol>
            </section>

            <OrnamentDivider label="Ruang Dosen" />

            {/* Second Band: Cleanly Separated osu! Player Card (4 cols) + Centered Podium & Column Leaderboard (8 cols) */}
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

              {/* Spacious Season Leaderboard (No Live Neon pill, Centered Podium, Column-Aligned #4+) */}
              <div className="panel-soft flex flex-col justify-between rounded-3xl p-5 ring-1 ring-white/8 sm:p-6 lg:col-span-8">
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
                      <div className="pb-5">
                        <h2 className="flex items-center gap-2 font-display text-lg font-extrabold text-[#F6F3EC]">
                          <TrophyRankIcon className="h-5 w-5 text-[#F0C457]" />
                          Leaderboard Musim Ini
                        </h2>
                      </div>

                      {displayRows.length === 0 ? (
                        <div className="rounded-2xl bg-[var(--bg-canvas)]/70 p-6 text-center ring-1 ring-white/8">
                          <p className="text-sm font-bold text-[#F6F3EC]">
                            Belum ada pemenang tercatat di musim ini.
                          </p>
                          <p className="mt-1 text-xs text-[#C4CADB]">
                            Login Discord lalu main di room multiplayer untuk mulai
                            mengumpulkan skor.
                          </p>
                        </div>
                      ) : (
                        <>
                          {/* Top 3 Centered Podium */}
                          <div
                            className={`grid items-end gap-2.5 sm:gap-3 ${podiumSlots.length === 1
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
                                  className={`group relative flex flex-col items-center overflow-hidden rounded-2xl px-3 text-center transition-transform hover:-translate-y-0.5 ${isFirst
                                    ? "py-5 ring-1 ring-[#F0C457]/75 shadow-[0_14px_30px_rgba(240,196,87,0.16)]"
                                    : "py-4 ring-1 ring-white/14 hover:ring-white/35"
                                    }`}
                                >
                                  {/* Player's Profile Banner Background */}
                                  {slot.bannerUrl ? (
                                    <img
                                      src={slot.bannerUrl}
                                      alt=""
                                      width={320}
                                      height={200}
                                      referrerPolicy="no-referrer"
                                      className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-70 transition-transform duration-300 group-hover:scale-105"
                                    />
                                  ) : null}
                                  {/* Smooth Dark Readability Scrim */}
                                  <span
                                    aria-hidden="true"
                                    className={`pointer-events-none absolute inset-0 ${isFirst
                                      ? "bg-gradient-to-t from-[#090D18]/92 via-[#090D18]/62 to-[#1C160A]/45"
                                      : "bg-gradient-to-t from-[#090D18]/94 via-[#090D18]/68 to-[#090D18]/45"
                                      }`}
                                  />

                                  <span
                                    className={`relative z-10 rounded-full px-2.5 py-0.5 text-[11px] font-black tabular-nums shadow-sm ${isFirst
                                      ? "bg-[#F0C457] text-[#0D111C]"
                                      : slot.rank === 2
                                        ? "bg-black/55 text-[#E2E8F0] ring-1 ring-white/15 backdrop-blur-sm"
                                        : "bg-black/55 text-[#E8B88A] ring-1 ring-white/15 backdrop-blur-sm"
                                      }`}
                                  >
                                    #{slot.rank}
                                  </span>

                                  <span
                                    className={`relative z-10 mt-2.5 flex items-center justify-center overflow-hidden rounded-xl bg-[#0B0F1A]/90 font-display font-extrabold shadow-lg ${isFirst
                                      ? "h-12 w-12 text-base text-[#F0C457] ring-2 ring-[#F0C457]/75"
                                      : "h-10 w-10 text-sm text-[#41DFB3] ring-1 ring-white/25"
                                      }`}
                                  >
                                    {slot.avatarUrl ? (
                                      <img
                                        src={slot.avatarUrl}
                                        alt=""
                                        width={48}
                                        height={48}
                                        referrerPolicy="no-referrer"
                                        className="h-full w-full object-cover"
                                      />
                                    ) : (
                                      slot.kanji
                                    )}
                                  </span>

                                  <p
                                    className={`relative z-10 mt-2 w-full truncate font-display font-extrabold text-[#FFFFFF] drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)] group-hover:text-[#F0C457] ${isFirst ? "text-base" : "text-sm"
                                      }`}
                                  >
                                    {slot.name}
                                  </p>
                                  <p className="relative z-10 mt-0.5 text-[11px] font-semibold tabular-nums text-[#E2E8F0]/90">
                                    {slot.wins} menang
                                  </p>
                                  <p
                                    className={`relative z-10 mt-1.5 font-display font-extrabold tabular-nums text-[#F0C457] drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)] ${isFirst ? "text-base" : "text-sm"
                                      }`}
                                  >
                                    {slot.points.toLocaleString("id-ID")} pt
                                  </p>
                                </Link>
                              );
                            })}
                          </div>

                          {/* Column-Aligned Ranks #4+ */}
                          {restRows.length > 0 ? (
                            <div className="mt-5">
                              <div className="grid grid-cols-[44px_minmax(0,1fr)_90px_84px] items-center border-b border-white/10 pb-2 text-[10.5px] font-bold uppercase tracking-wider text-[#9CA8C2]">
                                <span>Rank</span>
                                <span>Pemain</span>
                                <span className="text-right">Menang</span>
                                <span className="text-right">Poin</span>
                              </div>
                              <div className="divide-y divide-white/8 text-xs">
                                {restRows.map((row) => (
                                  <div
                                    key={row.key}
                                    className={`grid grid-cols-[44px_minmax(0,1fr)_90px_84px] items-center py-2.5 ${row.isMe ? "text-[#F0C457]" : ""
                                      }`}
                                  >
                                    <span className="font-bold tabular-nums text-[#9CA8C2]">
                                      #{row.rank}
                                    </span>
                                    <Link
                                      href={`/u/${row.slug}`}
                                      className="truncate pr-2 font-bold text-[#F6F3EC] transition-colors hover:text-[#F0C457]"
                                    >
                                      {row.name}
                                    </Link>
                                    <span className="text-right tabular-nums text-[#C4CADB]">
                                      {row.wins} menang
                                    </span>
                                    <span className="text-right font-display font-extrabold tabular-nums text-[#F6F3EC]">
                                      {row.points.toLocaleString("id-ID")} pt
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

        {/* ==================== STAGE 2: LOBBY ==================== */}
        {stage === "lobby" ? (
          <section className="space-y-6">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
              <div>
                <h1 className="font-display text-3xl font-extrabold text-[#F6F3EC] sm:text-4xl">
                  Lobby <span className="text-[#F0C457]">Room Privat</span>
                </h1>
                <p className="mt-1 text-sm text-[#C4CADB]">
                  Atur jumlah pemain, ritme tanya-jawab, dan batas nyawa sebelum
                  pilih kartu.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="flex min-h-[46px] items-center gap-3 rounded-full bg-[var(--bg-surface)]/90 px-5 py-2 ring-1 ring-[#F0C457]/60">
                  <span className="text-xs font-medium text-[#C4CADB]">
                    Kode Room
                  </span>
                  <span className="font-display text-base font-extrabold tracking-widest text-[#F0C457] tabular-nums">
                    {roomCode}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="inline-flex min-h-[46px] items-center gap-2 rounded-full bg-white/12 px-5 py-2 text-xs font-bold text-[#F6F3EC] ring-1 ring-white/20 transition-colors hover:bg-[#F0C457] hover:text-[#0D111C]"
                >
                  <CopyDocIcon className="h-4 w-4" />
                  {copiedCode ? "Tersalin!" : "Salin Kode"}
                </button>
              </div>
            </div>

            <div className="grid gap-6 lg:grid-cols-12">
              <div className="panel-soft rounded-3xl p-6 lg:col-span-7">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4">
                  <h2 className="font-display text-xl font-extrabold text-[#F6F3EC]">
                    Kursi Meja (
                    {playerMode === "duel"
                      ? "2 / 2"
                      : playerMode === "party4"
                        ? "4 / 8"
                        : "8 / 8"}
                    )
                  </h2>
                  <div className="inline-flex rounded-full bg-[var(--bg-canvas)]/90 p-1 ring-1 ring-white/12">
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
                        className={`min-h-[38px] rounded-full px-3.5 text-xs font-bold transition-colors ${playerMode === opt.id
                          ? "bg-[#F0C457] text-[#0D111C]"
                          : "text-[#C4CADB] hover:text-[#F6F3EC]"
                          }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <ul className="grid gap-2.5 sm:grid-cols-2">
                  {[
                    {
                      rawName: activePlayerName,
                      name: activePlayerName,
                      role: discordConnected
                        ? "Host · Discord"
                        : "Host · Kamu",
                      kanji: activeSigil.kanji,
                      ready: true,
                      canKick: false,
                    },
                    ...partyOpponents.map((opp, idx) => ({
                      rawName: opp.name,
                      name: `${opp.name} (Contoh)`,
                      role: "Peserta Preview",
                      kanji: HOUSE_SIGILS[(idx + 1) % HOUSE_SIGILS.length].kanji,
                      ready: idx !== partyOpponents.length - 1,
                      canKick: true,
                    })),
                  ].map((player) => (
                    <li
                      key={player.name}
                      className="flex items-center justify-between gap-2.5 rounded-2xl bg-[var(--bg-card)]/75 px-3.5 py-2.5"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--bg-canvas)]/90 font-display text-base font-extrabold text-[#F0C457]">
                          {player.kanji}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-[#F6F3EC]">
                            {player.name}
                          </p>
                          <p className="truncate text-xs text-[#C4CADB]">
                            {player.role}
                          </p>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold ${player.ready
                            ? "bg-[#41DFB3]/16 text-[#41DFB3]"
                            : "bg-white/10 text-[#C4CADB]"
                            }`}
                        >
                          {player.ready ? (
                            <CheckSealIcon className="h-3 w-3" />
                          ) : null}
                          {player.ready ? "Siap" : "AFK?"}
                        </span>
                        {player.canKick ? (
                          <button
                            type="button"
                            onClick={() => handleKickPlayer(player.rawName)}
                            aria-label={`Kick ${player.rawName}`}
                            className="min-h-[32px] rounded-full bg-[#F47C87]/15 px-2.5 text-[11px] font-bold text-[#F47C87] hover:bg-[#F47C87] hover:text-[#0D111C]"
                          >
                            Kick
                          </button>
                        ) : null}
                      </div>
                    </li>
                  ))}
                </ul>

                {kickedNames.length > 0 || hostActionNotice ? (
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[var(--bg-canvas)]/75 px-3.5 py-2.5 text-xs">
                    <span className="text-[#F0C457]">
                      {hostActionNotice || `${kickedNames.length} pemain dikeluarkan.`}
                    </span>
                    {kickedNames.length > 0 ? (
                      <button
                        type="button"
                        onClick={() => {
                          setKickedNames([]);
                          setHostActionNotice("Semua kursi preview dipulihkan.");
                        }}
                        className="min-h-[32px] rounded-full bg-white/10 px-3 font-bold text-[#F6F3EC] hover:bg-white/20"
                      >
                        Pulihkan Kursi
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </div>

              <div className="panel-soft flex flex-col justify-between rounded-3xl p-6 lg:col-span-5">
                <div className="space-y-5">
                  <h2 className="font-display text-xl font-extrabold text-[#F6F3EC]">
                    Pengaturan Ronde
                  </h2>

                  <fieldset>
                    <legend className="text-xs font-bold uppercase tracking-wide text-[#C4CADB]">
                      Ritme Tanya-Jawab
                    </legend>
                    <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {[
                        {
                          id: "turn-based" as const,
                          title: "Turn-Based",
                          desc: "Giliran bergantian rapi.",
                        },
                        {
                          id: "free-flow" as const,
                          title: "Free-Flow",
                          desc: "Bebas tanya sambil voice.",
                        },
                      ].map((opt) => {
                        const active = rhythm === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setRhythm(opt.id)}
                            aria-pressed={active}
                            className={`min-h-[64px] rounded-2xl p-3.5 text-left transition-all ${active
                              ? "bg-[#F0C457]/16 ring-2 ring-[#F0C457]"
                              : "bg-[var(--bg-canvas)]/75 ring-1 ring-white/10 hover:ring-white/25"
                              }`}
                          >
                            <span className="block text-sm font-bold text-[#F6F3EC]">
                              {opt.title}
                            </span>
                            <span className="mt-0.5 block text-xs text-[#C4CADB]">
                              {opt.desc}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </fieldset>

                  <fieldset>
                    <legend className="text-xs font-bold uppercase tracking-wide text-[#C4CADB]">
                      Batas Salah Tebak
                    </legend>
                    <div className="mt-2 grid grid-cols-4 gap-2">
                      {[
                        { val: 1, label: "1 Nyawa" },
                        { val: 3, label: "3 Nyawa" },
                        { val: 5, label: "5 Nyawa" },
                        { val: 0, label: "Bebas" },
                      ].map((opt) => {
                        const active = maxLives === opt.val;
                        return (
                          <button
                            key={opt.val}
                            type="button"
                            onClick={() => setMaxLives(opt.val)}
                            aria-pressed={active}
                            className={`min-h-[44px] rounded-full px-2 py-2 text-xs font-bold transition-all ${active
                              ? "bg-[#F0C457] text-[#0D111C]"
                              : "bg-[var(--bg-canvas)]/75 text-[#F6F3EC] ring-1 ring-white/12 hover:ring-[#F0C457]/60"
                              }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </fieldset>

                  {playerMode !== "duel" ? (
                    <>
                      <fieldset>
                        <legend className="text-xs font-bold uppercase tracking-wide text-[#C4CADB]">
                          Timer Giliran (Anti-AFK Party)
                        </legend>
                        <div className="mt-2 grid grid-cols-3 gap-2">
                          {[
                            { val: 0, label: "Off" },
                            { val: 30, label: "30 dtk" },
                            { val: 45, label: "45 dtk" },
                          ].map((opt) => (
                            <button
                              key={opt.val}
                              type="button"
                              onClick={() => setTurnTimer(opt.val)}
                              aria-pressed={turnTimer === opt.val}
                              className={`min-h-[42px] rounded-full px-3 py-2 text-xs font-bold transition-all ${turnTimer === opt.val
                                ? "bg-[#F0C457] text-[#0D111C]"
                                : "bg-[var(--bg-canvas)]/75 text-[#C4CADB] ring-1 ring-white/12"
                                }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </fieldset>

                      <fieldset>
                        <legend className="text-xs font-bold uppercase tracking-wide text-[#C4CADB]">
                          Kondisi Selesai (Party)
                        </legend>
                        <div className="mt-2 grid grid-cols-2 gap-2">
                          {[
                            {
                              id: "first-winner" as const,
                              label: "Juara 1 Selesai",
                            },
                            {
                              id: "full-ranking" as const,
                              label: "Full Ranking",
                            },
                          ].map((opt) => {
                            const active = partyFinish === opt.id;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => setPartyFinish(opt.id)}
                                aria-pressed={active}
                                className={`min-h-[44px] rounded-full px-3 py-2 text-xs font-bold transition-all ${active
                                  ? "bg-[#41DFB3]/18 text-[#41DFB3] ring-1 ring-[#41DFB3]"
                                  : "bg-[var(--bg-canvas)]/75 text-[#C4CADB] ring-1 ring-white/12"
                                  }`}
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>
                      </fieldset>
                    </>
                  ) : null}
                </div>

                <div className="mt-6 pt-4">
                  <button
                    type="button"
                    onClick={() => setStage("assign")}
                    className="min-h-[50px] w-full rounded-full bg-[#F0C457] px-6 py-3 text-sm font-extrabold text-[#0D111C] shadow-[0_10px_24px_rgba(240,196,87,0.28)] transition-all hover:bg-[#f7d57b] active:translate-y-[1px]"
                  >
                    Lanjut ke Fase Pilih Kartu
                  </button>
                </div>
              </div>
            </div>
          </section>
        ) : null}

        {/* ==================== STAGE 3: DB-ONLY CHARACTER PICKER ==================== */}
        {stage === "assign" ? (
          <section className="space-y-6">
            <div className="flex flex-col justify-between gap-3 md:flex-row md:items-end">
              <div>
                <h1 className="font-display text-3xl font-extrabold text-[#F6F3EC] sm:text-4xl">
                  Pilih Kartu untuk <span className="text-[#F0C457]">Raka</span>
                </h1>
                <p className="mt-1 text-sm text-[#C4CADB]">
                  Seluruh karakter diambil langsung dari database terkurasi &
                  API (lengkap dengan gambar, series, dan rating).
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-[#41DFB3]/14 px-3.5 py-1.5 text-xs font-bold text-[#41DFB3]">
                  Database Karakter · {fullCatalog.length} Entri
                </span>
                <button
                  type="button"
                  onClick={handleAutoAssignAfk}
                  className="min-h-[38px] rounded-full bg-white/10 px-3.5 text-xs font-bold text-[#F0C457] ring-1 ring-[#F0C457]/40 hover:bg-[#F0C457] hover:text-[#0D111C]"
                >
                  Auto-Assign Acak
                </button>
              </div>
            </div>

            {hostActionNotice ? (
              <p
                role="status"
                className="rounded-2xl bg-[#F0C457]/14 px-4 py-2.5 text-xs font-bold text-[#F0C457] ring-1 ring-[#F0C457]/40"
              >
                {hostActionNotice}
              </p>
            ) : null}

            <div className="grid items-start gap-6 lg:grid-cols-12">
              <div className="space-y-4 lg:col-span-8">
                {/* Search & Filter Soft Panel */}
                <div className="panel-soft space-y-4 rounded-3xl p-5">
                  <div className="grid gap-3.5 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="catalog-search"
                        className="block text-xs font-bold text-[#C4CADB]"
                      >
                        Cari Nama Karakter / Alias
                      </label>
                      <div className="relative mt-1.5">
                        <SearchGlassIcon className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#C4CADB]" />
                        <input
                          id="catalog-search"
                          type="search"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="Contoh: Furina, Kobo, Truck-kun..."
                          className="min-h-[46px] w-full rounded-2xl bg-[var(--bg-canvas)]/90 pl-11 pr-4 text-sm text-[#F6F3EC] ring-1 ring-white/15 placeholder:text-[#C4CADB]/65"
                        />
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="series-search"
                        className="block text-xs font-bold text-[#C4CADB]"
                      >
                        Cari Berdasarkan Series / Agensi
                      </label>
                      <div className="relative mt-1.5">
                        <SearchGlassIcon className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#F0C457]" />
                        <input
                          id="series-search"
                          type="search"
                          list="series-suggestions"
                          value={seriesQuery}
                          onChange={(e) => setSeriesQuery(e.target.value)}
                          placeholder="Contoh: Blue Archive, Genshin, Hololive..."
                          className="min-h-[46px] w-full rounded-2xl bg-[var(--bg-canvas)]/90 pl-11 pr-4 text-sm text-[#F6F3EC] ring-1 ring-white/15 placeholder:text-[#C4CADB]/65"
                        />
                        <datalist id="series-suggestions">
                          {uniqueSeries.map((series) => (
                            <option key={series} value={series} />
                          ))}
                        </datalist>
                      </div>
                    </div>
                  </div>

                  {/* Quick Series Chips */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="mr-1 text-xs font-bold text-[#C4CADB]">
                      Series cepat:
                    </span>
                    {[
                      "Blue Archive",
                      "Genshin Impact",
                      "Honkai: Star Rail",
                      "Honkai Impact 3rd",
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
                          onClick={() => setSeriesQuery(active ? "" : series)}
                          aria-pressed={active}
                          className={`min-h-[36px] rounded-full px-3 text-xs font-bold transition-all ${active
                            ? "bg-[#F0C457] text-[#0D111C]"
                            : "bg-[var(--bg-canvas)]/75 text-[#C4CADB] ring-1 ring-white/10 hover:text-[#F6F3EC] hover:ring-[#F0C457]/60"
                            }`}
                        >
                          {series}
                        </button>
                      );
                    })}
                  </div>

                  {/* Category Filter Pills */}
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setFilterCategory("all")}
                      aria-pressed={filterCategory === "all"}
                      className={`min-h-[40px] rounded-full px-3.5 text-xs font-bold transition-all ${filterCategory === "all"
                        ? "bg-[#41DFB3] text-[#0B1512]"
                        : "bg-white/8 text-[#C4CADB] hover:bg-white/14 hover:text-[#F6F3EC]"
                        }`}
                    >
                      Top {TOP_DEFAULT_LIMIT}
                    </button>
                    {CATEGORIES.map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setFilterCategory(cat.id)}
                        aria-pressed={filterCategory === cat.id}
                        className={`min-h-[40px] rounded-full px-3.5 text-xs font-bold transition-all ${filterCategory === cat.id
                          ? "bg-[#41DFB3] text-[#0B1512]"
                          : "bg-white/8 text-[#C4CADB] hover:bg-white/14 hover:text-[#F6F3EC]"
                          }`}
                      >
                        {cat.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Result Summary Bar */}
                <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs">
                  <p className="text-[#C4CADB]">
                    {isDefaultTop20View ? (
                      <>
                        Default:{" "}
                        <strong className="text-[#F0C457]">
                          Top {filteredCatalog.length} karakter rating tertinggi
                        </strong>{" "}
                        (urutan contoh preview).
                      </>
                    ) : (
                      <>
                        Menampilkan{" "}
                        <strong className="text-[#F6F3EC]">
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
                      className="min-h-[36px] rounded-full bg-white/10 px-3.5 text-xs font-bold text-[#F6F3EC] hover:bg-[#F0C457] hover:text-[#0D111C]"
                    >
                      Reset ke Top 20
                    </button>
                  ) : null}
                </div>

                {filteredCatalog.length === 0 ? (
                  <div className="panel-soft rounded-3xl p-8 text-center">
                    <p className="font-display text-xl font-extrabold text-[#F6F3EC]">
                      Belum ketemu di katalog preview
                    </p>
                    <p className="mt-1.5 text-sm text-[#C4CADB]">
                      Coba kata kunci karakter atau nama series lain, atau
                      kembali ke daftar Top 20.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery("");
                        setSeriesQuery("");
                        setFilterCategory("all");
                      }}
                      className="mt-4 min-h-[44px] rounded-full bg-[#F0C457] px-5 py-2 text-xs font-extrabold text-[#0D111C] hover:bg-[#f7d57b]"
                    >
                      Kembali ke Top 20
                    </button>
                  </div>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2">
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

              {/* Sticky Full-Art TCG Preview */}
              <aside className="lg:sticky lg:top-24 lg:col-span-4">
                <div className="panel-soft rounded-3xl p-6 text-center">
                  <p className="text-xs font-bold text-[#F0C457]">
                    Preview Kartu Full-Art untuk Raka
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#C4CADB]">
                    Hover kartu untuk lihat nama lengkap
                  </p>

                  <div className="mt-5">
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
                  </div>

                  <button
                    type="button"
                    onClick={handleStartMatchFromAssign}
                    className="mt-6 min-h-[50px] w-full rounded-full bg-[#F0C457] px-6 py-3 text-sm font-extrabold text-[#0D111C] shadow-[0_10px_24px_rgba(240,196,87,0.3)] transition-all hover:bg-[#f7d57b] active:translate-y-[1px]"
                  >
                    Segel Kartu & Duduk di Meja
                  </button>
                </div>
              </aside>
            </div>
          </section>
        ) : null}

        {/* ==================== STAGE 4: 16:9 PERSPECTIVE TABLETOP (GUESSING) ==================== */}
        {stage === "play" ? (
          <section className="space-y-3 pb-20 lg:flex lg:min-h-0 lg:flex-1 lg:flex-col lg:gap-2 lg:space-y-0 lg:overflow-hidden lg:pb-0">
            {/* Compact Single-Row Demo Controls Toolbar */}
            <div className="mx-auto flex w-full max-w-[1240px] shrink-0 flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#0d111c]/85 px-3 py-1.5 backdrop-blur-sm">
              <div className="flex items-center gap-2 text-xs">
                <span className="font-display font-extrabold text-[#F6F3EC]">
                  Meja Permainan
                </span>
                <span className="rounded bg-[#F0C457]/15 px-1.5 py-0.5 font-mono text-[10.5px] font-bold text-[#F0C457]">
                  {roomCode}
                </span>
                <span className="hidden text-[#9CA8C2] sm:inline">
                  · {rhythm === "turn-based" ? "Turn-Based" : "Free-Flow"} · Klik kartu lawan untuk lihat Fact Sheet
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <div className="inline-flex rounded-lg bg-[var(--bg-surface)]/90 p-0.5 ring-1 ring-white/12">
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
                      className={`min-h-[26px] rounded-md px-2.5 text-[11px] font-bold transition-colors ${
                        playerMode === opt.id
                          ? "bg-[#F0C457] text-[#0D111C]"
                          : "text-[#C4CADB] hover:text-[#F6F3EC]"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={handleSkipTurn}
                  className="min-h-[28px] rounded-lg bg-white/8 px-2.5 text-[11px] font-bold text-[#F0C457] ring-1 ring-[#F0C457]/35 transition-colors hover:bg-[#F0C457] hover:text-[#0D111C]"
                >
                  Skip Giliran
                </button>

                {activeTurnOpponent ? (
                  <button
                    type="button"
                    onClick={() => handleKickPlayer(activeTurnOpponent.name)}
                    className="min-h-[28px] rounded-lg bg-[#F47C87]/12 px-2.5 text-[11px] font-bold text-[#F47C87] ring-1 ring-[#F47C87]/35 transition-colors hover:bg-[#F47C87] hover:text-[#0D111C]"
                  >
                    Kick {activeTurnOpponent.name}
                  </button>
                ) : null}

                <button
                  type="button"
                  onClick={() => setShowDevPeek((prev) => !prev)}
                  aria-pressed={showDevPeek}
                  className="min-h-[28px] rounded-lg bg-white/8 px-2.5 text-[11px] font-bold text-[#F6F3EC] ring-1 ring-white/15 transition-colors hover:bg-white/16"
                >
                  {showDevPeek ? "Tutup Kunci" : "Intip Jawaban"}
                </button>
              </div>
            </div>

            {/* 16:9 PERSPECTIVE TABLETOP ARENA (COPIED FROM LIVE ROOM DESIGN) */}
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
                    className={`relative mx-auto w-full max-w-[1240px] overflow-hidden rounded-2xl border border-white/12 shadow-[0_24px_60px_rgba(0,0,0,0.65)] min-[600px]:aspect-[16/9] ${maxTableWidthClass} ${
                      tableFeltTheme === "emerald"
                        ? "table-felt-emerald"
                        : "table-felt-night"
                    }`}
                  >
                    {/* Perspective Wood Arch, Watermarks, Oval Pit & Timer Progress Arc */}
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
                              tableFeltTheme === "emerald" ? "#7d4c20" : "#24304b"
                            }
                          />
                          <stop
                            offset="55%"
                            stopColor={
                              tableFeltTheme === "emerald" ? "#502d10" : "#161e33"
                            }
                          />
                          <stop
                            offset="100%"
                            stopColor={
                              tableFeltTheme === "emerald" ? "#2f1807" : "#0d1322"
                            }
                          />
                        </linearGradient>
                      </defs>
                      <path
                        d="M 0 0 L 1280 0 L 1280 112 Q 1200 26 1040 18 L 240 18 Q 80 26 0 112 Z"
                        fill="url(#demoWoodGrad)"
                      />
                      <path
                        d="M 0 112 Q 80 26 240 18 L 1040 18 Q 1200 26 1280 112"
                        fill="none"
                        stroke="rgba(240, 196, 87, 0.52)"
                        strokeWidth="4"
                      />
                      <ellipse
                        cx="640"
                        cy="392"
                        rx="548"
                        ry="266"
                        fill="none"
                        stroke="rgba(255,255,255,0.07)"
                        strokeWidth="1.5"
                      />
                      <text
                        x="640"
                        y="246"
                        textAnchor="middle"
                        fill="rgba(0,0,0,0.28)"
                        fontFamily="var(--font-torus), system-ui, sans-serif"
                        fontSize="24"
                        fontWeight="700"
                        letterSpacing="5"
                      >
                        Isekai University
                      </text>
                      <text
                        x="640"
                        y="512"
                        textAnchor="middle"
                        fill="rgba(0,0,0,0.28)"
                        fontFamily="var(--font-torus), system-ui, sans-serif"
                        fontSize="20"
                        fontWeight="700"
                        letterSpacing="4"
                      >
                        Who is this kids??
                      </text>
                      <rect
                        x="356"
                        y="264"
                        width="568"
                        height="216"
                        rx="108"
                        fill={
                          tableFeltTheme === "emerald"
                            ? "rgba(7, 38, 14, 0.48)"
                            : "rgba(10, 15, 28, 0.62)"
                        }
                        stroke="rgba(240, 196, 87, 0.36)"
                        strokeWidth="3"
                      />
                      <rect
                        x="368"
                        y="276"
                        width="544"
                        height="192"
                        rx="96"
                        fill="none"
                        stroke="rgba(255,255,255,0.08)"
                        strokeWidth="1"
                      />
                      <path
                        d="M 862 288 A 96 96 0 0 1 862 456"
                        fill="none"
                        stroke="#F0C457"
                        strokeWidth="7"
                        strokeLinecap="round"
                        strokeOpacity="0.8"
                      />
                      <CenterTurnArrowSvg
                        targetX={activeTurnCoord.x}
                        targetY={activeTurnCoord.y}
                      />
                    </svg>

                    {/* Top-Left & Top-Right Compact Table HUD */}
                    <div className="relative z-20 flex flex-wrap items-center justify-between gap-2 px-3.5 pt-3 min-[600px]:absolute min-[600px]:inset-x-4 min-[600px]:top-2.5 min-[600px]:p-0">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setTutorialOpen(true)}
                          aria-label="Buka panduan cara main"
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/20 bg-[#0d111c]/92 text-xs font-black text-[#F0C457] hover:bg-[#182138]"
                        >
                          ?
                        </button>
                        <span className="rounded-lg border border-white/15 bg-[#0d111c]/90 px-2.5 py-1.5 text-[11px] font-bold text-[#F4EFE6]">
                          {roomCode} · {visibleOpps.length + 1} Pemain
                        </span>
                        <div
                          role="group"
                          aria-label="Tema warna karpet meja"
                          className="inline-flex rounded-lg border border-white/15 bg-[#0d111c]/90 p-0.5 text-[10.5px]"
                        >
                          <button
                            type="button"
                            aria-pressed={tableFeltTheme === "emerald"}
                            onClick={() => setTableFeltTheme("emerald")}
                            className={`rounded-md px-2 py-0.5 font-bold ${
                              tableFeltTheme === "emerald"
                                ? "bg-[#1a8334] text-white"
                                : "text-[#b8c4df] hover:text-white"
                            }`}
                          >
                            Emerald
                          </button>
                          <button
                            type="button"
                            aria-pressed={tableFeltTheme === "night"}
                            onClick={() => setTableFeltTheme("night")}
                            className={`rounded-md px-2 py-0.5 font-bold ${
                              tableFeltTheme === "night"
                                ? "bg-[#143d38] text-[#41DFB3]"
                                : "text-[#b8c4df] hover:text-white"
                            }`}
                          >
                            Night
                          </button>
                        </div>
                      </div>

                      <div className="rounded-lg border border-[#F0C457]/45 bg-[#0d111c]/90 px-3 py-1.5 text-[11px] font-extrabold text-[#F0C457] tabular-nums">
                        Giliran {activeTurnOpponent?.name ?? activePlayerName}
                        {turnTimer > 0 ? ` · ${secondsLeft}s` : ""}
                      </div>
                    </div>

                    {/* Non-Shifting Floating Toast for Timer / Dev Peek */}
                    {hostActionNotice || showDevPeek ? (
                      <div className="relative z-30 mx-3 mt-2 flex flex-col items-center gap-1.5 min-[600px]:pointer-events-none min-[600px]:absolute min-[600px]:inset-x-0 min-[600px]:top-11 min-[600px]:m-0">
                        {hostActionNotice ? (
                          <p
                            role="status"
                            className="rounded-full border border-[#F0C457]/50 bg-[#0d111c]/92 px-3.5 py-1 text-[11px] font-bold text-[#F0C457] shadow-lg backdrop-blur-sm"
                          >
                            {hostActionNotice}
                          </p>
                        ) : null}
                        {showDevPeek ? (
                          <div className="pointer-events-auto max-w-md rounded-xl border border-[#F0C457]/60 bg-[#0d111c]/95 px-3.5 py-1.5 text-center text-[11px] text-[#F6F3EC] shadow-xl backdrop-blur-sm">
                            <strong className="text-[#F0C457]">Jawaban Kartu Kamu:</strong>{" "}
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
                          ? "border-[#F0C457]"
                          : opp.finishedRank
                            ? "border-[#41DFB3]"
                            : "border-white/20";
                        const avatarBg = isActive
                          ? "bg-[#F0C457] text-[#0d111c]"
                          : opp.finishedRank
                            ? "bg-[#41DFB3] text-[#091512]"
                            : "bg-[#1e2945] text-[#F4EFE6]";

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
                              className={`flex items-center gap-1.5 rounded-lg border bg-[#0d111c]/94 py-0.5 pl-1 pr-2 shadow transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${badgeBorder} ${
                                isActive
                                  ? "-translate-y-1.5 ring-2 ring-[#F0C457]/70 shadow-[0_0_18px_rgba(240,196,87,0.48)]"
                                  : ""
                              }`}
                            >
                              <span
                                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-[10px] font-black ${avatarBg}`}
                              >
                                {opp.name.charAt(0).toUpperCase()}
                              </span>
                              <span
                                className={`max-w-[74px] truncate text-[11px] font-extrabold ${
                                  isActive
                                    ? "text-[#F0C457]"
                                    : opp.finishedRank
                                      ? "text-[#41DFB3]"
                                      : "text-[#F4EFE6]"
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

                    {/* Center Oval Question & Votes */}
                    <div className="relative z-20 mx-3 my-2 rounded-2xl border border-[#F0C457]/35 bg-[#0d111c]/90 p-3 text-center min-[600px]:absolute min-[600px]:left-1/2 min-[600px]:top-[51.5%] min-[600px]:m-0 min-[600px]:w-[41%] min-[600px]:-translate-x-1/2 min-[600px]:-translate-y-1/2 min-[600px]:border-0 min-[600px]:bg-transparent min-[600px]:p-0">
                      <div className="flex items-center justify-center gap-2 text-[11px] font-bold">
                        <span className="text-[#F0C457]">Pertanyaan Meja</span>
                        <span className="text-[#9ca8c2]" aria-hidden="true">
                          ·
                        </span>
                        <span className="tabular-nums text-[#41DFB3]">
                          {qaList.filter((q) => Boolean(q.answer)).length}/
                          {Math.max(1, qaList.length)} dijawab
                        </span>
                      </div>

                      {activeOpponentQuestion ? (
                        <>
                          <p className="mt-1 text-xs font-extrabold leading-snug text-[#F4EFE6] sm:text-sm">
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
                                  className={`min-h-[34px] rounded-lg px-2.5 text-[11px] font-extrabold transition-colors ${
                                    picked
                                      ? "bg-[#41DFB3] text-[#091512]"
                                      : "border border-white/18 bg-[#0d111c]/90 text-[#F6F3EC] hover:bg-[#192238]"
                                  }`}
                                >
                                  {choice}
                                </button>
                              );
                            })}
                          </div>
                        </>
                      ) : (
                        <p className="mt-1.5 text-xs text-[#C4CADB]">
                          Belum ada pertanyaan. Klik Tanya-Jawab di kiri bawah untuk
                          mulai bertanya.
                        </p>
                      )}
                    </div>

                    {/* Bottom Local Player HUD */}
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
                            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 border-[#F4EFE6] bg-[#F0C457] text-sm font-black text-[#0d111c] shadow ${
                              isMyTurnDemo
                                ? "ring-2 ring-[#F0C457]/70 shadow-[0_0_16px_rgba(240,196,87,0.5)]"
                                : ""
                            }`}
                          >
                            {activePlayerName.charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <p className="text-sm font-extrabold leading-tight text-[#F4EFE6]">
                              {activePlayerName}
                            </p>
                            <div className="mt-0.5 flex items-center gap-1.5">
                              <PixelHeartRow
                                lives={livesLeft}
                                maxLives={maxLives}
                                sizePx={12}
                              />
                              <span className="text-[10.5px] font-bold text-[#41DFB3]">
                                {livesLeft} Nyawa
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
                            className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-3 text-xs font-bold transition-colors ${
                              demoDrawer === "qa"
                                ? "border-[#F0C457] bg-[#F0C457] text-[#0d111c]"
                                : "border-white/15 bg-[#0d111c]/92 text-[#F4EFE6] hover:bg-[#182138]"
                            }`}
                          >
                            Tanya-Jawab
                            <span className="rounded bg-[#F47C87] px-1.5 py-0.5 text-[10px] font-black text-[#0d111c]">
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
                            className={`inline-flex min-h-[36px] items-center rounded-lg border px-3 text-xs font-bold transition-colors ${
                              demoDrawer === "notes"
                                ? "border-[#F0C457] bg-[#F0C457] text-[#0d111c]"
                                : "border-white/15 bg-[#0d111c]/92 text-[#F4EFE6] hover:bg-[#182138]"
                            }`}
                          >
                            Catatan
                          </button>
                        </div>
                      </div>

                      {/* Bottom-Center: Your Sealed Card */}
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
                        className="w-full rounded-xl border border-white/15 bg-[#0d111c]/94 p-2.5 shadow-xl min-[600px]:w-[300px]"
                      >
                        <div className="mb-1.5 flex items-center justify-between text-[11px] font-bold">
                          <span className="text-[#F4EFE6]">Tebak Identitasmu</span>
                          <span className="text-[#F0C457]">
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
                            className="min-h-[36px] min-w-0 flex-1 rounded-lg border border-white/15 bg-[#151c2f] px-2.5 text-xs text-[#F4EFE6] placeholder:text-[#8f9bb8] focus:border-[#F0C457]/60 focus:outline-none"
                          />
                          <button
                            type="submit"
                            className="min-h-[36px] shrink-0 rounded-lg bg-[#F0C457] px-3.5 text-xs font-extrabold text-[#0d111c] transition-colors hover:bg-[#f7d57b]"
                          >
                            Tebak
                          </button>
                        </div>
                        {guessFeedback ? (
                          <p
                            role="status"
                            className={`mt-1.5 rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                              guessFeedback.tone === "success"
                                ? "bg-[#41DFB3]/16 text-[#41DFB3]"
                                : "bg-[#F47C87]/16 text-[#F47C87]"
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
                      className="absolute bottom-20 left-3 z-30 flex max-h-[calc(100%-108px)] w-[340px] max-w-[calc(100%-24px)] flex-col rounded-2xl border border-[#F0C457]/45 bg-[#0d111c]/96 p-3.5 shadow-2xl"
                      renderContent={(key) =>
                        key === "qa" ? (
                          <>
                            <ul className="min-h-0 max-h-56 flex-1 space-y-2 overflow-y-auto pr-1">
                              {qaList.map((entry) => (
                                <li
                                  key={entry.id}
                                  className="rounded-xl border border-white/10 bg-[#151c2f] p-2.5"
                                >
                                  <div className="flex items-center justify-between gap-2 text-[11px]">
                                    <span className="font-bold text-[#F0C457]">
                                      {entry.sender}
                                    </span>
                                    {entry.answer ? (
                                      <span className="rounded-full bg-[#41DFB3]/18 px-2 py-0.5 text-[10px] font-bold text-[#41DFB3]">
                                        {entry.answer}
                                      </span>
                                    ) : null}
                                  </div>
                                  <p className="mt-1 text-xs text-[#F4EFE6]">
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
                                className="min-h-[36px] min-w-0 flex-1 rounded-lg border border-white/15 bg-[#151c2f] px-2.5 text-xs text-[#F4EFE6] focus:border-[#41DFB3]/60 focus:outline-none"
                              />
                              <button
                                type="submit"
                                className="min-h-[36px] shrink-0 rounded-lg bg-[#41DFB3] px-3 text-xs font-extrabold text-[#091512] hover:bg-[#6ae8c5]"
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
                            className="min-h-[140px] w-full flex-1 resize-none rounded-xl border border-white/15 bg-[#151c2f] p-3 text-xs leading-relaxed text-[#F4EFE6] focus:border-[#F0C457]/55 focus:outline-none"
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
              className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-3 bg-[var(--bg-canvas)]/95 ring-1 ring-white/15 lg:hidden"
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
                const active = mobileTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setMobileTab(tab.id)}
                    aria-pressed={active}
                    className={`flex min-h-[56px] flex-col items-center justify-center gap-1 text-xs font-bold ${active
                      ? "border-t-2 border-[#F0C457] bg-[var(--bg-surface)] text-[#F0C457]"
                      : "text-[#C4CADB]"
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

        {/* ==================== STAGE 5: REVEAL / FINISHED ==================== */}
        {stage === "reveal" ? (
          <section className="mx-auto max-w-4xl space-y-8">
            <div className="text-center">
              <h1 className="font-display text-3xl font-extrabold text-[#F6F3EC] sm:text-4xl">
                {matchOutcome === "won" ? (
                  <>
                    Segel Terbuka!{" "}
                    <span className="text-[#41DFB3]">Ketebak!</span>
                  </>
                ) : (
                  <>
                    Kesempatan Habis,{" "}
                    <span className="text-[#F0C457]">Segel Dibuka</span>
                  </>
                )}
              </h1>
              <p className="mt-2 text-sm text-[#C4CADB]">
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
                  className="mx-auto mt-3 inline-flex items-center gap-1.5 rounded-full bg-[#41DFB3]/16 px-4 py-1.5 text-xs font-bold text-[#41DFB3] ring-1 ring-[#41DFB3]/50"
                >
                  <CheckSealIcon className="h-4 w-4" />
                  +100 pt dicatat ke Leaderboard (Akun Discord Terverifikasi)!
                </p>
              ) : matchOutcome === "won" &&
                roundScoreStatus === "guest-blocked" ? (
                <div className="mx-auto mt-3 inline-flex flex-wrap items-center justify-center gap-2 rounded-2xl bg-[#F0C457]/14 px-4 py-2 text-xs font-bold text-[#F0C457] ring-1 ring-[#F0C457]/45">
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
                    className="min-h-[32px] rounded-full bg-[#F0C457] px-3 text-[11px] font-extrabold text-[#0D111C]"
                  >
                    Login Discord & Klaim +100 pt
                  </button>
                </div>
              ) : null}
            </div>

            {/* Signature Authored 3D Full-Art TCG Flip */}
            <div className="mx-auto flex max-w-sm flex-col items-center space-y-5">
              <div className="card-flip-scene">
                <div
                  className={`card-flip-inner grid ${isCardFlipped ? "is-revealed" : ""
                    }`}
                >
                  <div
                    className={`card-flip-face col-start-1 row-start-1 flex items-center justify-center ${isCardFlipped ? "pointer-events-none" : ""
                      }`}
                  >
                    <SealedIdentityCard
                      ownerName={`${activePlayerName} (Tersegel)`}
                      size="lg"
                    />
                  </div>
                  <div
                    className={`card-flip-face card-flip-back col-start-1 row-start-1 flex items-center justify-center ${!isCardFlipped ? "pointer-events-none" : ""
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
                className="relative z-10 min-h-[44px] rounded-full bg-white/12 px-5 py-2 text-xs font-bold text-[#F6F3EC] ring-1 ring-white/20 transition-colors hover:bg-[#F0C457] hover:text-[#0D111C]"
              >
                {isCardFlipped
                  ? "Balik ke Sisi Tersegel"
                  : "Buka Segel Kartu Sekarang"}
              </button>
            </div>

            {/* Full Room Reveal Summary */}
            <div className="panel-soft rounded-3xl p-6">
              <h2 className="font-display text-xl font-extrabold text-[#F6F3EC]">
                Ringkasan Semua Kartu di Meja ({partyOpponents.length + 1}{" "}
                Pemain)
              </h2>
              <div className="mt-4 grid gap-3.5 sm:grid-cols-2">
                <div className="rounded-2xl bg-[#F0C457]/12 p-4 ring-1 ring-[#F0C457]/55">
                  <p className="text-xs font-bold text-[#F0C457]">
                    {activePlayerName} (Dipilihkan Raka)
                  </p>
                  <p className="mt-1 font-display text-lg font-extrabold text-[#F6F3EC]">
                    {mySecretTarget.name}
                  </p>
                  <p className="text-xs text-[#C4CADB]">
                    {mySecretTarget.mediaType} · {mySecretTarget.origin}
                  </p>
                </div>
                {partyOpponents.map((opp) => (
                  <div
                    key={opp.name}
                    className="rounded-2xl bg-[var(--bg-card)]/80 p-4"
                  >
                    <p className="text-xs text-[#C4CADB]">
                      {opp.name} (Dipilihkan {opp.assignedBy})
                    </p>
                    <p className="mt-1 font-display text-lg font-extrabold text-[#F6F3EC]">
                      {opp.character.name}
                    </p>
                    <p className="text-xs text-[#C4CADB]">
                      {opp.character.mediaType} · {opp.character.origin}
                    </p>
                  </div>
                ))}
              </div>

              <div className="mt-6 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setLivesLeft(maxLives);
                    setGuessesUsed(0);
                    setGuessFeedback(null);
                    setStage("assign");
                  }}
                  className="min-h-[46px] rounded-full bg-[#F0C457] px-6 py-2.5 text-sm font-extrabold text-[#0D111C] hover:bg-[#f7d57b]"
                >
                  Main Ronde Baru
                </button>
                <button
                  type="button"
                  onClick={() => setStage("lobby")}
                  className="min-h-[46px] rounded-full bg-white/12 px-6 py-2.5 text-sm font-bold text-[#F6F3EC] ring-1 ring-white/18 hover:bg-white/20"
                >
                  Kembali ke Lobby
                </button>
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
        className={`relative z-10 mt-14 border-t border-white/10 bg-[var(--bg-canvas)]/80 ${
          stage === "play" ? "hidden" : ""
        }`}
      >
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-2 px-4 py-5 text-xs text-[#C4CADB] sm:flex-row sm:items-center sm:px-6">
          <p className="font-display font-bold text-[#F6F3EC]">
            Isekai University - Who is this kids??
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <span>Tema {currentTheme.name}</span>
            <span className="text-white/25">|</span>
            <Link
              href="/daily"
              className="font-bold text-[#41DFB3] hover:underline"
            >
              Daily Challenge
            </Link>
            <span className="text-white/25">|</span>
            <Link
              href="/tournaments"
              className="font-bold text-[#F0C457] hover:underline"
            >
              Turnamen
            </Link>
            <span className="text-white/25">|</span>
            <Link
              href="/characters"
              className="font-bold text-[#C4CADB] hover:text-[#F0C457]"
            >
              Daftar Karakter
            </Link>
            <span className="text-white/25">|</span>
            <Link
              href={`/u/${currentUserSlug}`}
              className="font-bold text-[#C4CADB] hover:text-[#F0C457]"
            >
              Profil Publik
            </Link>
            {backendMode === "preview" || liveUser?.role === "SUPER_ADMIN" ? (
              <>
                <span className="text-white/25">|</span>
                <Link
                  href="/admin"
                  className="font-bold text-[#F0C457] hover:underline"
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

function OrnamentDivider({ label }: { label: string }) {
  return (
    <div className="flex items-center gap-3" role="separator" aria-label={label}>
      <span className="h-px flex-1 bg-gradient-to-r from-transparent to-[#F0C457]/50" />
      <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true" className="text-[#F0C457]">
        <path d="M7 0 14 7 7 14 0 7Z" fill="currentColor" />
      </svg>
      <span className="font-display text-xs font-bold uppercase tracking-[0.3em] text-[#F4EFE6]/70">
        {label}
      </span>
      <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true" className="text-[#F0C457]">
        <path d="M7 0 14 7 7 14 0 7Z" fill="currentColor" />
      </svg>
      <span className="h-px flex-1 bg-gradient-to-l from-transparent to-[#F0C457]/50" />
    </div>
  );
}
