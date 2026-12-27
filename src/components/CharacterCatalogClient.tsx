"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  CATEGORIES,
  type CategoryId,
  type PreviewCharacter,
} from "@/data/preview-data";
import {
  ChevronLeftIcon,
  CrossSealIcon,
  FilterSlidersIcon,
  SearchGlassIcon,
  ToriiCrestIcon,
} from "./Icons";
import { CharacterBannerTile, RevealedIdentityCard } from "./StudentTarotCard";
import { ThemeBackdrop } from "./ThemeBackdrop";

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
  const [characters, setCharacters] =
    useState<PreviewCharacter[]>(initialCharacters);
  const [totalInDatabase, setTotalInDatabase] = useState(
    initialTotalInDatabase
  );
  const [totalMatched, setTotalMatched] = useState(initialTotalMatched);
  const [hasMore, setHasMore] = useState(initialHasMore);
  const [uniqueSeries, setUniqueSeries] =
    useState<string[]>(initialUniqueSeries);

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
  const activeQueryKeyRef = useRef("");
  const loadMoreControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 220);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    const queryKey = `${debouncedSearch}|${category}|${selectedSeries}`;
    activeQueryKeyRef.current = queryKey;
    loadMoreControllerRef.current?.abort();

    if (isFirstQuery.current) {
      isFirstQuery.current = false;
      return;
    }

    const controller = new AbortController();
    let cancelled = false;

    const loadFiltered = async () => {
      setLoading(true);
      setLoadingMore(false);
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
        if (!res.ok) throw new Error("Gagal memuat daftar karakter.");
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
          setError("Gagal memuat daftar karakter. Coba lagi.");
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
    if (loadingMore || loading || !hasMore) return;
    const expectedKey = activeQueryKeyRef.current;
    loadMoreControllerRef.current?.abort();
    const controller = new AbortController();
    loadMoreControllerRef.current = controller;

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

      const res = await fetch(`/api/characters?${params.toString()}`, {
        signal: controller.signal,
      });
      if (!res.ok) throw new Error("Gagal memuat halaman berikutnya.");
      const data = (await res.json()) as {
        characters?: PreviewCharacter[];
        totalMatched?: number;
        hasMore?: boolean;
      };
      if (activeQueryKeyRef.current !== expectedKey) return;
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
    } catch (err) {
      if ((err as { name?: string })?.name !== "AbortError") {
        setError("Gagal memuat karakter tambahan.");
      }
    } finally {
      if (loadMoreControllerRef.current === controller) {
        setLoadingMore(false);
      }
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
    <div className="relative min-h-screen bg-[var(--bg-canvas)] text-[#F4F6FA]">
      <ThemeBackdrop themeId="aizome" />

      <header className="hud-header-bar sticky top-0 z-30 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Link
              href="/"
              className="esports-chamfer-sm inline-flex min-h-[44px] shrink-0 items-center gap-1.5 border border-[#2B354B] bg-[#13161F] px-3.5 font-mono text-xs font-bold uppercase text-[#F4F6FA] transition-colors hover:border-[#2979FF] hover:text-[#6EA6FF]"
            >
              <ChevronLeftIcon className="h-4 w-4" />
              Beranda
            </Link>
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="esports-chamfer-sm hidden h-9 w-9 shrink-0 items-center justify-center bg-[#2979FF] text-white sm:flex">
                <ToriiCrestIcon className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <h1 className="truncate font-display text-base uppercase tracking-wider sm:text-lg">
                  Arsip Karakter // Mappool
                </h1>
                <p className="truncate font-mono text-[10.5px] font-bold uppercase tracking-wider text-[#9BA7C2]">
                  {totalInDatabase.toLocaleString("id-ID")} UNIT TERDAFTAR · ANIME · GAME · VTUBER
                </p>
              </div>
            </div>
          </div>

          <div className="hidden items-center gap-2 font-mono text-[11px] font-extrabold sm:flex">
            <span className="rounded-sm border border-[#2979FF]/40 bg-[#2979FF]/12 px-2.5 py-1 text-[#6EA6FF] tabular-nums">
              ANM {categoryCounts["anime-japan"] ?? 0}
            </span>
            <span className="rounded-sm border border-[#FFC83B]/40 bg-[#FFC83B]/12 px-2.5 py-1 text-[#FFC83B] tabular-nums">
              GME {categoryCounts["game-anime"] ?? 0}
            </span>
            <span className="rounded-sm border border-[#18E299]/40 bg-[#18E299]/12 px-2.5 py-1 text-[#18E299] tabular-nums">
              VTB {categoryCounts["vtuber"] ?? 0}
            </span>
          </div>
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-6xl px-4 py-6 sm:px-6">
        {/* Tactical Search & Filter Deck */}
        <section className="hud-panel esports-chamfer p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <label className="relative flex flex-1 items-center">
              <SearchGlassIcon className="pointer-events-none absolute left-3.5 h-4 w-4 text-[#9BA7C2]" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari nama karakter, alias romaji, atau judul series..."
                aria-label="Cari karakter"
                className="min-h-[44px] w-full border border-[#2C3750] bg-[#0B0C10] pl-10 pr-4 text-sm font-medium text-[#F4F6FA] placeholder:text-[#7E8BA8] focus:border-[#2979FF] focus:outline-none"
              />
            </label>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setFilterOpen((prev) => !prev)}
                aria-expanded={filterOpen}
                className={`esports-chamfer-sm inline-flex min-h-[44px] items-center gap-2 px-4 font-mono text-xs font-extrabold uppercase tracking-wider transition-colors ${
                  filterOpen || activeFilterCount > 0
                    ? "bg-[#2979FF] text-white"
                    : "border border-[#2C3750] bg-[#0B0C10] text-[#F4F6FA] hover:border-[#2979FF]"
                }`}
              >
                <FilterSlidersIcon className="h-4 w-4" />
                Filter
                {activeFilterCount > 0 ? (
                  <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-sm bg-[#0B0C10] px-1.5 font-mono text-[10px] font-extrabold text-[#FFC83B]">
                    {activeFilterCount}
                  </span>
                ) : null}
              </button>

              {search || activeFilterCount > 0 ? (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="esports-chamfer-sm inline-flex min-h-[44px] items-center border border-[#FF3355]/45 bg-[#FF3355]/12 px-3.5 font-mono text-xs font-bold uppercase text-[#FF6B84] hover:bg-[#FF3355] hover:text-white"
                >
                  Reset
                </button>
              ) : null}
            </div>
          </div>

          {filterOpen ? (
            <div className="mt-4 space-y-3 border-t border-[#263046] pt-4">
              <div>
                <p className="mb-2 font-mono text-[11px] font-bold uppercase tracking-wider text-[#9BA7C2]">
                  Kategori Mappool
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setCategory("all")}
                    className={`esports-chamfer-sm min-h-[42px] px-4 font-mono text-xs font-bold uppercase transition-colors ${
                      category === "all"
                        ? "bg-[#2979FF] text-white"
                        : "border border-[#2B354B] bg-[#0B0C10] text-[#9BA7C2] hover:text-[#F4F6FA]"
                    }`}
                  >
                    Semua
                  </button>
                  {CATEGORIES.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setCategory(cat.id)}
                      className={`esports-chamfer-sm min-h-[42px] px-4 font-mono text-xs font-bold uppercase transition-colors ${
                        category === cat.id
                          ? "bg-[#2979FF] text-white"
                          : "border border-[#2B354B] bg-[#0B0C10] text-[#9BA7C2] hover:text-[#F4F6FA]"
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
                  <p className="mb-2 font-mono text-[11px] font-bold uppercase tracking-wider text-[#9BA7C2]">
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
                          className={`min-h-[38px] rounded-sm px-2.5 text-xs font-semibold transition-colors ${
                            active
                              ? "bg-[#18E299] text-[#07150F] font-bold"
                              : "border border-[#283248] bg-[#0B0C10] text-[#9BA7C2] hover:border-[#2979FF] hover:text-[#F4F6FA]"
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

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 font-mono text-xs text-[#9BA7C2]">
            <span className="tabular-nums">
              {loading
                ? "SCANNING MAPPOOL..."
                : `MENAMPILKAN ${characters.length.toLocaleString("id-ID")} / ${totalMatched.toLocaleString("id-ID")} UNIT`}
            </span>
            {selectedSeries ? (
              <span className="rounded-sm border border-[#18E299]/40 bg-[#18E299]/14 px-2.5 py-0.5 text-[11px] font-bold text-[#18E299]">
                SERIES // {selectedSeries}
              </span>
            ) : null}
          </div>
        </section>

        {error ? (
          <div className="mt-4 rounded-sm border border-[#FF3355]/45 bg-[#FF3355]/14 px-4 py-3 text-sm font-semibold text-[#FF6B84]">
            {error}
          </div>
        ) : null}

        {/* Character Mappool Grid */}
        <section className="mt-5">
          {characters.length === 0 && !loading ? (
            <div className="hud-panel esports-chamfer px-6 py-12 text-center">
              <p className="font-display text-base uppercase tracking-wider text-[#F4F6FA]">
                Unit Karakter Tidak Ditemukan
              </p>
              <p className="mt-1 text-sm text-[#9BA7C2]">
                Coba kata kunci lain atau tekan Reset untuk membuka seluruh mappool.
              </p>
              <button
                type="button"
                onClick={resetFilters}
                className="esports-chamfer-sm mt-4 inline-flex min-h-[44px] items-center bg-[#2979FF] px-5 font-mono text-xs font-extrabold uppercase text-white"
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
                className="esports-chamfer-sm inline-flex min-h-[46px] items-center justify-center border border-[#2979FF]/55 bg-[#13161F] px-7 font-mono text-xs font-extrabold uppercase tracking-wider text-[#F4F6FA] transition-colors hover:bg-[#2979FF] hover:text-white disabled:opacity-60"
              >
                {loadingMore ? "MEMUAT UNIT..." : "MUAT LEBIH BANYAK"}
              </button>
            </div>
          ) : null}
        </section>
      </main>

      {/* Dossier Fact Sheet Modal */}
      {inspected ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Detail karakter ${inspected.name}`}
          onClick={() => setInspected(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#06070B]/84 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="hud-panel esports-chamfer relative max-h-[90vh] w-full max-w-2xl overflow-y-auto p-5 sm:p-6"
          >
            <button
              type="button"
              onClick={() => setInspected(null)}
              aria-label="Tutup detail karakter"
              className="esports-chamfer-sm absolute right-4 top-4 inline-flex h-11 w-11 items-center justify-center border border-[#2D3852] bg-[#0B0C10] text-[#F4F6FA] hover:border-[#FF3355] hover:text-[#FF3355]"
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
                    <span className="inline-block rounded-sm border border-[#2979FF]/45 bg-[#2979FF]/15 px-2.5 py-1 font-mono text-[11px] font-bold uppercase text-[#6EA6FF]">
                      {inspected.categoryLabel}
                    </span>
                    {inspected.difficulty &&
                    inspected.difficulty.attempts >= 3 ? (
                      <span
                        className={`inline-block rounded-sm border px-2.5 py-1 font-mono text-[11px] font-bold uppercase ${
                          inspected.difficulty.tier === "Mudah"
                            ? "border-[#18E299]/40 bg-[#18E299]/15 text-[#18E299]"
                            : inspected.difficulty.tier === "Sedang"
                              ? "border-[#FFC83B]/40 bg-[#FFC83B]/15 text-[#FFC83B]"
                              : "border-[#FF3355]/40 bg-[#FF3355]/15 text-[#FF6B84]"
                        }`}
                      >
                        {inspected.difficulty.tier} ·{" "}
                        {inspected.difficulty.solveRate}% SOLVED
                      </span>
                    ) : null}
                  </div>
                  <h2 className="mt-2 font-display text-2xl uppercase leading-tight text-[#F4F6FA]">
                    {inspected.name}
                  </h2>
                  <p className="mt-0.5 font-mono text-xs font-bold uppercase text-[#9BA7C2]">
                    {inspected.origin} // RT {inspected.previewRating}
                  </p>
                </div>

                <div className="esports-chamfer-sm border border-[#283248] bg-[#0B0C10] p-3.5">
                  <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#2979FF]">
                    Dossier // Fact Sheet
                  </p>
                  <p className="mt-1.5 text-sm leading-relaxed text-[#DCE3F2]">
                    {inspected.factSheet}
                  </p>
                </div>

                {inspected.traits.length > 0 ? (
                  <div>
                    <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#9BA7C2]">
                      Ciri Identifikasi
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {inspected.traits.map((trait) => (
                        <span
                          key={trait}
                          className="rounded-sm border border-[#2B354B] bg-[#0B0C10] px-2.5 py-1 text-xs font-semibold text-[#F4F6FA]"
                        >
                          {trait}
                        </span>
                      ))}
                    </div>
                  </div>
                ) : null}

                {inspected.aliases.length > 0 ? (
                  <div>
                    <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#9BA7C2]">
                      Alias Valid Saat Menebak
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {inspected.aliases.map((alias) => (
                        <span
                          key={alias}
                          className="rounded-sm border border-[#18E299]/35 bg-[#18E299]/12 px-2.5 py-0.5 font-mono text-xs font-bold text-[#18E299]"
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
