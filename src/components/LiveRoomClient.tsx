"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  BACKGROUND_THEMES,
  CATEGORIES,
  HOUSE_SIGILS,
  TOP_DEFAULT_LIMIT,
  type CategoryId,
  type PreviewCharacter,
} from "@/data/preview-data";
import {
  ChatBubbleIcon,
  CheckSealIcon,
  CopyDocIcon,
  CrossSealIcon,
  QuillNoteIcon,
  SealedCardIcon,
  SearchGlassIcon,
  ShuffleThemeIcon,
  ToriiCrestIcon,
} from "./Icons";
import {
  RevealedIdentityCard,
  SealedIdentityCard,
} from "./StudentTarotCard";
import { ThemeBackdrop } from "./ThemeBackdrop";

type QuickAnswer = "Ya" | "Tidak" | "Mendekati" | "Tidak Tahu";
type MobilePlayTab = "table" | "qa" | "notes";

interface RoomPlayerDTO {
  id: string;
  nickname: string;
  sigilId: string;
  hasDiscord: boolean;
  isHost: boolean;
  isMe: boolean;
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
  kind: "question" | "guess" | "system";
  body: string;
  votes: Record<string, QuickAnswer>;
  createdAt: string;
}

interface RoomStateDTO {
  joined: boolean;
  myPlayerId?: string;
  isHost?: boolean;
  myTargetPlayerId?: string | null;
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
    };
  };
  players?: RoomPlayerDTO[];
  messages?: RoomMessageDTO[];
}

export function roomTokenStorageKey(code: string) {
  return `isu_room_token_${code.toUpperCase()}`;
}

export default function LiveRoomClient({ code }: { code: string }) {
  const normalizedCode = decodeURIComponent(code).toUpperCase().trim();
  const [themeIndex, setThemeIndex] = useState(0);
  const [playerToken, setPlayerToken] = useState<string>("");
  const [tokenReady, setTokenReady] = useState(false);

  const [state, setState] = useState<RoomStateDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [roomError, setRoomError] = useState("");
  const [actionError, setActionError] = useState("");
  const [actionBusy, setActionBusy] = useState(false);

  // Join gate state
  const [joinNickname, setJoinNickname] = useState("");
  const [joinSigil, setJoinSigil] = useState(HOUSE_SIGILS[0].id);
  const [copiedLink, setCopiedLink] = useState(false);

  // Assign catalog state (server-side searched across 2,000+ DB characters)
  const [catalog, setCatalog] = useState<PreviewCharacter[]>([]);
  const [totalInDatabase, setTotalInDatabase] = useState(0);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [uniqueSeries, setUniqueSeries] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [seriesQuery, setSeriesQuery] = useState("");
  const [filterCategory, setFilterCategory] = useState<CategoryId | "all">(
    "all"
  );
  const [pickedChar, setPickedChar] = useState<PreviewCharacter | null>(null);

  // Play state
  const [questionInput, setQuestionInput] = useState("");
  const [guessInput, setGuessInput] = useState("");
  const [guessFeedback, setGuessFeedback] = useState<{
    tone: "error" | "success";
    text: string;
  } | null>(null);
  const [notes, setNotes] = useState("");
  const [mobileTab, setMobileTab] = useState<MobilePlayTab>("table");
  const [factSheetTarget, setFactSheetTarget] =
    useState<PreviewCharacter | null>(null);
  const [isCardFlipped, setIsCardFlipped] = useState(true);
  const [awardedPointsBanner, setAwardedPointsBanner] = useState<number | null>(
    null
  );

  // Local Lobby draft settings (0ms clicks; sent once on Start)
  const draftStorageKey = `isu_room_draft_${normalizedCode}`;
  const [draftSettings, setDraftSettings] = useState<{
    rhythm: "turn-based" | "free-flow";
    maxLives: number;
    turnTimer: number;
    partyFinish: "first-winner" | "full-ranking";
  }>({
    rhythm: "turn-based",
    maxLives: 3,
    turnTimer: 45,
    partyFinish: "full-ranking",
  });
  const draftHydratedRef = useRef(false);

  const stateVersionRef = useRef<number | null>(null);
  const pollInFlightRef = useRef(false);

  function updateDraftSettings(
    patch: Partial<{
      rhythm: "turn-based" | "free-flow";
      maxLives: number;
      turnTimer: number;
      partyFinish: "first-winner" | "full-ranking";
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

  useEffect(() => {
    setThemeIndex(Math.floor(Math.random() * BACKGROUND_THEMES.length));
    try {
      const rawDraft = window.sessionStorage.getItem(draftStorageKey);
      if (rawDraft) {
        const parsed = JSON.parse(rawDraft) as Partial<typeof draftSettings>;
        setDraftSettings((prev) => ({
          rhythm:
            parsed.rhythm === "free-flow" || parsed.rhythm === "turn-based"
              ? parsed.rhythm
              : prev.rhythm,
          maxLives: [0, 1, 3, 5].includes(Number(parsed.maxLives))
            ? Number(parsed.maxLives)
            : prev.maxLives,
          turnTimer: [0, 30, 45].includes(Number(parsed.turnTimer))
            ? Number(parsed.turnTimer)
            : prev.turnTimer,
          partyFinish:
            parsed.partyFinish === "first-winner" ||
            parsed.partyFinish === "full-ranking"
              ? parsed.partyFinish
              : prev.partyFinish,
        }));
        draftHydratedRef.current = true;
      }
    } catch {
      // ignore invalid sessionStorage JSON
    }
    const saved = window.localStorage.getItem(
      roomTokenStorageKey(normalizedCode)
    );
    if (saved) {
      setPlayerToken(saved);
    } else {
      // Only pre-fill nickname from Discord profile when user has not joined yet
      fetch("/api/me")
        .then((r) => r.json())
        .then(
          (data: { user?: { nickname?: string; sigilId?: string } | null }) => {
            if (data.user?.nickname) setJoinNickname(data.user.nickname);
            if (data.user?.sigilId) setJoinSigil(data.user.sigilId);
          }
        )
        .catch(() => {});
    }
    setTokenReady(true);
  }, [normalizedCode]);

  const fetchRoomState = useCallback(
    async (force = false) => {
      if (pollInFlightRef.current && !force) return;
      pollInFlightRef.current = true;
      try {
        const versionQuery =
          !force && playerToken && stateVersionRef.current !== null
            ? `?v=${stateVersionRef.current}`
            : "";
        const res = await fetch(
          `/api/rooms/${encodeURIComponent(normalizedCode)}${versionQuery}`,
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
        if (res.ok && data.unchanged) {
          return;
        }
        if (!res.ok) {
          stateVersionRef.current = null;
          setRoomError(data.error ?? "Room tidak ditemukan.");
          setState(null);
        } else {
          stateVersionRef.current = data.room?.stateVersion ?? null;
          if (!draftHydratedRef.current && data.room?.settings) {
            setDraftSettings(data.room.settings);
            draftHydratedRef.current = true;
          }
          setRoomError("");
          setState(data);
        }
      } catch {
        setRoomError("Gagal menyambung ke server room.");
      } finally {
        pollInFlightRef.current = false;
        setLoading(false);
      }
    },
    [normalizedCode, playerToken]
  );

  useEffect(() => {
    if (!tokenReady) return;
    stateVersionRef.current = null;
    fetchRoomState(true);
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        fetchRoomState(false);
      }
    }, 1500);
    return () => window.clearInterval(timer);
  }, [tokenReady, fetchRoomState]);

  // Load & server-filter DB character catalog during ASSIGNING phase (scales to 2,000+ rows)
  useEffect(() => {
    if (state?.room.status !== "ASSIGNING") return;
    let cancelled = false;
    const isDefault =
      !searchQuery.trim() && !seriesQuery.trim() && filterCategory === "all";
    const delay = isDefault && catalog.length === 0 ? 0 : 200;

    const timer = window.setTimeout(() => {
      setCatalogLoading(true);
      const params = new URLSearchParams();
      if (searchQuery.trim()) params.set("search", searchQuery.trim());
      if (seriesQuery.trim()) params.set("series", seriesQuery.trim());
      if (filterCategory !== "all") params.set("category", filterCategory);
      params.set("limit", isDefault ? String(TOP_DEFAULT_LIMIT) : "40");

      fetch(`/api/characters?${params.toString()}`)
        .then((r) => r.json())
        .then(
          (data: {
            characters?: PreviewCharacter[];
            uniqueSeries?: string[];
            totalInDatabase?: number;
          }) => {
            if (cancelled) return;
            const list = data.characters ?? [];
            setCatalog(list);
            if (typeof data.totalInDatabase === "number") {
              setTotalInDatabase(data.totalInDatabase);
            }
            if (data.uniqueSeries && data.uniqueSeries.length > 0) {
              setUniqueSeries(data.uniqueSeries);
            }
            setPickedChar((prev) => prev ?? list[0] ?? null);
          }
        )
        .catch(() => {})
        .finally(() => {
          if (!cancelled) setCatalogLoading(false);
        });
    }, delay);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [state?.room.status, searchQuery, seriesQuery, filterCategory]);

  useEffect(() => {
    if (!factSheetTarget) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFactSheetTarget(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [factSheetTarget]);

  const currentTheme = BACKGROUND_THEMES[themeIndex];
  const players = state?.players ?? [];
  const me = players.find((p) => p.isMe) ?? null;
  const opponents = players.filter((p) => !p.isMe);
  const messages = state?.messages ?? [];
  const settings = state?.room.settings ?? {
    rhythm: "turn-based" as const,
    maxLives: 3,
    turnTimer: 45,
    partyFinish: "full-ranking" as const,
  };

  const isDefaultTop20 =
    !searchQuery.trim() && !seriesQuery.trim() && filterCategory === "all";

  const filteredCatalog = catalog;

  const latestQuestion = useMemo(() => {
    const qs = messages.filter((m) => m.kind === "question");
    return qs[qs.length - 1] ?? null;
  }, [messages]);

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
        setPlayerToken(data.playerToken);
      }
    } catch {
      setActionError("Koneksi gagal saat masuk room.");
    } finally {
      setActionBusy(false);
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
    if (!questionInput.trim()) return;
    const res = await runAction({
      type: "ask_question",
      text: questionInput.trim(),
    });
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
      revealedCharacter?: PreviewCharacter;
    } | null;

    if (!res) return;
    setGuessInput("");

    if (res.matched) {
      setAwardedPointsBanner(res.awardedPoints ?? 0);
      setGuessFeedback({
        tone: "success",
        text: `Tepat! Karaktermu adalah "${res.revealedCharacter?.name}".`,
      });
    } else {
      setGuessFeedback({
        tone: "error",
        text:
          settings.maxLives > 0
            ? `Belum tepat. Kesempatan tersisa ${res.livesRemaining} nyawa.`
            : "Belum tepat. Gali petunjuk lagi di meja!",
      });
    }
  }

  const themeStyle = {
    "--bg-canvas": currentTheme.canvas,
    "--bg-surface": currentTheme.surface,
    "--bg-card": currentTheme.card,
    "--bg-felt": currentTheme.felt,
    "--bg-rail": currentTheme.rail,
  } as React.CSSProperties;

  const isDenseTable = opponents.length >= 4;
  const assignTargetPlayer = players.find(
    (p) => p.id === state?.myTargetPlayerId
  );

  function countVotes(votes: Record<string, QuickAnswer>, choice: QuickAnswer) {
    return Object.values(votes).filter((v) => v === choice).length;
  }

  return (
    <div
      style={themeStyle}
      className="relative flex min-h-screen flex-col bg-[var(--bg-canvas)] text-[#F6F3EC]"
    >
      <ThemeBackdrop themeId={currentTheme.id} />

      <header className="sticky top-0 z-40 bg-[var(--bg-canvas)]/82 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Link
            href="/"
            className="flex min-h-[44px] items-center gap-2.5 rounded-full pr-2"
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#F0C457] text-[#0D111C]">
              <ToriiCrestIcon className="h-5 w-5" />
            </span>
            <span>
              <span className="block font-display text-base font-extrabold leading-tight">
                Isekai University
              </span>
              <span className="block text-xs text-[#F0C457]">
                Room {normalizedCode}
              </span>
            </span>
          </Link>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopyInvite}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-white/10 px-3.5 text-xs font-bold text-[#F6F3EC] ring-1 ring-white/15 hover:bg-[#F0C457] hover:text-[#0D111C]"
            >
              <CopyDocIcon className="h-3.5 w-3.5" />
              {copiedLink ? "Link Room Tersalin!" : "Salin Link Undang"}
            </button>
            <button
              type="button"
              onClick={() =>
                setThemeIndex((prev) => (prev + 1) % BACKGROUND_THEMES.length)
              }
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-[var(--bg-surface)]/90 px-3 text-xs font-bold text-[#C4CADB] ring-1 ring-white/14"
            >
              <ShuffleThemeIcon className="h-3.5 w-3.5 text-[#F0C457]" />
              {themeIndex + 1}/10
            </button>
          </div>
        </div>
      </header>

      <main className="relative z-10 mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
        {loading ? (
          <div className="panel-soft mx-auto max-w-md rounded-3xl p-8 text-center">
            <p className="font-display text-xl font-extrabold">
              Menyambung ke Room {normalizedCode}...
            </p>
            <p className="mt-2 text-xs text-[#C4CADB]">
              Sinkronisasi status meja dengan Neon.tech.
            </p>
          </div>
        ) : roomError ? (
          <div className="panel-soft mx-auto max-w-md rounded-3xl p-8 text-center">
            <h1 className="font-display text-2xl font-extrabold text-[#F47C87]">
              Room Tidak Tersedia
            </h1>
            <p className="mt-2 text-sm text-[#C4CADB]">{roomError}</p>
            <Link
              href="/"
              className="mt-5 inline-flex min-h-[44px] items-center rounded-full bg-[#F0C457] px-6 text-sm font-extrabold text-[#0D111C]"
            >
              Kembali ke Beranda
            </Link>
          </div>
        ) : state && !state.joined ? (
          /* JOIN GATE */
          <div className="panel-soft mx-auto max-w-md rounded-3xl p-6 sm:p-8">
            <h1 className="font-display text-3xl font-extrabold">
              Gabung Room <span className="text-[#F0C457]">{normalizedCode}</span>
            </h1>
            <p className="mt-1.5 text-sm text-[#C4CADB]">
              Status room: <strong>{state.room.status}</strong> ·{" "}
              {state.room.playerCount ?? 0}/8 pemain.
            </p>

            <form onSubmit={handleJoinRoom} className="mt-5 space-y-4">
              <div>
                <label
                  htmlFor="live-join-name"
                  className="block text-xs font-bold text-[#C4CADB]"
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
                  className="mt-1.5 min-h-[46px] w-full rounded-2xl bg-[var(--bg-canvas)]/90 px-4 text-sm text-[#F6F3EC] ring-1 ring-white/15"
                />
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
                      onClick={() => setJoinSigil(s.id)}
                      aria-pressed={joinSigil === s.id}
                      className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-3 text-xs font-bold ${
                        joinSigil === s.id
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

              {actionError ? (
                <p role="alert" className="text-xs font-bold text-[#F47C87]">
                  {actionError}
                </p>
              ) : null}

              <button
                type="submit"
                disabled={actionBusy}
                className="min-h-[48px] w-full rounded-full bg-[#F0C457] px-6 text-sm font-extrabold text-[#0D111C] disabled:opacity-60"
              >
                {actionBusy ? "Masuk..." : "Duduk di Meja"}
              </button>
            </form>
          </div>
        ) : state && me ? (
          <div className="space-y-6">
            {actionError ? (
              <p
                role="alert"
                className="rounded-2xl bg-[#F47C87]/16 px-4 py-2.5 text-xs font-bold text-[#F47C87]"
              >
                {actionError}
              </p>
            ) : null}

            {/* ==================== LIVE LOBBY ==================== */}
            {state.room.status === "LOBBY" ? (
              <section className="grid gap-6 lg:grid-cols-12">
                <div className="panel-soft rounded-3xl p-6 lg:col-span-7">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-4">
                    <div>
                      <h1 className="font-display text-2xl font-extrabold">
                        Lobby Room {normalizedCode} ({players.length} / 8)
                      </h1>
                      <p className="text-xs text-[#C4CADB]">
                        Bagikan link undangan di atas agar teman langsung masuk.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => runAction({ type: "toggle_ready" })}
                      className={`min-h-[40px] rounded-full px-4 text-xs font-extrabold ${
                        me.isReady
                          ? "bg-[#41DFB3] text-[#0B1512]"
                          : "bg-white/12 text-[#F6F3EC]"
                      }`}
                    >
                      {me.isReady ? "Status: Siap" : "Tandai Siap"}
                    </button>
                  </div>

                  <ul className="grid gap-2.5 sm:grid-cols-2">
                    {players.map((p) => {
                      const sig =
                        HOUSE_SIGILS.find((s) => s.id === p.sigilId) ??
                        HOUSE_SIGILS[0];
                      return (
                        <li
                          key={p.id}
                          className="flex items-center justify-between gap-2 rounded-2xl bg-[var(--bg-card)]/75 px-3.5 py-2.5"
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--bg-canvas)]/90 font-display text-base font-extrabold text-[#F0C457]">
                              {sig.kanji}
                            </span>
                            <div className="min-w-0">
                              <p className="truncate text-sm font-bold">
                                {p.nickname} {p.isMe ? "(Kamu)" : ""}
                              </p>
                              <p className="text-[11px] text-[#C4CADB]">
                                {p.isHost ? "Host" : "Pemain"}
                                {p.hasDiscord ? " · Discord" : " · Tamu"}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold ${
                                p.isReady
                                  ? "bg-[#41DFB3]/16 text-[#41DFB3]"
                                  : "bg-white/10 text-[#C4CADB]"
                              }`}
                            >
                              {p.isReady ? (
                                <CheckSealIcon className="h-3 w-3" />
                              ) : null}
                              {p.isReady ? "Siap" : "Tunggu"}
                            </span>
                            {state.isHost && !p.isMe ? (
                              <button
                                type="button"
                                onClick={() =>
                                  runAction({
                                    type: "kick_player",
                                    targetPlayerId: p.id,
                                  })
                                }
                                className="min-h-[30px] rounded-full bg-[#F47C87]/15 px-2.5 text-[11px] font-bold text-[#F47C87] hover:bg-[#F47C87] hover:text-[#0D111C]"
                              >
                                Kick
                              </button>
                            ) : null}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>

                <div className="panel-soft flex flex-col justify-between rounded-3xl p-6 lg:col-span-5">
                  <div className="space-y-4">
                    <div>
                      <h2 className="font-display text-xl font-extrabold">
                        Pengaturan Ronde{" "}
                        {state.isHost ? "(Host)" : "(Diatur Host)"}
                      </h2>
                      <p className="mt-1 text-xs text-[#C4CADB]">
                        {state.isHost
                          ? "Tersimpan lokal (instan), langsung diterapkan saat klik Mulai."
                          : "Host sedang menentukan mode & batas nyawa ronde ini."}
                      </p>
                    </div>

                    {state.isHost ? (
                      <>
                        <fieldset>
                          <legend className="text-xs font-bold uppercase text-[#C4CADB]">
                            Ritme Tanya-Jawab
                          </legend>
                          <div className="mt-2 grid grid-cols-2 gap-2">
                            {(["turn-based", "free-flow"] as const).map((r) => (
                              <button
                                key={r}
                                type="button"
                                aria-pressed={draftSettings.rhythm === r}
                                onClick={() => updateDraftSettings({ rhythm: r })}
                                className={`min-h-[44px] rounded-full px-3 text-xs font-bold transition-colors ${
                                  draftSettings.rhythm === r
                                    ? "bg-[#F0C457] text-[#0D111C]"
                                    : "bg-[var(--bg-canvas)]/75 text-[#C4CADB] ring-1 ring-white/12 hover:text-[#F6F3EC]"
                                }`}
                              >
                                {r === "turn-based" ? "Turn-Based" : "Free-Flow"}
                              </button>
                            ))}
                          </div>
                        </fieldset>

                        <fieldset>
                          <legend className="text-xs font-bold uppercase text-[#C4CADB]">
                            Batas Salah Tebak
                          </legend>
                          <div className="mt-2 grid grid-cols-4 gap-2">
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
                                className={`min-h-[42px] rounded-full text-xs font-bold transition-colors ${
                                  draftSettings.maxLives === opt.val
                                    ? "bg-[#F0C457] text-[#0D111C]"
                                    : "bg-[var(--bg-canvas)]/75 text-[#C4CADB] ring-1 ring-white/12 hover:text-[#F6F3EC]"
                                }`}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                        </fieldset>

                        <fieldset>
                          <legend className="text-xs font-bold uppercase text-[#C4CADB]">
                            Kondisi Selesai
                          </legend>
                          <div className="mt-2 grid grid-cols-2 gap-2">
                            {[
                              { id: "first-winner" as const, label: "Juara 1 Selesai" },
                              { id: "full-ranking" as const, label: "Full Ranking" },
                            ].map((opt) => (
                              <button
                                key={opt.id}
                                type="button"
                                aria-pressed={draftSettings.partyFinish === opt.id}
                                onClick={() =>
                                  updateDraftSettings({ partyFinish: opt.id })
                                }
                                className={`min-h-[42px] rounded-full px-3 text-xs font-bold transition-colors ${
                                  draftSettings.partyFinish === opt.id
                                    ? "bg-[#41DFB3]/20 text-[#41DFB3] ring-1 ring-[#41DFB3]"
                                    : "bg-[var(--bg-canvas)]/75 text-[#C4CADB] ring-1 ring-white/12 hover:text-[#F6F3EC]"
                                }`}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                        </fieldset>
                      </>
                    ) : (
                      <div className="rounded-2xl bg-[var(--bg-canvas)]/65 p-4 text-xs leading-relaxed text-[#C4CADB] ring-1 ring-white/10">
                        Klik <strong className="text-[#F6F3EC]">Tandai Siap</strong>{" "}
                        di sebelah kiri. Aturan final (ritme, batas nyawa, dan
                        kondisi selesai) akan langsung aktif begitu Host memulai
                        ronde.
                      </div>
                    )}
                  </div>

                  <div className="mt-6">
                    {state.isHost ? (
                      <button
                        type="button"
                        disabled={players.length < 2 || actionBusy}
                        onClick={() =>
                          runAction({
                            type: "start_assign",
                            settings: draftSettings,
                          })
                        }
                        className="min-h-[50px] w-full rounded-full bg-[#F0C457] px-6 text-sm font-extrabold text-[#0D111C] disabled:opacity-45"
                      >
                        {players.length < 2
                          ? "Tunggu Minimal 2 Pemain"
                          : actionBusy
                            ? "Memulai Ronde..."
                            : "Mulai Fase Pilih Kartu"}
                      </button>
                    ) : (
                      <p className="rounded-2xl bg-[var(--bg-canvas)]/70 p-3 text-center text-xs text-[#C4CADB]">
                        Menunggu Host memulai ronde...
                      </p>
                    )}
                  </div>
                </div>
              </section>
            ) : null}

            {/* ==================== LIVE ASSIGNING ==================== */}
            {state.room.status === "ASSIGNING" ? (
              <section className="space-y-6">
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <h1 className="font-display text-3xl font-extrabold">
                      Pilih Kartu untuk{" "}
                      <span className="text-[#F0C457]">
                        {assignTargetPlayer?.nickname ?? "Lawan"}
                      </span>
                    </h1>
                    <p className="mt-1 text-sm text-[#C4CADB]">
                      Status meja:{" "}
                      <strong>
                        {players.filter((p) => p.hasAssigned).length}/
                        {players.length} pemain sudah menyegel kartu
                      </strong>
                      .
                    </p>
                  </div>

                  {state.isHost ? (
                    <button
                      type="button"
                      onClick={() => runAction({ type: "auto_assign_afk" })}
                      className="min-h-[42px] rounded-full bg-white/10 px-4 text-xs font-bold text-[#F0C457] ring-1 ring-[#F0C457]/45 hover:bg-[#F0C457] hover:text-[#0D111C]"
                    >
                      Host: Auto-Assign Acak (Anti-AFK)
                    </button>
                  ) : null}
                </div>

                {me.hasAssigned ? (
                  <div className="panel-soft mx-auto max-w-lg rounded-3xl p-8 text-center">
                    <h2 className="font-display text-2xl font-extrabold text-[#41DFB3]">
                      Kartumu Sudah Disegel!
                    </h2>
                    <p className="mt-2 text-sm text-[#C4CADB]">
                      Menunggu pemain lain selesai memilih kartu untuk target
                      masing-masing. Begitu semua selesai, meja poker langsung
                      terbuka otomatis.
                    </p>
                  </div>
                ) : (
                  <div className="grid items-start gap-6 lg:grid-cols-12">
                    <div className="space-y-4 lg:col-span-8">
                      <div className="panel-soft space-y-3.5 rounded-3xl p-5">
                        <div className="grid gap-3 sm:grid-cols-2">
                          <div>
                            <label
                              htmlFor="live-char-search"
                              className="block text-xs font-bold text-[#C4CADB]"
                            >
                              Cari Nama Karakter / Alias
                            </label>
                            <div className="relative mt-1">
                              <SearchGlassIcon className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#C4CADB]" />
                              <input
                                id="live-char-search"
                                type="search"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                placeholder="Furina, Kobo, Truck-kun..."
                                className="min-h-[44px] w-full rounded-2xl bg-[var(--bg-canvas)]/90 pl-11 pr-3 text-sm ring-1 ring-white/15"
                              />
                            </div>
                          </div>
                          <div>
                            <label
                              htmlFor="live-series-search"
                              className="block text-xs font-bold text-[#C4CADB]"
                            >
                              Cari Berdasarkan Series
                            </label>
                            <div className="relative mt-1">
                              <SearchGlassIcon className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#F0C457]" />
                              <input
                                id="live-series-search"
                                type="search"
                                list="live-series-list"
                                value={seriesQuery}
                                onChange={(e) => setSeriesQuery(e.target.value)}
                                placeholder="Blue Archive, Genshin, Hololive..."
                                className="min-h-[44px] w-full rounded-2xl bg-[var(--bg-canvas)]/90 pl-11 pr-3 text-sm ring-1 ring-white/15"
                              />
                              <datalist id="live-series-list">
                                {uniqueSeries.map((s) => (
                                  <option key={s} value={s} />
                                ))}
                              </datalist>
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() => setFilterCategory("all")}
                            className={`min-h-[38px] rounded-full px-3 text-xs font-bold ${
                              filterCategory === "all"
                                ? "bg-[#41DFB3] text-[#0B1512]"
                                : "bg-white/8 text-[#C4CADB]"
                            }`}
                          >
                            Semua (Top {TOP_DEFAULT_LIMIT})
                          </button>
                          {CATEGORIES.map((cat) => (
                            <button
                              key={cat.id}
                              type="button"
                              onClick={() => setFilterCategory(cat.id)}
                              className={`min-h-[38px] rounded-full px-3 text-xs font-bold ${
                                filterCategory === cat.id
                                  ? "bg-[#41DFB3] text-[#0B1512]"
                                  : "bg-white/8 text-[#C4CADB]"
                              }`}
                            >
                              {cat.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="flex items-center justify-between text-xs text-[#C4CADB]">
                        <span>
                          {catalogLoading
                            ? "Mencari di database..."
                            : isDefaultTop20
                              ? `Top ${filteredCatalog.length} terpopuler dari ${totalInDatabase || filteredCatalog.length} karakter`
                              : `Menampilkan ${filteredCatalog.length} hasil (total database: ${totalInDatabase})`}
                        </span>
                      </div>

                      <div className="grid gap-3 sm:grid-cols-2">
                        {filteredCatalog.map((item) => {
                          const selected = pickedChar?.id === item.id;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => setPickedChar(item)}
                              aria-pressed={selected}
                              className={`flex items-center gap-3 rounded-2xl p-3.5 text-left transition-all ${
                                selected
                                  ? "bg-[#F0C457]/16 ring-2 ring-[#F0C457]"
                                  : "panel-soft hover:bg-[var(--bg-card)]/90"
                              }`}
                            >
                              <span
                                style={{ color: item.crestTone }}
                                className="flex h-12 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--bg-canvas)]/90 font-display text-lg font-extrabold"
                              >
                                {item.kanjiMark}
                              </span>
                              <span className="min-w-0 flex-1">
                                <span className="block truncate font-display text-sm font-extrabold">
                                  {item.name}
                                </span>
                                <span className="block truncate text-xs text-[#C4CADB]">
                                  {item.mediaType} · {item.origin} · RT{" "}
                                  {item.previewRating}
                                </span>
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <aside className="lg:sticky lg:top-24 lg:col-span-4">
                      <div className="panel-soft rounded-3xl p-6 text-center">
                        {pickedChar ? (
                          <RevealedIdentityCard
                            ownerName={assignTargetPlayer?.nickname ?? "Target"}
                            character={pickedChar}
                            highlightSelected
                            size="md"
                          />
                        ) : null}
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
                          className="mt-5 min-h-[48px] w-full rounded-full bg-[#F0C457] px-6 text-sm font-extrabold text-[#0D111C] disabled:opacity-50"
                        >
                          Segel Kartu untuk{" "}
                          {assignTargetPlayer?.nickname ?? "Lawan"}
                        </button>
                      </div>
                    </aside>
                  </div>
                )}
              </section>
            ) : null}

            {/* ==================== LIVE PLAYING (ROUNDED POKER TABLE) ==================== */}
            {state.room.status === "PLAYING" ? (
              <section className="space-y-6 pb-20 lg:pb-0">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h1 className="font-display text-2xl font-extrabold sm:text-3xl">
                      Meja Permainan{" "}
                      <span className="text-[#F0C457]">({normalizedCode})</span>
                    </h1>
                    <p className="text-xs text-[#C4CADB] sm:text-sm">
                      Ritme:{" "}
                      <strong>
                        {settings.rhythm === "turn-based"
                          ? "Turn-Based"
                          : "Free-Flow"}
                      </strong>{" "}
                      · Giliran aktif:{" "}
                      <strong className="text-[#41DFB3]">
                        {players.find(
                          (p) => p.id === state.room.activeTurnPlayerId
                        )?.nickname ?? "-"}
                      </strong>
                    </p>
                  </div>

                  {state.isHost ? (
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => runAction({ type: "skip_turn" })}
                        className="min-h-[40px] rounded-full bg-white/10 px-3.5 text-xs font-bold text-[#F0C457] ring-1 ring-[#F0C457]/40 hover:bg-[#F0C457] hover:text-[#0D111C]"
                      >
                        Host: Skip Giliran
                      </button>
                    </div>
                  ) : null}
                </div>

                {/* Rounded Poker Table */}
                <div className={mobileTab === "table" ? "block" : "hidden lg:block"}>
                  <div className="rounded-[48px] border-[10px] border-[var(--bg-rail)] p-2 shadow-[0_22px_54px_rgba(0,0,0,0.55)] lg:rounded-[150px] lg:border-[14px]">
                    <div className="poker-table-felt flex flex-col justify-between gap-6 rounded-[38px] px-4 py-6 sm:px-7 sm:py-8 lg:rounded-[134px] lg:px-10 lg:py-9">
                      <div
                        className={`grid items-start justify-items-center gap-4 ${
                          opponents.length === 1
                            ? "grid-cols-1"
                            : isDenseTable
                              ? "grid-cols-2 sm:grid-cols-3 lg:grid-cols-4"
                              : "grid-cols-1 sm:grid-cols-3"
                        }`}
                      >
                        {opponents.map((opp) =>
                          opp.character ? (
                            <RevealedIdentityCard
                              key={opp.id}
                              ownerName={opp.nickname}
                              assignedBy={opp.assignedBy ?? undefined}
                              character={opp.character}
                              isActiveTurn={
                                opp.id === state.room.activeTurnPlayerId
                              }
                              finishedRank={opp.finishedRank ?? undefined}
                              onInspectFacts={() =>
                                setFactSheetTarget(opp.character)
                              }
                              size={isDenseTable ? "xs" : "sm"}
                            />
                          ) : null
                        )}
                      </div>

                      {/* Center Felt: Active Question + Live Multi-Player Vote Tally */}
                      <div className="mx-auto w-full max-w-xl rounded-3xl bg-[#0B0F1A]/85 p-5 text-center ring-1 ring-[#F0C457]/45">
                        <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#F0C457]">
                          Tengah Meja · Pertanyaan Terakhir
                        </p>
                        {latestQuestion ? (
                          <>
                            <p className="mt-1.5 text-sm font-bold text-[#F6F3EC]">
                              {latestQuestion.senderName}: &ldquo;
                              {latestQuestion.body}&rdquo;
                            </p>
                            <div className="mt-2.5 flex flex-wrap justify-center gap-1.5 text-[11px] font-bold tabular-nums">
                              <span className="rounded-full bg-[#41DFB3]/16 px-2.5 py-0.5 text-[#41DFB3]">
                                Ya ({countVotes(latestQuestion.votes, "Ya")})
                              </span>
                              <span className="rounded-full bg-[#F0C457]/16 px-2.5 py-0.5 text-[#F0C457]">
                                Mendekati (
                                {countVotes(latestQuestion.votes, "Mendekati")})
                              </span>
                              <span className="rounded-full bg-[#F47C87]/16 px-2.5 py-0.5 text-[#F47C87]">
                                Tidak (
                                {countVotes(latestQuestion.votes, "Tidak")})
                              </span>
                            </div>

                            {latestQuestion.senderPlayerId !== me.id ? (
                              <div className="mt-3 flex flex-wrap justify-center gap-1.5">
                                {(
                                  [
                                    "Ya",
                                    "Tidak",
                                    "Mendekati",
                                    "Tidak Tahu",
                                  ] as QuickAnswer[]
                                ).map((choice) => {
                                  const picked =
                                    latestQuestion.votes[me.id] === choice;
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
                                      className={`min-h-[38px] rounded-full px-3.5 text-xs font-bold ${
                                        picked
                                          ? "bg-[#F0C457] text-[#0D111C]"
                                          : "bg-white/10 text-[#F6F3EC] ring-1 ring-white/15"
                                      }`}
                                    >
                                      {choice}
                                    </button>
                                  );
                                })}
                              </div>
                            ) : (
                              <p className="mt-2 text-xs text-[#C4CADB]">
                                Menunggu respon pemain lain di meja...
                              </p>
                            )}
                          </>
                        ) : (
                          <p className="mt-2 text-xs text-[#C4CADB]">
                            Belum ada pertanyaan. Mulai ajukan pertanyaan di
                            panel bawah!
                          </p>
                        )}
                      </div>

                      {/* Bottom Seat: Your Card (Strictly Sealed ??? unless already finished) */}
                      <div className="flex flex-col items-center">
                        <p className="mb-2 text-xs font-extrabold text-[#F0C457]">
                          Kursi Kamu ({me.nickname})
                        </p>
                        {me.character ? (
                          <RevealedIdentityCard
                            ownerName={`${me.nickname} (Terbuka)`}
                            character={me.character}
                            finishedRank={me.finishedRank ?? undefined}
                            highlightSelected
                            size="sm"
                          />
                        ) : (
                          <SealedIdentityCard
                            ownerName={me.nickname}
                            livesRemaining={me.livesRemaining}
                            maxLives={settings.maxLives}
                            size="sm"
                          />
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Action Dock */}
                <div className="grid items-start gap-5 lg:grid-cols-12">
                  <div className="space-y-5 lg:col-span-5">
                    <div className="panel-soft rounded-3xl p-5 ring-2 ring-[#F0C457]/75">
                      <form onSubmit={handleSubmitGuess} className="space-y-3">
                        <div className="flex items-center justify-between">
                          <label
                            htmlFor="live-guess-input"
                            className="font-display text-lg font-extrabold"
                          >
                            Tebak Karaktermu
                          </label>
                          <span className="rounded-full bg-[#F0C457]/16 px-2.5 py-0.5 text-[11px] font-bold text-[#F0C457]">
                            Server Fuzzy Match
                          </span>
                        </div>
                        <div className="flex flex-col gap-2 sm:flex-row">
                          <input
                            id="live-guess-input"
                            type="text"
                            disabled={
                              me.finishedRank !== null ||
                              (settings.maxLives > 0 && me.livesRemaining <= 0)
                            }
                            value={guessInput}
                            onChange={(e) => setGuessInput(e.target.value)}
                            placeholder="Ketik nama karakter..."
                            className="min-h-[46px] flex-1 rounded-full bg-[var(--bg-canvas)]/90 px-4 text-sm ring-1 ring-white/18"
                          />
                          <button
                            type="submit"
                            disabled={
                              actionBusy ||
                              me.finishedRank !== null ||
                              (settings.maxLives > 0 && me.livesRemaining <= 0)
                            }
                            className="min-h-[46px] rounded-full bg-[#F0C457] px-6 text-sm font-extrabold text-[#0D111C] disabled:opacity-45"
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
                        htmlFor="live-notes"
                        className="flex items-center gap-2 font-display text-base font-extrabold"
                      >
                        <QuillNoteIcon className="h-4 w-4 text-[#F0C457]" />
                        Catatan Pribadi
                      </label>
                      <textarea
                        id="live-notes"
                        rows={4}
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder="Catat petunjuk yang sudah kamu temukan..."
                        className="mt-2 w-full rounded-2xl bg-[var(--bg-canvas)]/85 p-3 text-sm ring-1 ring-white/14"
                      />
                    </div>
                  </div>

                  <div
                    className={`panel-soft rounded-3xl p-5 lg:col-span-7 ${
                      mobileTab === "qa" ? "block" : "hidden lg:block"
                    }`}
                  >
                    <h2 className="font-display text-lg font-extrabold">
                      Log Tanya-Jawab Meja
                    </h2>
                    <ul className="mt-3 max-h-[280px] space-y-2 overflow-y-auto pr-1">
                      {messages.length === 0 ? (
                        <li className="rounded-2xl bg-[var(--bg-canvas)]/60 p-4 text-xs text-[#C4CADB]">
                          Belum ada percakapan di meja ini.
                        </li>
                      ) : (
                        messages.map((m) => (
                          <li
                            key={m.id}
                            className="rounded-2xl bg-[var(--bg-canvas)]/75 p-3"
                          >
                            <p className="text-xs font-bold text-[#F0C457]">
                              {m.senderName}
                            </p>
                            <p className="mt-0.5 text-sm text-[#F6F3EC]">
                              {m.body}
                            </p>
                          </li>
                        ))
                      )}
                    </ul>

                    <form
                      onSubmit={handleAskQuestion}
                      className="mt-4 flex flex-col gap-2 sm:flex-row"
                    >
                      <label htmlFor="live-ask-input" className="sr-only">
                        Ajukan pertanyaan
                      </label>
                      <input
                        id="live-ask-input"
                        type="text"
                        value={questionInput}
                        onChange={(e) => setQuestionInput(e.target.value)}
                        placeholder="Tulis pertanyaan ke meja..."
                        className="min-h-[44px] flex-1 rounded-full bg-[var(--bg-canvas)]/90 px-4 text-sm ring-1 ring-white/15"
                      />
                      <button
                        type="submit"
                        disabled={actionBusy}
                        className="min-h-[44px] rounded-full bg-white/12 px-5 text-sm font-bold text-[#F6F3EC] hover:bg-[#F0C457] hover:text-[#0D111C]"
                      >
                        Kirim Tanya
                      </button>
                    </form>
                  </div>
                </div>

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
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setMobileTab(tab.id)}
                      className={`flex min-h-[54px] flex-col items-center justify-center gap-1 text-xs font-bold ${
                        mobileTab === tab.id
                          ? "border-t-2 border-[#F0C457] text-[#F0C457]"
                          : "text-[#C4CADB]"
                      }`}
                    >
                      {tab.icon}
                      {tab.label}
                    </button>
                  ))}
                </nav>
              </section>
            ) : null}

            {/* ==================== LIVE FINISHED (REVEAL) ==================== */}
            {state.room.status === "FINISHED" ? (
              <section className="mx-auto max-w-4xl space-y-8">
                <div className="text-center">
                  <h1 className="font-display text-3xl font-extrabold sm:text-4xl">
                    Ronde Selesai!{" "}
                    <span className="text-[#41DFB3]">Semua Segel Dibuka</span>
                  </h1>
                  {awardedPointsBanner !== null ? (
                    <p className="mt-2 text-xs font-bold text-[#F0C457]">
                      {awardedPointsBanner > 0
                        ? `+${awardedPointsBanner} pt telah disimpan ke Leaderboard Neon.tech!`
                        : "Login Discord agar kemenangan berikutnya tercatat ke Leaderboard."}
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
                            size="lg"
                          />
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsCardFlipped((p) => !p)}
                      className="min-h-[42px] rounded-full bg-white/12 px-5 text-xs font-bold"
                    >
                      {isCardFlipped ? "Balik ke ???" : "Buka Segel"}
                    </button>
                  </div>
                ) : null}

                <div className="panel-soft rounded-3xl p-6">
                  <h2 className="font-display text-xl font-extrabold">
                    Hasil Seluruh Pemain ({players.length})
                  </h2>
                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    {players.map((p) => (
                      <div
                        key={p.id}
                        className="rounded-2xl bg-[var(--bg-card)]/80 p-4"
                      >
                        <p className="text-xs font-bold text-[#F0C457]">
                          {p.nickname}
                          {p.finishedRank ? ` · Juara #${p.finishedRank}` : ""}
                        </p>
                        <p className="mt-1 font-display text-lg font-extrabold">
                          {p.character?.name ?? "-"}
                        </p>
                        <p className="text-xs text-[#C4CADB]">
                          {p.character
                            ? `${p.character.mediaType} · ${p.character.origin}`
                            : ""}
                        </p>
                      </div>
                    ))}
                  </div>

                  <div className="mt-6 flex flex-wrap gap-3">
                    {state.isHost ? (
                      <button
                        type="button"
                        onClick={() => runAction({ type: "rematch" })}
                        className="min-h-[46px] rounded-full bg-[#F0C457] px-6 text-sm font-extrabold text-[#0D111C]"
                      >
                        Main Ronde Baru (Ke Lobby)
                      </button>
                    ) : null}
                    <Link
                      href="/"
                      className="inline-flex min-h-[46px] items-center rounded-full bg-white/12 px-6 text-sm font-bold text-[#F6F3EC]"
                    >
                      Kembali ke Beranda
                    </Link>
                  </div>
                </div>
              </section>
            ) : null}
          </div>
        ) : null}
      </main>

      {/* Fact Sheet Modal */}
      {factSheetTarget ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="live-factsheet-title"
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
                  id="live-factsheet-title"
                  className="mt-1 font-display text-2xl font-extrabold"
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
                className="flex min-h-[42px] min-w-[42px] items-center justify-center rounded-full bg-white/10"
              >
                <CrossSealIcon className="h-4 w-4" />
              </button>
            </div>
            <p className="text-sm leading-relaxed text-[#F6F3EC]">
              {factSheetTarget.factSheet}
            </p>
            <p className="mt-3 text-xs text-[#F0C457]">
              Alias: {factSheetTarget.aliases.join(", ") || "-"}
            </p>
          </div>
        </div>
      ) : null}
    </div>
  );
}
