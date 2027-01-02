"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  CATEGORIES,
  type CategoryId,
  type PreviewCharacter,
} from "@/data/preview-data";
import {
  isClientCatalogReady,
  queryClientCatalog,
  warmClientCatalogIndex,
} from "@/lib/client-catalog-store";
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
const CATALOG_QUERY_CACHE_TTL_MS = 2 * 60_000;

interface CachedCatalogQuery {
  characters: PreviewCharacter[];
  totalInDatabase: number;
  totalMatched: number;
  hasMore: boolean;
  uniqueSeries: string[];
  expiresAt: number;
}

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
  const queryCacheRef = useRef<Map<string, CachedCatalogQuery>>(
    new Map([
      [
        "||",
        {
          characters: initialCharacters,
          totalInDatabase: initialTotalInDatabase,
          totalMatched: initialTotalMatched,
          hasMore: initialHasMore,
          uniqueSeries: initialUniqueSeries,
          expiresAt: Date.now() + CATALOG_QUERY_CACHE_TTL_MS,
        },
      ],
    ])
  );

  useEffect(() => {
    void warmClientCatalogIndex();
  }, []);

  useEffect(() => {
    const trimmed = search.trim();
    const localReady = isClientCatalogReady();
    // Avoid firing 25k-row SQL scans on a single ASCII character while user is still typing
    if (!localReady && trimmed.length === 1 && /^[\x00-\x7F]$/.test(trimmed)) {
      return;
    }
    const timer = window.setTimeout(() => {
      setDebouncedSearch(trimmed);
    }, trimmed ? (localReady ? 60 : 300) : 0);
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

    const cached = queryCacheRef.current.get(queryKey);
    if (cached && Date.now() < cached.expiresAt) {
      setError(null);
      setLoading(false);
      setLoadingMore(false);
      setCharacters(cached.characters);
      setTotalInDatabase(cached.totalInDatabase);
      setTotalMatched(cached.totalMatched);
      setHasMore(cached.hasMore);
      if (cached.uniqueSeries.length > 0) {
        setUniqueSeries(cached.uniqueSeries);
      }
      return;
    }

    const controller = new AbortController();
    let cancelled = false;

    const loadFiltered = async () => {
      if (!isClientCatalogReady()) {
        setLoading(true);
      }
      setLoadingMore(false);
      setError(null);
      try {
        const local = await queryClientCatalog({
          search: debouncedSearch || undefined,
          category: category !== "all" ? category : undefined,
          series: selectedSeries || undefined,
          limit: PAGE_SIZE,
          offset: 0,
        });
        if (cancelled) return;
        if (local) {
          const nextChars = local.characters;
          const nextTotalDb = local.totalInDatabase;
          const nextTotalMatched = local.totalMatched;
          const nextHasMore = nextChars.length < nextTotalMatched;
          const nextSeries =
            local.uniqueSeries.length > 0 ? local.uniqueSeries : uniqueSeries;

          setCharacters(nextChars);
          setTotalInDatabase(nextTotalDb);
          setTotalMatched(nextTotalMatched);
          setHasMore(nextHasMore);
          if (local.uniqueSeries.length > 0) {
            setUniqueSeries(local.uniqueSeries);
          }
          if (queryCacheRef.current.size >= 40) {
            const oldest = queryCacheRef.current.keys().next().value;
            if (oldest !== undefined) queryCacheRef.current.delete(oldest);
          }
          queryCacheRef.current.set(queryKey, {
            characters: nextChars,
            totalInDatabase: nextTotalDb,
            totalMatched: nextTotalMatched,
            hasMore: nextHasMore,
            uniqueSeries: nextSeries,
            expiresAt: Date.now() + CATALOG_QUERY_CACHE_TTL_MS,
          });
          return;
        }

        setLoading(true);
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
        const nextChars = data.characters ?? [];
        const nextTotalDb =
          typeof data.totalInDatabase === "number"
            ? data.totalInDatabase
            : totalInDatabase;
        const nextTotalMatched = data.totalMatched ?? 0;
        const nextHasMore = Boolean(data.hasMore);
        const nextSeries = Array.isArray(data.uniqueSeries)
          ? data.uniqueSeries
          : uniqueSeries;

        setCharacters(nextChars);
        if (typeof data.totalInDatabase === "number") {
          setTotalInDatabase(data.totalInDatabase);
        }
        setTotalMatched(nextTotalMatched);
        setHasMore(nextHasMore);
        if (Array.isArray(data.uniqueSeries)) {
          setUniqueSeries(data.uniqueSeries);
        }
        if (queryCacheRef.current.size >= 40) {
          const oldest = queryCacheRef.current.keys().next().value;
          if (oldest !== undefined) queryCacheRef.current.delete(oldest);
        }
        queryCacheRef.current.set(queryKey, {
          characters: nextChars,
          totalInDatabase: nextTotalDb,
          totalMatched: nextTotalMatched,
          hasMore: nextHasMore,
          uniqueSeries: nextSeries,
          expiresAt: Date.now() + CATALOG_QUERY_CACHE_TTL_MS,
        });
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
      const local = await queryClientCatalog({
        search: debouncedSearch || undefined,
        category: category !== "all" ? category : undefined,
        series: selectedSeries || undefined,
        limit: PAGE_SIZE,
        offset: characters.length,
      });
      if (activeQueryKeyRef.current !== expectedKey) return;
      if (local) {
        const incoming = local.characters;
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
        setTotalMatched(local.totalMatched);
        setHasMore(
          incoming.length > 0 &&
            characters.length + incoming.length < local.totalMatched
        );
        return;
      }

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
    <div className="relative min-h-screen bg-[#0D1019] text-[#ECEAE4]">
      <ThemeBackdrop themeId="matte" />

      <header className="sticky top-[var(--demo-nav-h,0px)] z-30 border-b border-[#252B3B] bg-[#0D1019]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 flex-1 items-center gap-3 sm:gap-4">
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
                  Mappool
                </p>
              </div>
            </Link>
            <div className="min-w-0 border-l border-[#252B3B] pl-4">
              <h1 className="truncate font-display text-base font-bold tracking-tight text-[#ECEAE4] sm:text-lg">
                Arsip Karakter
              </h1>
              <p className="truncate text-[11px] tabular-nums text-[#949BA8]">
                {totalInDatabase.toLocaleString("id-ID")} unit terdaftar · Anime, Game, VTuber
              </p>
            </div>
          </div>

          <div className="hidden items-center gap-4 text-xs font-semibold tabular-nums sm:flex">
            <span className="text-[#8EB0EC]">
              Anime {categoryCounts["anime-japan"] ?? 0}
            </span>
            <span className="text-[#CFA861]">
              Game {categoryCounts["game-anime"] ?? 0}
            </span>
            <span className="text-[#ECEAE4]">
              VTuber {categoryCounts["vtuber"] ?? 0}
            </span>
            <Link
              href="/"
              className="ui-text-link ml-2 inline-flex min-h-[36px] items-center gap-1 border-l border-[#252B3B] pl-4"
            >
              <ChevronLeftIcon className="h-3.5 w-3.5" />
              Beranda
            </Link>
          </div>

          <Link
            href="/"
            className="ui-text-link inline-flex min-h-[40px] shrink-0 items-center gap-1 text-xs font-semibold sm:hidden"
          >
            <ChevronLeftIcon className="h-4 w-4" />
            Beranda
          </Link>
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-6xl px-4 py-6 sm:px-6">
        {/* Search & Filter Panel */}
        <section className="rounded-xl border border-[#2B303C] bg-[#181B22] p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <label className="relative flex flex-1 items-center">
              <SearchGlassIcon className="pointer-events-none absolute left-3.5 h-4 w-4 text-[#949BA8]" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari nama karakter, alias romaji, atau judul series..."
                aria-label="Cari karakter"
                className="min-h-[44px] w-full rounded-lg border border-[#2B303C] bg-[#111318] pl-10 pr-4 text-sm text-[#ECEAE4] placeholder:text-[#949BA8] focus:border-[#5682D4] focus:outline-none"
              />
            </label>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setFilterOpen((prev) => !prev)}
                aria-expanded={filterOpen}
                className={`inline-flex min-h-[44px] items-center gap-2 rounded-lg px-4 text-xs font-semibold transition-colors ${
                  filterOpen || activeFilterCount > 0
                    ? "bg-[#3D67B5] text-white hover:bg-[#4974C4]"
                    : "border border-[#2B303C] bg-[#111318] text-[#ECEAE4] hover:border-[#4A5366] hover:bg-[#1F232C]"
                }`}
              >
                <FilterSlidersIcon className="h-4 w-4" />
                Filter
                {activeFilterCount > 0 ? (
                  <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-md bg-[#111318] px-1.5 text-[10px] font-bold tabular-nums text-[#CFA861]">
                    {activeFilterCount}
                  </span>
                ) : null}
              </button>

              {search || activeFilterCount > 0 ? (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="inline-flex min-h-[44px] items-center rounded-lg border border-[#6E3843] bg-[#331F25] px-3.5 text-xs font-semibold text-[#E68A95] transition-colors hover:bg-[#442830]"
                >
                  Reset
                </button>
              ) : null}
            </div>
          </div>

          {filterOpen ? (
            <div className="mt-4 space-y-3 border-t border-[#252B3B] pt-4">
              <div>
                <p className="mb-2 text-xs font-semibold text-[#949BA8]">
                  Kategori Mappool
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setCategory("all")}
                    className={`min-h-[42px] rounded-lg px-4 text-xs font-semibold transition-colors ${
                      category === "all"
                        ? "bg-[#3D67B5] text-white"
                        : "border border-[#2B303C] bg-[#111318] text-[#B8BDC8] hover:border-[#4A5366] hover:text-[#ECEAE4]"
                    }`}
                  >
                    Semua
                  </button>
                  {CATEGORIES.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setCategory(cat.id)}
                      className={`min-h-[42px] rounded-lg px-4 text-xs font-semibold transition-colors ${
                        category === cat.id
                          ? "bg-[#3D67B5] text-white"
                          : "border border-[#2B303C] bg-[#111318] text-[#B8BDC8] hover:border-[#4A5366] hover:text-[#ECEAE4]"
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
                  <p className="mb-2 text-xs font-semibold text-[#949BA8]">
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
                          className={`min-h-[38px] rounded-md px-2.5 text-xs font-semibold transition-colors ${
                            active
                              ? "border border-[#3D67B5] bg-[#1F232C] text-[#8EB0EC]"
                              : "border border-[#2B303C] bg-[#111318] text-[#B8BDC8] hover:border-[#4A5366] hover:text-[#ECEAE4]"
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

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#949BA8]">
            <span className="tabular-nums">
              {loading
                ? "Memindai mappool..."
                : `Menampilkan ${characters.length.toLocaleString("id-ID")} dari ${totalMatched.toLocaleString("id-ID")} karakter`}
            </span>
            {selectedSeries ? (
              <span className="rounded-md border border-[#3D67B5] bg-[#1F232C] px-2.5 py-0.5 text-[11px] font-semibold text-[#8EB0EC]">
                Series: {selectedSeries}
              </span>
            ) : null}
          </div>
        </section>

        {error ? (
          <div className="mt-4 rounded-lg border border-[#6E3843] bg-[#331F25] px-4 py-3 text-sm font-semibold text-[#E68A95]">
            {error}
          </div>
        ) : null}

        {/* Character Mappool Grid */}
        <section className="mt-5">
          {characters.length === 0 && !loading ? (
            <div className="rounded-xl border border-[#2B303C] bg-[#181B22] px-6 py-12 text-center">
              <p className="font-display text-base font-bold text-[#ECEAE4]">
                Unit karakter tidak ditemukan
              </p>
              <p className="mt-1 text-sm text-[#949BA8]">
                Coba kata kunci lain atau tekan Reset untuk membuka seluruh mappool.
              </p>
              <button
                type="button"
                onClick={resetFilters}
                className="mt-4 inline-flex min-h-[44px] items-center rounded-lg bg-[#3D67B5] px-5 text-xs font-semibold text-white transition-colors hover:bg-[#4974C4]"
              >
                Reset Pencarian
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap gap-3">
              {characters.map((char) => (
                <div
                  key={char.id}
                  className="w-full min-w-0 sm:w-[calc(50%-0.375rem)] lg:w-[calc(33.333%-0.5rem)]"
                >
                  <CharacterBannerTile
                    character={char}
                    selected={inspected?.id === char.id}
                    onSelect={() => setInspected(char)}
                  />
                </div>
              ))}
            </div>
          )}

          {hasMore ? (
            <div className="mt-6 flex justify-center">
              <button
                type="button"
                onClick={handleLoadMore}
                disabled={loadingMore}
                className="inline-flex min-h-[46px] items-center justify-center rounded-lg border border-[#2B303C] bg-[#181B22] px-7 text-xs font-semibold text-[#ECEAE4] transition-colors hover:border-[#4A5366] hover:bg-[#1F232C] disabled:opacity-60"
              >
                {loadingMore ? "Memuat karakter..." : "Muat Lebih Banyak"}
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#06080D]/82 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-h-[90dvh] w-full max-w-2xl overflow-y-auto rounded-xl border border-[#2B303C] bg-[#181B22] p-5 sm:p-6"
          >
            <button
              type="button"
              onClick={() => setInspected(null)}
              aria-label="Tutup detail karakter"
              className="absolute right-4 top-4 inline-flex h-11 w-11 items-center justify-center rounded-lg border border-[#2B303C] bg-[#111318] text-[#ECEAE4] transition-colors hover:border-[#6E3843] hover:text-[#E68A95]"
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
                    <span className="inline-block rounded-md border border-[#2B303C] bg-[#111318] px-2.5 py-1 text-[11px] font-semibold text-[#8EB0EC]">
                      {inspected.categoryLabel}
                    </span>
                    {inspected.difficulty &&
                    inspected.difficulty.attempts >= 3 ? (
                      <span
                        className={`inline-block rounded-md border px-2.5 py-1 text-[11px] font-semibold tabular-nums ${
                          inspected.difficulty.tier === "Mudah"
                            ? "border-[#3D67B5] bg-[#1F232C] text-[#8EB0EC]"
                            : inspected.difficulty.tier === "Sedang"
                              ? "border-[#5E4E2E] bg-[#2B2418] text-[#CFA861]"
                              : "border-[#6E3843] bg-[#331F25] text-[#E68A95]"
                        }`}
                      >
                        {inspected.difficulty.tier} ·{" "}
                        {inspected.difficulty.solveRate}% terjawab
                      </span>
                    ) : null}
                  </div>
                  <h2 className="mt-2 font-display text-2xl font-bold leading-tight tracking-tight text-[#ECEAE4]">
                    {inspected.name}
                  </h2>
                  <p className="mt-0.5 text-xs tabular-nums text-[#949BA8]">
                    {inspected.origin} · Rating {inspected.previewRating}
                  </p>
                </div>

                <div className="rounded-lg border border-[#2B303C] bg-[#111318] p-3.5">
                  <p className="text-[11px] font-semibold text-[#8EB0EC]">
                    Fact Sheet
                  </p>
                  <p className="mt-1.5 text-sm leading-relaxed text-[#ECEAE4]">
                    {inspected.factSheet}
                  </p>
                </div>

                {inspected.traits.length > 0 ? (
                  <div>
                    <p className="text-xs font-semibold text-[#949BA8]">
                      Ciri Identifikasi
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {inspected.traits.map((trait) => (
                        <span
                          key={trait}
                          className="rounded-md border border-[#2B303C] bg-[#111318] px-2.5 py-1 text-xs text-[#ECEAE4]"
                        >
                          {trait}
                        </span>
                      ))}
                    </div>
                  </div>
                ) : null}

                {inspected.aliases.length > 0 ? (
                  <div>
                    <p className="text-xs font-semibold text-[#949BA8]">
                      Alias Valid Saat Menebak
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {inspected.aliases.map((alias) => (
                        <span
                          key={alias}
                          className="rounded-md border border-[#3D67B5] bg-[#1F232C] px-2.5 py-0.5 text-xs font-semibold text-[#8EB0EC]"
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
