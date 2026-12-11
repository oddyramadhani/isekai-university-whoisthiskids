"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { CATEGORIES, type CategoryId, type PreviewCharacter } from "@/data/preview-data";
import {
  ChevronLeftIcon,
  CrossSealIcon,
  FilterSlidersIcon,
  SearchGlassIcon,
  ToriiCrestIcon,
} from "./Icons";
import { CharacterBannerTile, RevealedIdentityCard } from "./StudentTarotCard";

interface CharacterCatalogClientProps {
  initialCharacters: PreviewCharacter[];
  initialTotalInDatabase: number;
  initialTotalMatched: number;
  initialHasMore: boolean;
  initialUniqueSeries: string[];
  categoryCounts: Record<string, number>;
}

const PAGE_SIZE = 60;

export default function CharacterCatalogClient({
  initialCharacters,
  initialTotalInDatabase,
  initialTotalMatched,
  initialHasMore,
  initialUniqueSeries,
  categoryCounts,
}: CharacterCatalogClientProps) {
  const [characters, setCharacters] = useState<PreviewCharacter[]>(initialCharacters);
  const [totalInDatabase, setTotalInDatabase] = useState(initialTotalInDatabase);
  const [totalMatched, setTotalMatched] = useState(initialTotalMatched);
  const [hasMore, setHasMore] = useState(initialHasMore);
  const [uniqueSeries, setUniqueSeries] = useState<string[]>(initialUniqueSeries);

  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [category, setCategory] = useState<CategoryId | "all">("all");
  const [selectedSeries, setSelectedSeries] = useState("");
  const [filterOpen, setFilterOpen] = useState(false);

  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [inspected, setInspected] = useState<PreviewCharacter | null>(null);

  const isFirstQuery = useRef(true);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 220);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    if (isFirstQuery.current) {
      isFirstQuery.current = false;
      return;
    }

    const controller = new AbortController();
    let cancelled = false;

    const loadFiltered = async () => {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams({
          all: "1",
          limit: String(PAGE_SIZE),
          offset: "0",
        });
        if (debouncedSearch) params.set("search", debouncedSearch);
        if (category !== "all") params.set("category", category);
        if (selectedSeries) params.set("series", selectedSeries);

        const res = await fetch(`/api/characters?${params.toString()}`, {
          signal: controller.signal,
        });
        if (!res.ok) throw new Error("Yah, gagal ngambil daftar karakter.");
        const data = (await res.json()) as {
          characters?: PreviewCharacter[];
          totalInDatabase?: number;
          totalMatched?: number;
          hasMore?: boolean;
          uniqueSeries?: string[];
        };
        if (cancelled) return;
        setCharacters(data.characters ?? []);
        if (typeof data.totalInDatabase === "number") {
          setTotalInDatabase(data.totalInDatabase);
        }
        setTotalMatched(data.totalMatched ?? 0);
        setHasMore(Boolean(data.hasMore));
        if (Array.isArray(data.uniqueSeries)) {
          setUniqueSeries(data.uniqueSeries);
        }
      } catch (err) {
        if (!cancelled && (err as { name?: string })?.name !== "AbortError") {
          setError("Gagal ngambil daftar karakter nih. Coba lagi yuk.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void loadFiltered();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [debouncedSearch, category, selectedSeries]);

  useEffect(() => {
    if (!inspected) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setInspected(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [inspected]);

  const handleLoadMore = async () => {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        all: "1",
        limit: String(PAGE_SIZE),
        offset: String(characters.length),
      });
      if (debouncedSearch) params.set("search", debouncedSearch);
      if (category !== "all") params.set("category", category);
      if (selectedSeries) params.set("series", selectedSeries);

      const res = await fetch(`/api/characters?${params.toString()}`);
      if (!res.ok) throw new Error("Gagal ngambil halaman berikutnya.");
      const data = (await res.json()) as {
        characters?: PreviewCharacter[];
        totalMatched?: number;
        hasMore?: boolean;
      };
      const incoming = data.characters ?? [];
      setCharacters((prev) => {
        const seen = new Set(prev.map((c) => c.id));
        const merged = [...prev];
        for (const item of incoming) {
          if (!seen.has(item.id)) {
            seen.add(item.id);
            merged.push(item);
          }
        }
        return merged;
      });
      if (typeof data.totalMatched === "number") {
        setTotalMatched(data.totalMatched);
      }
      setHasMore(Boolean(data.hasMore));
    } catch {
      setError("Gagal ngambil karakter lainnya nih.");
    } finally {
      setLoadingMore(false);
    }
  };

  const activeFilterCount =
    (category !== "all" ? 1 : 0) + (selectedSeries ? 1 : 0);

  const resetFilters = () => {
    setSearch("");
    setDebouncedSearch("");
    setCategory("all");
    setSelectedSeries("");
  };

  return (
    <div className="min-h-screen bg-[#0D111C] text-[#F6F3EC]">
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#0D111C]/92 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Link
              href="/"
              className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-full bg-white/8 px-3.5 text-xs font-bold text-[#F6F3EC] ring-1 ring-white/14 transition-colors hover:bg-white/14"
            >
              <ChevronLeftIcon className="h-4 w-4" />
              Beranda
            </Link>
            <div className="flex min-w-0 items-center gap-2">
              <span className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#B42336] text-[#F6F3EC] sm:flex">
                <ToriiCrestIcon className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <h1 className="truncate font-display text-base font-extrabold leading-tight sm:text-lg">
                  Daftar Karakter
                </h1>
                <p className="truncate text-[11px] font-medium text-[#C4CADB]">
                  {totalInDatabase.toLocaleString("id-ID")} kartu aktif · Anime · Game · VTuber
                </p>
              </div>
            </div>
          </div>

          <div className="hidden items-center gap-2 sm:flex">
            <span className="rounded-full bg-[#172034] px-3 py-1 text-[11px] font-bold text-[#68B5F0] ring-1 ring-white/10 tabular-nums">
              Anime {categoryCounts["anime-japan"] ?? 0}
            </span>
            <span className="rounded-full bg-[#172034] px-3 py-1 text-[11px] font-bold text-[#F0C457] ring-1 ring-white/10 tabular-nums">
              Game {categoryCounts["game-anime"] ?? 0}
            </span>
            <span className="rounded-full bg-[#172034] px-3 py-1 text-[11px] font-bold text-[#41DFB3] ring-1 ring-white/10 tabular-nums">
              VTuber {categoryCounts["vtuber"] ?? 0}
            </span>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        {/* Search + On-Demand Filter Bar */}
        <section className="rounded-2xl bg-[#151D2F] p-4 ring-1 ring-white/12">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <label className="relative flex flex-1 items-center">
              <SearchGlassIcon className="pointer-events-none absolute left-3.5 h-4 w-4 text-[#C4CADB]" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari nama karakter, alias, atau judul series..."
                aria-label="Cari karakter"
                className="min-h-[44px] w-full rounded-xl bg-[#0D111C] pl-10 pr-4 text-sm text-[#F6F3EC] placeholder:text-[#8E9AB8] ring-1 ring-white/14 focus:outline-none focus:ring-2 focus:ring-[#F0C457]"
              />
            </label>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setFilterOpen((prev) => !prev)}
                aria-expanded={filterOpen}
                className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 text-xs font-bold transition-colors ${
                  filterOpen || activeFilterCount > 0
                    ? "bg-[#F0C457] text-[#0D111C]"
                    : "bg-[#0D111C] text-[#F6F3EC] ring-1 ring-white/14 hover:bg-white/10"
                }`}
              >
                <FilterSlidersIcon className="h-4 w-4" />
                Filter
                {activeFilterCount > 0 ? (
                  <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#0D111C] px-1.5 text-[10px] font-extrabold text-[#F0C457]">
                    {activeFilterCount}
                  </span>
                ) : null}
              </button>

              {(search || activeFilterCount > 0) ? (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="inline-flex min-h-[44px] items-center rounded-xl bg-white/8 px-3.5 text-xs font-bold text-[#C4CADB] ring-1 ring-white/12 hover:bg-white/14 hover:text-[#F6F3EC]"
                >
                  Reset
                </button>
              ) : null}
            </div>
          </div>

          {filterOpen ? (
            <div className="mt-4 space-y-3 border-t border-white/10 pt-4">
              <div>
                <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[#C4CADB]">
                  Kategori
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setCategory("all")}
                    className={`min-h-[38px] rounded-full px-3.5 text-xs font-bold transition-colors ${
                      category === "all"
                        ? "bg-[#F0C457] text-[#0D111C]"
                        : "bg-[#0D111C] text-[#C4CADB] ring-1 ring-white/14 hover:text-[#F6F3EC]"
                    }`}
                  >
                    Semua
                  </button>
                  {CATEGORIES.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setCategory(cat.id)}
                      className={`min-h-[38px] rounded-full px-3.5 text-xs font-bold transition-colors ${
                        category === cat.id
                          ? "bg-[#F0C457] text-[#0D111C]"
                          : "bg-[#0D111C] text-[#C4CADB] ring-1 ring-white/14 hover:text-[#F6F3EC]"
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
              </div>

              {uniqueSeries.length > 0 ? (
                <div>
                  <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[#C4CADB]">
                    Series Populer
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {uniqueSeries.map((seriesName) => {
                      const active = selectedSeries === seriesName;
                      return (
                        <button
                          key={seriesName}
                          type="button"
                          onClick={() =>
                            setSelectedSeries((prev) =>
                              prev === seriesName ? "" : seriesName
                            )
                          }
                          className={`min-h-[34px] rounded-lg px-2.5 text-[11px] font-semibold transition-colors ${
                            active
                              ? "bg-[#41DFB3] text-[#0B1512]"
                              : "bg-[#0D111C] text-[#C4CADB] ring-1 ring-white/12 hover:bg-white/10 hover:text-[#F6F3EC]"
                          }`}
                        >
                          {seriesName}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#C4CADB]">
            <span className="tabular-nums">
              {loading
                ? "Lagi nyari karakter..."
                : `Nampilin ${characters.length.toLocaleString("id-ID")} dari ${totalMatched.toLocaleString("id-ID")} karakter`}
            </span>
            {selectedSeries ? (
              <span className="rounded-full bg-[#41DFB3]/15 px-2.5 py-0.5 text-[11px] font-bold text-[#41DFB3] ring-1 ring-[#41DFB3]/35">
                Series: {selectedSeries}
              </span>
            ) : null}
          </div>
        </section>

        {error ? (
          <div className="mt-4 rounded-xl bg-[#B42336]/20 px-4 py-3 text-sm font-semibold text-[#F47C87] ring-1 ring-[#F47C87]/35">
            {error}
          </div>
        ) : null}

        {/* Character Grid */}
        <section className="mt-5">
          {characters.length === 0 && !loading ? (
            <div className="rounded-2xl bg-[#151D2F] px-6 py-12 text-center ring-1 ring-white/10">
              <p className="font-display text-base font-bold text-[#F6F3EC]">
                Karakternya nggak ketemu
              </p>
              <p className="mt-1 text-sm text-[#C4CADB]">
                Coba kata kunci lain atau pencet Reset buat liat semua karakter.
              </p>
              <button
                type="button"
                onClick={resetFilters}
                className="mt-4 inline-flex min-h-[44px] items-center rounded-full bg-[#F0C457] px-5 text-xs font-extrabold text-[#0D111C]"
              >
                Reset Pencarian
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {characters.map((char) => (
                <CharacterBannerTile
                  key={char.id}
                  character={char}
                  selected={inspected?.id === char.id}
                  onSelect={() => setInspected(char)}
                />
              ))}
            </div>
          )}

          {hasMore ? (
            <div className="mt-6 flex justify-center">
              <button
                type="button"
                onClick={handleLoadMore}
                disabled={loadingMore}
                className="inline-flex min-h-[46px] items-center justify-center rounded-full bg-[#1C2740] px-7 text-sm font-bold text-[#F6F3EC] ring-1 ring-white/18 transition-colors hover:bg-[#F0C457] hover:text-[#0D111C] disabled:opacity-60"
              >
                {loadingMore ? "Bentar ya..." : "Muat Lagi"}
              </button>
            </div>
          ) : null}
        </section>
      </main>

      {/* Fact Sheet Modal */}
      {inspected ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Detail karakter ${inspected.name}`}
          onClick={() => setInspected(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#060912]/80 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-[#131B2D] p-5 ring-1 ring-white/18 shadow-2xl sm:p-6"
          >
            <button
              type="button"
              onClick={() => setInspected(null)}
              aria-label="Tutup detail karakter"
              className="absolute right-4 top-4 inline-flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-[#F6F3EC] hover:bg-white/20"
            >
              <CrossSealIcon className="h-4 w-4" />
            </button>

            <div className="flex flex-col items-center gap-6 sm:flex-row sm:items-start">
              <div className="shrink-0">
                <RevealedIdentityCard character={inspected} size="md" />
              </div>

              <div className="min-w-0 flex-1 space-y-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-block rounded-full bg-[#F0C457]/15 px-3 py-1 text-[11px] font-bold text-[#F0C457] ring-1 ring-[#F0C457]/35">
                      {inspected.categoryLabel}
                    </span>
                    {inspected.difficulty && inspected.difficulty.attempts >= 3 ? (
                      <span
                        className={`inline-block rounded-full px-3 py-1 text-[11px] font-bold ring-1 ${
                          inspected.difficulty.tier === "Mudah"
                            ? "bg-[#41DFB3]/15 text-[#41DFB3] ring-[#41DFB3]/35"
                            : inspected.difficulty.tier === "Sedang"
                              ? "bg-[#F0C457]/15 text-[#F0C457] ring-[#F0C457]/35"
                              : "bg-[#F47C87]/15 text-[#F47C87] ring-[#F47C87]/35"
                        }`}
                      >
                        Kesulitan {inspected.difficulty.tier} · {inspected.difficulty.solveRate}% Terpecahkan
                      </span>
                    ) : null}
                  </div>
                  <h2 className="mt-2 font-display text-2xl font-extrabold leading-tight text-[#F6F3EC]">
                    {inspected.name}
                  </h2>
                  <p className="mt-0.5 text-sm font-semibold text-[#C4CADB]">
                    {inspected.origin} · Rating {inspected.previewRating}
                  </p>
                </div>

                <div className="rounded-2xl bg-[#0D111C] p-3.5 ring-1 ring-white/10">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#F0C457]">
                    Fact Sheet
                  </p>
                  <p className="mt-1.5 text-sm leading-relaxed text-[#E3E7F2]">
                    {inspected.factSheet}
                  </p>
                </div>

                {inspected.traits.length > 0 ? (
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#C4CADB]">
                      Ciri Utama
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {inspected.traits.map((trait) => (
                        <span
                          key={trait}
                          className="rounded-lg bg-white/8 px-2.5 py-1 text-xs font-semibold text-[#F6F3EC] ring-1 ring-white/10"
                        >
                          {trait}
                        </span>
                      ))}
                    </div>
                  </div>
                ) : null}

                {inspected.aliases.length > 0 ? (
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#C4CADB]">
                      Nama Lain yang Sah Buat Tebakan
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {inspected.aliases.map((alias) => (
                        <span
                          key={alias}
                          className="rounded-full bg-[#41DFB3]/12 px-2.5 py-0.5 text-xs font-semibold text-[#41DFB3] ring-1 ring-[#41DFB3]/25"
                        >
                          {alias}
                        </span>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
