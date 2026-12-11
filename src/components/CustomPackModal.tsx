"use client";

import React, { useEffect, useState } from "react";
import {
  CATEGORIES,
  type CategoryId,
  type PreviewCharacter,
} from "@/data/preview-data";
import { CrossSealIcon, SearchGlassIcon, ShuffleThemeIcon } from "./Icons";
import { CharacterBannerTile } from "./StudentTarotCard";

const MIN_PACK = 12;
const MAX_PACK = 60;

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
    let cancelled = false;
    const delay = search.trim() ? 200 : 0;
    const timer = window.setTimeout(() => {
      setLoading(true);
      const params = new URLSearchParams({ limit: "120", offset: "0" });
      if (search.trim()) params.set("search", search.trim());
      if (category !== "all") params.set("category", category);

      fetch(`/api/characters?${params.toString()}`)
        .then((r) => r.json())
        .then(
          (data: {
            characters?: PreviewCharacter[];
            totalMatched?: number;
            hasMore?: boolean;
          }) => {
            if (!cancelled) {
              setResults(data.characters ?? []);
              setTotalMatched(data.totalMatched ?? 0);
              setHasMore(Boolean(data.hasMore));
            }
          }
        )
        .catch(() => {})
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, delay);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, search, category]);

  async function handleLoadMore() {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    try {
      const params = new URLSearchParams({
        limit: "120",
        offset: String(results.length),
      });
      if (search.trim()) params.set("search", search.trim());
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#060912]/82 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl bg-[#12192A] ring-1 ring-white/16 shadow-2xl"
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-5 py-4">
          <div>
            <h2 className="font-display text-lg font-extrabold text-[#F6F3EC]">
              Custom Room Pack
            </h2>
            <p className="text-xs text-[#C4CADB]">
              Pilih 12 sampai 60 karakter favoritmu. Room cuma bakal pakai daftar
              ini pas fase Pilih Kartu.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span
              className={`rounded-full px-3 py-1 text-xs font-extrabold tabular-nums ring-1 ${
                selectedIds.length === 0
                  ? "bg-white/8 text-[#C4CADB] ring-white/14"
                  : selectedIds.length >= MIN_PACK
                    ? "bg-[#41DFB3]/16 text-[#41DFB3] ring-[#41DFB3]/40"
                    : "bg-[#F0C457]/16 text-[#F0C457] ring-[#F0C457]/45"
              }`}
            >
              {selectedIds.length} / {MAX_PACK} kartu
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup Custom Pack"
              className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-[#F6F3EC] hover:bg-white/20"
            >
              <CrossSealIcon className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Search & Quick Controls */}
        <div className="space-y-3 border-b border-white/10 bg-[#0D111C]/65 px-5 py-3.5">
          <div className="flex flex-col gap-2 sm:flex-row">
            <label className="relative flex flex-1 items-center">
              <SearchGlassIcon className="pointer-events-none absolute left-3.5 h-4 w-4 text-[#9CA8C2]" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari karakter atau series buat ditambahin..."
                className="min-h-[42px] w-full rounded-xl bg-[#0D111C] pl-10 pr-3 text-xs text-[#F6F3EC] placeholder:text-[#8E9AB8] ring-1 ring-white/14 focus:outline-none focus:ring-2 focus:ring-[#F0C457]"
              />
            </label>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={randomizing}
                onClick={handleRandomFill}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#41DFB3]/16 px-3.5 text-xs font-bold text-[#41DFB3] ring-1 ring-[#41DFB3]/40 transition-colors hover:bg-[#41DFB3] hover:text-[#091512] disabled:opacity-50"
              >
                <ShuffleThemeIcon className="h-3.5 w-3.5" />
                {randomizing ? "Mengacak..." : "Acak 20 Kartu"}
              </button>
              {selectedIds.length > 0 ? (
                <button
                  type="button"
                  onClick={() => onChangeSelectedIds([])}
                  className="min-h-[42px] rounded-xl bg-white/8 px-3.5 text-xs font-bold text-[#F47C87] ring-1 ring-white/12 hover:bg-[#B42336]/25"
                >
                  Hapus Pack
                </button>
              ) : null}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCategory("all")}
              className={`min-h-[34px] rounded-full px-3 text-xs font-bold ${
                category === "all"
                  ? "bg-[#F0C457] text-[#0D111C]"
                  : "bg-[#0D111C] text-[#C4CADB] ring-1 ring-white/12 hover:text-[#F6F3EC]"
              }`}
            >
              Semua
            </button>
            {CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategory(cat.id)}
                className={`min-h-[34px] rounded-full px-3 text-xs font-bold ${
                  category === cat.id
                    ? "bg-[#F0C457] text-[#0D111C]"
                    : "bg-[#0D111C] text-[#C4CADB] ring-1 ring-white/12 hover:text-[#F6F3EC]"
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
            <p className="py-10 text-center text-xs font-bold text-[#9CA8C2]">
              Memuat katalog karakter...
            </p>
          ) : results.length === 0 ? (
            <p className="py-10 text-center text-xs text-[#9CA8C2]">
              Karakter nggak ketemu. Coba kata kunci lain, yuk.
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {results.map((char) => (
                <CharacterBannerTile
                  key={char.id}
                  character={char}
                  selected={selectedSet.has(char.id)}
                  onSelect={() => toggleChar(char.id)}
                />
              ))}
            </div>
          )}

          {hasMore ? (
            <div className="mt-4 flex flex-col items-center gap-1.5">
              <p className="text-[11px] text-[#9CA8C2] tabular-nums">
                Menampilkan {results.length} dari {totalMatched} karakter cocok
              </p>
              <button
                type="button"
                disabled={loadingMore}
                onClick={handleLoadMore}
                className="min-h-[40px] rounded-full bg-white/10 px-5 text-xs font-bold text-[#F6F3EC] ring-1 ring-white/15 hover:bg-[#F0C457] hover:text-[#0D111C] disabled:opacity-50"
              >
                {loadingMore ? "Memuat..." : "Muat Lebih Banyak"}
              </button>
            </div>
          ) : null}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 bg-[#0D111C]/75 px-5 py-3.5">
          <p className="text-xs font-semibold text-[#C4CADB]">
            {selectedIds.length === 0
              ? "Kalau kosong, room bakal pakai semua katalog sesuai Paket Kategori."
              : selectedIds.length < MIN_PACK
                ? `Tambah ${MIN_PACK - selectedIds.length} karakter lagi biar Custom Pack bisa dipakai.`
                : `Siap dipakai! ${selectedIds.length} karakter udah kepilih buat ronde ini.`}
          </p>
          <button
            type="button"
            disabled={!isValidPack}
            onClick={onClose}
            className="min-h-[42px] rounded-full bg-[#F0C457] px-6 text-xs font-black text-[#0D111C] transition-colors hover:bg-[#f7d57b] disabled:opacity-45"
          >
            Simpan Pack
          </button>
        </div>
      </div>
    </div>
  );
}
