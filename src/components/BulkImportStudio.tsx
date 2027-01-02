"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import type { CategoryId, PreviewCharacter } from "@/data/preview-data";
import { GAME_SOURCES, type GameSourceId } from "@/lib/game-adapters";
import { VTUBER_SOURCES, type VtuberSourceId } from "@/lib/vtuber-adapters";
import {
  CheckSealIcon,
  SearchGlassIcon,
  ToriiCrestIcon,
} from "./Icons";
import { CharacterThumb } from "./StudentTarotCard";
import { ThemeBackdrop } from "./ThemeBackdrop";

interface StagedCharacter extends PreviewCharacter {
  externalId: string;
  role?: string;
  importStatus: "new" | "duplicate" | "disambiguate";
  statusReason?: string;
}

interface PreviewSummary {
  fetched: number;
  newCount: number;
  disambiguateCount: number;
  duplicateCount: number;
}

export default function BulkImportStudio({
  isLiveMode,
  initialTotalInDatabase,
}: {
  isLiveMode: boolean;
  initialTotalInDatabase: number;
}) {
  const [sourceMode, setSourceMode] = useState<
    "game" | "vtuber" | "franchise" | "top"
  >("game");
  const [selectedGame, setSelectedGame] = useState<GameSourceId>("genshin");
  const [selectedVtuber, setSelectedVtuber] =
    useState<VtuberSourceId>("hololive-id");
  const [holodexApiKey, setHolodexApiKey] = useState("");
  const [includeInactiveVtuber, setIncludeInactiveVtuber] = useState(false);
  const [fixingVtuberCats, setFixingVtuberCats] = useState(false);
  const [autoSyncing, setAutoSyncing] = useState(false);
  const autoSyncStopRef = useRef(false);
  const [autoSyncStats, setAutoSyncStats] = useState<{
    currentPage: number;
    pagesDone: number;
    totalInserted: number;
    totalSkipped: number;
    statusText: string;
  } | null>(null);
  const [includeVariants, setIncludeVariants] = useState(false);
  const [includeNpcs, setIncludeNpcs] = useState(true);
  const [franchiseQuery, setFranchiseQuery] = useState("");
  const [topPage, setTopPage] = useState(1);
  const [category, setCategory] = useState<CategoryId | "auto">("auto");
  const [includeBackground, setIncludeBackground] = useState(true);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("isu_anilist_auto_page");
      if (saved && /^\d+$/.test(saved)) {
        setTopPage(Math.max(1, Number.parseInt(saved, 10)));
      }
    } catch {
      // ignore storage errors
    }
    return () => {
      autoSyncStopRef.current = true;
    };
  }, []);

  const [fetching, setFetching] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [commitProgress, setCommitProgress] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [resultNotice, setResultNotice] = useState("");

  const [totalInDb, setTotalInDb] = useState(initialTotalInDatabase);
  const [batchLabel, setBatchLabel] = useState("");
  const [nextTopPage, setNextTopPage] = useState<number | null>(null);
  const [summary, setSummary] = useState<PreviewSummary | null>(null);
  const [stagedList, setStagedList] = useState<StagedCharacter[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  // Local review filters
  const [filterText, setFilterText] = useState("");
  const [hideDuplicates, setHideDuplicates] = useState(false);

  const selectableItems = useMemo(
    () => stagedList.filter((item) => item.importStatus !== "duplicate"),
    [stagedList]
  );

  const visibleItems = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    return stagedList.filter((item) => {
      if (hideDuplicates && item.importStatus === "duplicate") return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.origin.toLowerCase().includes(q) ||
        item.aliases.some((a) => a.toLowerCase().includes(q))
      );
    });
  }, [stagedList, filterText, hideDuplicates]);

  async function handlePreviewFetch(event: React.FormEvent) {
    event.preventDefault();
    if (!isLiveMode) {
      setErrorMsg("Bulk Import hanya aktif saat terhubung ke database.");
      return;
    }
    if (sourceMode === "franchise" && franchiseQuery.trim().length < 2) {
      setErrorMsg("Masukkan nama anime atau game minimal 2 huruf.");
      return;
    }

    setErrorMsg("");
    setResultNotice("");
    setFetching(true);

    try {
      const res = await fetch("/api/admin/characters/bulk-sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          sourceMode === "vtuber"
            ? {
                action: "preview",
                mode: "vtuber",
                vtuberId: selectedVtuber,
                holodexApiKey: holodexApiKey.trim() || undefined,
                includeInactive: includeInactiveVtuber,
              }
            : sourceMode === "game"
              ? {
                  action: "preview",
                  mode: "game",
                  gameId: selectedGame,
                  includeVariants,
                  includeNpcs,
                }
              : sourceMode === "franchise"
                ? {
                    action: "preview",
                    mode: "franchise",
                    search: franchiseQuery.trim(),
                    category,
                    includeBackground,
                  }
                : {
                    action: "preview",
                    mode: "top",
                    page: topPage,
                    category,
                  }
        ),
      });

      const data = (await res.json()) as {
        ok?: boolean;
        label?: string;
        nextPage?: number | null;
        totalInDatabase?: number;
        summary?: PreviewSummary;
        characters?: StagedCharacter[];
        error?: string;
      };

      if (!res.ok) {
        setErrorMsg(data.error ?? "Gagal menarik preview karakter.");
        return;
      }

      const list = data.characters ?? [];
      setBatchLabel(data.label ?? "");
      setNextTopPage(data.nextPage ?? null);
      setSummary(data.summary ?? null);
      setStagedList(list);
      if (typeof data.totalInDatabase === "number") {
        setTotalInDb(data.totalInDatabase);
      }

      // Pre-select all non-duplicate items for quick review
      const initialSelection = new Set<string>();
      for (const item of list) {
        if (item.importStatus !== "duplicate") {
          initialSelection.add(item.id);
        }
      }
      setSelectedIds(initialSelection);
      setFilterText("");
    } catch {
      setErrorMsg("Koneksi ke endpoint Bulk Import gagal.");
    } finally {
      setFetching(false);
    }
  }

  async function handleFixVtuberCategories() {
    if (!isLiveMode || fixingVtuberCats) return;
    setErrorMsg("");
    setResultNotice("");
    setFixingVtuberCats(true);
    try {
      const res = await fetch("/api/admin/characters/bulk-sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "fix_vtuber_categories" }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        updatedCount?: number;
        sampleNames?: string[];
        error?: string;
      };
      if (!res.ok) {
        setErrorMsg(data.error ?? "Gagal memperbaiki kategori VTuber di database.");
        return;
      }
      const count = data.updatedCount ?? 0;
      const sample =
        Array.isArray(data.sampleNames) && data.sampleNames.length > 0
          ? ` Contoh: ${data.sampleNames.join(", ")}.`
          : "";
      setResultNotice(
        count > 0
          ? `Berhasil memindahkan ${count} karakter VTuber (termasuk Holo no Graffiti) dari Anime ke kategori VTuber.${sample}`
          : "Semua karakter VTuber di database sudah berada di kategori VTuber."
      );
    } catch {
      setErrorMsg("Koneksi gagal saat memperbaiki kategori VTuber.");
    } finally {
      setFixingVtuberCats(false);
    }
  }

  async function handleStartAutoSyncAniList() {
    if (!isLiveMode || autoSyncing) return;
    setErrorMsg("");
    setResultNotice("");
    setAutoSyncing(true);
    autoSyncStopRef.current = false;

    let page = Math.max(1, topPage);
    let pagesDone = 0;
    let totalInserted = 0;
    let totalSkipped = 0;
    let completedAllPages = false;

    const sleep = (ms: number) =>
      new Promise<void>((resolve) => {
        window.setTimeout(resolve, ms);
      });

    try {
      while (!autoSyncStopRef.current) {
        setAutoSyncStats({
          currentPage: page,
          pagesDone,
          totalInserted,
          totalSkipped,
          statusText: `Menarik & menyaring halaman ${page} dari AniList...`,
        });

        const res = await fetch("/api/admin/characters/bulk-sync", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "auto_sync_anilist_page",
            page,
            category,
          }),
        });

        const data = (await res.json()) as {
          ok?: boolean;
          hasNextPage?: boolean;
          phaseLabel?: string;
          insertedCount?: number;
          skippedCount?: number;
          totalInDatabase?: number;
          retryAfterSec?: number;
          error?: string;
        };

        if (res.status === 429) {
          const waitSec = data.retryAfterSec ?? 35;
          for (let s = waitSec; s > 0 && !autoSyncStopRef.current; s--) {
            setAutoSyncStats({
              currentPage: page,
              pagesDone,
              totalInserted,
              totalSkipped,
              statusText: `Rate limit AniList · jeda ${s} detik lalu lanjut otomatis dari halaman ${page}...`,
            });
            await sleep(1000);
          }
          continue;
        }

        if (!res.ok) {
          setErrorMsg(
            data.error ?? `Gagal menarik halaman ${page} dari AniList.`
          );
          break;
        }

        pagesDone += 1;
        totalInserted += data.insertedCount ?? 0;
        totalSkipped += data.skippedCount ?? 0;
        if (typeof data.totalInDatabase === "number") {
          setTotalInDb(data.totalInDatabase);
        }

        const nextPage = data.hasNextPage ? page + 1 : page;
        if (data.hasNextPage) {
          setTopPage(nextPage);
          try {
            window.localStorage.setItem(
              "isu_anilist_auto_page",
              String(nextPage)
            );
          } catch {
            // ignore
          }
        }

        const phaseInfo = data.phaseLabel ? ` · ${data.phaseLabel}` : "";
        setAutoSyncStats({
          currentPage: page,
          pagesDone,
          totalInserted,
          totalSkipped,
          statusText: data.hasNextPage
            ? `Halaman ${page}/300 selesai${phaseInfo} · lanjut ke halaman ${nextPage}...`
            : `Seluruh 300 halaman AniList selesai ditarik sampai halaman ${page}!`,
        });

        if (!data.hasNextPage) {
          completedAllPages = true;
          setResultNotice(
            `Auto-Sync AniList selesai! Total +${totalInserted} karakter baru ditambahkan (${totalSkipped} duplikat dilewati).`
          );
          break;
        }

        page = nextPage;
        // Polite pacing (~40 req/min) to stay comfortably under AniList rate limits
        await sleep(1500);
      }

      if (autoSyncStopRef.current) {
        setResultNotice(
          `Auto-Sync dihentikan di halaman ${page}. Total +${totalInserted} karakter baru masuk (${totalSkipped} duplikat dilewati). Klik lagi nanti untuk lanjut dari halaman ${page}.`
        );
      }
    } catch {
      setErrorMsg("Koneksi terputus saat Auto-Sync AniList. Coba lanjutkan lagi.");
    } finally {
      if (!completedAllPages && totalInserted > 0) {
        fetch("/api/admin/characters/bulk-sync", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "invalidate_cache" }),
        }).catch(() => {});
      }
      setAutoSyncing(false);
    }
  }

  function handleStopAutoSyncAniList() {
    autoSyncStopRef.current = true;
  }

  function toggleSelect(item: StagedCharacter) {
    if (item.importStatus === "duplicate") return;
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(item.id)) next.delete(item.id);
      else next.add(item.id);
      return next;
    });
  }

  function selectAllNew() {
    const next = new Set<string>();
    for (const item of selectableItems) next.add(item.id);
    setSelectedIds(next);
  }

  function clearSelection() {
    setSelectedIds(new Set());
  }

  async function handleCommitSelected() {
    const picked = stagedList.filter(
      (item) => selectedIds.has(item.id) && item.importStatus !== "duplicate"
    );
    if (picked.length === 0) {
      setErrorMsg("Belum ada karakter baru yang dipilih untuk disimpan.");
      return;
    }

    setErrorMsg("");
    setResultNotice("");
    setCommitting(true);
    setCommitProgress("");

    try {
      // Commit in chunks of 60 to stay comfortably under Vercel's 10s serverless timeout
      const CHUNK_SIZE = 60;
      let totalInserted = 0;
      let totalSkipped = 0;
      let latestDbTotal = totalInDb;
      const committedSet = new Set<string>();

      for (let i = 0; i < picked.length; i += CHUNK_SIZE) {
        const chunk = picked.slice(i, i + CHUNK_SIZE);
        setCommitProgress(
          `Menyimpan ${Math.min(i + chunk.length, picked.length)}/${picked.length}...`
        );
        const res = await fetch("/api/admin/characters/bulk-sync", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "commit",
            characters: chunk,
          }),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          insertedCount?: number;
          skippedCount?: number;
          totalInDatabase?: number;
          error?: string;
        };

        if (!res.ok) {
          setErrorMsg(data.error ?? "Gagal menyimpan sebagian karakter ke database.");
          break;
        }

        totalInserted += data.insertedCount ?? 0;
        totalSkipped += data.skippedCount ?? 0;
        if (typeof data.totalInDatabase === "number") {
          latestDbTotal = data.totalInDatabase;
        }
        for (const p of chunk) committedSet.add(p.id);
      }

      setTotalInDb(latestDbTotal);
      if (sourceMode === "top" && nextTopPage) {
        setTopPage(nextTopPage);
      }

      if (committedSet.size > 0) {
        setStagedList((prev) =>
          prev.map((item) =>
            committedSet.has(item.id)
              ? {
                  ...item,
                  importStatus: "duplicate",
                  statusReason: "Baru saja disimpan ke database",
                }
              : item
          )
        );
        setSelectedIds((prev) => {
          const next = new Set(prev);
          for (const id of committedSet) next.delete(id);
          return next;
        });
        setSummary((prev) =>
          prev
            ? {
                ...prev,
                newCount: Math.max(0, prev.newCount - totalInserted),
                duplicateCount: prev.duplicateCount + committedSet.size,
              }
            : prev
        );
        setResultNotice(
          `Berhasil menambahkan +${totalInserted} karakter baru ke database${
            totalSkipped > 0 ? ` · ${totalSkipped} dilewati karena sudah ada` : ""
          }. Total database sekarang: ${latestDbTotal} karakter.`
        );
      }
    } catch {
      setErrorMsg("Koneksi gagal saat menyimpan ke database.");
    } finally {
      setCommitting(false);
      setCommitProgress("");
    }
  }

  return (
    <div className="relative min-h-screen bg-[#0D1019] text-[#ECEAE4]">
      <ThemeBackdrop themeId="matte" />

      <header className="sticky top-[var(--demo-nav-h,0px)] z-40 border-b border-[#252B3B] bg-[#0D1019]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Link
            href="/admin"
            className="flex min-h-[44px] items-center gap-2.5 pr-2 transition-opacity hover:opacity-85"
          >
            <ToriiCrestIcon className="h-8 w-8" />
            <span>
              <span className="block font-display text-sm font-bold leading-tight tracking-tight text-[#ECEAE4]">
                Bulk Import Studio
              </span>
              <span className="block text-[11px] font-semibold text-[#8EB0EC]">
                Kurasi Mappool · Zero Duplicate
              </span>
            </span>
          </Link>

          <nav className="flex flex-wrap items-center gap-4" aria-label="Navigasi import">
            <span className="rounded-md border border-[#3D67B5] bg-[#1F232C] px-3 py-1 text-xs font-semibold tabular-nums text-[#8EB0EC]">
              DB: {totalInDb} karakter
            </span>
            {isLiveMode ? (
              <button
                type="button"
                disabled={fixingVtuberCats}
                onClick={handleFixVtuberCategories}
                title="Pindahkan karakter Holo no Graffiti dan VTuber lain yang masih di kategori Anime ke VTuber"
                className="inline-flex min-h-[40px] items-center rounded-lg border border-[#2B303C] bg-[#181B22] px-3.5 text-xs font-semibold text-[#8EB0EC] transition-colors hover:border-[#3D67B5] hover:bg-[#1F232C] disabled:opacity-55"
              >
                {fixingVtuberCats ? "Memperbaiki..." : "Fix Kategori VTuber"}
              </button>
            ) : null}
            <Link href="/admin" className="ui-nav-link">
              Admin
            </Link>
            <Link
              href="/"
              className="inline-flex min-h-[40px] items-center rounded-lg bg-[#3D67B5] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#4974C4]"
            >
              Beranda
            </Link>
          </nav>
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        {/* Step 1: Fetch Preview Control Panel */}
        <section className="rounded-xl border border-[#2B303C] bg-[#181B22] p-6">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <h1 className="font-display text-2xl font-bold tracking-tight text-[#ECEAE4] sm:text-3xl">
                Tarik &amp; Kurasi{" "}
                <span className="text-[#8EB0EC]">Game, Anime &amp; VTuber</span>
              </h1>
              <p className="mt-1 text-xs text-[#B8BDC8] sm:text-sm">
                Tarik langsung dari API game, Holodex VTuber, atau AniList ke staging preview, saring duplikat otomatis, lalu komit ke database.
              </p>
            </div>

            <div
              role="tablist"
              aria-label="Sumber Bulk Import"
              className="inline-flex shrink-0 flex-wrap rounded-lg border border-[#2B303C] bg-[#111318] p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={sourceMode === "game"}
                onClick={() => setSourceMode("game")}
                className={`min-h-[38px] rounded-md px-3.5 text-xs font-semibold transition-colors ${
                  sourceMode === "game"
                    ? "bg-[#3D67B5] text-white"
                    : "text-[#B8BDC8] hover:text-[#ECEAE4]"
                }`}
              >
                Game
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={sourceMode === "vtuber"}
                onClick={() => setSourceMode("vtuber")}
                className={`min-h-[38px] rounded-md px-3.5 text-xs font-semibold transition-colors ${
                  sourceMode === "vtuber"
                    ? "border border-[#3D67B5] bg-[#1F232C] text-[#8EB0EC]"
                    : "text-[#B8BDC8] hover:text-[#ECEAE4]"
                }`}
              >
                VTuber
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={sourceMode === "franchise"}
                onClick={() => setSourceMode("franchise")}
                className={`min-h-[38px] rounded-md px-3.5 text-xs font-semibold transition-colors ${
                  sourceMode === "franchise"
                    ? "border border-[#6E3843] bg-[#331F25] text-[#E68A95]"
                    : "text-[#B8BDC8] hover:text-[#ECEAE4]"
                }`}
              >
                Per Series
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={sourceMode === "top"}
                onClick={() => setSourceMode("top")}
                className={`min-h-[38px] rounded-md px-3.5 text-xs font-semibold transition-colors ${
                  sourceMode === "top"
                    ? "bg-[#CFA861] text-[#121318]"
                    : "text-[#B8BDC8] hover:text-[#ECEAE4]"
                }`}
              >
                Top Populer
              </button>
            </div>
          </div>

          <form onSubmit={handlePreviewFetch} className="mt-5 space-y-3.5">
            {sourceMode === "vtuber" ? (
              <div className="space-y-4">
                {(["VTuber Indonesia", "VTuber Global"] as const).map(
                  (groupName) => {
                    const groupItems = VTUBER_SOURCES.filter(
                      (v) => v.group === groupName
                    );
                    return (
                      <div key={groupName} className="space-y-2">
                        <p className="text-[11px] font-semibold text-[#949BA8]">
                          {groupName}
                        </p>
                        <div className="flex flex-wrap gap-2.5">
                          {groupItems.map((src) => {
                            const active = selectedVtuber === src.id;
                            return (
                              <button
                                key={src.id}
                                type="button"
                                aria-pressed={active}
                                onClick={() => setSelectedVtuber(src.id)}
                                className={`w-full min-w-0 rounded-xl border p-3.5 text-left transition-colors sm:w-[calc(50%-0.3125rem)] lg:w-[calc(25%-0.46875rem)] ${
                                  active
                                    ? "border-[#3D67B5] bg-[#1F232C]"
                                    : "border-[#2B303C] bg-[#111318] hover:border-[#4A5366] hover:bg-[#1F232C]"
                                }`}
                              >
                                <p className="font-display text-sm font-bold text-[#ECEAE4]">
                                  {src.label}
                                </p>
                                <p className="mt-0.5 text-[11px] font-semibold text-[#8EB0EC]">
                                  Holodex API v2
                                </p>
                                <p className="mt-1.5 text-[11px] leading-snug text-[#B8BDC8]">
                                  {src.description}
                                </p>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  }
                )}

                <div className="flex flex-col gap-3 rounded-xl border border-[#2B303C] bg-[#111318] p-4 sm:flex-row sm:items-end sm:justify-between">
                  <div className="flex-1 space-y-2">
                    <label
                      htmlFor="holodex-api-key"
                      className="block text-xs font-semibold text-[#B8BDC8]"
                    >
                      Holodex API Key (opsional jika HOLODEX_API_KEY sudah diisi di Vercel)
                    </label>
                    <input
                      id="holodex-api-key"
                      type="password"
                      value={holodexApiKey}
                      onChange={(e) => setHolodexApiKey(e.target.value)}
                      placeholder="Kosongkan jika pakai ENV server, atau paste key gratis dari holodex.net..."
                      className="min-h-[42px] w-full rounded-lg border border-[#2B303C] bg-[#181B22] px-3.5 text-xs text-[#ECEAE4] placeholder:text-[#949BA8] focus:border-[#5682D4] focus:outline-none"
                    />
                    <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[#B8BDC8]">
                      <input
                        type="checkbox"
                        checked={includeInactiveVtuber}
                        onChange={(e) =>
                          setIncludeInactiveVtuber(e.target.checked)
                        }
                        className="h-4 w-4 accent-[#3D67B5]"
                      />
                      Sertakan VTuber graduated atau non-aktif
                    </label>
                  </div>

                  <button
                    type="submit"
                    disabled={fetching}
                    className="min-h-[46px] shrink-0 rounded-lg bg-[#3D67B5] px-6 text-sm font-semibold text-white transition-colors hover:bg-[#4974C4] disabled:opacity-55"
                  >
                    {fetching
                      ? "Menarik Data VTuber..."
                      : `Tarik Preview ${
                          VTUBER_SOURCES.find((v) => v.id === selectedVtuber)
                            ?.label ?? "VTuber"
                        }`}
                  </button>
                </div>
              </div>
            ) : sourceMode === "game" ? (
              <div className="space-y-4">
                {(
                  [
                    "HoYoverse",
                    "Arknights",
                    "Anime-Adapted & Gacha",
                  ] as const
                ).map((groupName) => {
                  const groupGames = GAME_SOURCES.filter(
                    (g) => g.group === groupName
                  );
                  return (
                    <div key={groupName} className="space-y-2">
                      <p className="text-[11px] font-semibold text-[#949BA8]">
                        {groupName}
                      </p>
                      <div className="flex flex-wrap gap-2.5">
                        {groupGames.map((game) => {
                          const active = selectedGame === game.id;
                          return (
                            <button
                              key={game.id}
                              type="button"
                              aria-pressed={active}
                              onClick={() => setSelectedGame(game.id)}
                              className={`w-full min-w-0 rounded-xl border p-3.5 text-left transition-colors sm:w-[calc(50%-0.3125rem)] lg:w-[calc(25%-0.46875rem)] ${
                                active
                                  ? "border-[#CFA861] bg-[#2B2418]"
                                  : "border-[#2B303C] bg-[#111318] hover:border-[#4A5366] hover:bg-[#1F232C]"
                              }`}
                            >
                              <p className="font-display text-sm font-bold text-[#ECEAE4]">
                                {game.label}
                              </p>
                              <p className="mt-0.5 text-[11px] font-semibold text-[#8EB0EC]">
                                {game.provider}
                              </p>
                              <p className="mt-1.5 text-[11px] leading-snug text-[#B8BDC8]">
                                {game.description}
                              </p>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex flex-wrap items-center gap-4">
                    <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#8EB0EC]">
                      <input
                        type="checkbox"
                        checked={includeNpcs}
                        onChange={(e) => setIncludeNpcs(e.target.checked)}
                        className="h-4 w-4 accent-[#3D67B5]"
                      />
                      Sertakan NPC &amp; karakter non-playable
                    </label>
                    {(() => {
                      const activeGame = GAME_SOURCES.find(
                        (g) => g.id === selectedGame
                      );
                      return activeGame?.variantLabel ? (
                        <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[#B8BDC8]">
                          <input
                            type="checkbox"
                            checked={includeVariants}
                            onChange={(e) =>
                              setIncludeVariants(e.target.checked)
                            }
                            className="h-4 w-4 accent-[#CFA861]"
                          />
                          {activeGame.variantLabel}
                        </label>
                      ) : null;
                    })()}
                  </div>

                  <button
                    type="submit"
                    disabled={fetching}
                    className="min-h-[46px] shrink-0 rounded-lg bg-[#CFA861] px-6 text-sm font-bold text-[#121318] transition-colors hover:bg-[#DFBF7D] disabled:opacity-55"
                  >
                    {fetching
                      ? "Menarik Data Game..."
                      : `Tarik Preview ${
                          GAME_SOURCES.find((g) => g.id === selectedGame)
                            ?.label ?? "Game"
                        }`}
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="flex flex-col gap-2.5 sm:flex-row">
                  {sourceMode === "franchise" ? (
                    <div className="relative flex-1">
                      <label htmlFor="import-series-input" className="sr-only">
                        Nama Series atau Franchise
                      </label>
                      <SearchGlassIcon className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#949BA8]" />
                      <input
                        id="import-series-input"
                        type="text"
                        value={franchiseQuery}
                        onChange={(e) => setFranchiseQuery(e.target.value)}
                        placeholder="Ketik judul anime: misal Frieren, Jujutsu Kaisen, One Piece, Solo Leveling..."
                        className="min-h-[46px] w-full rounded-lg border border-[#2B303C] bg-[#111318] pl-11 pr-4 text-sm text-[#ECEAE4] placeholder:text-[#949BA8] focus:border-[#5682D4] focus:outline-none"
                      />
                    </div>
                  ) : (
                    <div className="flex flex-1 items-center gap-3 rounded-lg border border-[#2B303C] bg-[#111318] px-4">
                      <label
                        htmlFor="import-page-input"
                        className="text-xs font-semibold text-[#B8BDC8]"
                      >
                        Halaman Top 50 AniList
                      </label>
                      <input
                        id="import-page-input"
                        type="number"
                        min={1}
                        max={300}
                        value={topPage}
                        onChange={(e) =>
                          setTopPage(
                            Math.min(300, Math.max(1, Number(e.target.value) || 1))
                          )
                        }
                        className="min-h-[46px] w-24 bg-transparent text-sm font-bold tabular-nums text-[#CFA861] focus:outline-none"
                      />
                    </div>
                  )}

                  <select
                    aria-label="Kategori import"
                    value={category}
                    onChange={(e) =>
                      setCategory(e.target.value as CategoryId | "auto")
                    }
                    className="min-h-[46px] w-full min-w-0 rounded-lg border border-[#2B303C] bg-[#111318] px-4 text-xs font-semibold text-[#ECEAE4] focus:border-[#5682D4] focus:outline-none sm:w-auto"
                  >
                    <option value="auto">Kategori: Deteksi Otomatis</option>
                    <option value="anime-japan">Anime &amp; Kultur Jepang</option>
                    <option value="game-anime">Game Anime Style</option>
                    <option value="vtuber">Streamer / VTuber</option>
                  </select>

                  <button
                    type="submit"
                    disabled={fetching || autoSyncing}
                    className="min-h-[46px] shrink-0 rounded-lg bg-[#CFA861] px-6 text-sm font-bold text-[#121318] transition-colors hover:bg-[#DFBF7D] disabled:opacity-55"
                  >
                    {fetching
                      ? "Menarik Preview..."
                      : sourceMode === "franchise"
                        ? "Tarik Preview Series"
                        : `Tarik Top 50 · Hal. ${topPage}`}
                  </button>
                </div>

                {sourceMode === "top" ? (
                  <div className="rounded-xl border border-[#3D67B5] bg-[#111318] p-4">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <p className="font-display text-sm font-bold text-[#8EB0EC]">
                          Tarik Semua Karakter AniList Otomatis
                        </p>
                        <p className="mt-0.5 text-xs text-[#B8BDC8]">
                          Berjalan halaman demi halaman tanpa henti, otomatis
                          melewati karakter yang sudah ada di database dan
                          menyesuaikan jeda jika terkena rate limit.
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        {autoSyncing ? (
                          <button
                            type="button"
                            onClick={handleStopAutoSyncAniList}
                            className="min-h-[44px] rounded-lg border border-[#6E3843] bg-[#331F25] px-5 text-xs font-semibold text-[#E68A95] transition-colors hover:bg-[#442830]"
                          >
                            Berhenti
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={!isLiveMode || fetching}
                            onClick={handleStartAutoSyncAniList}
                            className="min-h-[44px] rounded-lg bg-[#3D67B5] px-5 text-xs font-semibold text-white transition-colors hover:bg-[#4974C4] disabled:opacity-50"
                          >
                            Tarik Semua AniList
                          </button>
                        )}
                      </div>
                    </div>

                    {autoSyncStats ? (
                      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-[#252B3B] pt-3 text-xs tabular-nums">
                        <span className="font-semibold text-[#ECEAE4]">
                          {autoSyncStats.statusText}
                        </span>
                        <span className="font-semibold text-[#8EB0EC]">
                          +{autoSyncStats.totalInserted} baru
                        </span>
                        <span className="text-[#949BA8]">
                          {autoSyncStats.totalSkipped} duplikat dilewati
                        </span>
                        <span className="text-[#CFA861]">
                          {autoSyncStats.pagesDone} halaman selesai
                        </span>
                      </div>
                    ) : null}
                  </div>
                ) : null}

                {sourceMode === "franchise" ? (
                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[#B8BDC8]">
                    <input
                      type="checkbox"
                      checked={includeBackground}
                      onChange={(e) => setIncludeBackground(e.target.checked)}
                      className="h-4 w-4 accent-[#3D67B5]"
                    />
                    Sertakan karakter figuran / background dari series ini
                  </label>
                ) : null}
              </>
            )}
          </form>

          {errorMsg ? (
            <p
              role="alert"
              className="mt-4 rounded-lg border border-[#6E3843] bg-[#331F25] px-4 py-2.5 text-xs font-semibold text-[#E68A95]"
            >
              {errorMsg}
            </p>
          ) : null}

          {resultNotice ? (
            <p
              role="status"
              className="mt-4 inline-flex items-center gap-2 rounded-lg border border-[#3D67B5] bg-[#1F232C] px-4 py-2.5 text-xs font-semibold text-[#8EB0EC]"
            >
              <CheckSealIcon className="h-4 w-4 shrink-0" />
              {resultNotice}
            </p>
          ) : null}
        </section>

        {/* Step 2: Staging Review & Selective Commit */}
        {stagedList.length > 0 ? (
          <section className="space-y-4">
            {/* Responsive Action & Filter Bar */}
            <div className="flex flex-col gap-3 rounded-xl border border-[#2B303C] bg-[#181B22] p-4 lg:sticky lg:top-[calc(var(--demo-nav-h,0px)+72px)] lg:z-30 lg:flex-row lg:items-center lg:justify-between">
              <div className="space-y-1">
                <p className="font-display text-lg font-bold text-[#ECEAE4]">
                  {batchLabel}
                </p>
                {summary ? (
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold tabular-nums">
                    <span className="rounded-md border border-[#2B303C] bg-[#111318] px-2.5 py-0.5 text-[#ECEAE4]">
                      Ditarik: {summary.fetched}
                    </span>
                    <span className="rounded-md border border-[#3D67B5] bg-[#1F232C] px-2.5 py-0.5 text-[#8EB0EC]">
                      Baru: {summary.newCount}
                    </span>
                    {summary.disambiguateCount > 0 ? (
                      <span className="rounded-md border border-[#5E4E2E] bg-[#2B2418] px-2.5 py-0.5 text-[#CFA861]">
                        Beda Series: {summary.disambiguateCount}
                      </span>
                    ) : null}
                    <span className="rounded-md border border-[#2B303C] bg-[#111318] px-2.5 py-0.5 text-[#949BA8]">
                      Sudah di DB: {summary.duplicateCount}
                    </span>
                  </div>
                ) : null}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="search"
                  aria-label="Filter hasil preview"
                  value={filterText}
                  onChange={(e) => setFilterText(e.target.value)}
                  placeholder="Filter nama di preview..."
                  className="min-h-[40px] w-full min-w-0 rounded-lg border border-[#2B303C] bg-[#111318] px-3.5 text-xs text-[#ECEAE4] placeholder:text-[#949BA8] focus:border-[#5682D4] focus:outline-none sm:w-44"
                />
                <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-lg border border-[#2B303C] bg-[#111318] px-3 text-xs font-semibold text-[#B8BDC8]">
                  <input
                    type="checkbox"
                    checked={hideDuplicates}
                    onChange={(e) => setHideDuplicates(e.target.checked)}
                    className="h-3.5 w-3.5 accent-[#CFA861]"
                  />
                  Hanya Baru
                </label>
                <button
                  type="button"
                  onClick={selectAllNew}
                  className="min-h-[40px] rounded-lg border border-[#2B303C] bg-[#111318] px-3.5 text-xs font-semibold text-[#ECEAE4] hover:border-[#4A5366]"
                >
                  Pilih Semua Baru
                </button>
                <button
                  type="button"
                  onClick={clearSelection}
                  className="min-h-[40px] rounded-lg border border-[#2B303C] bg-[#111318] px-3.5 text-xs font-semibold text-[#B8BDC8] hover:text-[#ECEAE4]"
                >
                  Batal Pilih
                </button>
                <button
                  type="button"
                  disabled={committing || selectedIds.size === 0}
                  onClick={handleCommitSelected}
                  className="min-h-[42px] rounded-lg bg-[#3D67B5] px-5 text-xs font-semibold text-white hover:bg-[#4974C4] disabled:opacity-45"
                >
                  {committing
                    ? commitProgress || "Menyimpan ke database..."
                    : `Simpan ${selectedIds.size} Terpilih ke Database`}
                </button>
              </div>
            </div>

            {/* Staging Character Grid */}
            {visibleItems.length === 0 ? (
              <div className="rounded-xl border border-[#2B303C] bg-[#181B22] p-8 text-center text-sm text-[#B8BDC8]">
                Tidak ada karakter yang cocok dengan filter preview saat ini.
              </div>
            ) : (
              <div className="flex flex-wrap gap-3">
                {visibleItems.map((item) => {
                  const isDup = item.importStatus === "duplicate";
                  const isDisambig = item.importStatus === "disambiguate";
                  const isSelected = selectedIds.has(item.id);

                  return (
                    <button
                      key={item.id}
                      type="button"
                      disabled={isDup}
                      aria-pressed={isSelected}
                      onClick={() => toggleSelect(item)}
                      className={`group flex w-full min-w-0 items-start gap-3 rounded-xl border p-3 text-left transition-colors sm:w-[calc(50%-0.375rem)] lg:w-[calc(33.333%-0.5rem)] ${
                        isDup
                          ? "cursor-not-allowed border-[#252B3B] bg-[#111318] opacity-55"
                          : isSelected
                            ? "border-[#3D67B5] bg-[#1F232C]"
                            : "border-[#2B303C] bg-[#181B22] hover:border-[#4A5366] hover:bg-[#1F232C]"
                      }`}
                    >
                      <CharacterThumb character={item} size="md" />
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-start justify-between gap-2">
                          <span className="truncate font-display text-sm font-bold text-[#ECEAE4]">
                            {item.name}
                          </span>
                          <span
                            className={`shrink-0 rounded-md px-2 py-0.5 text-[10px] font-bold ${
                              isDup
                                ? "border border-[#2B303C] bg-[#181B22] text-[#949BA8]"
                                : isDisambig
                                  ? "bg-[#CFA861] text-[#121318]"
                                  : isSelected
                                    ? "bg-[#3D67B5] text-white"
                                    : "border border-[#2B303C] bg-[#111318] text-[#ECEAE4]"
                            }`}
                          >
                            {isDup
                              ? "Sudah di DB"
                              : isDisambig
                                ? "Nama Sama"
                                : isSelected
                                  ? "Dipilih"
                                  : "Baru"}
                          </span>
                        </div>

                        <p className="truncate text-[11px] text-[#B8BDC8]">
                          {item.origin} · {item.mediaType} · RT{" "}
                          {item.previewRating}
                        </p>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {item.role ? (
                            <span className="rounded bg-[#111318] px-1.5 py-0.5 text-[10px] font-semibold text-[#B8BDC8]">
                              {item.role}
                            </span>
                          ) : null}
                          {item.statusReason ? (
                            <span className="truncate text-[10px] font-semibold text-[#CFA861]">
                              {item.statusReason}
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        ) : (
          <section className="rounded-xl border border-[#2B303C] bg-[#181B22] p-10 text-center">
            <p className="font-display text-xl font-bold text-[#ECEAE4]">
              Siap Menarik Preview Karakter
            </p>
            <p className="mx-auto mt-2 max-w-lg text-xs leading-relaxed text-[#B8BDC8]">
              Ketik nama anime atau game di atas lalu klik{" "}
              <strong className="text-[#CFA861]">Tarik Preview Series</strong>.
              Semua karakter utama &amp; pendukung akan muncul di sini dulu:
              karakter yang sudah ada di database otomatis ditandai dan dikunci agar
              nol duplikat.
            </p>
          </section>
        )}
      </main>
    </div>
  );
}
