"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  PREVIEW_CHARACTERS,
  PREVIEW_LEADERBOARD,
  type CategoryId,
  type MediaType,
  type PreviewCharacter,
} from "@/data/preview-data";
import { sanitizeBannerUrl } from "@/lib/safe-bbcode-parser";
import {
  getCombinedCatalog,
  getDefaultPersistedState,
  loadPersistedState,
  savePersistedState,
  slugifyUsername,
  type PersistedAppState,
} from "@/lib/preview-store";
import {
  CheckSealIcon,
  SearchGlassIcon,
  ToriiCrestIcon,
} from "./Icons";
import { CharacterThumb, RevealedIdentityCard } from "./StudentTarotCard";
import { ThemeBackdrop } from "./ThemeBackdrop";

interface AdminCurrentUser {
  id: string;
  discordId: string | null;
  usernameSlug: string;
  nickname: string;
  role: "USER" | "SUPER_ADMIN";
}

interface LiveManagedUser {
  id: string;
  discordId: string | null;
  usernameSlug: string;
  nickname: string;
  sigilId: string;
  role: string;
  grantedTitle: string;
  wins: number;
  points: number;
}

interface AdminPanelProps {
  envStatus: {
    hasDatabaseUrl: boolean;
    hasDiscordAuth: boolean;
    superAdminCount: number;
  };
  currentUser: AdminCurrentUser | null;
}

export default function AdminPanel({
  envStatus,
  currentUser,
}: AdminPanelProps) {
  const isLiveMode = envStatus.hasDatabaseUrl;
  const isAuthorized = !isLiveMode || currentUser?.role === "SUPER_ADMIN";

  const [appState, setAppState] = useState<PersistedAppState>(
    getDefaultPersistedState
  );
  const [hydrated, setHydrated] = useState(false);
  const [activeTab, setActiveTab] = useState<"titles" | "catalog" | "stats">("titles");

  // Admin telemetry stats state
  const [adminStats, setAdminStats] = useState<{
    overview: {
      activeRooms: number;
      finishedRooms: number;
      totalUsers: number;
      totalCharacters: number;
      totalAttempts: number;
      totalSolves: number;
      totalForfeits: number;
      openTournaments: number;
    };
    mostSolved: Array<{
      id: string;
      name: string;
      origin: string;
      attempts: number;
      solves: number;
      solveRate: number;
      tier: string;
    }>;
    hardestCharacters: Array<{
      id: string;
      name: string;
      origin: string;
      attempts: number;
      solves: number;
      solveRate: number;
      tier: string;
    }>;
  } | null>(null);
  const [statsLoading, setStatsLoading] = useState(false);
  const [statsError, setStatsError] = useState("");

  // Live Neon data state
  const [liveUsers, setLiveUsers] = useState<LiveManagedUser[]>([]);
  const [liveCatalog, setLiveCatalog] = useState<PreviewCharacter[]>([]);
  const [liveTotalCharacters, setLiveTotalCharacters] = useState(0);
  const [catalogSearch, setCatalogSearch] = useState("");
  const [selectedUserId, setSelectedUserId] = useState("");
  const [liveBusy, setLiveBusy] = useState(false);

  // Title manager state
  const [selectedSlug, setSelectedSlug] = useState("sensei");
  const [titleInput, setTitleInput] = useState("");
  const [titleNotice, setTitleNotice] = useState("");

  // Live AniList search state
  const [aniQuery, setAniQuery] = useState("");
  const [aniResults, setAniResults] = useState<PreviewCharacter[]>([]);
  const [aniLoading, setAniLoading] = useState(false);
  const [aniError, setAniError] = useState("");
  const [catalogNotice, setCatalogNotice] = useState("");

  // Manual DB character form (for Game Anime Style / VTuber / Meme)
  const [newName, setNewName] = useState("");
  const [newOrigin, setNewOrigin] = useState("");
  const [newMediaType, setNewMediaType] = useState<MediaType>("Game");
  const [newRating, setNewRating] = useState("90");
  const [newImageUrl, setNewImageUrl] = useState("");
  const [newAliases, setNewAliases] = useState("");
  const [newTraits, setNewTraits] = useState("");
  const [newFact, setNewFact] = useState("");
  const [manualError, setManualError] = useState("");

  useEffect(() => {
    const loaded = loadPersistedState();
    setAppState(loaded);

    if (!isLiveMode) {
      const currentSlug = slugifyUsername(loaded.nickname);
      setSelectedSlug(currentSlug);
      setTitleInput(
        loaded.grantedTitlesBySlug[currentSlug] ?? loaded.profileConfig.customTitle
      );
      setHydrated(true);
      return;
    }

    if (!isAuthorized) {
      setHydrated(true);
      return;
    }

    let cancelled = false;
    async function loadLiveAdminData() {
      try {
        const usersRes = await fetch("/api/admin/users", { cache: "no-store" });
        if (!cancelled && usersRes.ok) {
          const uData = (await usersRes.json()) as {
            users?: LiveManagedUser[];
          };
          const list = uData.users ?? [];
          setLiveUsers(list);
          if (list.length > 0) {
            setSelectedUserId(list[0].id);
            setSelectedSlug(list[0].usernameSlug);
            setTitleInput(list[0].grantedTitle);
          }
        }
      } finally {
        if (!cancelled) setHydrated(true);
      }
    }

    loadLiveAdminData();
    return () => {
      cancelled = true;
    };
  }, [isLiveMode, isAuthorized]);

  // Live search inside Admin Neon catalog — only runs while the Catalog tab is active (avoids 2x mount queries on Titles tab)
  useEffect(() => {
    if (!isLiveMode || !isAuthorized || !hydrated || activeTab !== "catalog") {
      return;
    }
    const trimmed = catalogSearch.trim();
    if (trimmed.length === 1 && /^[\x00-\x7F]$/.test(trimmed)) return;
    let cancelled = false;
    const delay = trimmed ? 300 : 0;
    const timer = window.setTimeout(() => {
      const params = new URLSearchParams();
      if (trimmed) params.set("search", trimmed);
      params.set("limit", "30");
      fetch(`/api/characters?${params.toString()}`, { cache: "no-store" })
        .then((r) => r.json())
        .then(
          (data: {
            characters?: PreviewCharacter[];
            totalInDatabase?: number;
          }) => {
            if (cancelled) return;
            setLiveCatalog(data.characters ?? []);
            if (typeof data.totalInDatabase === "number") {
              setLiveTotalCharacters(data.totalInDatabase);
            }
          }
        )
        .catch(() => {});
    }, delay);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [isLiveMode, isAuthorized, hydrated, activeTab, catalogSearch]);

  const [statsRefreshNonce, setStatsRefreshNonce] = useState(0);

  useEffect(() => {
    if (activeTab !== "stats" || !isLiveMode || !isAuthorized) return;
    if (adminStats && statsRefreshNonce === 0) return;
    let cancelled = false;
    setStatsLoading(true);
    setStatsError("");
    fetch("/api/admin/stats", { cache: "no-store" })
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok) throw new Error(json.error ?? "Gagal memuat statistik.");
        if (!cancelled) setAdminStats(json);
      })
      .catch((err) => {
        if (!cancelled) {
          setStatsError(
            err instanceof Error ? err.message : "Gagal memuat statistik."
          );
        }
      })
      .finally(() => {
        if (!cancelled) setStatsLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, isLiveMode, isAuthorized, statsRefreshNonce]);

  const currentUserSlug = isLiveMode
    ? currentUser?.usernameSlug || "sensei"
    : slugifyUsername(appState.nickname);

  const managedUsers = isLiveMode
    ? liveUsers.map((u) => ({
        id: u.id,
        slug: u.usernameSlug,
        name: u.nickname,
        role: `${u.role} · ${u.points} pt`,
        grantedTitle: u.grantedTitle,
      }))
    : [
        {
          id: currentUserSlug,
          slug: currentUserSlug,
          name: `${appState.nickname} (Kamu)`,
          role: "Aktif di Browser",
          grantedTitle: appState.grantedTitlesBySlug[currentUserSlug] ?? "",
        },
        ...PREVIEW_LEADERBOARD.map((row) => {
          const clean = row.name.replace(/\s*\(Contoh\)$/i, "");
          const s = slugifyUsername(clean);
          return {
            id: s,
            slug: s,
            name: clean,
            role: `Leaderboard #${row.rank}`,
            grantedTitle: appState.grantedTitlesBySlug[s] ?? "",
          };
        }),
      ];

  const starterIdSet = new Set(PREVIEW_CHARACTERS.map((c) => c.id));
  const combinedCatalog = isLiveMode
    ? liveCatalog
    : getCombinedCatalog(appState.customCatalog);
  const customOnlyCatalog = isLiveMode
    ? liveCatalog.filter((c) => !starterIdSet.has(c.id))
    : appState.customCatalog;

  function persistNext(next: PersistedAppState) {
    setAppState(next);
    savePersistedState(next);
  }

  function handleSelectUser(userId: string, slug: string, currentTitle: string) {
    setSelectedUserId(userId);
    setSelectedSlug(slug);
    setTitleInput(currentTitle);
    setTitleNotice("");
  }

  async function handleSaveTitle(event: React.FormEvent) {
    event.preventDefault();
    const cleaned = titleInput.trim();

    if (isLiveMode) {
      if (!selectedUserId) return;
      setLiveBusy(true);
      try {
        const res = await fetch("/api/admin/users", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            userId: selectedUserId,
            grantedTitle: cleaned,
          }),
        });
        const data = (await res.json()) as { error?: string };
        if (!res.ok) {
          setTitleNotice(data.error ?? "Gagal memperbarui gelar di database.");
          return;
        }
        setLiveUsers((prev) =>
          prev.map((u) =>
            u.id === selectedUserId ? { ...u, grantedTitle: cleaned } : u
          )
        );
        setTitleNotice(
          cleaned
            ? `Gelar "${cleaned}" tersimpan untuk /u/${selectedSlug}.`
            : `Gelar khusus untuk /u/${selectedSlug} telah dicabut.`
        );
      } finally {
        setLiveBusy(false);
      }
      return;
    }

    const nextTitles = { ...appState.grantedTitlesBySlug };
    if (cleaned) {
      nextTitles[selectedSlug] = cleaned;
    } else {
      delete nextTitles[selectedSlug];
    }

    const nextState: PersistedAppState = {
      ...appState,
      grantedTitlesBySlug: nextTitles,
      profileConfig:
        selectedSlug === currentUserSlug
          ? { ...appState.profileConfig, customTitle: cleaned }
          : appState.profileConfig,
    };

    persistNext(nextState);
    setTitleNotice(
      cleaned
        ? `Gelar "${cleaned}" berhasil diberikan ke /u/${selectedSlug}.`
        : `Gelar khusus untuk /u/${selectedSlug} telah dicabut.`
    );
  }

  async function handleSearchAniList(event: React.FormEvent) {
    event.preventDefault();
    if (aniQuery.trim().length < 2) {
      setAniError("Masukkan minimal 2 huruf nama karakter anime.");
      return;
    }
    setAniError("");
    setAniLoading(true);
    try {
      const res = await fetch(
        `/api/characters/anilist?search=${encodeURIComponent(aniQuery.trim())}`
      );
      const data = (await res.json()) as {
        results?: PreviewCharacter[];
        error?: string;
      };
      if (!res.ok) {
        setAniError(data.error ?? "Gagal mengambil data dari AniList.");
        setAniResults([]);
      } else {
        setAniResults(data.results ?? []);
        if ((data.results ?? []).length === 0) {
          setAniError(`Tidak ada hasil di AniList untuk "${aniQuery.trim()}".`);
        }
      }
    } catch {
      setAniError("Koneksi ke endpoint AniList gagal.");
    } finally {
      setAniLoading(false);
    }
  }

  async function handleAddCharacterToCatalog(
    char: PreviewCharacter
  ): Promise<boolean> {
    const exists = combinedCatalog.some((c) => c.id === char.id);
    if (exists) {
      setCatalogNotice(`"${char.name}" sudah ada di katalog.`);
      return false;
    }

    if (isLiveMode) {
      setLiveBusy(true);
      try {
        const res = await fetch("/api/characters", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...char,
            rating: char.previewRating,
            source: char.id.startsWith("anilist-") ? "anilist" : "admin",
          }),
        });
        const data = (await res.json()) as {
          character?: PreviewCharacter;
          error?: string;
        };
        if (!res.ok) {
          setCatalogNotice(
            data.error ?? "Gagal menyimpan karakter ke database."
          );
          return false;
        }
        const savedChar = data.character ?? char;
        setLiveCatalog((prev) => [
          savedChar,
          ...prev.filter((c) => c.id !== savedChar.id),
        ]);
        setLiveTotalCharacters((prev) => prev + 1);
        setCatalogNotice(
          `"${savedChar.name}" (${savedChar.origin}) tersimpan permanen di database.`
        );
        return true;
      } finally {
        setLiveBusy(false);
      }
    }

    const nextState: PersistedAppState = {
      ...appState,
      customCatalog: [char, ...appState.customCatalog],
    };
    persistNext(nextState);
    setCatalogNotice(
      `"${char.name}" (${char.origin}) ditambahkan ke katalog database.`
    );
    return true;
  }

  async function handleRemoveCustomCharacter(id: string) {
    if (isLiveMode) {
      setLiveBusy(true);
      try {
        const res = await fetch(`/api/characters/${encodeURIComponent(id)}`, {
          method: "DELETE",
        });
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        if (res.ok) {
          setLiveCatalog((prev) => prev.filter((c) => c.id !== id));
          setLiveTotalCharacters((prev) => Math.max(0, prev - 1));
          setCatalogNotice("Karakter dihapus dari database.");
        } else {
          setCatalogNotice(
            data.error ?? "Gagal menghapus karakter dari database."
          );
        }
      } finally {
        setLiveBusy(false);
      }
      return;
    }

    const nextState: PersistedAppState = {
      ...appState,
      customCatalog: appState.customCatalog.filter((c) => c.id !== id),
    };
    persistNext(nextState);
    setCatalogNotice("Karakter tambahan dihapus dari katalog lokal.");
  }

  async function handleCreateManualCharacter(event: React.FormEvent) {
    event.preventDefault();
    if (!newName.trim() || !newOrigin.trim()) {
      setManualError("Nama karakter dan asal series wajib diisi.");
      return;
    }
    const safeUrl = newImageUrl.trim()
      ? sanitizeBannerUrl(newImageUrl)
      : null;
    if (newImageUrl.trim() && !safeUrl) {
      setManualError("URL gambar portrait harus diawali https:// yang valid.");
      return;
    }

    const catMap: Record<MediaType, { id: CategoryId; label: string }> = {
      Game: { id: "game-anime", label: "Game Anime Style" },
      Streamer: { id: "vtuber", label: "Streamer / VTuber" },
      Meme: { id: "meme-anime", label: "Meme Anime" },
      Anime: { id: "anime-japan", label: "Anime & Kultur Jepang" },
    };

    const parsedRating = Math.min(
      99,
      Math.max(50, Number.parseInt(newRating, 10) || 85)
    );

    const created: PreviewCharacter = {
      id: `admin-${Date.now()}`,
      name: newName.trim(),
      aliases: newAliases
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      origin: newOrigin.trim(),
      mediaType: newMediaType,
      category: catMap[newMediaType].id,
      categoryLabel: catMap[newMediaType].label,
      kanjiMark: newName.trim().charAt(0).toUpperCase(),
      traits: newTraits
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 3),
      factSheet:
        newFact.trim() || `${newName.trim()} dari ${newOrigin.trim()}.`,
      crestTone: "#CFA861",
      previewRating: parsedRating,
      imageUrl: safeUrl ?? undefined,
    };

    if (created.traits.length === 0) {
      created.traits = [newMediaType, newOrigin.trim()];
    }

    setManualError("");
    const saved = await handleAddCharacterToCatalog(created);
    if (saved) {
      setNewName("");
      setNewOrigin("");
      setNewImageUrl("");
      setNewAliases("");
      setNewTraits("");
      setNewFact("");
    }
  }

  return (
    <div className="relative min-h-screen bg-[#0D1019] text-[#ECEAE4]">
      <ThemeBackdrop themeId="matte" />

      <header className="sticky top-[var(--demo-nav-h,0px)] z-40 border-b border-[#252B3B] bg-[#0D1019]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Link
            href="/"
            className="flex min-h-[44px] items-center gap-2.5 pr-2 transition-opacity hover:opacity-85"
          >
            <ToriiCrestIcon className="h-8 w-8" />
            <span>
              <span className="block font-display text-sm font-bold leading-tight tracking-tight text-[#ECEAE4]">
                Isekai University
              </span>
              <span className="block text-[11px] font-semibold text-[#E68A95]">
                Panel Super Admin
              </span>
            </span>
          </Link>

          <nav className="flex flex-wrap items-center gap-5" aria-label="Navigasi admin">
            <Link href="/admin/import" className="ui-nav-link">
              Bulk Import
            </Link>
            <Link href={`/u/${currentUserSlug}`} className="ui-nav-link">
              Profil Saya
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
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div>
            <p className="text-xs font-semibold text-[#8EB0EC]">
              Operasi Database &amp; Turnamen
            </p>
            <h1 className="font-display text-3xl font-bold tracking-tight text-[#ECEAE4] sm:text-4xl">
              Konsol <span className="text-[#CFA861]">Super Admin</span>
            </h1>
            <p className="mt-1 text-sm text-[#B8BDC8]">
              Kelola gelar kompetitif pemain (Custom Title), database katalog lintas API, dan telemetri kesulitan kartu.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Menu Super Admin"
            className="inline-flex flex-wrap rounded-lg border border-[#2B303C] bg-[#111318] p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "titles"}
              onClick={() => setActiveTab("titles")}
              className={`min-h-[40px] rounded-md px-4 text-xs font-semibold transition-colors ${
                activeTab === "titles"
                  ? "bg-[#3D67B5] text-white"
                  : "text-[#B8BDC8] hover:text-[#ECEAE4]"
              }`}
            >
              Custom Title
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "catalog"}
              onClick={() => setActiveTab("catalog")}
              className={`min-h-[40px] rounded-md px-4 text-xs font-semibold transition-colors ${
                activeTab === "catalog"
                  ? "bg-[#3D67B5] text-white"
                  : "text-[#B8BDC8] hover:text-[#ECEAE4]"
              }`}
            >
              Katalog &amp; AniList
              {!isLiveMode || liveTotalCharacters > 0 ? (
                <span className="ml-1 rounded-sm bg-[#181B22] px-2 py-0.5 text-[10px] tabular-nums text-[#ECEAE4]">
                  {isLiveMode ? liveTotalCharacters : combinedCatalog.length}
                </span>
              ) : null}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "stats"}
              onClick={() => setActiveTab("stats")}
              className={`min-h-[40px] rounded-md px-4 text-xs font-semibold transition-colors ${
                activeTab === "stats"
                  ? "bg-[#3D67B5] text-white"
                  : "text-[#B8BDC8] hover:text-[#ECEAE4]"
              }`}
            >
              Telemetri
            </button>
          </div>
        </div>

        {/* Backend Readiness Strip */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#2B303C] bg-[#181B22] px-5 py-3.5 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <span
              className={`rounded-md border px-2.5 py-1 font-semibold ${
                envStatus.hasDatabaseUrl
                  ? "border-[#3D67B5] bg-[#1F232C] text-[#8EB0EC]"
                  : "border-[#5E4E2E] bg-[#2B2418] text-[#CFA861]"
              }`}
            >
              Database:{" "}
              {envStatus.hasDatabaseUrl ? "Terhubung" : "Mode Preview Lokal"}
            </span>
            <span
              className={`rounded-md border px-2.5 py-1 font-semibold ${
                envStatus.hasDiscordAuth
                  ? "border-[#3D67B5] bg-[#1F232C] text-[#8EB0EC]"
                  : "border-[#2B303C] bg-[#111318] text-[#B8BDC8]"
              }`}
            >
              Discord OAuth:{" "}
              {envStatus.hasDiscordAuth ? "Aktif" : "Menunggu ENV"}
            </span>
            <span className="rounded-md border border-[#2B303C] bg-[#111318] px-2.5 py-1 font-semibold tabular-nums text-[#B8BDC8]">
              Super Admin IDs: {envStatus.superAdminCount}
            </span>
          </div>
          <span className="text-[#949BA8]">
            Skema SQL siap di <code>db/schema.sql</code>
          </span>
        </div>

        {!isAuthorized ? (
          <section className="mx-auto max-w-xl rounded-xl border border-[#2B303C] bg-[#181B22] p-8 text-center">
            <h2 className="font-display text-2xl font-bold text-[#ECEAE4]">
              Akses Khusus Super Admin
            </h2>
            {currentUser ? (
              <div className="mt-3 space-y-2 text-sm text-[#B8BDC8]">
                <p>
                  Kamu sedang login sebagai{" "}
                  <strong className="text-[#ECEAE4]">
                    {currentUser.nickname}
                  </strong>{" "}
                  (role: <code>{currentUser.role}</code>).
                </p>
                <p className="text-xs">
                  Discord ID kamu:{" "}
                  <code className="rounded bg-[#111318] px-2 py-0.5 text-[#CFA861]">
                    {currentUser.discordId ?? "-"}
                  </code>
                  . Pastikan ID ini sudah dimasukkan ke Environment Variable{" "}
                  <code>SUPER_ADMIN_DISCORD_IDS</code> di Vercel lalu login
                  ulang via Discord.
                </p>
                <div className="flex flex-wrap justify-center gap-2 pt-3">
                  <a
                    href="/api/auth/discord"
                    className="inline-flex min-h-[44px] items-center rounded-lg bg-[#3D67B5] px-5 text-xs font-semibold text-white hover:bg-[#4974C4]"
                  >
                    Login Ulang Discord
                  </a>
                  <Link
                    href="/"
                    className="inline-flex min-h-[44px] items-center rounded-lg border border-[#2B303C] bg-[#111318] px-5 text-xs font-semibold text-[#ECEAE4]"
                  >
                    Kembali ke Beranda
                  </Link>
                </div>
              </div>
            ) : (
              <div className="mt-3 space-y-4 text-sm text-[#B8BDC8]">
                <p>
                  Database aktif. Silakan login menggunakan akun
                  Discord yang terdaftar di <code>SUPER_ADMIN_DISCORD_IDS</code>{" "}
                  untuk membuka konsol ini.
                </p>
                <a
                  href="/api/auth/discord"
                  className="inline-flex min-h-[46px] items-center rounded-lg bg-[#3D67B5] px-6 text-sm font-semibold text-white hover:bg-[#4974C4]"
                >
                  Login Discord Super Admin
                </a>
              </div>
            )}
          </section>
        ) : !hydrated ? (
          <p className="text-sm text-[#B8BDC8]">Memuat data konsol...</p>
        ) : activeTab === "stats" ? (
          <section className="space-y-6">
            {!isLiveMode ? (
              <div className="rounded-xl border border-[#2B303C] bg-[#181B22] p-6 text-center text-sm text-[#B8BDC8]">
                Statistik langsung memerlukan koneksi database aktif.
              </div>
            ) : statsLoading ? (
              <div className="rounded-xl border border-[#2B303C] bg-[#181B22] p-6 text-center text-sm text-[#B8BDC8]">
                Memuat ringkasan aktivitas dan kesulitan kartu...
              </div>
            ) : statsError ? (
              <div className="rounded-xl border border-[#6E3843] bg-[#331F25] p-6 text-center text-sm text-[#E68A95]">
                {statsError}
              </div>
            ) : adminStats ? (
              <>
                <div className="flex items-center justify-end">
                  <button
                    type="button"
                    disabled={statsLoading}
                    onClick={() => setStatsRefreshNonce((n) => n + 1)}
                    className="min-h-[36px] rounded-lg border border-[#2B303C] bg-[#181B22] px-3.5 text-xs font-semibold text-[#8EB0EC] transition-colors hover:border-[#3D67B5] hover:bg-[#1F232C] disabled:opacity-50"
                  >
                    {statsLoading ? "Memuat..." : "Muat Ulang Telemetri"}
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-xl border border-[#2B303C] bg-[#181B22] p-4">
                    <p className="text-xs font-semibold text-[#949BA8]">Room Aktif</p>
                    <p className="mt-1 font-display text-2xl font-bold tabular-nums text-[#8EB0EC]">
                      {adminStats.overview.activeRooms}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#949BA8]">
                      Selesai: {adminStats.overview.finishedRooms}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#2B303C] bg-[#181B22] p-4">
                    <p className="text-xs font-semibold text-[#949BA8]">Total Pemain</p>
                    <p className="mt-1 font-display text-2xl font-bold tabular-nums text-[#ECEAE4]">
                      {adminStats.overview.totalUsers}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#949BA8]">
                      Turnamen Aktif: {adminStats.overview.openTournaments}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#2B303C] bg-[#181B22] p-4">
                    <p className="text-xs font-semibold text-[#949BA8]">Katalog Karakter</p>
                    <p className="mt-1 font-display text-2xl font-bold tabular-nums text-[#CFA861]">
                      {adminStats.overview.totalCharacters}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#949BA8]">
                      Siap dimainkan
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#2B303C] bg-[#181B22] p-4">
                    <p className="text-xs font-semibold text-[#949BA8]">Rekor Tebakan</p>
                    <p className="mt-1 font-display text-2xl font-bold tabular-nums text-[#8EB0EC]">
                      {adminStats.overview.totalSolves}/{adminStats.overview.totalAttempts}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#949BA8]">
                      Menyerah: {adminStats.overview.totalForfeits}
                    </p>
                  </div>
                </div>

                <div className="grid gap-6 lg:grid-cols-2">
                  <div className="rounded-xl border border-[#2B303C] bg-[#181B22] p-5">
                    <h2 className="font-display text-lg font-bold text-[#ECEAE4]">
                      Karakter Paling Sering Terpecahkan
                    </h2>
                    {adminStats.mostSolved.length === 0 ? (
                      <p className="mt-3 text-xs text-[#949BA8]">
                        Belum ada catatan kartu terpecahkan.
                      </p>
                    ) : (
                      <ul className="mt-3 space-y-2">
                        {adminStats.mostSolved.map((row) => (
                          <li
                            key={row.id}
                            className="flex items-center justify-between gap-3 rounded-lg border border-[#252B3B] bg-[#111318] px-3.5 py-2.5 text-xs"
                          >
                            <div className="min-w-0">
                              <div className="truncate font-bold text-[#ECEAE4]">
                                {row.name}
                              </div>
                              <div className="truncate text-[11px] text-[#949BA8]">
                                {row.origin}
                              </div>
                            </div>
                            <span className="shrink-0 rounded-md border border-[#3D67B5] bg-[#1F232C] px-2.5 py-1 font-semibold tabular-nums text-[#8EB0EC]">
                              {row.solves}x · {row.solveRate}%
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="rounded-xl border border-[#2B303C] bg-[#181B22] p-5">
                    <h2 className="font-display text-lg font-bold text-[#ECEAE4]">
                      Kartu Tersulit · Minimal 3 Percobaan
                    </h2>
                    {adminStats.hardestCharacters.length === 0 ? (
                      <p className="mt-3 text-xs text-[#949BA8]">
                        Data kesulitan akan muncul setelah sebuah kartu dimainkan minimal 3 kali.
                      </p>
                    ) : (
                      <ul className="mt-3 space-y-2">
                        {adminStats.hardestCharacters.map((row) => (
                          <li
                            key={row.id}
                            className="flex items-center justify-between gap-3 rounded-lg border border-[#252B3B] bg-[#111318] px-3.5 py-2.5 text-xs"
                          >
                            <div className="min-w-0">
                              <div className="truncate font-bold text-[#ECEAE4]">
                                {row.name}
                              </div>
                              <div className="truncate text-[11px] text-[#949BA8]">
                                {row.origin}
                              </div>
                            </div>
                            <span className="shrink-0 rounded-md border border-[#6E3843] bg-[#331F25] px-2.5 py-1 font-semibold tabular-nums text-[#E68A95]">
                              {row.tier} · {row.solveRate}% dari {row.attempts}x
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              </>
            ) : null}
          </section>
        ) : activeTab === "titles" ? (
          <section className="grid gap-6 lg:grid-cols-12">
            {/* User Directory */}
            <div className="rounded-xl border border-[#2B303C] bg-[#181B22] p-6 lg:col-span-6">
              <h2 className="font-display text-xl font-bold text-[#ECEAE4]">
                Pilih Pemain
              </h2>
              <p className="mt-1 text-xs text-[#B8BDC8]">
                Hanya role <code>SUPER_ADMIN</code> yang dapat memberikan atau
                mencabut gelar khusus pada profil pemain.
              </p>

              {managedUsers.length === 0 ? (
                <p className="mt-4 rounded-lg border border-[#2B303C] bg-[#111318] p-4 text-xs text-[#B8BDC8]">
                  Belum ada pemain yang login via Discord di database.
                </p>
              ) : (
                <ul className="mt-4 space-y-2">
                  {managedUsers.map((user) => {
                    const active = isLiveMode
                      ? selectedUserId === user.id
                      : selectedSlug === user.slug;
                    const title = user.grantedTitle;
                    return (
                      <li key={user.id}>
                        <button
                          type="button"
                          onClick={() =>
                            handleSelectUser(user.id, user.slug, title)
                          }
                          aria-pressed={active}
                          className={`flex w-full items-center justify-between gap-3 rounded-lg border px-4 py-3 text-left transition-colors ${
                            active
                              ? "border-[#CFA861] bg-[#2B2418]"
                              : "border-[#2B303C] bg-[#111318] hover:border-[#4A5366] hover:bg-[#1F232C]"
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm font-bold text-[#ECEAE4]">
                              {user.name}
                            </p>
                            <p className="text-xs text-[#949BA8]">
                              /u/{user.slug} · {user.role}
                            </p>
                          </div>
                          <span
                            className={`shrink-0 rounded-md px-2.5 py-1 text-[11px] font-semibold ${
                              title
                                ? "bg-[#CFA861] text-[#121318]"
                                : "border border-[#2B303C] bg-[#181B22] text-[#B8BDC8]"
                            }`}
                          >
                            {title || "Tanpa Gelar"}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {/* Grant / Revoke Form */}
            <div className="rounded-xl border border-[#2B303C] bg-[#181B22] p-6 lg:col-span-6">
              <h2 className="font-display text-xl font-bold text-[#ECEAE4]">
                Atur Gelar untuk{" "}
                <span className="text-[#CFA861]">/u/{selectedSlug}</span>
              </h2>
              <p className="mt-1 text-xs text-[#B8BDC8]">
                Kosongkan lalu simpan untuk mencabut gelar dari pemain ini.
              </p>

              <form onSubmit={handleSaveTitle} className="mt-5 space-y-4">
                <div>
                  <label
                    htmlFor="admin-grant-title"
                    className="block text-xs font-semibold text-[#B8BDC8]"
                  >
                    Teks Custom Title (Maks 28 karakter)
                  </label>
                  <input
                    id="admin-grant-title"
                    type="text"
                    maxLength={28}
                    value={titleInput}
                    onChange={(e) => setTitleInput(e.target.value)}
                    placeholder="Contoh: Grand Oracle, Juara Musim 1, Sensei Abydos"
                    className="mt-1.5 min-h-[46px] w-full rounded-lg border border-[#2B303C] bg-[#111318] px-4 text-sm text-[#ECEAE4] placeholder:text-[#949BA8] focus:border-[#5682D4] focus:outline-none"
                  />
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {[
                    "Sensei Abydos",
                    "Grand Oracle",
                    "Juara Turnamen",
                    "Founder Isekai",
                  ].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setTitleInput(preset)}
                      className="min-h-[34px] rounded-md border border-[#2B303C] bg-[#111318] px-3 text-xs font-semibold text-[#B8BDC8] transition-colors hover:border-[#CFA861] hover:text-[#CFA861]"
                    >
                      {preset}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap gap-2.5 pt-2">
                  <button
                    type="submit"
                    disabled={liveBusy}
                    className="min-h-[46px] rounded-lg bg-[#CFA861] px-6 text-sm font-bold text-[#121318] transition-colors hover:bg-[#DFBF7D] disabled:opacity-60"
                  >
                    {liveBusy ? "Menyimpan..." : "Simpan Gelar"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setTitleInput("")}
                    className="min-h-[46px] rounded-lg border border-[#6E3843] bg-[#331F25] px-5 text-xs font-semibold text-[#E68A95] transition-colors hover:bg-[#442830]"
                  >
                    Cabut Gelar
                  </button>
                </div>

                {titleNotice ? (
                  <p
                    role="status"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#3D67B5] bg-[#1F232C] px-3.5 py-2 text-xs font-semibold text-[#8EB0EC]"
                  >
                    <CheckSealIcon className="h-4 w-4" />
                    {titleNotice}
                  </p>
                ) : null}
              </form>
            </div>
          </section>
        ) : (
          <section className="space-y-6">
            {catalogNotice ? (
              <p
                role="status"
                className="rounded-lg border border-[#3D67B5] bg-[#1F232C] px-4 py-2.5 text-xs font-semibold text-[#8EB0EC]"
              >
                {catalogNotice}
              </p>
            ) : null}

            {/* Dedicated Bulk Import Studio Callout */}
            {isLiveMode ? (
              <div className="flex flex-col justify-between gap-4 rounded-xl border border-[#2B303C] bg-[#181B22] p-6 sm:flex-row sm:items-center">
                <div>
                  <h2 className="font-display text-xl font-bold text-[#ECEAE4]">
                    Bulk Import &amp; Kurasi{" "}
                    <span className="text-[#8EB0EC]">Halaman Khusus</span>
                  </h2>
                  <p className="mt-1 text-xs text-[#B8BDC8]">
                    Tarik seluruh karakter utama &amp; pendukung dari 1 series atau
                    Top 50 AniList ke layar preview dulu, cek otomatis status
                    duplikat, lalu pilih mana yang mau dimasukkan ke database.
                  </p>
                </div>
                <Link
                  href="/admin/import"
                  className="inline-flex min-h-[46px] shrink-0 items-center justify-center rounded-lg bg-[#3D67B5] px-6 text-sm font-semibold text-white transition-colors hover:bg-[#4974C4]"
                >
                  Buka Bulk Import Studio
                </Link>
              </div>
            ) : null}

            {/* Live AniList GraphQL Import */}
            <div className="rounded-xl border border-[#2B303C] bg-[#181B22] p-6">
              <h2 className="font-display text-xl font-bold text-[#ECEAE4]">
                Import Langsung dari{" "}
                <span className="text-[#8EB0EC]">AniList API</span>
              </h2>
              <p className="mt-1 text-xs text-[#B8BDC8]">
                Menarik karakter anime lengkap dengan foto portrait resmi &amp;
                alias langsung ke katalog kartu.
              </p>

              <form
                onSubmit={handleSearchAniList}
                className="mt-4 flex flex-col gap-2.5 sm:flex-row"
              >
                <div className="relative flex-1">
                  <label htmlFor="anilist-search" className="sr-only">
                    Cari karakter di AniList
                  </label>
                  <SearchGlassIcon className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#949BA8]" />
                  <input
                    id="anilist-search"
                    type="search"
                    value={aniQuery}
                    onChange={(e) => setAniQuery(e.target.value)}
                    placeholder="Cari di AniList: misal Rem, Fern, Makima, Eren..."
                    className="min-h-[46px] w-full rounded-lg border border-[#2B303C] bg-[#111318] pl-11 pr-4 text-sm text-[#ECEAE4] placeholder:text-[#949BA8] focus:border-[#5682D4] focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={aniLoading}
                  className="min-h-[46px] rounded-lg bg-[#3D67B5] px-6 text-sm font-semibold text-white transition-colors hover:bg-[#4974C4] disabled:opacity-60"
                >
                  {aniLoading ? "Mencari..." : "Cari di AniList"}
                </button>
              </form>

              {aniError ? (
                <p role="alert" className="mt-3 text-xs font-semibold text-[#E68A95]">
                  {aniError}
                </p>
              ) : null}

              {aniResults.length > 0 ? (
                <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
                  {aniResults.map((char) => {
                    const alreadyAdded = combinedCatalog.some(
                      (c) => c.id === char.id
                    );
                    return (
                      <div key={char.id} className="flex flex-col items-center gap-2">
                        <RevealedIdentityCard character={char} size="sm" />
                        <button
                          type="button"
                          disabled={alreadyAdded}
                          onClick={() => handleAddCharacterToCatalog(char)}
                          className="min-h-[38px] w-full max-w-[206px] rounded-lg bg-[#CFA861] px-3 text-xs font-bold text-[#121318] disabled:border disabled:border-[#2B303C] disabled:bg-[#111318] disabled:text-[#949BA8]"
                        >
                          {alreadyAdded
                            ? "Sudah di Katalog"
                            : "+ Tambah ke Katalog"}
                        </button>
                      </div>
                    );
                  })}
                </div>
              ) : null}
            </div>

            {/* Manual Add (for Game Anime Style / VTuber / Meme) */}
            <div className="grid gap-6 lg:grid-cols-12">
              <div className="rounded-xl border border-[#2B303C] bg-[#181B22] p-6 lg:col-span-7">
                <h2 className="font-display text-xl font-bold text-[#ECEAE4]">
                  Tambah Karakter Manual (Game / VTuber / Meme)
                </h2>
                <form
                  onSubmit={handleCreateManualCharacter}
                  className="mt-4 space-y-3.5"
                >
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="admin-char-name"
                        className="block text-xs font-semibold text-[#B8BDC8]"
                      >
                        Nama Karakter
                      </label>
                      <input
                        id="admin-char-name"
                        type="text"
                        value={newName}
                        onChange={(e) => setNewName(e.target.value)}
                        placeholder="Contoh: Arona / Vestia Zeta"
                        className="mt-1 min-h-[44px] w-full rounded-lg border border-[#2B303C] bg-[#111318] px-3.5 text-sm text-[#ECEAE4] placeholder:text-[#949BA8] focus:border-[#5682D4] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="admin-char-origin"
                        className="block text-xs font-semibold text-[#B8BDC8]"
                      >
                        Series / Agensi
                      </label>
                      <input
                        id="admin-char-origin"
                        type="text"
                        value={newOrigin}
                        onChange={(e) => setNewOrigin(e.target.value)}
                        placeholder="Contoh: Blue Archive / Hololive ID"
                        className="mt-1 min-h-[44px] w-full rounded-lg border border-[#2B303C] bg-[#111318] px-3.5 text-sm text-[#ECEAE4] placeholder:text-[#949BA8] focus:border-[#5682D4] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="admin-char-media"
                        className="block text-xs font-semibold text-[#B8BDC8]"
                      >
                        Tipe Media
                      </label>
                      <select
                        id="admin-char-media"
                        value={newMediaType}
                        onChange={(e) =>
                          setNewMediaType(e.target.value as MediaType)
                        }
                        className="mt-1 min-h-[44px] w-full rounded-lg border border-[#2B303C] bg-[#111318] px-3.5 text-sm text-[#ECEAE4] focus:border-[#5682D4] focus:outline-none"
                      >
                        <option value="Game">Game Anime Style</option>
                        <option value="Streamer">Streamer / VTuber</option>
                        <option value="Anime">Anime &amp; Kultur Jepang</option>
                      </select>
                    </div>
                    <div>
                      <label
                        htmlFor="admin-char-rating"
                        className="block text-xs font-semibold text-[#B8BDC8]"
                      >
                        Rating (50-99)
                      </label>
                      <input
                        id="admin-char-rating"
                        type="number"
                        min={50}
                        max={99}
                        value={newRating}
                        onChange={(e) => setNewRating(e.target.value)}
                        className="mt-1 min-h-[44px] w-full rounded-lg border border-[#2B303C] bg-[#111318] px-3.5 text-sm text-[#ECEAE4] focus:border-[#5682D4] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="admin-char-img"
                      className="block text-xs font-semibold text-[#B8BDC8]"
                    >
                      Link Gambar Portrait (HTTPS, Opsional)
                    </label>
                    <input
                      id="admin-char-img"
                      type="url"
                      value={newImageUrl}
                      onChange={(e) => setNewImageUrl(e.target.value)}
                      placeholder="https://..."
                      className="mt-1 min-h-[44px] w-full rounded-lg border border-[#2B303C] bg-[#111318] px-3.5 text-sm text-[#ECEAE4] placeholder:text-[#949BA8] focus:border-[#5682D4] focus:outline-none"
                    />
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="admin-char-aliases"
                        className="block text-xs font-semibold text-[#B8BDC8]"
                      >
                        Alias (Pisah koma)
                      </label>
                      <input
                        id="admin-char-aliases"
                        type="text"
                        value={newAliases}
                        onChange={(e) => setNewAliases(e.target.value)}
                        placeholder="Zeta, Cat, Secret Agent"
                        className="mt-1 min-h-[44px] w-full rounded-lg border border-[#2B303C] bg-[#111318] px-3.5 text-sm text-[#ECEAE4] placeholder:text-[#949BA8] focus:border-[#5682D4] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="admin-char-traits"
                        className="block text-xs font-semibold text-[#B8BDC8]"
                      >
                        Ciri Singkat (Pisah koma)
                      </label>
                      <input
                        id="admin-char-traits"
                        type="text"
                        value={newTraits}
                        onChange={(e) => setNewTraits(e.target.value)}
                        placeholder="Rambut perak, Bukan kucing, Agen rahasia"
                        className="mt-1 min-h-[44px] w-full rounded-lg border border-[#2B303C] bg-[#111318] px-3.5 text-sm text-[#ECEAE4] placeholder:text-[#949BA8] focus:border-[#5682D4] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="admin-char-fact"
                      className="block text-xs font-semibold text-[#B8BDC8]"
                    >
                      Fact Sheet Singkat
                    </label>
                    <textarea
                      id="admin-char-fact"
                      rows={2}
                      value={newFact}
                      onChange={(e) => setNewFact(e.target.value)}
                      placeholder="Deskripsi singkat untuk membantu pemain menjawab pertanyaan."
                      className="mt-1 w-full rounded-lg border border-[#2B303C] bg-[#111318] p-3 text-sm text-[#ECEAE4] placeholder:text-[#949BA8] focus:border-[#5682D4] focus:outline-none"
                    />
                  </div>

                  {manualError ? (
                    <p role="alert" className="text-xs font-semibold text-[#E68A95]">
                      {manualError}
                    </p>
                  ) : null}

                  <button
                    type="submit"
                    className="min-h-[46px] rounded-lg bg-[#CFA861] px-6 text-sm font-bold text-[#121318] transition-colors hover:bg-[#DFBF7D]"
                  >
                    Simpan ke Katalog
                  </button>
                </form>
              </div>

              {/* Live Database Catalog Browser & Delete */}
              <div className="rounded-xl border border-[#2B303C] bg-[#181B22] p-6 lg:col-span-5">
                <h2 className="font-display text-xl font-bold text-[#ECEAE4]">
                  {isLiveMode
                    ? `Katalog Database (${liveTotalCharacters})`
                    : `Karakter Tambahan Admin (${customOnlyCatalog.length})`}
                </h2>
                <p className="mt-1 text-xs text-[#B8BDC8]">
                  {isLiveMode
                    ? "Cari karakter yang sudah masuk database untuk dicek atau dihapus."
                    : `Katalog preview berisi ${PREVIEW_CHARACTERS.length} karakter contoh.`}
                </p>

                {isLiveMode ? (
                  <div className="mt-3">
                    <label htmlFor="admin-db-search" className="sr-only">
                      Cari karakter di database
                    </label>
                    <input
                      id="admin-db-search"
                      type="search"
                      value={catalogSearch}
                      onChange={(e) => setCatalogSearch(e.target.value)}
                      placeholder="Cari karakter di database..."
                      className="min-h-[42px] w-full rounded-lg border border-[#2B303C] bg-[#111318] px-3.5 text-xs text-[#ECEAE4] placeholder:text-[#949BA8] focus:border-[#5682D4] focus:outline-none"
                    />
                  </div>
                ) : null}

                {(isLiveMode ? liveCatalog : customOnlyCatalog).length === 0 ? (
                  <p className="mt-4 rounded-lg border border-[#2B303C] bg-[#111318] p-4 text-xs text-[#B8BDC8]">
                    {isLiveMode
                      ? "Tidak ada karakter yang cocok di database."
                      : "Belum ada karakter tambahan. Coba cari karakter di AniList di atas lalu klik + Tambah ke Katalog."}
                  </p>
                ) : (
                  <ul className="mt-4 max-h-[420px] space-y-2 overflow-y-auto pr-1">
                    {(isLiveMode ? liveCatalog : customOnlyCatalog).map(
                      (item) => (
                        <li
                          key={item.id}
                          className="flex items-center justify-between gap-2.5 rounded-lg border border-[#252B3B] bg-[#111318] px-3 py-2"
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <CharacterThumb character={item} size="sm" />
                            <div className="min-w-0">
                              <p className="truncate text-sm font-bold text-[#ECEAE4]">
                                {item.name}
                              </p>
                              <p className="truncate text-xs text-[#949BA8]">
                                {item.mediaType} · {item.origin} · RT{" "}
                                {item.previewRating}
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={liveBusy}
                            onClick={() => handleRemoveCustomCharacter(item.id)}
                            className="min-h-[34px] shrink-0 rounded-md border border-[#6E3843] bg-[#331F25] px-3 text-xs font-semibold text-[#E68A95] hover:bg-[#D96B78] hover:text-[#121318] disabled:opacity-50"
                          >
                            Hapus
                          </button>
                        </li>
                      )
                    )}
                  </ul>
                )}
              </div>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
