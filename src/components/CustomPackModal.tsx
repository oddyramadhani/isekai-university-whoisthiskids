"use client";

import React, { useEffect, useRef, useState } from "react";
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
import { CrossSealIcon, SearchGlassIcon, ShuffleThemeIcon } from "./Icons";
import { CharacterBannerTile } from "./StudentTarotCard";

const MIN_PACK = 12;
const MAX_PACK = 60;
const PACK_QUERY_CACHE_TTL_MS = 2 * 60_000;

interface CachedPackQuery {
  characters: PreviewCharacter[];
  totalMatched: number;
  hasMore: boolean;
  expiresAt: number;
}

interface CustomPackModalProps {
  open: boolean;
  onClose: () => void;
  selectedIds: string[];
  onChangeSelectedIds: (next: string[]) => void;
}

export function CustomPackModal({
  open,
  onClose,
  selectedIds,
  onChangeSelectedIds,
}: CustomPackModalProps) {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<CategoryId | "all">("all");
  const [results, setResults] = useState<PreviewCharacter[]>([]);
  const [totalMatched, setTotalMatched] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [randomizing, setRandomizing] = useState(false);
  const queryCacheRef = useRef<Map<string, CachedPackQuery>>(new Map());

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    void warmClientCatalogIndex();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const trimmed = search.trim();
    const localReady = isClientCatalogReady();
    if (!localReady && trimmed.length === 1 && /^[\x00-\x7F]$/.test(trimmed)) {
      return;
    }
    let cancelled = false;
    const controller = new AbortController();
    const params = new URLSearchParams({ limit: "120", offset: "0" });
    if (trimmed) params.set("search", trimmed);
    if (category !== "all") params.set("category", category);
    const queryKey = params.toString();

    const cached = queryCacheRef.current.get(queryKey);
    if (cached && Date.now() < cached.expiresAt) {
      setResults(cached.characters);
      setTotalMatched(cached.totalMatched);
      setHasMore(cached.hasMore);
      setLoading(false);
      return;
    }

    const delay = trimmed ? (localReady ? 60 : 300) : 0;
    const timer = window.setTimeout(async () => {
      if (!isClientCatalogReady()) {
        setLoading(true);
      }
      try {
        const local = await queryClientCatalog({
          search: trimmed || undefined,
          category: category !== "all" ? category : undefined,
          limit: 120,
          offset: 0,
        });
        if (cancelled) return;
        if (local) {
          const chars = local.characters;
          const matched = local.totalMatched;
          const more = chars.length < matched;
          setResults(chars);
          setTotalMatched(matched);
          setHasMore(more);
          if (queryCacheRef.current.size >= 30) {
            const oldest = queryCacheRef.current.keys().next().value;
            if (oldest !== undefined) queryCacheRef.current.delete(oldest);
          }
          queryCacheRef.current.set(queryKey, {
            characters: chars,
            totalMatched: matched,
            hasMore: more,
            expiresAt: Date.now() + PACK_QUERY_CACHE_TTL_MS,
          });
          return;
        }

        setLoading(true);
        const res = await fetch(`/api/characters?${queryKey}`, {
          signal: controller.signal,
        });
        const data = (await res.json()) as {
          characters?: PreviewCharacter[];
          totalMatched?: number;
          hasMore?: boolean;
        };
        if (!cancelled) {
          const chars = data.characters ?? [];
          const matched = data.totalMatched ?? 0;
          const more = Boolean(data.hasMore);
          setResults(chars);
          setTotalMatched(matched);
          setHasMore(more);
          if (queryCacheRef.current.size >= 30) {
            const oldest = queryCacheRef.current.keys().next().value;
            if (oldest !== undefined) queryCacheRef.current.delete(oldest);
          }
          queryCacheRef.current.set(queryKey, {
            characters: chars,
            totalMatched: matched,
            hasMore: more,
            expiresAt: Date.now() + PACK_QUERY_CACHE_TTL_MS,
          });
        }
      } catch {
        // Ignore aborted or network error
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, delay);

    return () => {
      cancelled = true;
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [open, search, category]);

  async function handleLoadMore() {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    try {
      const trimmed = search.trim();
      const currentOffset = results.length;
      const local = await queryClientCatalog({
        search: trimmed || undefined,
        category: category !== "all" ? category : undefined,
        limit: 120,
        offset: currentOffset,
      });
      if (local) {
        const next = local.characters;
        setResults((prev) => {
          const seen = new Set(prev.map((c) => c.id));
          return [...prev, ...next.filter((c) => !seen.has(c.id))];
        });
        setTotalMatched(local.totalMatched);
        setHasMore(
          next.length > 0 && currentOffset + next.length < local.totalMatched
        );
        return;
      }

      const params = new URLSearchParams({
        limit: "120",
        offset: String(currentOffset),
      });
      if (trimmed) params.set("search", trimmed);
      if (category !== "all") params.set("category", category);
      const res = await fetch(`/api/characters?${params.toString()}`);
      if (!res.ok) return;
      const data = (await res.json()) as {
        characters?: PreviewCharacter[];
        totalMatched?: number;
        hasMore?: boolean;
      };
      const next = data.characters ?? [];
      setResults((prev) => {
        const seen = new Set(prev.map((c) => c.id));
        return [...prev, ...next.filter((c) => !seen.has(c.id))];
      });
      if (typeof data.totalMatched === "number") {
        setTotalMatched(data.totalMatched);
      }
      setHasMore(Boolean(data.hasMore));
    } catch {
      // ignore
    } finally {
      setLoadingMore(false);
    }
  }

  if (!open) return null;

  const selectedSet = new Set(selectedIds);
  const isValidPack = selectedIds.length === 0 || selectedIds.length >= MIN_PACK;

  function toggleChar(id: string) {
    if (selectedSet.has(id)) {
      onChangeSelectedIds(selectedIds.filter((x) => x !== id));
    } else if (selectedIds.length < MAX_PACK) {
      onChangeSelectedIds([...selectedIds, id]);
    }
  }

  async function handleRandomFill() {
    if (randomizing) return;
    setRandomizing(true);
    try {
      const params = new URLSearchParams({ random: "1", limit: "20" });
      if (category !== "all") params.set("category", category);
      const res = await fetch(`/api/characters?${params.toString()}`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const data = (await res.json()) as { characters?: PreviewCharacter[] };
      const picked = (data.characters ?? []).map((c) => c.id);
      if (picked.length > 0) {
        onChangeSelectedIds(picked.slice(0, MAX_PACK));
      }
    } catch {
      // ignore network error
    } finally {
      setRandomizing(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Susun Custom Room Pack"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#06080D]/82 p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[88dvh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-[#2B303C] bg-[#181B22]"
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#252B3B] px-5 py-4">
          <div>
            <p className="text-[11px] font-semibold text-[#8EB0EC]">
              Custom Mappool
            </p>
            <h2 className="font-display text-lg font-bold tracking-tight text-[#ECEAE4]">
              Custom Room Pack
            </h2>
            <p className="text-xs text-[#949BA8]">
              Pilih 12 sampai 60 karakter. Room hanya memakai daftar ini saat fase Pilih Kartu.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span
              className={`rounded-md border px-3 py-1 text-xs font-bold tabular-nums ${
                selectedIds.length === 0
                  ? "border-[#2B303C] bg-[#111318] text-[#949BA8]"
                  : selectedIds.length >= MIN_PACK
                    ? "border-[#3D67B5] bg-[#1F232C] text-[#8EB0EC]"
                    : "border-[#5E4E2E] bg-[#2B2418] text-[#CFA861]"
              }`}
            >
              {selectedIds.length} / {MAX_PACK}
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup Custom Pack"
              className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#2B303C] bg-[#111318] text-[#ECEAE4] transition-colors hover:border-[#6E3843] hover:bg-[#331F25] hover:text-[#E68A95]"
            >
              <CrossSealIcon className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Search & Quick Controls */}
        <div className="space-y-3 border-b border-[#252B3B] bg-[#111318] px-5 py-3.5">
          <div className="flex flex-col gap-2 sm:flex-row">
            <label className="relative flex flex-1 items-center">
              <span className="sr-only">
                Cari karakter atau series untuk Custom Pack
              </span>
              <SearchGlassIcon className="pointer-events-none absolute left-3.5 h-4 w-4 text-[#949BA8]" />
              <input
                type="search"
                aria-label="Cari karakter atau series untuk Custom Pack"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari karakter atau series untuk ditambahkan..."
                className="min-h-[44px] w-full rounded-lg border border-[#2B303C] bg-[#181B22] pl-10 pr-3 text-xs text-[#ECEAE4] placeholder:text-[#949BA8] focus:border-[#5682D4] focus:outline-none"
              />
            </label>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={randomizing}
                onClick={handleRandomFill}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[#3D67B5] bg-[#1F232C] px-3.5 text-xs font-semibold text-[#8EB0EC] transition-colors hover:border-[#5682D4] hover:text-[#ECEAE4] disabled:opacity-50"
              >
                <ShuffleThemeIcon className="h-3.5 w-3.5" />
                {randomizing ? "Mengacak..." : "Acak 20"}
              </button>
              {selectedIds.length > 0 ? (
                <button
                  type="button"
                  onClick={() => onChangeSelectedIds([])}
                  className="min-h-[44px] rounded-lg border border-[#6E3843] bg-[#331F25] px-3.5 text-xs font-semibold text-[#E68A95] transition-colors hover:bg-[#442830]"
                >
                  Reset
                </button>
              ) : null}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCategory("all")}
              className={`min-h-[38px] rounded-md px-3 text-xs font-semibold transition-colors ${
                category === "all"
                  ? "bg-[#3D67B5] text-white"
                  : "border border-[#2B303C] bg-[#181B22] text-[#B8BDC8] hover:text-[#ECEAE4]"
              }`}
            >
              Semua
            </button>
            {CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategory(cat.id)}
                className={`min-h-[38px] rounded-md px-3 text-xs font-semibold transition-colors ${
                  category === cat.id
                    ? "bg-[#3D67B5] text-white"
                    : "border border-[#2B303C] bg-[#181B22] text-[#B8BDC8] hover:text-[#ECEAE4]"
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

        {/* Scrollable Character Grid */}
        <div className="flex-1 overflow-y-auto p-5">
          {loading ? (
            <p className="py-10 text-center text-xs font-semibold text-[#949BA8]">
              Memuat katalog karakter...
            </p>
          ) : results.length === 0 ? (
            <p className="py-10 text-center text-xs text-[#949BA8]">
              Karakter tidak ditemukan. Coba kata kunci lain.
            </p>
          ) : (
            <div className="flex flex-wrap gap-2.5">
              {results.map((char) => (
                <div
                  key={char.id}
                  className="w-full min-w-0 sm:w-[calc(50%-0.3125rem)] lg:w-[calc(33.333%-0.4167rem)]"
                >
                  <CharacterBannerTile
                    character={char}
                    selected={selectedSet.has(char.id)}
                    onSelect={() => toggleChar(char.id)}
                  />
                </div>
              ))}
            </div>
          )}

          {hasMore ? (
            <div className="mt-4 flex flex-col items-center gap-1.5">
              <p className="text-[11px] tabular-nums text-[#949BA8]">
                Menampilkan {results.length} dari {totalMatched} karakter cocok
              </p>
              <button
                type="button"
                disabled={loadingMore}
                onClick={handleLoadMore}
                className="min-h-[40px] rounded-lg border border-[#2B303C] bg-[#111318] px-5 text-xs font-semibold text-[#ECEAE4] transition-colors hover:border-[#4A5366] hover:bg-[#1F232C] disabled:opacity-50"
              >
                {loadingMore ? "Memuat..." : "Muat Lebih Banyak"}
              </button>
            </div>
          ) : null}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#252B3B] bg-[#111318] px-5 py-3.5">
          <p className="text-xs text-[#B8BDC8]">
            {selectedIds.length === 0
              ? "Kosong berarti memakai seluruh katalog sesuai Paket Kategori."
              : selectedIds.length < MIN_PACK
                ? `Tambah ${MIN_PACK - selectedIds.length} karakter lagi agar Custom Pack bisa dipakai.`
                : `Siap dipakai! ${selectedIds.length} karakter terkunci untuk ronde ini.`}
          </p>
          <button
            type="button"
            disabled={!isValidPack}
            onClick={onClose}
            className="min-h-[44px] rounded-lg bg-[#3D67B5] px-6 text-xs font-semibold text-white transition-colors hover:bg-[#4974C4] disabled:opacity-45"
          >
            Simpan Pack
          </button>
        </div>
      </div>
    </div>
  );
}
