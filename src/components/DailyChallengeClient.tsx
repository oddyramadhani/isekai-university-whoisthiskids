"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { PreviewCharacter } from "@/data/preview-data";
import {
  isClientCatalogReady,
  queryClientCatalog,
  warmClientCatalogIndex,
} from "@/lib/client-catalog-store";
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
  const searchCacheRef = useRef<
    Map<string, { characters: PreviewCharacter[]; expiresAt: number }>
  >(new Map());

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
    void warmClientCatalogIndex();
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    const localReady = isClientCatalogReady();
    if (
      !trimmed ||
      (!localReady && trimmed.length === 1 && /^[\x00-\x7F]$/.test(trimmed)) ||
      data?.finished
    ) {
      setSuggestions([]);
      setSearching(false);
      return;
    }
    const cacheKey = trimmed.toLowerCase();
    const guessedSet = new Set(
      (data?.comparisons ?? []).map((c) => c.guessId)
    );
    const cached = searchCacheRef.current.get(cacheKey);
    if (cached && Date.now() < cached.expiresAt) {
      setSuggestions(cached.characters.filter((c) => !guessedSet.has(c.id)));
      setDropdownOpen(true);
      setSearching(false);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      if (!isClientCatalogReady()) {
        setSearching(true);
      }
      try {
        const local = await queryClientCatalog({
          search: trimmed,
          limit: 12,
        });
        if (controller.signal.aborted) return;
        if (local) {
          const list = local.characters;
          if (searchCacheRef.current.size >= 40) {
            const oldest = searchCacheRef.current.keys().next().value;
            if (oldest !== undefined) searchCacheRef.current.delete(oldest);
          }
          searchCacheRef.current.set(cacheKey, {
            characters: list,
            expiresAt: Date.now() + 2 * 60_000,
          });
          setSuggestions(list.filter((c) => !guessedSet.has(c.id)));
          setDropdownOpen(true);
          return;
        }

        setSearching(true);
        const res = await fetch(
          `/api/characters?all=1&limit=12&search=${encodeURIComponent(trimmed)}`,
          { signal: controller.signal }
        );
        if (!res.ok) return;
        const payload = (await res.json()) as {
          characters?: PreviewCharacter[];
        };
        const list = payload.characters ?? [];
        if (searchCacheRef.current.size >= 40) {
          const oldest = searchCacheRef.current.keys().next().value;
          if (oldest !== undefined) searchCacheRef.current.delete(oldest);
        }
        searchCacheRef.current.set(cacheKey, {
          characters: list,
          expiresAt: Date.now() + 2 * 60_000,
        });
        setSuggestions(list.filter((c) => !guessedSet.has(c.id)));
        setDropdownOpen(true);
      } catch {
        // Ignore aborted search
      } finally {
        if (!controller.signal.aborted) {
          setSearching(false);
        }
      }
    }, localReady ? 60 : 300);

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
    <div className="relative min-h-screen bg-[#0D1019] text-[#ECEAE4]">
      <ThemeBackdrop themeId="matte" />

      <header className="sticky top-[var(--demo-nav-h,0px)] z-30 border-b border-[#252B3B] bg-[#0D1019]">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-3 sm:gap-4">
            <Link
              href="/"
              className="flex shrink-0 items-center gap-2.5 text-[#ECEAE4] transition-opacity hover:opacity-85"
            >
              <ToriiCrestIcon className="h-7 w-7" />
              <div className="hidden leading-none sm:block">
                <p className="font-display text-sm font-bold tracking-tight text-[#ECEAE4]">
                  Isekai University
                </p>
                <p className="text-[11px] font-normal text-[#949BA8]">
                  Daily Challenge
                </p>
              </div>
            </Link>
            <div className="min-w-0 border-l border-[#252B3B] pl-3 sm:pl-4">
              <h1 className="truncate font-display text-base font-bold tracking-tight text-[#ECEAE4] sm:text-lg">
                Daily Challenge
              </h1>
              <p className="truncate text-[11px] tabular-nums text-[#949BA8]">
                {data ? `WIB ${data.dateKey}` : "Target harian akademi"}
              </p>
            </div>
          </div>

          <nav className="flex flex-wrap items-center gap-3 sm:gap-5" aria-label="Navigasi fitur">
            <Link href="/" className="ui-nav-link inline-flex items-center gap-1">
              <ChevronLeftIcon className="h-3.5 w-3.5" />
              Beranda
            </Link>
            <Link href="/characters" className="ui-nav-link">
              Katalog
            </Link>
            <Link href="/tournaments" className="ui-nav-link">
              Turnamen
            </Link>
          </nav>
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6">
        {loading ? (
          <div className="rounded-xl border border-[#2B303C] bg-[#181B22] p-8 text-center">
            <p className="text-xs font-semibold text-[#949BA8]">
              Menyiapkan target identitas harian...
            </p>
          </div>
        ) : error || !data ? (
          <div className="rounded-xl border border-[#6E3843] bg-[#181B22] p-8 text-center">
            <p className="text-sm font-semibold text-[#E68A95]">
              {error ?? "Data Daily Challenge kosong."}
            </p>
            <button
              type="button"
              onClick={loadDaily}
              className="mt-4 inline-flex min-h-[44px] items-center rounded-lg bg-[#3D67B5] px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#4974C4]"
            >
              Muat Ulang
            </button>
          </div>
        ) : (
          <>
            {/* Top Summary + Counters */}
            <section className="flex flex-col gap-5 rounded-xl border border-[#2B303C] bg-[#181B22] p-4 sm:p-5 lg:flex-row lg:items-center">
              <div className="min-w-0 flex-1 space-y-2">
                <p className="text-xs font-semibold text-[#8EB0EC]">
                  Daily Deduction · Reset 00:00 WIB
                </p>
                <h2 className="font-display text-xl font-bold tracking-tight text-[#ECEAE4] sm:text-2xl">
                  Pecahkan Target Rahasia dalam {data.maxGuesses} Percobaan
                </h2>
                <p className="text-xs leading-relaxed text-[#B8BDC8]">
                  Setiap tebakan memindai kecocokan Kategori, Series, arah
                  Rating, dan irisan Trait karakter. Login Discord menyimpan
                  Streak harian, poin +{data.rewardPoints}, serta membuka Banner
                  Profil kosmetik.
                </p>
                {!data.isLoggedIn ? (
                  <div className="pt-2">
                    <a
                      href="/api/auth/discord"
                      className="inline-flex min-h-[44px] items-center rounded-lg bg-[#3D67B5] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#4974C4]"
                    >
                      Login Discord untuk Simpan Streak
                    </a>
                  </div>
                ) : null}
              </div>

              <div className="flex flex-wrap gap-2.5 lg:w-[340px] lg:shrink-0">
                <div className="flex min-w-[84px] flex-1 flex-col justify-between rounded-lg border border-[#2B303C] bg-[#111318] p-3 text-center">
                  <div className="text-[11px] font-semibold text-[#949BA8]">
                    Langkah
                  </div>
                  <div className="mt-1.5 font-display text-2xl font-bold tabular-nums text-[#ECEAE4]">
                    {data.comparisons.length}
                    <span className="text-sm text-[#949BA8]">
                      /{data.maxGuesses}
                    </span>
                  </div>
                </div>
                <div className="flex min-w-[84px] flex-1 flex-col justify-between rounded-lg border border-[#2B303C] bg-[#111318] p-3 text-center">
                  <div className="text-[11px] font-semibold text-[#949BA8]">
                    Streak
                  </div>
                  <div className="mt-1.5 font-display text-2xl font-bold tabular-nums text-[#8EB0EC]">
                    {data.streak.currentStreak}
                  </div>
                </div>
                <div className="flex min-w-[84px] flex-1 flex-col justify-between rounded-lg border border-[#2B303C] bg-[#111318] p-3 text-center">
                  <div className="text-[11px] font-semibold text-[#949BA8]">
                    Rekor
                  </div>
                  <div className="mt-1.5 font-display text-2xl font-bold tabular-nums text-[#CFA861]">
                    {data.streak.bestStreak}
                  </div>
                </div>
              </div>
            </section>

            {/* Progressive Clues */}
            <section className="rounded-xl border border-[#2B303C] bg-[#181B22] p-4 sm:p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display text-sm font-bold text-[#ECEAE4]">
                  Petunjuk Bertahap
                </h3>
                <span className="text-[11px] text-[#949BA8]">
                  Terbuka di tebakan #2, #4, dan #6
                </span>
              </div>
              <div className="flex flex-col gap-2.5 sm:flex-row">
                {[
                  {
                    stage: "Tahap 1",
                    val: data.hints.categoryHint,
                    lockMsg: "Terkunci (butuh 2 tebakan)",
                  },
                  {
                    stage: "Tahap 2",
                    val: data.hints.traitHint,
                    lockMsg: "Terkunci (butuh 4 tebakan)",
                  },
                  {
                    stage: "Tahap 3",
                    val: data.hints.initialHint,
                    lockMsg: "Terkunci (butuh 6 tebakan)",
                  },
                ].map((clue) => (
                  <div
                    key={clue.stage}
                    className={`min-w-0 flex-1 rounded-lg border p-3 text-xs ${
                      clue.val
                        ? "border-[#3D67B5] bg-[#181B22]"
                        : "border-[#2B303C] bg-[#111318]"
                    }`}
                  >
                    <div className="flex items-center justify-between text-[11px] font-semibold">
                      <span
                        className={
                          clue.val ? "text-[#8EB0EC]" : "text-[#949BA8]"
                        }
                      >
                        {clue.stage}
                      </span>
                      <span
                        className={
                          clue.val ? "text-[#8EB0EC]" : "text-[#949BA8]"
                        }
                      >
                        {clue.val ? "Terbuka" : "Terkunci"}
                      </span>
                    </div>
                    <div
                      className={`mt-1.5 font-semibold ${
                        clue.val ? "text-[#ECEAE4]" : "text-[#949BA8]"
                      }`}
                    >
                      {clue.val ?? clue.lockMsg}
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Active Guess Scanner OR Target Reveal */}
            {!data.finished ? (
              <section className="relative rounded-xl border border-[#2B303C] bg-[#181B22] p-4 sm:p-5">
                <label
                  htmlFor="daily-guess-input"
                  className="mb-2 block text-xs font-semibold text-[#ECEAE4]"
                >
                  Masukkan Nama Karakter
                </label>
                <div className="relative flex items-center">
                  <SearchGlassIcon className="pointer-events-none absolute left-3.5 h-4 w-4 text-[#949BA8]" />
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
                    className="min-h-[46px] w-full rounded-lg border border-[#2B303C] bg-[#111318] pl-10 pr-4 text-sm text-[#ECEAE4] placeholder:text-[#949BA8] focus:border-[#5682D4] focus:outline-none"
                  />
                </div>
                {submitError ? (
                  <p
                    role="alert"
                    className="mt-2 text-xs font-semibold text-[#E68A95]"
                  >
                    {submitError}
                  </p>
                ) : null}

                {dropdownOpen && (searching || suggestions.length > 0) ? (
                  <div className="mt-2 max-h-72 overflow-y-auto rounded-lg border border-[#2B303C] bg-[#111318] p-1.5">
                    {searching && suggestions.length === 0 ? (
                      <p className="px-3 py-2.5 text-xs text-[#949BA8]">
                        Memindai database karakter...
                      </p>
                    ) : (
                      suggestions.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => void submitCharacterGuess(item)}
                          disabled={submitting}
                          className="flex min-h-[48px] w-full items-center justify-between gap-3 rounded-md px-3 py-2 text-left transition-colors hover:bg-[#1F232C]"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <CharacterThumb character={item} size="sm" />
                            <div className="min-w-0">
                              <div className="truncate text-sm font-semibold text-[#ECEAE4]">
                                {item.name}
                              </div>
                              <div className="truncate text-[11px] text-[#949BA8]">
                                {item.origin}
                              </div>
                            </div>
                          </div>
                          <span className="shrink-0 rounded-md border border-[#2B303C] bg-[#181B22] px-2 py-1 text-[11px] font-bold tabular-nums text-[#CFA861]">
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
                className={`flex flex-col gap-5 rounded-xl border bg-[#181B22] p-5 md:flex-row md:items-center ${
                  data.solved ? "border-[#3D67B5]" : "border-[#6E3843]"
                }`}
              >
                <div className="flex min-w-0 flex-1 flex-col justify-between space-y-4">
                  <div className="space-y-2.5">
                    <span
                      className={`inline-flex rounded-md border px-3 py-1 text-xs font-semibold ${
                        data.solved
                          ? "border-[#3D67B5] bg-[#1F232C] text-[#8EB0EC]"
                          : "border-[#6E3843] bg-[#331F25] text-[#E68A95]"
                      }`}
                    >
                      {data.solved ? "Target Terpecahkan" : "Kesempatan Habis"}
                    </span>
                    <h3 className="font-display text-2xl font-bold tracking-tight text-[#ECEAE4]">
                      {data.revealedAnswer?.name ?? "Karakter Terungkap"}
                    </h3>
                    <p className="text-xs leading-relaxed text-[#B8BDC8]">
                      <strong className="font-semibold text-[#ECEAE4]">
                        {data.revealedAnswer?.origin}
                      </strong>{" "}
                      · {data.revealedAnswer?.factSheet}
                    </p>
                    {data.awardedPoints && data.awardedPoints > 0 ? (
                      <p className="text-xs font-semibold text-[#8EB0EC]">
                        +{data.awardedPoints} pt ditambahkan ke profil kompetitif
                      </p>
                    ) : null}
                  </div>
                  {shareSpec ? <ShareResultButton spec={shareSpec} /> : null}
                </div>
                <div className="flex shrink-0 justify-center">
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

            {/* Comparison Matrix */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-bold text-[#ECEAE4]">
                  Riwayat Perbandingan
                </h3>
                <span className="text-[11px] font-semibold tabular-nums text-[#949BA8]">
                  {data.comparisons.length} entri
                </span>
              </div>
              {data.comparisons.length === 0 ? (
                <div className="rounded-xl border border-[#2B303C] bg-[#181B22] p-6 text-center text-xs text-[#949BA8]">
                  Belum ada tebakan hari ini. Pilih karakter pertama di kolom
                  pencarian untuk membuka matriks perbandingan.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {[...data.comparisons].reverse().map((cmp, idx) => (
                    <div
                      key={`${cmp.guessId}-${idx}`}
                      className="flex flex-col gap-3 rounded-xl border border-[#2B303C] bg-[#181B22] p-3 lg:flex-row lg:items-center"
                    >
                      <div className="flex min-w-0 items-center gap-3 lg:w-[250px] lg:shrink-0">
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[#2B303C] bg-[#111318] font-display text-xs font-bold text-[#8EB0EC]">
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
                          <div className="truncate text-sm font-semibold text-[#ECEAE4]">
                            {cmp.guessName}
                          </div>
                          <div className="truncate text-[11px] text-[#949BA8]">
                            {cmp.guessCanonicalSeries}
                          </div>
                        </div>
                      </div>

                      <div className="flex min-w-0 flex-1 flex-wrap gap-2">
                        <div
                          className={`flex w-[calc(50%-0.25rem)] min-w-[110px] flex-col justify-center rounded-lg border px-2.5 py-2 text-center text-xs font-semibold sm:flex-1 ${
                            cmp.categoryMatch
                              ? "border-[#3D67B5] bg-[#1F232C] text-[#8EB0EC]"
                              : "border-[#6E3843] bg-[#331F25] text-[#E68A95]"
                          }`}
                        >
                          <div className="text-[10px] opacity-85">Kategori</div>
                          <div className="mt-0.5">
                            {cmp.guessCategory === "anime-japan"
                              ? "Anime"
                              : cmp.guessCategory === "game-anime"
                                ? "Game"
                                : "VTuber"}{" "}
                            · {cmp.categoryMatch ? "Cocok" : "Beda"}
                          </div>
                        </div>

                        <div
                          className={`flex w-[calc(50%-0.25rem)] min-w-[110px] flex-col justify-center rounded-lg border px-2.5 py-2 text-center text-xs font-semibold sm:flex-1 ${
                            cmp.seriesMatch
                              ? "border-[#3D67B5] bg-[#1F232C] text-[#8EB0EC]"
                              : "border-[#6E3843] bg-[#331F25] text-[#E68A95]"
                          }`}
                        >
                          <div className="text-[10px] opacity-85">Series</div>
                          <div className="mt-0.5 truncate">
                            {cmp.seriesMatch ? "Sama" : "Beda"}
                          </div>
                        </div>

                        <div
                          className={`flex w-[calc(50%-0.25rem)] min-w-[110px] flex-col justify-center rounded-lg border px-2.5 py-2 text-center text-xs font-semibold tabular-nums sm:flex-1 ${
                            cmp.ratingRelation === "equal"
                              ? "border-[#3D67B5] bg-[#1F232C] text-[#8EB0EC]"
                              : "border-[#5E4E2E] bg-[#2B2418] text-[#CFA861]"
                          }`}
                        >
                          <div className="text-[10px] opacity-85">
                            RT {cmp.guessRating}
                          </div>
                          <div className="mt-0.5">
                            {cmp.ratingRelation === "equal"
                              ? "Setara ="
                              : cmp.ratingRelation === "higher"
                                ? "Target lebih tinggi"
                                : "Target lebih rendah"}
                          </div>
                        </div>

                        <div
                          className={`flex w-[calc(50%-0.25rem)] min-w-[110px] flex-col justify-center rounded-lg border px-2.5 py-2 text-center text-xs font-semibold sm:flex-1 ${
                            cmp.sharedTraits.length > 0
                              ? "border-[#3D67B5] bg-[#181B22] text-[#8EB0EC]"
                              : "border-[#2B303C] bg-[#111318] text-[#949BA8]"
                          }`}
                        >
                          <div className="text-[10px] opacity-85">
                            Trait Sama
                          </div>
                          <div className="mt-0.5 truncate">
                            {cmp.sharedTraits.length > 0
                              ? cmp.sharedTraits.slice(0, 2).join(", ")
                              : "0 cocok"}
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Cosmetic Streak Banner Rewards */}
            <section className="rounded-xl border border-[#2B303C] bg-[#181B22] p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-sm font-bold text-[#ECEAE4]">
                    Hadiah Banner Kosmetik Streak
                  </h3>
                  <p className="text-xs text-[#949BA8]">
                    Terbuka otomatis di Studio Profil saat Rekor Streak harianmu
                    mencapai target.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-3">
                {data.streakBanners.map((banner) => (
                  <div
                    key={banner.id}
                    className="w-full min-w-0 overflow-hidden rounded-lg border border-[#2B303C] bg-[#111318] sm:w-[calc(33.333%-0.5rem)]"
                  >
                    <div
                      className="h-16 w-full border-b border-[#2B303C]"
                      style={{ background: banner.background }}
                    />
                    <div className="flex items-center justify-between gap-2 p-3">
                      <div>
                        <div className="text-xs font-semibold text-[#ECEAE4]">
                          {banner.label}
                        </div>
                        <div className="text-[11px] text-[#949BA8]">
                          Syarat {banner.reqStreak} hari
                        </div>
                      </div>
                      <span
                        className={`rounded-md border px-2.5 py-0.5 text-[11px] font-semibold ${
                          banner.unlocked
                            ? "border-[#3D67B5] bg-[#1F232C] text-[#8EB0EC]"
                            : "border-[#2B303C] bg-[#181B22] text-[#949BA8]"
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
