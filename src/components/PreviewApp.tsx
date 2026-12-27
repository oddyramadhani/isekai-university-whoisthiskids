"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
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
  CrossSealIcon,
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
  DEFAULT_PROFILE_CONFIG,
  PROFILE_BANNERS,
  ProfileStudioModal,
  UserProfileCard,
  UserProfileFullPage,
  type UserProfileConfig,
} from "./ProfileStudio";
import {
  CharacterBannerTile,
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
  const [factSheetTarget, setFactSheetTarget] =
    useState<PreviewCharacter | null>(null);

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

  // Close Fact Sheet modal on Escape (R-26, R-32)
  useEffect(() => {
    if (!factSheetTarget) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setFactSheetTarget(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [factSheetTarget]);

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
      className="relative flex min-h-screen flex-col bg-[var(--bg-canvas)] text-[#F4F6FA] transition-colors duration-300"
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
      <header className="hud-header-bar sticky top-0 z-40 backdrop-blur-md">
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
        className="relative z-10 mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-10"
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
                  memilih kartu.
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
                        className={`min-h-[38px] rounded-full px-3.5 text-xs font-bold transition-colors ${
                          playerMode === opt.id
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
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold ${
                            player.ready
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
                            className={`min-h-[64px] rounded-2xl p-3.5 text-left transition-all ${
                              active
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
                            className={`min-h-[44px] rounded-full px-2 py-2 text-xs font-bold transition-all ${
                              active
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
                              className={`min-h-[42px] rounded-full px-3 py-2 text-xs font-bold transition-all ${
                                turnTimer === opt.val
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
                                className={`min-h-[44px] rounded-full px-3 py-2 text-xs font-bold transition-all ${
                                  active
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
                          className={`min-h-[36px] rounded-full px-3 text-xs font-bold transition-all ${
                            active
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
                      className={`min-h-[40px] rounded-full px-3.5 text-xs font-bold transition-all ${
                        filterCategory === "all"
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
                        className={`min-h-[40px] rounded-full px-3.5 text-xs font-bold transition-all ${
                          filterCategory === cat.id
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

        {/* ==================== STAGE 4: ROUNDED POKER TABLE (GUESSING) ==================== */}
        {stage === "play" ? (
          <section className="space-y-6 pb-20 lg:pb-0">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="font-display text-2xl font-extrabold text-[#F6F3EC] sm:text-3xl">
                  Meja Permainan <span className="text-[#F0C457]">({roomCode})</span>
                </h1>
                <p className="mt-1 text-xs text-[#C4CADB] sm:text-sm">
                  Ritme:{" "}
                  <strong className="text-[#F6F3EC]">
                    {rhythm === "turn-based" ? "Turn-Based" : "Free-Flow"}
                  </strong>{" "}
                  · Giliran:{" "}
                  <strong className="text-[#41DFB3]">
                    {activePlayerName} (Kamu)
                  </strong>
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-full bg-[var(--bg-surface)]/90 p-1 ring-1 ring-white/12">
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
                      className={`min-h-[38px] rounded-full px-3.5 text-xs font-bold transition-colors ${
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
                  className="min-h-[42px] rounded-full bg-white/10 px-3.5 py-1.5 text-xs font-bold text-[#F0C457] ring-1 ring-[#F0C457]/40 hover:bg-[#F0C457] hover:text-[#0D111C]"
                >
                  Host: Skip Giliran
                </button>

                {activeTurnOpponent ? (
                  <button
                    type="button"
                    onClick={() => handleKickPlayer(activeTurnOpponent.name)}
                    className="min-h-[42px] rounded-full bg-[#F47C87]/14 px-3.5 py-1.5 text-xs font-bold text-[#F47C87] ring-1 ring-[#F47C87]/40 hover:bg-[#F47C87] hover:text-[#0D111C]"
                  >
                    Kick {activeTurnOpponent.name}
                  </button>
                ) : null}

                <button
                  type="button"
                  onClick={() => setShowDevPeek((prev) => !prev)}
                  aria-pressed={showDevPeek}
                  className="min-h-[42px] rounded-full bg-white/10 px-4 py-2 text-xs font-bold text-[#F6F3EC] ring-1 ring-white/15 transition-colors hover:bg-white/16"
                >
                  {showDevPeek
                    ? "Tutup Kunci Preview"
                    : "Tester Preview: Intip Jawaban"}
                </button>
              </div>
            </div>

            {hostActionNotice ? (
              <p
                role="status"
                className="rounded-2xl bg-[#F0C457]/14 px-4 py-2 text-xs font-bold text-[#F0C457] ring-1 ring-[#F0C457]/40"
              >
                {hostActionNotice}
              </p>
            ) : null}

            {showDevPeek ? (
              <div className="rounded-2xl bg-[#F0C457]/14 px-4 py-3 text-xs text-[#F6F3EC] ring-1 ring-[#F0C457]/60">
                <strong className="text-[#F0C457]">Khusus Tes Preview:</strong>{" "}
                Kartu tersegel milikmu adalah{" "}
                <strong>{mySecretTarget.name}</strong> ({mySecretTarget.origin}
                ). Coba ketik <code>hoshno</code> untuk tes fuzzy match, atau
                nama salah untuk tes pengurangan nyawa.
              </div>
            ) : null}

            {/* ROUNDED POKER TABLE ARENA (Adaptive 1v1 / 4-Seat / 8-Seat Ring) */}
            <div className={mobileTab === "table" ? "block" : "hidden lg:block"}>
              <div className="rounded-[48px] border-[10px] border-[var(--bg-rail)] p-2 shadow-[0_22px_54px_rgba(0,0,0,0.55)] lg:rounded-[160px] lg:border-[14px]">
                <div className="poker-table-felt flex flex-col justify-between gap-6 rounded-[38px] px-4 py-6 sm:px-7 sm:py-8 lg:rounded-[144px] lg:px-10 lg:py-9">
                  {playerMode === "party8" ? (
                    <>
                      {/* 8-PLAYER MOBILE COMPACT 2-COL GRID */}
                      <div className="grid grid-cols-2 justify-items-center gap-3 lg:hidden">
                        {partyOpponents.map((opp) => (
                          <RevealedIdentityCard
                            key={opp.name}
                            ownerName={opp.name}
                            assignedBy={opp.assignedBy}
                            character={opp.character}
                            isActiveTurn={opp.isActiveTurn}
                            finishedRank={opp.finishedRank}
                            onInspectFacts={() =>
                              setFactSheetTarget(opp.character)
                            }
                            size="xs"
                          />
                        ))}
                      </div>

                      {/* 8-PLAYER DESKTOP RING: Top 3 Seats */}
                      <div className="hidden grid-cols-3 items-start justify-items-center gap-4 px-12 lg:grid">
                        {partyOpponents.slice(0, 3).map((opp) => (
                          <RevealedIdentityCard
                            key={opp.name}
                            ownerName={opp.name}
                            assignedBy={opp.assignedBy}
                            character={opp.character}
                            isActiveTurn={opp.isActiveTurn}
                            finishedRank={opp.finishedRank}
                            onInspectFacts={() =>
                              setFactSheetTarget(opp.character)
                            }
                            size="xs"
                          />
                        ))}
                      </div>

                      {/* 8-PLAYER MIDDLE BAND: Left 2 Seats + Center Live Vote Felt + Right 2 Seats */}
                      <div className="grid items-center gap-5 lg:grid-cols-12">
                        {/* Left Rail (2 seats on desktop) */}
                        <div className="hidden flex-col items-center gap-4 lg:col-span-3 lg:flex">
                          {partyOpponents.slice(3, 5).map((opp) => (
                            <RevealedIdentityCard
                              key={opp.name}
                              ownerName={opp.name}
                              assignedBy={opp.assignedBy}
                              character={opp.character}
                              isActiveTurn={opp.isActiveTurn}
                              finishedRank={opp.finishedRank}
                              onInspectFacts={() =>
                                setFactSheetTarget(opp.character)
                              }
                              size="xs"
                            />
                          ))}
                        </div>

                        {/* Center Felt: Active Question + Live 8-Player Vote Tally */}
                        <div className="mx-auto w-full max-w-xl rounded-3xl bg-[#0B0F1A]/85 p-5 text-center shadow-[0_14px_30px_rgba(0,0,0,0.42)] ring-1 ring-[#F0C457]/45 lg:col-span-6">
                          <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] font-extrabold uppercase tracking-wider">
                            <span className="text-[#F0C457]">
                              Tengah Meja · 8 Pemain
                            </span>
                            {turnTimer > 0 ? (
                              <button
                                type="button"
                                onClick={() => setTimerPaused((p) => !p)}
                                className="rounded-full bg-white/10 px-2.5 py-0.5 text-[#41DFB3] tabular-nums hover:bg-white/20"
                                title="Klik untuk pause / lanjutkan timer giliran"
                              >
                                {timerPaused
                                  ? `Timer Dijeda · ${secondsLeft}s`
                                  : `Timer ${secondsLeft}s · Jeda`}
                              </button>
                            ) : null}
                          </div>

                          {activeOpponentQuestion ? (
                            <>
                              <p className="mt-2 text-sm font-bold text-[#F6F3EC]">
                                {activeOpponentQuestion.sender}: &ldquo;
                                {activeOpponentQuestion.text}&rdquo;
                              </p>

                              {/* Live Vote Tally Bar */}
                              <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5 text-[11px] font-bold tabular-nums">
                                <span className="rounded-full bg-[#41DFB3]/16 px-2.5 py-0.5 text-[#41DFB3]">
                                  Ya ({tableVoteTally.Ya})
                                </span>
                                <span className="rounded-full bg-[#F0C457]/16 px-2.5 py-0.5 text-[#F0C457]">
                                  Mendekati ({tableVoteTally.Mendekati})
                                </span>
                                <span className="rounded-full bg-[#F47C87]/16 px-2.5 py-0.5 text-[#F47C87]">
                                  Tidak ({tableVoteTally.Tidak})
                                </span>
                              </div>

                              <div className="mt-3.5 flex flex-wrap items-center justify-center gap-2">
                                {(
                                  [
                                    "Ya",
                                    "Tidak",
                                    "Mendekati",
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
                                      aria-pressed={picked}
                                      className={`min-h-[40px] rounded-full px-3.5 text-xs font-bold transition-all ${
                                        picked
                                          ? "bg-[#F0C457] text-[#0D111C]"
                                          : "bg-white/10 text-[#F6F3EC] ring-1 ring-white/15 hover:bg-white/18"
                                      }`}
                                    >
                                      {choice}
                                    </button>
                                  );
                                })}
                              </div>
                            </>
                          ) : null}
                        </div>

                        {/* Right Rail (2 seats on desktop) */}
                        <div className="hidden flex-col items-center gap-4 lg:col-span-3 lg:flex">
                          {partyOpponents.slice(5, 7).map((opp) => (
                            <RevealedIdentityCard
                              key={opp.name}
                              ownerName={opp.name}
                              assignedBy={opp.assignedBy}
                              character={opp.character}
                              isActiveTurn={opp.isActiveTurn}
                              finishedRank={opp.finishedRank}
                              onInspectFacts={() =>
                                setFactSheetTarget(opp.character)
                              }
                              size="xs"
                            />
                          ))}
                        </div>
                      </div>
                    </>
                  ) : (
                    <>
                      {/* 1v1 & 4-PLAYER TOP SEATS */}
                      <div
                        className={`grid items-start justify-items-center gap-6 ${
                          partyOpponents.length === 1
                            ? "grid-cols-1"
                            : "grid-cols-1 sm:grid-cols-3"
                        }`}
                      >
                        {partyOpponents.map((opp, idx) => (
                          <div
                            key={opp.name}
                            className={`transition-transform duration-300 ${
                              partyOpponents.length === 3 && idx === 0
                                ? "sm:mt-6 sm:-rotate-2 sm:hover:rotate-0"
                                : partyOpponents.length === 3 && idx === 2
                                  ? "sm:mt-6 sm:rotate-2 sm:hover:rotate-0"
                                  : ""
                            }`}
                          >
                            <RevealedIdentityCard
                              ownerName={`${opp.name} (Contoh)`}
                              assignedBy={opp.assignedBy}
                              character={opp.character}
                              isActiveTurn={opp.isActiveTurn}
                              onInspectFacts={() =>
                                setFactSheetTarget(opp.character)
                              }
                              size="sm"
                            />
                          </div>
                        ))}
                      </div>

                      {/* Poker Table Center: Active Question Pill */}
                      <div className="mx-auto w-full max-w-xl rounded-3xl bg-[#0B0F1A]/82 p-5 text-center shadow-[0_14px_30px_rgba(0,0,0,0.38)] ring-1 ring-[#F0C457]/40">
                        <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#F0C457]">
                          Tengah Meja · Pertanyaan Aktif
                        </p>
                        {activeOpponentQuestion ? (
                          <>
                            <p className="mt-1.5 text-sm font-bold text-[#F6F3EC]">
                              {activeOpponentQuestion.sender}: &ldquo;
                              {activeOpponentQuestion.text}&rdquo;
                            </p>
                            <div className="mt-3.5 flex flex-wrap items-center justify-center gap-2">
                              {(
                                [
                                  "Ya",
                                  "Tidak",
                                  "Mendekati",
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
                                    aria-pressed={picked}
                                    className={`min-h-[40px] rounded-full px-4 text-xs font-bold transition-all ${
                                      picked
                                        ? "bg-[#F0C457] text-[#0D111C]"
                                        : "bg-white/10 text-[#F6F3EC] ring-1 ring-white/15 hover:bg-white/18"
                                    }`}
                                  >
                                    {choice}
                                  </button>
                                );
                              })}
                            </div>
                            {activeOpponentQuestion.answer ? (
                              <p className="mt-2.5 text-xs font-bold text-[#41DFB3]">
                                Respon meja: {activeOpponentQuestion.answer}
                              </p>
                            ) : null}
                          </>
                        ) : null}
                      </div>
                    </>
                  )}

                  {/* Bottom Seat: Your Sealed TCG Card */}
                  <div className="flex flex-col items-center">
                    <p className="mb-2 text-xs font-extrabold text-[#F0C457]">
                      Kursi Kamu ({activePlayerName})
                    </p>
                    <SealedIdentityCard
                      ownerName={activePlayerName}
                      livesRemaining={livesLeft}
                      maxLives={maxLives}
                      size="sm"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Action Dock Below Table */}
            <div className="grid items-start gap-5 lg:grid-cols-12">
              <div className="space-y-5 lg:col-span-5">
                <div className="panel-soft rounded-3xl p-5 ring-2 ring-[#F0C457]/75">
                  <form onSubmit={handleSubmitGuess} className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label
                        htmlFor="guess-character-input"
                        className="font-display text-lg font-extrabold text-[#F6F3EC]"
                      >
                        Tebak Karaktermu
                      </label>
                      <span className="rounded-full bg-[#F0C457]/16 px-2.5 py-0.5 text-[11px] font-bold text-[#F0C457]">
                        Fuzzy Match
                      </span>
                    </div>

                    <div className="flex flex-col gap-2 sm:flex-row">
                      <input
                        id="guess-character-input"
                        type="text"
                        value={guessInput}
                        onChange={(e) => {
                          setGuessInput(e.target.value);
                          if (guessFeedback) setGuessFeedback(null);
                        }}
                        placeholder="Ketik nama karakter..."
                        className="min-h-[48px] flex-1 rounded-full bg-[var(--bg-canvas)]/90 px-4 text-sm text-[#F6F3EC] ring-1 ring-white/18 placeholder:text-[#C4CADB]/65"
                      />
                      <button
                        type="submit"
                        className="min-h-[48px] rounded-full bg-[#F0C457] px-6 text-sm font-extrabold text-[#0D111C] transition-all hover:bg-[#f7d57b] active:translate-y-[1px]"
                      >
                        Tebak
                      </button>
                    </div>

                    {guessFeedback ? (
                      <p
                        role="status"
                        className={`rounded-2xl px-3.5 py-2 text-xs font-bold ${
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

                <div
                  className={`panel-soft rounded-3xl p-5 ${
                    mobileTab === "notes" ? "block" : "hidden lg:block"
                  }`}
                >
                  <label
                    htmlFor="grimoire-notes"
                    className="flex items-center gap-2 font-display text-base font-extrabold text-[#F6F3EC]"
                  >
                    <QuillNoteIcon className="h-4 w-4 text-[#F0C457]" />
                    Catatan Pribadi
                  </label>
                  <textarea
                    id="grimoire-notes"
                    rows={4}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Catat petunjuk yang sudah kamu temukan..."
                    className="mt-2.5 w-full rounded-2xl bg-[var(--bg-canvas)]/85 p-3.5 text-sm leading-relaxed text-[#F6F3EC] ring-1 ring-white/14 placeholder:text-[#C4CADB]/65"
                  />
                </div>
              </div>

              {/* Q&A Log */}
              <div
                className={`panel-soft rounded-3xl p-5 lg:col-span-7 ${
                  mobileTab === "qa" ? "block" : "hidden lg:block"
                }`}
              >
                <div className="flex items-center justify-between pb-3">
                  <h2 className="font-display text-lg font-extrabold text-[#F6F3EC]">
                    Log Tanya-Jawab Meja
                  </h2>
                  <span className="text-xs font-medium text-[#C4CADB]">
                    Riwayat pertanyaan ronde ini
                  </span>
                </div>

                <ul className="max-h-[280px] space-y-2.5 overflow-y-auto pr-1">
                  {qaList.map((entry) => (
                    <li
                      key={entry.id}
                      className={`rounded-2xl p-3.5 ${
                        entry.isOpponent
                          ? "bg-[var(--bg-card)]/90 ring-1 ring-white/12"
                          : "bg-[var(--bg-canvas)]/75"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-bold text-[#F0C457]">
                          {entry.sender}
                        </span>
                        {entry.answer ? (
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-bold ${
                              entry.answer === "Ya"
                                ? "bg-[#41DFB3]/16 text-[#41DFB3]"
                                : entry.answer === "Tidak"
                                  ? "bg-[#F47C87]/16 text-[#F47C87]"
                                  : "bg-[#F0C457]/16 text-[#F0C457]"
                            }`}
                          >
                            {entry.answer === "Ya" ? (
                              <CheckSealIcon className="h-3.5 w-3.5" />
                            ) : entry.answer === "Tidak" ? (
                              <CrossSealIcon className="h-3.5 w-3.5" />
                            ) : null}
                            {entry.answer}
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-1 text-sm text-[#F6F3EC]">
                        {entry.text}
                      </p>
                    </li>
                  ))}
                </ul>

                <form onSubmit={handleSendQuestion} className="mt-4 space-y-2">
                  <label
                    htmlFor="ask-question-input"
                    className="block text-xs font-bold text-[#C4CADB]"
                  >
                    Ajukan pertanyaan baru ke meja
                  </label>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <input
                      id="ask-question-input"
                      type="text"
                      value={questionInput}
                      onChange={(e) => {
                        setQuestionInput(e.target.value);
                        if (questionError) setQuestionError("");
                      }}
                      placeholder="Contoh: Apakah karakterku dari Hololive?"
                      className="min-h-[46px] flex-1 rounded-full bg-[var(--bg-canvas)]/90 px-4 text-sm text-[#F6F3EC] ring-1 ring-white/15 placeholder:text-[#C4CADB]/65"
                    />
                    <button
                      type="submit"
                      className="min-h-[46px] rounded-full bg-white/12 px-5 text-sm font-bold text-[#F6F3EC] ring-1 ring-white/18 transition-colors hover:bg-[#F0C457] hover:text-[#0D111C]"
                    >
                      Kirim Tanya
                    </button>
                  </div>
                  {questionError ? (
                    <p role="alert" className="text-xs font-bold text-[#F47C87]">
                      {questionError}
                    </p>
                  ) : null}
                </form>
              </div>
            </div>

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
                    className={`flex min-h-[56px] flex-col items-center justify-center gap-1 text-xs font-bold ${
                      active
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
                    <span className="text-[#41DFB3]">Berhasil Ditebak</span>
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

      {/* Fact Sheet Modal */}
      {factSheetTarget ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="factsheet-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          onClick={() => setFactSheetTarget(null)}
        >
          <div
            className="panel-elevated w-full max-w-lg rounded-3xl p-6 ring-2 ring-[#F0C457]/75"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 pb-4">
              <div>
                <p className="text-xs font-bold text-[#F0C457]">
                  Fact Sheet · {factSheetTarget.mediaType}
                </p>
                <h2
                  id="factsheet-title"
                  className="mt-1 font-display text-2xl font-extrabold text-[#F6F3EC]"
                >
                  {factSheetTarget.name}
                </h2>
                <p className="text-xs text-[#C4CADB]">
                  {factSheetTarget.origin}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setFactSheetTarget(null)}
                aria-label="Tutup Fact Sheet"
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full bg-white/10 text-[#F6F3EC] hover:bg-[#F0C457] hover:text-[#0D111C]"
              >
                <CrossSealIcon className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <p className="text-xs font-bold text-[#C4CADB]">
                  Ringkasan Karakter
                </p>
                <p className="mt-1 text-sm leading-relaxed text-[#F6F3EC]">
                  {factSheetTarget.factSheet}
                </p>
              </div>

              <div>
                <p className="text-xs font-bold text-[#C4CADB]">Ciri Utama</p>
                <ul className="mt-1.5 flex flex-wrap gap-2">
                  {factSheetTarget.traits.map((trait) => (
                    <li
                      key={trait}
                      className="rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-[#F6F3EC]"
                    >
                      {trait}
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                <p className="text-xs font-bold text-[#C4CADB]">
                  Alias yang Diterima Fuzzy Match
                </p>
                <p className="mt-1 text-xs font-semibold text-[#F0C457]">
                  {factSheetTarget.aliases.join(", ")}
                </p>
              </div>
            </div>

            <div className="mt-6 flex justify-end">
              <button
                type="button"
                onClick={() => setFactSheetTarget(null)}
                className="min-h-[44px] rounded-full bg-[#F0C457] px-6 py-2 text-sm font-extrabold text-[#0D111C] hover:bg-[#f7d57b]"
              >
                Tutup Panduan
              </button>
            </div>
          </div>
        </div>
      ) : null}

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
      <footer className="relative z-10 mt-14 border-t border-white/10 bg-[var(--bg-canvas)]/80">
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
