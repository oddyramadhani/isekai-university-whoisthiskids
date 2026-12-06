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
      const wibGuessKey = new Date(Date.now() + 7 * 3600 * 1000)
        .toISOString()
        .slice(0, 10);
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
        setSearching(false);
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
            ? `Terpecahkan dalam ${data.comparisons.length}/${data.maxGuesses} Tebakan`
            : `Segel Harian Belum Terbuka`,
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
              const cat = c.categoryMatch ? "[Kategori Pass]" : "[Kategori X]";
              const ser = c.seriesMatch ? "[Series Pass]" : "[Series X]";
              const rat =
                c.ratingRelation === "equal"
                  ? "[Rating =]"
                  : c.ratingRelation === "higher"
                    ? "[Rating Naik]"
                    : "[Rating Turun]";
              return `${cat} ${ser} ${rat}`;
            }),
          ].join("\n"),
          filename: `isekai-daily-${data.dateKey}.png`,
        }
      : null;

  return (
    <div className="min-h-screen bg-[#0D111C] text-[#F4EFE6]">
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#0D111C]/92 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-white/12 bg-[#151D2F] px-3.5 py-2 text-xs font-bold text-[#F4EFE6] transition-colors hover:border-[#F0C457]/45 hover:text-[#F0C457]"
            >
              <ChevronLeftIcon className="h-4 w-4" />
              <span>Beranda</span>
            </Link>
            <div className="flex items-center gap-2">
              <ToriiCrestIcon className="h-5 w-5 text-[#F0C457]" />
              <div>
                <h1 className="font-display text-base font-bold tracking-tight text-[#F4EFE6] sm:text-lg">
                  Daily Challenge
                </h1>
                <p className="text-[11px] font-semibold text-[#9CA8C2]">
                  {data ? `Edisi WIB ${data.dateKey}` : "Segel Harian Akademi"}
                </p>
              </div>
            </div>
          </div>

          <nav className="flex items-center gap-2" aria-label="Navigasi fitur">
            <Link
              href="/characters"
              className="inline-flex min-h-[44px] items-center rounded-xl border border-white/10 bg-[#151D2F] px-3.5 py-2 text-xs font-bold text-[#B8C4DF] transition-colors hover:border-white/25 hover:text-[#F4EFE6]"
            >
              Katalog
            </Link>
            <Link
              href="/tournaments"
              className="inline-flex min-h-[44px] items-center rounded-xl border border-[#F0C457]/30 bg-[#F0C457]/10 px-3.5 py-2 text-xs font-bold text-[#F0C457] transition-colors hover:bg-[#F0C457]/20"
            >
              Turnamen
            </Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6">
        {loading ? (
          <div className="rounded-2xl border border-white/10 bg-[#151D2F] p-8 text-center">
            <p className="text-sm font-bold text-[#B8C4DF]">
              Menyiapkan segel karakter harian...
            </p>
          </div>
        ) : error || !data ? (
          <div className="rounded-2xl border border-[#F47C87]/40 bg-[#151D2F] p-8 text-center">
            <p className="text-sm font-bold text-[#F47C87]">
              {error ?? "Data Daily Challenge kosong."}
            </p>
            <button
              type="button"
              onClick={loadDaily}
              className="mt-4 inline-flex min-h-[44px] items-center rounded-xl bg-[#F0C457] px-4 py-2 text-xs font-extrabold text-[#0D111C]"
            >
              Muat Ulang
            </button>
          </div>
        ) : (
          <>
            {/* Top Summary + Streak Strip */}
            <section className="grid gap-4 rounded-2xl border border-white/10 bg-[#151D2F] p-5 sm:grid-cols-12">
              <div className="space-y-1.5 sm:col-span-7">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#F0C457]">
                  Teka-Teki Identitas Harian · Reset 00:00 WIB
                </p>
                <h2 className="font-display text-xl font-bold text-[#F4EFE6] sm:text-2xl">
                  Tebak Karakter Rahasia dalam {data.maxGuesses} Langkah
                </h2>
                <p className="text-xs leading-relaxed text-[#B8C4DF]">
                  Setiap tebakan membuka perbandingan Kategori, Series, arah
                  Rating, dan irisan ciri karakter. Login Discord untuk menyimpan
                  Streak harian, poin +{data.rewardPoints}, serta membuka Banner
                  Profil eksklusif.
                </p>
                {!data.isLoggedIn ? (
                  <div className="pt-1">
                    <a
                      href="/api/auth/discord"
                      className="inline-flex min-h-[44px] items-center rounded-xl border border-[#F0C457]/40 bg-[#F0C457]/14 px-4 py-2 text-xs font-bold text-[#F0C457] hover:bg-[#F0C457]/24"
                    >
                      Login Discord agar Streak Tersimpan
                    </a>
                  </div>
                ) : null}
              </div>

              <div className="grid grid-cols-3 gap-2.5 sm:col-span-5">
                <div className="rounded-xl border border-white/10 bg-[#0D111C]/70 p-3 text-center">
                  <div className="text-[11px] font-bold text-[#9CA8C2]">
                    Langkah
                  </div>
                  <div className="mt-1 text-xl font-extrabold text-[#F4EFE6]">
                    {data.comparisons.length}/{data.maxGuesses}
                  </div>
                </div>
                <div className="rounded-xl border border-[#41DFB3]/25 bg-[#0D111C]/70 p-3 text-center">
                  <div className="text-[11px] font-bold text-[#9CA8C2]">
                    Streak Aktif
                  </div>
                  <div className="mt-1 text-xl font-extrabold text-[#41DFB3]">
                    {data.streak.currentStreak}
                  </div>
                </div>
                <div className="rounded-xl border border-[#F0C457]/25 bg-[#0D111C]/70 p-3 text-center">
                  <div className="text-[11px] font-bold text-[#9CA8C2]">
                    Rekor
                  </div>
                  <div className="mt-1 text-xl font-extrabold text-[#F0C457]">
                    {data.streak.bestStreak}
                  </div>
                </div>
              </div>
            </section>

            {/* Progressive Clues */}
            <section className="rounded-2xl border border-white/10 bg-[#151D2F] p-4 sm:p-5">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#F0C457]">
                  Petunjuk Bertahap
                </h3>
                <span className="text-[11px] font-semibold text-[#9CA8C2]">
                  Terbuka otomatis di tebakan ke-2, ke-4, dan ke-6
                </span>
              </div>
              <div className="grid gap-2.5 sm:grid-cols-3">
                <div className="rounded-xl border border-white/10 bg-[#0D111C]/70 p-3 text-xs">
                  <div className="font-bold text-[#9CA8C2]">Petunjuk 1</div>
                  <div className="mt-1 font-bold text-[#F4EFE6]">
                    {data.hints.categoryHint ?? "Terkunci · Butuh 2 tebakan"}
                  </div>
                </div>
                <div className="rounded-xl border border-white/10 bg-[#0D111C]/70 p-3 text-xs">
                  <div className="font-bold text-[#9CA8C2]">Petunjuk 2</div>
                  <div className="mt-1 font-bold text-[#F4EFE6]">
                    {data.hints.traitHint ?? "Terkunci · Butuh 4 tebakan"}
                  </div>
                </div>
                <div className="rounded-xl border border-white/10 bg-[#0D111C]/70 p-3 text-xs">
                  <div className="font-bold text-[#9CA8C2]">Petunjuk 3</div>
                  <div className="mt-1 font-bold text-[#F4EFE6]">
                    {data.hints.initialHint ?? "Terkunci · Butuh 6 tebakan"}
                  </div>
                </div>
              </div>
            </section>

            {/* Active Guess Input OR Finished Reveal */}
            {!data.finished ? (
              <section className="relative rounded-2xl border border-[#F0C457]/30 bg-[#151D2F] p-4 sm:p-5">
                <label
                  htmlFor="daily-guess-input"
                  className="mb-2 block text-xs font-extrabold uppercase tracking-wider text-[#F0C457]"
                >
                  Masukkan Tebakan Karakter
                </label>
                <div className="relative flex items-center">
                  <SearchGlassIcon className="pointer-events-none absolute left-3.5 h-4 w-4 text-[#9CA8C2]" />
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
                      if (e.key === "Enter" && suggestions.length > 0) {
                        e.preventDefault();
                        void submitCharacterGuess(suggestions[0]);
                      }
                    }}
                    placeholder="Ketik nama karakter atau series, misalnya Frieren, Genshin, Hololive..."
                    disabled={submitting}
                    className="min-h-[46px] w-full rounded-xl border border-white/15 bg-[#0D111C] pl-10 pr-4 text-sm font-semibold text-[#F4EFE6] placeholder:text-[#7E8BA8] focus:border-[#F0C457] focus:outline-none"
                  />
                </div>
                {submitError ? (
                  <p className="mt-2 text-xs font-bold text-[#F47C87]">
                    {submitError}
                  </p>
                ) : null}

                {dropdownOpen && (searching || suggestions.length > 0) ? (
                  <div className="mt-2 max-h-72 overflow-y-auto rounded-xl border border-white/15 bg-[#0D111C] p-1.5 shadow-2xl">
                    {searching && suggestions.length === 0 ? (
                      <p className="px-3 py-2.5 text-xs font-semibold text-[#9CA8C2]">
                        Mencari karakter...
                      </p>
                    ) : (
                      suggestions.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => void submitCharacterGuess(item)}
                          disabled={submitting}
                          className="flex min-h-[48px] w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left transition-colors hover:bg-[#151D2F]"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <CharacterThumb character={item} size="sm" />
                            <div className="min-w-0">
                              <div className="truncate text-sm font-bold text-[#F4EFE6]">
                                {item.name}
                              </div>
                              <div className="truncate text-[11px] font-semibold text-[#9CA8C2]">
                                {item.origin}
                              </div>
                            </div>
                          </div>
                          <span className="shrink-0 rounded-md bg-white/8 px-2 py-1 text-[11px] font-bold text-[#F0C457]">
                            Rating {item.previewRating}
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                ) : null}
              </section>
            ) : (
              <section className="grid gap-5 rounded-2xl border border-[#F0C457]/40 bg-[#151D2F] p-5 sm:grid-cols-12">
                <div className="flex flex-col justify-between space-y-4 sm:col-span-7">
                  <div className="space-y-2">
                    <span
                      className={`inline-flex rounded-full px-3 py-1 text-xs font-extrabold ${
                        data.solved
                          ? "bg-[#41DFB3]/18 text-[#41DFB3] ring-1 ring-[#41DFB3]/40"
                          : "bg-[#F47C87]/18 text-[#F47C87] ring-1 ring-[#F47C87]/40"
                      }`}
                    >
                      {data.solved
                        ? "Segel Harian Terpecahkan"
                        : "Kesempatan Habis"}
                    </span>
                    <h3 className="font-display text-2xl font-bold text-[#F4EFE6]">
                      {data.revealedAnswer?.name ?? "Karakter Terungkap"}
                    </h3>
                    <p className="text-xs font-semibold text-[#B8C4DF]">
                      {data.revealedAnswer?.origin} ·{" "}
                      {data.revealedAnswer?.factSheet}
                    </p>
                    {data.awardedPoints && data.awardedPoints > 0 ? (
                      <p className="text-xs font-extrabold text-[#41DFB3]">
                        +{data.awardedPoints} Poin Akademi telah ditambahkan ke
                        profilmu!
                      </p>
                    ) : null}
                  </div>
                  {shareSpec ? <ShareResultButton spec={shareSpec} /> : null}
                </div>
                <div className="flex justify-center sm:col-span-5">
                  {data.revealedAnswer ? (
                    <RevealedIdentityCard
                      ownerName="Daily Target"
                      character={data.revealedAnswer}
                      highlightSelected={data.solved}
                      size="md"
                    />
                  ) : null}
                </div>
              </section>
            )}

            {/* Wordle Comparison History */}
            <section className="space-y-3">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#9CA8C2]">
                Riwayat Perbandingan Tebakan
              </h3>
              {data.comparisons.length === 0 ? (
                <div className="rounded-2xl border border-white/10 bg-[#151D2F]/70 p-6 text-center text-xs font-semibold text-[#9CA8C2]">
                  Belum ada tebakan hari ini. Pilih karakter pertama di kolom
                  pencarian untuk melihat petunjuk perbandingan.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {[...data.comparisons].reverse().map((cmp, idx) => (
                    <div
                      key={`${cmp.guessId}-${idx}`}
                      className="grid gap-2.5 rounded-xl border border-white/10 bg-[#151D2F] p-3 sm:grid-cols-12 sm:items-center"
                    >
                      <div className="flex items-center gap-3 sm:col-span-4">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-white/15 bg-[#0D111C] text-xs font-bold text-[#F0C457]">
                          {cmp.guessImageUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={cmp.guessImageUrl}
                              alt={cmp.guessName}
                              width={40}
                              height={40}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            cmp.guessKanjiMark
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="truncate text-sm font-bold text-[#F4EFE6]">
                            {cmp.guessName}
                          </div>
                          <div className="truncate text-[11px] font-semibold text-[#9CA8C2]">
                            {cmp.guessCanonicalSeries}
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2 sm:col-span-8 sm:grid-cols-4">
                        <div
                          className={`rounded-lg px-2.5 py-2 text-center text-xs font-bold ${
                            cmp.categoryMatch
                              ? "bg-[#41DFB3]/18 text-[#41DFB3] ring-1 ring-[#41DFB3]/40"
                              : "bg-[#F47C87]/14 text-[#F47C87] ring-1 ring-[#F47C87]/30"
                          }`}
                        >
                          <div className="text-[10px] uppercase opacity-80">
                            Kategori
                          </div>
                          <div>
                            {cmp.guessCategory === "anime-japan"
                              ? "Anime"
                              : cmp.guessCategory === "game-anime"
                                ? "Game"
                                : "VTuber"}{" "}
                            · {cmp.categoryMatch ? "Cocok" : "Beda"}
                          </div>
                        </div>

                        <div
                          className={`rounded-lg px-2.5 py-2 text-center text-xs font-bold ${
                            cmp.seriesMatch
                              ? "bg-[#41DFB3]/18 text-[#41DFB3] ring-1 ring-[#41DFB3]/40"
                              : "bg-[#F47C87]/14 text-[#F47C87] ring-1 ring-[#F47C87]/30"
                          }`}
                        >
                          <div className="text-[10px] uppercase opacity-80">
                            Series
                          </div>
                          <div className="truncate">
                            {cmp.seriesMatch ? "Series Sama" : "Beda Series"}
                          </div>
                        </div>

                        <div
                          className={`rounded-lg px-2.5 py-2 text-center text-xs font-bold ${
                            cmp.ratingRelation === "equal"
                              ? "bg-[#41DFB3]/18 text-[#41DFB3] ring-1 ring-[#41DFB3]/40"
                              : "bg-[#F0C457]/16 text-[#F0C457] ring-1 ring-[#F0C457]/35"
                          }`}
                        >
                          <div className="text-[10px] uppercase opacity-80">
                            Rating {cmp.guessRating}
                          </div>
                          <div>
                            {cmp.ratingRelation === "equal"
                              ? "Setara ="
                              : cmp.ratingRelation === "higher"
                                ? "Target ↑"
                                : "Target ↓"}
                          </div>
                        </div>

                        <div
                          className={`rounded-lg px-2.5 py-2 text-center text-xs font-bold ${
                            cmp.sharedTraits.length > 0
                              ? "bg-[#41DFB3]/18 text-[#41DFB3] ring-1 ring-[#41DFB3]/40"
                              : "bg-white/6 text-[#9CA8C2] ring-1 ring-white/10"
                          }`}
                        >
                          <div className="text-[10px] uppercase opacity-80">
                            Ciri Sama
                          </div>
                          <div className="truncate">
                            {cmp.sharedTraits.length > 0
                              ? cmp.sharedTraits.slice(0, 2).join(", ")
                              : "0 Cocok"}
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Cosmetic Streak Banner Rewards */}
            <section className="rounded-2xl border border-white/10 bg-[#151D2F] p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-extrabold text-[#F4EFE6]">
                    Hadiah Banner Kosmetik Streak
                  </h3>
                  <p className="text-xs font-semibold text-[#9CA8C2]">
                    Terbuka otomatis di Studio Profil saat Rekor Streak harianmu
                    mencapai target.
                  </p>
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                {data.streakBanners.map((banner) => (
                  <div
                    key={banner.id}
                    className="overflow-hidden rounded-xl border border-white/12 bg-[#0D111C]"
                  >
                    <div
                      className="h-16 w-full"
                      style={{ background: banner.background }}
                    />
                    <div className="flex items-center justify-between gap-2 p-3">
                      <div>
                        <div className="text-xs font-extrabold text-[#F4EFE6]">
                          {banner.label}
                        </div>
                        <div className="text-[11px] font-semibold text-[#9CA8C2]">
                          Syarat Streak {banner.reqStreak} Hari
                        </div>
                      </div>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          banner.unlocked
                            ? "bg-[#41DFB3]/18 text-[#41DFB3]"
                            : "bg-white/8 text-[#9CA8C2]"
                        }`}
                      >
                        {banner.unlocked ? "Terbuka" : "Terkunci"}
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
