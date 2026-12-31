"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import type { PreviewCharacter } from "@/data/preview-data";
import type {
  DailyGuessComparison,
  DailyHintsPayload,
  StreakBannerDef,
} from "@/lib/progression";
import { ChevronLeftIcon, SearchGlassIcon, ToriiCrestIcon } from "./Icons";
import ShareResultButton from "./ShareResultButton";
import { CharacterThumb, RevealedIdentityCard } from "./StudentTarotCard";
import { ThemeBackdrop } from "./ThemeBackdrop";

interface DailyPayload {
  dateKey: string;
  maxGuesses: number;
  rewardPoints: number;
  awardedPoints?: number;
  isLoggedIn: boolean;
  guestGuessIds?: string[];
  streak: {
    currentStreak: number;
    bestStreak: number;
    totalSolved: number;
  };
  streakBanners: Array<StreakBannerDef & { unlocked: boolean }>;
  comparisons: DailyGuessComparison[];
  solved: boolean;
  finished: boolean;
  hints: DailyHintsPayload;
  revealedAnswer: PreviewCharacter | null;
}

const GUEST_STORAGE_PREFIX = "isekai_daily_guest_";

function getCurrentWibDateKey(): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Jakarta",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
  } catch {
    return new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10);
  }
}

export default function DailyChallengeClient() {
  const [data, setData] = useState<DailyPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState<PreviewCharacter[]>([]);
  const [searching, setSearching] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const loadDaily = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const wibGuessKey = getCurrentWibDateKey();
      let savedGuest = "";
      try {
        savedGuest =
          window.localStorage.getItem(`${GUEST_STORAGE_PREFIX}${wibGuessKey}`) ??
          "";
      } catch {
        savedGuest = "";
      }
      const qs = savedGuest
        ? `?guesses=${encodeURIComponent(savedGuest)}`
        : "";
      const res = await fetch(`/api/daily${qs}`, { cache: "no-store" });
      const json = (await res.json()) as DailyPayload & { error?: string };
      if (!res.ok) {
        throw new Error(json.error ?? "Gagal memuat Daily Challenge.");
      }
      setData(json);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal memuat Daily Challenge."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDaily();
  }, [loadDaily]);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed || data?.finished) {
      setSuggestions([]);
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(
          `/api/characters?all=1&limit=12&search=${encodeURIComponent(trimmed)}`,
          { signal: controller.signal }
        );
        if (!res.ok) return;
        const payload = (await res.json()) as {
          characters?: PreviewCharacter[];
        };
        const guessedSet = new Set(
          (data?.comparisons ?? []).map((c) => c.guessId)
        );
        setSuggestions(
          (payload.characters ?? []).filter((c) => !guessedSet.has(c.id))
        );
        setDropdownOpen(true);
      } catch {
        // Ignore aborted search
      } finally {
        if (!controller.signal.aborted) {
          setSearching(false);
        }
      }
    }, 180);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, data?.comparisons, data?.finished]);

  useEffect(() => {
    if (!dropdownOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDropdownOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [dropdownOpen]);

  const submitCharacterGuess = async (char: PreviewCharacter) => {
    if (!data || data.finished || submitting) return;
    setSubmitting(true);
    setSubmitError(null);
    setDropdownOpen(false);
    try {
      const guestGuessIds = (data.comparisons ?? []).map((c) => c.guessId);
      const res = await fetch("/api/daily", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          characterId: char.id,
          guestGuessIds,
        }),
      });
      const json = (await res.json()) as DailyPayload & { error?: string };
      if (!res.ok) {
        setSubmitError(json.error ?? "Gagal mengirim tebakan.");
        return;
      }
      if (!json.isLoggedIn && Array.isArray(json.guestGuessIds)) {
        try {
          window.localStorage.setItem(
            `${GUEST_STORAGE_PREFIX}${json.dateKey}`,
            json.guestGuessIds.join(",")
          );
        } catch {
          // Storage full/private mode
        }
      }
      setData(json);
      setQuery("");
      setSuggestions([]);
    } catch {
      setSubmitError("Koneksi terputus saat mengirim tebakan.");
    } finally {
      setSubmitting(false);
    }
  };

  const shareSpec =
    data && data.finished
      ? {
          modeLabel: `Daily Challenge · ${data.dateKey}`,
          headline: data.solved
            ? `Terpecahkan ${data.comparisons.length}/${data.maxGuesses} Tebakan`
            : `Target Harian Belum Terbuka`,
          subline: data.revealedAnswer
            ? `Target Hari Ini: ${data.revealedAnswer.name} · ${data.revealedAnswer.origin}`
            : `Tanggal WIB ${data.dateKey}`,
          stats: [
            {
              label: "Percobaan",
              value: `${data.comparisons.length}/${data.maxGuesses}`,
            },
            {
              label: "Streak Aktif",
              value: `${data.streak.currentStreak} Hari`,
            },
            {
              label: "Rekor Streak",
              value: `${data.streak.bestStreak} Hari`,
            },
          ],
          shareText: [
            `Isekai University · Daily Challenge ${data.dateKey}`,
            data.solved
              ? `Terpecahkan ${data.comparisons.length}/${data.maxGuesses} · Streak ${data.streak.currentStreak} Hari`
              : `Gagal ${data.comparisons.length}/${data.maxGuesses}`,
            ...data.comparisons.map((c) => {
              const cat = c.categoryMatch ? "[KAT:OK]" : "[KAT:X]";
              const ser = c.seriesMatch ? "[SER:OK]" : "[SER:X]";
              const rat =
                c.ratingRelation === "equal"
                  ? "[RT:=]"
                  : c.ratingRelation === "higher"
                    ? "[RT:UP]"
                    : "[RT:DN]";
              return `${cat} ${ser} ${rat}`;
            }),
          ].join("\n"),
          filename: `isekai-daily-${data.dateKey}.png`,
        }
      : null;

  return (
    <div className="relative min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <ThemeBackdrop themeId="aizome" />

      <header className="hud-header-bar sticky top-0 z-30">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="esports-chamfer-sm inline-flex min-h-[44px] items-center gap-1.5 border border-[#283248] bg-[#13161F] px-3.5 py-2 font-mono text-xs font-bold uppercase tracking-wider text-[#F2F5FA] transition-colors hover:border-[#2979FF] hover:text-white"
            >
              <ChevronLeftIcon className="h-4 w-4 text-[#2979FF]" />
              <span>Beranda</span>
            </Link>
            <div className="flex items-center gap-2.5">
              <span className="esports-chamfer-sm flex h-9 w-9 items-center justify-center border border-[#2979FF]/45 bg-[#2979FF]/15 text-[#2979FF]">
                <ToriiCrestIcon className="h-4 w-4" />
              </span>
              <div>
                <h1 className="font-display text-base uppercase tracking-wide text-[#F2F5FA] sm:text-lg">
                  Daily Telemetry
                </h1>
                <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#9BA7C2]">
                  {data ? `WIB // ${data.dateKey}` : "TARGET HARIAN AKADEMI"}
                </p>
              </div>
            </div>
          </div>

          <nav className="flex items-center gap-2" aria-label="Navigasi fitur">
            <Link
              href="/characters"
              className="esports-chamfer-sm inline-flex min-h-[44px] items-center border border-[#283248] bg-[#13161F] px-3.5 py-2 font-mono text-xs font-bold uppercase tracking-wider text-[#9BA7C2] transition-colors hover:border-[#2979FF]/60 hover:text-[#F2F5FA]"
            >
              Katalog
            </Link>
            <Link
              href="/tournaments"
              className="esports-chamfer-sm inline-flex min-h-[44px] items-center border border-[#FF3355]/45 bg-[#FF3355]/14 px-3.5 py-2 font-mono text-xs font-extrabold uppercase tracking-wider text-[#FF5C77] transition-colors hover:bg-[#FF3355]/24 hover:text-white"
            >
              Turnamen
            </Link>
          </nav>
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6">
        {loading ? (
          <div className="hud-panel esports-chamfer p-8 text-center">
            <p className="font-mono text-xs font-bold uppercase tracking-widest text-[#9BA7C2]">
              MENYIAPKAN TARGET IDENTITAS HARIAN...
            </p>
          </div>
        ) : error || !data ? (
          <div className="hud-panel esports-chamfer border-[#FF3355]/50 p-8 text-center">
            <p className="text-sm font-bold text-[#FF5C77]">
              {error ?? "Data Daily Challenge kosong."}
            </p>
            <button
              type="button"
              onClick={loadDaily}
              className="esports-chamfer-sm mt-4 inline-flex min-h-[44px] items-center bg-[#2979FF] px-5 py-2 font-mono text-xs font-extrabold uppercase tracking-wider text-white hover:bg-[#448AFF]"
            >
              Muat Ulang
            </button>
          </div>
        ) : (
          <>
            {/* Top Summary + Monospace Telemetry Counters */}
            <section className="hud-panel esports-chamfer grid gap-4 p-5 sm:grid-cols-12">
              <div className="space-y-2 sm:col-span-7">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-sm bg-[#2979FF]/18 px-2 py-0.5 font-mono text-[10px] font-extrabold uppercase tracking-widest text-[#68A3FF] ring-1 ring-[#2979FF]/40">
                    DAILY DEDUCTION
                  </span>
                  <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#9BA7C2]">
                    RESET 00:00 WIB
                  </span>
                </div>
                <h2 className="font-display text-xl uppercase tracking-wide text-[#F2F5FA] sm:text-2xl">
                  Pecahkan Target Rahasia dalam {data.maxGuesses} Percobaan
                </h2>
                <p className="text-xs leading-relaxed text-[#9BA7C2]">
                   Setiap tebakan memindai kecocokan Kategori, Series, arah
                  Rating, dan irisan Trait karakter. Login Discord menyimpan
                  Streak harian, poin +{data.rewardPoints}, serta membuka Banner
                  Profil kosmetik.
                </p>
                {!data.isLoggedIn ? (
                  <div className="pt-1">
                    <a
                      href="/api/auth/discord"
                      className="esports-chamfer-sm inline-flex min-h-[44px] items-center border border-[#2979FF]/50 bg-[#2979FF]/16 px-4 py-2 font-mono text-xs font-extrabold uppercase tracking-wider text-[#78ACFF] transition-colors hover:bg-[#2979FF] hover:text-white"
                    >
                      Login Discord · Simpan Streak
                    </a>
                  </div>
                ) : null}
              </div>

              <div className="grid grid-cols-3 gap-2.5 sm:col-span-5">
                <div className="flex flex-col justify-between rounded-sm border border-[#283248] bg-[#0B0C10]/90 p-3 text-center">
                  <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#9BA7C2]">
                    Langkah
                  </div>
                  <div className="mt-1.5 font-mono text-2xl font-extrabold tabular-nums text-[#F2F5FA]">
                    {data.comparisons.length}
                    <span className="text-sm text-[#697796]">
                      /{data.maxGuesses}
                    </span>
                  </div>
                </div>
                <div className="flex flex-col justify-between rounded-sm border border-[#18E299]/35 bg-[#0B0C10]/90 p-3 text-center">
                  <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#9BA7C2]">
                    Streak
                  </div>
                  <div className="mt-1.5 font-mono text-2xl font-extrabold tabular-nums text-[#18E299]">
                    {data.streak.currentStreak}
                  </div>
                </div>
                <div className="flex flex-col justify-between rounded-sm border border-[#FFC83B]/35 bg-[#0B0C10]/90 p-3 text-center">
                  <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#9BA7C2]">
                    Rekor
                  </div>
                  <div className="mt-1.5 font-mono text-2xl font-extrabold tabular-nums text-[#FFC83B]">
                    {data.streak.bestStreak}
                  </div>
                </div>
              </div>
            </section>

            {/* Progressive Telemetry Clues */}
            <section className="hud-panel rounded-sm p-4 sm:p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-mono text-xs font-extrabold uppercase tracking-widest text-[#68A3FF]">
                  CLUE MATRIX // PETUNJUK BERTAHAP
                </h3>
                <span className="font-mono text-[11px] font-semibold text-[#9BA7C2]">
                  TERBUKA DI TEBAKAN #2 · #4 · #6
                </span>
              </div>
              <div className="grid gap-2.5 sm:grid-cols-3">
                {[
                  {
                    stage: "STAGE 01",
                    val: data.hints.categoryHint,
                    lockMsg: "TERKUNCI // BUTUH 2 TEBAKAN",
                  },
                  {
                    stage: "STAGE 02",
                    val: data.hints.traitHint,
                    lockMsg: "TERKUNCI // BUTUH 4 TEBAKAN",
                  },
                  {
                    stage: "STAGE 03",
                    val: data.hints.initialHint,
                    lockMsg: "TERKUNCI // BUTUH 6 TEBAKAN",
                  },
                ].map((clue) => (
                  <div
                    key={clue.stage}
                    className={`rounded-sm border p-3 text-xs ${
                      clue.val
                        ? "border-[#2979FF]/45 bg-[#0E1422]"
                        : "border-[#242D40] bg-[#0B0C10]/80"
                    }`}
                  >
                    <div className="flex items-center justify-between font-mono text-[10px] font-bold uppercase tracking-wider">
                      <span
                        className={
                          clue.val ? "text-[#68A3FF]" : "text-[#697796]"
                        }
                      >
                        {clue.stage}
                      </span>
                      <span
                        className={
                          clue.val ? "text-[#18E299]" : "text-[#697796]"
                        }
                      >
                        {clue.val ? "DECRYPTED" : "LOCKED"}
                      </span>
                    </div>
                    <div
                      className={`mt-1.5 font-bold ${
                        clue.val
                          ? "text-[#F2F5FA]"
                          : "font-mono text-[11px] text-[#697796]"
                      }`}
                    >
                      {clue.val ?? clue.lockMsg}
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Active Guess Scanner OR Target Dossier Reveal */}
            {!data.finished ? (
              <section className="hud-panel relative rounded-sm border-[#2979FF]/45 p-4 sm:p-5">
                <label
                  htmlFor="daily-guess-input"
                  className="mb-2 block font-mono text-xs font-extrabold uppercase tracking-widest text-[#68A3FF]"
                >
                  SCANNER TARGET // MASUKKAN NAMA KARAKTER
                </label>
                <div className="relative flex items-center">
                  <SearchGlassIcon className="pointer-events-none absolute left-3.5 h-4 w-4 text-[#68A3FF]" />
                  <input
                    id="daily-guess-input"
                    type="text"
                    value={query}
                    onChange={(e) => {
                      setQuery(e.target.value);
                      setSubmitError(null);
                    }}
                    onFocus={() => {
                      if (suggestions.length > 0) setDropdownOpen(true);
                    }}
                    onKeyDown={(e) => {
                      if (
                        e.key === "Enter" &&
                        dropdownOpen &&
                        !searching &&
                        suggestions.length > 0
                      ) {
                        e.preventDefault();
                        void submitCharacterGuess(suggestions[0]);
                      }
                    }}
                    placeholder="Ketik nama karakter atau series (contoh: Frieren, Genshin, Hololive)..."
                    disabled={submitting}
                    className="min-h-[46px] w-full rounded-sm border border-[#283248] bg-[#0B0C10] pl-10 pr-4 text-sm font-semibold text-[#F2F5FA] placeholder:text-[#697796] focus:border-[#2979FF] focus:outline-none"
                  />
                </div>
                {submitError ? (
                  <p
                    role="alert"
                    className="mt-2 font-mono text-xs font-bold text-[#FF5C77]"
                  >
                    {submitError}
                  </p>
                ) : null}

                {dropdownOpen && (searching || suggestions.length > 0) ? (
                  <div className="mt-2 max-h-72 overflow-y-auto rounded-sm border border-[#283248] bg-[#0B0C10] p-1.5 shadow-2xl">
                    {searching && suggestions.length === 0 ? (
                      <p className="px-3 py-2.5 font-mono text-xs font-semibold text-[#9BA7C2]">
                        MEMINDAI DATABASE KARAKTER...
                      </p>
                    ) : (
                      suggestions.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => void submitCharacterGuess(item)}
                          disabled={submitting}
                          className="flex min-h-[48px] w-full items-center justify-between gap-3 rounded-sm px-3 py-2 text-left transition-colors hover:bg-[#161C2B]"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <CharacterThumb character={item} size="sm" />
                            <div className="min-w-0">
                              <div className="truncate text-sm font-bold text-[#F2F5FA]">
                                {item.name}
                              </div>
                              <div className="truncate text-[11px] font-semibold text-[#9BA7C2]">
                                {item.origin}
                              </div>
                            </div>
                          </div>
                          <span className="shrink-0 rounded-sm border border-[#283248] bg-[#13161F] px-2 py-1 font-mono text-[11px] font-extrabold tabular-nums text-[#FFC83B]">
                            RT {item.previewRating}
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                ) : null}
              </section>
            ) : (
              <section
                className={`hud-panel esports-chamfer grid gap-5 p-5 sm:grid-cols-12 ${
                  data.solved
                    ? "border-[#18E299]/50"
                    : "border-[#FF3355]/50"
                }`}
              >
                <div className="flex flex-col justify-between space-y-4 sm:col-span-7">
                  <div className="space-y-2.5">
                    <span
                      className={`inline-flex rounded-sm px-3 py-1 font-mono text-xs font-extrabold uppercase tracking-wider ${
                        data.solved
                          ? "bg-[#18E299]/16 text-[#18E299] ring-1 ring-[#18E299]/45"
                          : "bg-[#FF3355]/16 text-[#FF5C77] ring-1 ring-[#FF3355]/45"
                      }`}
                    >
                      {data.solved
                        ? "TARGET TERPECAHKAN"
                        : "KESEMPATAN HABIS"}
                    </span>
                    <h3 className="font-display text-2xl uppercase tracking-wide text-[#F2F5FA]">
                      {data.revealedAnswer?.name ?? "Karakter Terungkap"}
                    </h3>
                    <p className="text-xs font-semibold leading-relaxed text-[#9BA7C2]">
                      <strong className="text-[#F2F5FA]">
                        {data.revealedAnswer?.origin}
                      </strong>{" "}
                      · {data.revealedAnswer?.factSheet}
                    </p>
                    {data.awardedPoints && data.awardedPoints > 0 ? (
                      <p className="font-mono text-xs font-extrabold uppercase tracking-wider text-[#18E299]">
                        +{data.awardedPoints} PT DITAMBAHKAN KE PROFIL KOMPETITIF
                      </p>
                    ) : null}
                  </div>
                  {shareSpec ? <ShareResultButton spec={shareSpec} /> : null}
                </div>
                <div className="flex justify-center sm:col-span-5">
                  {data.revealedAnswer ? (
                    <RevealedIdentityCard
                      ownerName="DAILY TARGET"
                      character={data.revealedAnswer}
                      highlightSelected={data.solved}
                      size="md"
                    />
                  ) : null}
                </div>
              </section>
            )}

            {/* Wordle Telemetry Comparison Matrix */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-mono text-xs font-extrabold uppercase tracking-widest text-[#9BA7C2]">
                  TELEMETRY LOG // RIWAYAT PERBANDINGAN
                </h3>
                <span className="font-mono text-[11px] font-bold tabular-nums text-[#697796]">
                  {data.comparisons.length} ENTRY
                </span>
              </div>
              {data.comparisons.length === 0 ? (
                <div className="hud-panel rounded-sm p-6 text-center text-xs font-semibold text-[#9BA7C2]">
                  Belum ada tebakan hari ini. Pilih karakter pertama di kolom
                  pemindai untuk membuka matriks perbandingan.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {[...data.comparisons].reverse().map((cmp, idx) => (
                    <div
                      key={`${cmp.guessId}-${idx}`}
                      className="grid gap-2.5 rounded-sm border border-[#283248] bg-[#13161F] p-3 sm:grid-cols-12 sm:items-center"
                    >
                      <div className="flex items-center gap-3 sm:col-span-4">
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-sm border border-[#283248] bg-[#0B0C10] font-display text-xs font-bold text-[#68A3FF]">
                          {cmp.guessImageUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={cmp.guessImageUrl}
                              alt={cmp.guessName}
                              width={44}
                              height={44}
                              className="h-full w-full object-cover object-top"
                            />
                          ) : (
                            cmp.guessKanjiMark
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="truncate text-sm font-bold text-[#F2F5FA]">
                            {cmp.guessName}
                          </div>
                          <div className="truncate text-[11px] font-semibold text-[#9BA7C2]">
                            {cmp.guessCanonicalSeries}
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2 sm:col-span-8 sm:grid-cols-4">
                        <div
                          className={`rounded-sm px-2.5 py-2 text-center text-xs font-bold ${
                            cmp.categoryMatch
                              ? "bg-[#18E299]/16 text-[#18E299] ring-1 ring-[#18E299]/45"
                              : "bg-[#FF3355]/14 text-[#FF5C77] ring-1 ring-[#FF3355]/35"
                          }`}
                        >
                          <div className="font-mono text-[10px] uppercase opacity-80">
                            Kategori
                          </div>
                          <div className="mt-0.5">
                            {cmp.guessCategory === "anime-japan"
                              ? "Anime"
                              : cmp.guessCategory === "game-anime"
                                ? "Game"
                                : "VTuber"}{" "}
                            · {cmp.categoryMatch ? "COCOK" : "BEDA"}
                          </div>
                        </div>

                        <div
                          className={`rounded-sm px-2.5 py-2 text-center text-xs font-bold ${
                            cmp.seriesMatch
                              ? "bg-[#18E299]/16 text-[#18E299] ring-1 ring-[#18E299]/45"
                              : "bg-[#FF3355]/14 text-[#FF5C77] ring-1 ring-[#FF3355]/35"
                          }`}
                        >
                          <div className="font-mono text-[10px] uppercase opacity-80">
                            Series
                          </div>
                          <div className="mt-0.5 truncate">
                            {cmp.seriesMatch ? "SAMA" : "BEDA"}
                          </div>
                        </div>

                        <div
                          className={`rounded-sm px-2.5 py-2 text-center text-xs font-bold tabular-nums ${
                            cmp.ratingRelation === "equal"
                              ? "bg-[#18E299]/16 text-[#18E299] ring-1 ring-[#18E299]/45"
                              : "bg-[#FFC83B]/15 text-[#FFC83B] ring-1 ring-[#FFC83B]/40"
                          }`}
                        >
                          <div className="font-mono text-[10px] uppercase opacity-80">
                            RT {cmp.guessRating}
                          </div>
                          <div className="mt-0.5 font-mono">
                            {cmp.ratingRelation === "equal"
                              ? "SETARA ="
                              : cmp.ratingRelation === "higher"
                                ? "TARGET ↑"
                                : "TARGET ↓"}
                          </div>
                        </div>

                        <div
                          className={`rounded-sm px-2.5 py-2 text-center text-xs font-bold ${
                            cmp.sharedTraits.length > 0
                              ? "bg-[#2979FF]/18 text-[#78ACFF] ring-1 ring-[#2979FF]/45"
                              : "bg-[#0B0C10] text-[#697796] ring-1 ring-[#242D40]"
                          }`}
                        >
                          <div className="font-mono text-[10px] uppercase opacity-80">
                            Trait Sama
                          </div>
                          <div className="mt-0.5 truncate">
                            {cmp.sharedTraits.length > 0
                              ? cmp.sharedTraits.slice(0, 2).join(", ")
                              : "0 COCOK"}
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Cosmetic Streak Banner Rewards */}
            <section className="hud-panel rounded-sm p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-sm uppercase tracking-wide text-[#F2F5FA]">
                    Hadiah Banner Kosmetik Streak
                  </h3>
                  <p className="text-xs font-semibold text-[#9BA7C2]">
                    Terbuka otomatis di Studio Profil saat Rekor Streak harianmu
                    mencapai target.
                  </p>
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                {data.streakBanners.map((banner) => (
                  <div
                    key={banner.id}
                    className="overflow-hidden rounded-sm border border-[#283248] bg-[#0B0C10]"
                  >
                    <div
                      className="h-16 w-full border-b border-[#283248]"
                      style={{ background: banner.background }}
                    />
                    <div className="flex items-center justify-between gap-2 p-3">
                      <div>
                        <div className="text-xs font-extrabold text-[#F2F5FA]">
                          {banner.label}
                        </div>
                        <div className="font-mono text-[11px] font-semibold text-[#9BA7C2]">
                          SYARAT {banner.reqStreak} HARI
                        </div>
                      </div>
                      <span
                        className={`rounded-sm px-2.5 py-0.5 font-mono text-[10px] font-extrabold uppercase tracking-wider ${
                          banner.unlocked
                            ? "bg-[#18E299]/16 text-[#18E299] ring-1 ring-[#18E299]/40"
                            : "bg-[#191E2B] text-[#697796] ring-1 ring-[#283248]"
                        }`}
                      >
                        {banner.unlocked ? "UNLOCKED" : "LOCKED"}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </>
        )}
      </main>
    </div>
  );
}
