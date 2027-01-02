"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import type {
  TournamentMatch,
  TournamentParticipant,
  TournamentRoundTheme,
  TournamentThemePreset,
} from "@/lib/tournament-engine";
import { ChevronLeftIcon, ToriiCrestIcon } from "./Icons";
import { ThemeBackdrop } from "./ThemeBackdrop";

function getRoundNamesForSize(maxPlayers: number): string[] {
  if (maxPlayers <= 4) return ["Semifinal", "Grand Final"];
  if (maxPlayers <= 8) return ["Perempat Final", "Semifinal", "Grand Final"];
  return ["Babak 16 Besar", "Perempat Final", "Semifinal", "Grand Final"];
}

interface TournamentDTO {
  id: string;
  title: string;
  status: "OPEN" | "ACTIVE" | "FINISHED";
  maxPlayers: number;
  roundThemes: TournamentRoundTheme[];
  participants: TournamentParticipant[];
  bracket: TournamentMatch[];
  championUserId: string | null;
  championTitle: string;
  createdAt: string;
}

interface TournamentsResponse {
  mode: "live" | "preview";
  poll?: boolean;
  user?: {
    id: string;
    nickname: string;
    usernameSlug: string;
    sigilId: string;
    role: "USER" | "SUPER_ADMIN";
  } | null;
  themePresets: TournamentThemePreset[];
  tournaments: TournamentDTO[];
  error?: string;
}

export default function TournamentsClient() {
  const [payload, setPayload] = useState<TournamentsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [hoveredUserId, setHoveredUserId] = useState<string | null>(null);
  const [mobileRoundFilter, setMobileRoundFilter] = useState<number | "ALL">(
    "ALL"
  );
  const [confirmWo, setConfirmWo] = useState<{
    matchId: string;
    winnerUserId: string;
    nickname: string;
  } | null>(null);

  // Admin Create Form
  const [createOpen, setCreateOpen] = useState(false);
  const [titleInput, setTitleInput] = useState("");
  const [sizeInput, setSizeInput] = useState<4 | 8 | 16>(8);
  const [champTitleInput, setChampTitleInput] = useState(
    "Champion Turnamen Akademi"
  );
  const [roundThemeIds, setRoundThemeIds] = useState<string[]>([
    "isekai",
    "romance",
    "all-star",
    "all-star",
  ]);

  const loadTournaments = useCallback(async (isPoll = false) => {
    try {
      const res = await fetch(
        isPoll ? "/api/tournaments?poll=1" : "/api/tournaments",
        { cache: "no-store" }
      );
      const json = (await res.json()) as TournamentsResponse;
      if (!res.ok) {
        throw new Error(json.error ?? "Gagal memuat daftar turnamen.");
      }
      setPayload((prev) => ({
        ...json,
        user:
          isPoll && json.user === undefined
            ? (prev?.user ?? null)
            : (json.user ?? null),
      }));
      setSelectedId((prev) => {
        if (prev && json.tournaments.some((t) => t.id === prev)) return prev;
        return json.tournaments[0]?.id ?? null;
      });
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat turnamen.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadTournaments(false);
  }, [loadTournaments]);

  const pollIntervalMs = (() => {
    if (!payload || payload.mode !== "live" || payload.tournaments.length === 0) {
      return 0;
    }
    if (payload.tournaments.some((t) => t.status === "ACTIVE")) return 12_000;
    if (payload.tournaments.some((t) => t.status === "OPEN")) return 20_000;
    return 0;
  })();

  useEffect(() => {
    if (pollIntervalMs <= 0) return;
    const poll = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void loadTournaments(true);
      }
    }, pollIntervalMs);
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        void loadTournaments(true);
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(poll);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [pollIntervalMs, loadTournaments]);

  const activeTournament =
    payload?.tournaments.find((t) => t.id === selectedId) ??
    payload?.tournaments[0] ??
    null;

  const isSuperAdmin = payload?.user?.role === "SUPER_ADMIN";
  const roundNamesForCreate = getRoundNamesForSize(sizeInput);

  const handleCreateTournament = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch("/api/tournaments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: titleInput,
          maxPlayers: sizeInput,
          championTitle: champTitleInput,
          roundThemeIds: roundThemeIds.slice(0, roundNamesForCreate.length),
        }),
      });
      const json = (await res.json()) as { id?: string; error?: string };
      if (!res.ok) {
        setNotice(json.error ?? "Gagal membuat turnamen.");
        return;
      }
      setTitleInput("");
      setCreateOpen(false);
      await loadTournaments();
      if (json.id) setSelectedId(json.id);
    } catch (err) {
      setNotice(
        err instanceof Error
          ? err.message
          : "Koneksi terputus saat menerbitkan turnamen."
      );
    } finally {
      setBusy(false);
    }
  };

  const runTournamentAction = async (
    trnId: string,
    body: Record<string, unknown>
  ) => {
    if (busy) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch(`/api/tournaments/${encodeURIComponent(trnId)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setNotice(json.error ?? "Aksi gagal dijalankan.");
        return;
      }
      setConfirmWo(null);
      await loadTournaments();
    } catch (err) {
      setNotice(
        err instanceof Error
          ? err.message
          : "Koneksi terputus saat menjalankan aksi turnamen."
      );
    } finally {
      setBusy(false);
    }
  };

  const totalRounds = activeTournament?.roundThemes.length ?? 0;

  return (
    <div className="relative min-h-screen bg-[#0D1019] text-[#ECEAE4]">
      <ThemeBackdrop themeId="matte" />

      <header className="sticky top-[var(--demo-nav-h,0px)] z-30 border-b border-[#252B3B] bg-[#0D1019]">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-4">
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
                  Turnamen
                </p>
              </div>
            </Link>
            <div className="border-l border-[#252B3B] pl-4">
              <h1 className="font-display text-base font-bold tracking-tight text-[#ECEAE4] sm:text-lg">
                Championship Bracket
              </h1>
              <p className="text-[11px] text-[#949BA8]">
                Eliminasi 1v1 · Mappool per babak
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-5">
            <nav className="flex items-center gap-5" aria-label="Navigasi turnamen">
              <Link href="/" className="ui-nav-link inline-flex items-center gap-1">
                <ChevronLeftIcon className="h-3.5 w-3.5" />
                Beranda
              </Link>
              <Link href="/characters" className="ui-nav-link">
                Mappool
              </Link>
              <Link href="/daily" className="ui-nav-link">
                Daily
              </Link>
            </nav>
            {isSuperAdmin ? (
              <button
                type="button"
                onClick={() => setCreateOpen((v) => !v)}
                className="inline-flex min-h-[40px] items-center rounded-lg bg-[#3D67B5] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#4974C4]"
              >
                {createOpen ? "Tutup Panel" : "+ Buat Turnamen"}
              </button>
            ) : null}
          </div>
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
        {notice ? (
          <div
            role="alert"
            className="flex items-center justify-between gap-3 rounded-lg border border-[#5E4E2E] bg-[#2B2418] px-4 py-3 text-xs font-semibold text-[#CFA861]"
          >
            <span>{notice}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="min-h-[36px] rounded-md border border-[#5E4E2E] bg-[#181B22] px-2.5 text-[11px] text-[#ECEAE4] hover:border-[#CFA861]"
            >
              Tutup
            </button>
          </div>
        ) : null}

        {/* Super Admin Creator Form */}
        {isSuperAdmin && createOpen ? (
          <form
            onSubmit={handleCreateTournament}
            className="space-y-4 rounded-xl border border-[#2B303C] bg-[#181B22] p-5"
          >
            <div className="flex items-center justify-between border-b border-[#252B3B] pb-3">
              <div>
                <p className="text-[11px] font-semibold text-[#8EB0EC]">
                  Admin Console
                </p>
                <h2 className="font-display text-lg font-bold tracking-tight text-[#ECEAE4]">
                  Buka Bracket Turnamen Baru
                </h2>
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="trn-title"
                  className="mb-1.5 block text-xs font-semibold text-[#949BA8]"
                >
                  Nama Turnamen
                </label>
                <input
                  id="trn-title"
                  type="text"
                  required
                  value={titleInput}
                  onChange={(e) => setTitleInput(e.target.value)}
                  placeholder="Contoh: Masters Pekan 1 · Isekai Open"
                  className="min-h-[44px] w-full rounded-lg border border-[#2B303C] bg-[#111318] px-3.5 text-xs text-[#ECEAE4] placeholder:text-[#949BA8] focus:border-[#5682D4] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="trn-size"
                  className="mb-1.5 block text-xs font-semibold text-[#949BA8]"
                >
                  Kapasitas Bracket
                </label>
                <select
                  id="trn-size"
                  value={sizeInput}
                  onChange={(e) =>
                    setSizeInput(Number(e.target.value) as 4 | 8 | 16)
                  }
                  className="min-h-[44px] w-full rounded-lg border border-[#2B303C] bg-[#111318] px-3.5 text-xs font-semibold text-[#ECEAE4] focus:border-[#5682D4] focus:outline-none"
                >
                  <option value={4}>4 Pemain (2 Babak)</option>
                  <option value={8}>8 Pemain (3 Babak)</option>
                  <option value={16}>16 Pemain (4 Babak)</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="trn-champ-title"
                  className="mb-1.5 block text-xs font-semibold text-[#949BA8]"
                >
                  Gelar Profil Juara 1
                </label>
                <input
                  id="trn-champ-title"
                  type="text"
                  value={champTitleInput}
                  onChange={(e) => setChampTitleInput(e.target.value)}
                  className="min-h-[44px] w-full rounded-lg border border-[#2B303C] bg-[#111318] px-3.5 text-xs text-[#ECEAE4] focus:border-[#5682D4] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <p className="mb-2 text-xs font-semibold text-[#8EB0EC]">
                Mappool Tema Karakter per Babak
              </p>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {roundNamesForCreate.map((rName, idx) => (
                  <div
                    key={rName}
                    className="rounded-lg border border-[#2B303C] bg-[#111318] p-3"
                  >
                    <label
                      htmlFor={`round-theme-${idx}`}
                      className="mb-1.5 block text-[11px] font-semibold text-[#CFA861]"
                    >
                      0{idx + 1} · {rName}
                    </label>
                    <select
                      id={`round-theme-${idx}`}
                      value={roundThemeIds[idx] ?? "all-star"}
                      onChange={(e) => {
                        const next = [...roundThemeIds];
                        next[idx] = e.target.value;
                        setRoundThemeIds(next);
                      }}
                      className="min-h-[44px] w-full rounded-lg border border-[#2B303C] bg-[#181B22] px-2.5 text-xs font-semibold text-[#ECEAE4] focus:border-[#5682D4] focus:outline-none"
                    >
                      {(payload?.themePresets ?? []).map((preset) => (
                        <option key={preset.id} value={preset.id}>
                          {preset.label}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={busy}
                className="min-h-[44px] rounded-lg bg-[#3D67B5] px-6 text-xs font-semibold text-white transition-colors hover:bg-[#4974C4] disabled:opacity-50"
              >
                {busy ? "Menyimpan..." : "Terbitkan Turnamen"}
              </button>
            </div>
          </form>
        ) : null}

        {loading ? (
          <div className="rounded-xl border border-[#2B303C] bg-[#181B22] p-8 text-center text-xs font-semibold text-[#949BA8]">
            Memuat jadwal dan bracket turnamen...
          </div>
        ) : error ? (
          <div className="rounded-xl border border-[#6E3843] bg-[#181B22] p-8 text-center">
            <p className="text-sm font-semibold text-[#E68A95]">{error}</p>
            <button
              type="button"
              onClick={() => void loadTournaments()}
              className="mt-4 min-h-[44px] rounded-lg bg-[#3D67B5] px-5 text-xs font-semibold text-white hover:bg-[#4974C4]"
            >
              Coba Lagi
            </button>
          </div>
        ) : !payload || payload.tournaments.length === 0 ? (
          <div className="space-y-2 rounded-xl border border-[#2B303C] bg-[#181B22] p-10 text-center">
            <p className="text-xs font-semibold text-[#8EB0EC]">
              Championship Stage
            </p>
            <h2 className="font-display text-xl font-bold tracking-tight text-[#ECEAE4]">
              Belum Ada Turnamen Aktif
            </h2>
            <p className="mx-auto max-w-lg text-xs leading-relaxed text-[#949BA8]">
              Super Admin dapat membuka bracket eliminasi 4, 8, atau 16 pemain
              lengkap dengan tema mappool berbeda di setiap babak dan mode
              Broadcast Spectator Live.
            </p>
          </div>
        ) : (
          <>
            {/* Tournament Selector Tabs */}
            {payload.tournaments.length > 1 ? (
              <div className="flex flex-wrap gap-2">
                {payload.tournaments.map((t) => {
                  const selected = activeTournament?.id === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        setSelectedId(t.id);
                        setMobileRoundFilter("ALL");
                        setConfirmWo(null);
                      }}
                      className={`min-h-[44px] rounded-lg px-4 text-xs font-semibold transition-colors ${
                        selected
                          ? "bg-[#3D67B5] text-white"
                          : "border border-[#2B303C] bg-[#181B22] text-[#B8BDC8] hover:border-[#4A5366] hover:text-[#ECEAE4]"
                      }`}
                    >
                      {t.title} · {t.status}
                    </button>
                  );
                })}
              </div>
            ) : null}

            {activeTournament ? (
              <section className="space-y-6">
                {/* Championship Stage Banner Header */}
                <div className="rounded-xl border border-[#2B303C] bg-[#181B22] p-5 sm:p-6">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-semibold ${
                            activeTournament.status === "ACTIVE"
                              ? "border-[#6E3843] bg-[#331F25] text-[#E68A95]"
                              : activeTournament.status === "OPEN"
                                ? "border-[#3D67B5] bg-[#181B22] text-[#8EB0EC]"
                                : "border-[#3D67B5] bg-[#1F232C] text-[#8EB0EC]"
                          }`}
                        >
                          {activeTournament.status === "ACTIVE" ? (
                            <span className="h-2 w-2 rounded-full bg-[#D96B78]" />
                          ) : null}
                          {activeTournament.status === "OPEN"
                            ? "Pendaftaran Dibuka"
                            : activeTournament.status === "ACTIVE"
                              ? "Bracket Berlangsung"
                              : "Selesai"}
                        </span>
                        <span className="text-xs text-[#949BA8]">
                          Eliminasi {activeTournament.maxPlayers} pemain · Gelar:{" "}
                          <strong className="font-semibold text-[#CFA861]">
                            {activeTournament.championTitle}
                          </strong>
                        </span>
                      </div>

                      <h2 className="font-display text-2xl font-bold tracking-tight text-[#ECEAE4] sm:text-3xl">
                        {activeTournament.title}
                      </h2>

                      <div className="flex flex-wrap gap-2 pt-1">
                        {activeTournament.roundThemes.map((rt) => (
                          <span
                            key={rt.roundIndex}
                            className="rounded-md border border-[#2B303C] bg-[#111318] px-2.5 py-1 text-[11px] text-[#949BA8]"
                          >
                            {rt.roundName}:{" "}
                            <strong className="font-semibold text-[#8EB0EC]">
                              {rt.themeLabel}
                            </strong>
                          </span>
                        ))}
                      </div>
                    </div>

                    {/* Registration & Admin Controls */}
                    <div className="flex flex-wrap items-center gap-2.5">
                      {activeTournament.status === "OPEN" ? (
                        payload.user ? (
                          activeTournament.participants.some(
                            (p) => p.userId === payload.user?.id
                          ) ? (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                void runTournamentAction(activeTournament.id, {
                                  action: "unregister",
                                })
                              }
                              className="min-h-[44px] rounded-lg border border-[#6E3843] bg-[#331F25] px-4 text-xs font-semibold text-[#E68A95] hover:bg-[#442830] disabled:opacity-50"
                            >
                              Batalkan Daftar
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={
                                busy ||
                                activeTournament.participants.length >=
                                  activeTournament.maxPlayers
                              }
                              onClick={() =>
                                void runTournamentAction(activeTournament.id, {
                                  action: "register",
                                })
                              }
                              className="min-h-[44px] rounded-lg bg-[#3D67B5] px-5 text-xs font-semibold text-white hover:bg-[#4974C4] disabled:opacity-50"
                            >
                              Daftar Bracket
                            </button>
                          )
                        ) : (
                          <a
                            href="/api/auth/discord"
                            className="inline-flex min-h-[44px] items-center rounded-lg bg-[#3D67B5] px-4 text-xs font-semibold text-white hover:bg-[#4974C4]"
                          >
                            Login Discord untuk Daftar
                          </a>
                        )
                      ) : null}

                      {isSuperAdmin && activeTournament.status === "OPEN" ? (
                        <button
                          type="button"
                          disabled={
                            busy || activeTournament.participants.length < 2
                          }
                          onClick={() =>
                            void runTournamentAction(activeTournament.id, {
                              action: "start_tournament",
                            })
                          }
                          className="min-h-[44px] rounded-lg bg-[#CFA861] px-5 text-xs font-bold text-[#121318] hover:bg-[#DFBF7D] disabled:opacity-50"
                        >
                          Kunci Bracket & Buat Room
                        </button>
                      ) : null}
                    </div>
                  </div>

                  {/* Champion Podium Callout */}
                  {activeTournament.status === "FINISHED" &&
                  activeTournament.championUserId ? (
                    <div className="mt-5 rounded-lg border border-[#5E4E2E] bg-[#2B2418] p-4 text-center">
                      <p className="text-[11px] font-semibold text-[#CFA861]">
                        Juara Turnamen
                      </p>
                      <p className="mt-1 font-display text-2xl font-bold tracking-tight text-[#ECEAE4]">
                        {activeTournament.participants.find(
                          (p) => p.userId === activeTournament.championUserId
                        )?.nickname ?? "Champion"}{" "}
                        <span className="text-[#CFA861]">
                          · {activeTournament.championTitle}
                        </span>
                      </p>
                    </div>
                  ) : null}
                </div>

                {/* OPEN Phase: Seeded Roster Grid */}
                {activeTournament.status === "OPEN" ? (
                  <div className="rounded-xl border border-[#2B303C] bg-[#181B22] p-5">
                    <div className="flex items-center justify-between border-b border-[#252B3B] pb-3">
                      <h3 className="font-display text-sm font-bold text-[#ECEAE4]">
                        Roster Peserta Terdaftar
                      </h3>
                      <span className="text-xs font-semibold tabular-nums text-[#8EB0EC]">
                        {activeTournament.participants.length} /{" "}
                        {activeTournament.maxPlayers} slot
                      </span>
                    </div>
                    {activeTournament.participants.length === 0 ? (
                      <p className="mt-4 text-xs text-[#949BA8]">
                        Belum ada peserta yang mengambil slot seed. Jadilah
                        pendaftar pertama di bracket ini.
                      </p>
                    ) : (
                      <div className="mt-4 grid gap-2.5 sm:grid-cols-2 md:grid-cols-4">
                        {activeTournament.participants.map((p, idx) => (
                          <div
                            key={p.userId}
                            className="flex items-center justify-between rounded-lg border border-[#2B303C] bg-[#111318] px-3.5 py-2.5 text-xs"
                          >
                            <div className="flex min-w-0 items-center gap-2">
                              <span className="text-[11px] font-bold tabular-nums text-[#8EB0EC]">
                                #{String(idx + 1).padStart(2, "0")}
                              </span>
                              <span className="truncate font-semibold text-[#ECEAE4]">
                                {p.nickname}
                              </span>
                            </div>
                            <span className="rounded-md border border-[#3D67B5] bg-[#1F232C] px-2 py-0.5 text-[10px] font-semibold text-[#8EB0EC]">
                              Siap
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  /* ACTIVE / FINISHED Phase: Connected Horizontal Championship Bracket Tree */
                  <div className="space-y-4">
                    {/* Mobile Round Selector Bar */}
                    <div className="flex gap-1.5 overflow-x-auto pb-1 lg:hidden">
                      <button
                        type="button"
                        onClick={() => setMobileRoundFilter("ALL")}
                        className={`min-h-[44px] shrink-0 rounded-lg px-3.5 text-xs font-semibold ${
                          mobileRoundFilter === "ALL"
                            ? "bg-[#3D67B5] text-white"
                            : "border border-[#2B303C] bg-[#181B22] text-[#B8BDC8]"
                        }`}
                      >
                        Semua Babak
                      </button>
                      {activeTournament.roundThemes.map((rt) => (
                        <button
                          key={rt.roundIndex}
                          type="button"
                          onClick={() => setMobileRoundFilter(rt.roundIndex)}
                          className={`min-h-[44px] shrink-0 rounded-lg px-3.5 text-xs font-semibold ${
                            mobileRoundFilter === rt.roundIndex
                              ? "bg-[#3D67B5] text-white"
                              : "border border-[#2B303C] bg-[#181B22] text-[#B8BDC8]"
                          }`}
                        >
                          {rt.roundName}
                        </button>
                      ))}
                    </div>

                    {/* Horizontal Connected Bracket Stage */}
                    <div className="overflow-x-auto pb-3">
                      <div
                        className={`grid gap-6 ${
                          mobileRoundFilter !== "ALL"
                            ? "grid-cols-1"
                            : totalRounds >= 4
                              ? "min-w-[1120px] grid-cols-4"
                              : totalRounds === 3
                                ? "min-w-[840px] grid-cols-3"
                                : "min-w-[560px] grid-cols-2"
                        }`}
                      >
                        {activeTournament.roundThemes
                          .filter(
                            (rt) =>
                              mobileRoundFilter === "ALL" ||
                              rt.roundIndex === mobileRoundFilter
                          )
                          .map((roundMeta, colIdx, visibleCols) => {
                            const matchesInRound = activeTournament.bracket.filter(
                              (m) => m.roundIndex === roundMeta.roundIndex
                            );
                            const isGrandFinal =
                              roundMeta.roundIndex === totalRounds - 1;
                            const hasNextCol =
                              mobileRoundFilter === "ALL" &&
                              colIdx < visibleCols.length - 1;

                            return (
                              <div
                                key={roundMeta.roundIndex}
                                className="flex flex-col"
                              >
                                {/* Column Header */}
                                <div
                                  className={`mb-4 rounded-xl border p-3 ${
                                    isGrandFinal
                                      ? "border-[#5E4E2E] bg-[#2B2418]"
                                      : "border-[#2B303C] bg-[#181B22]"
                                  }`}
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <span
                                      className={`font-display text-xs font-bold ${
                                        isGrandFinal
                                          ? "text-[#CFA861]"
                                          : "text-[#ECEAE4]"
                                      }`}
                                    >
                                      {roundMeta.roundName}
                                    </span>
                                    <span className="text-[11px] font-semibold tabular-nums text-[#949BA8]">
                                      R{roundMeta.roundIndex + 1}
                                    </span>
                                  </div>
                                  <div className="mt-1 text-[11px] font-semibold text-[#8EB0EC]">
                                    Mappool: {roundMeta.themeLabel}
                                  </div>
                                </div>

                                {/* Vertically Balanced Bracket Tree Nodes */}
                                <div className="flex flex-1 flex-col justify-around gap-4">
                                  {matchesInRound.map((m, matchIdx) => {
                                    const isMyMatch = Boolean(
                                      payload.user &&
                                        (m.player1?.userId ===
                                          payload.user.id ||
                                          m.player2?.userId === payload.user.id)
                                    );
                                    const isLive =
                                      Boolean(m.roomCode) &&
                                      m.status !== "FINISHED";
                                    const p1Highlighted = Boolean(
                                      hoveredUserId &&
                                        m.player1?.userId === hoveredUserId
                                    );
                                    const p2Highlighted = Boolean(
                                      hoveredUserId &&
                                        m.player2?.userId === hoveredUserId
                                    );
                                    const cardHighlighted =
                                      p1Highlighted || p2Highlighted;

                                    const isConfirmingP1Wo =
                                      confirmWo?.matchId === m.id &&
                                      confirmWo.winnerUserId ===
                                        m.player1?.userId;
                                    const isConfirmingP2Wo =
                                      confirmWo?.matchId === m.id &&
                                      confirmWo.winnerUserId ===
                                        m.player2?.userId;

                                    return (
                                      <div
                                        key={m.id}
                                        className="relative flex items-center"
                                      >
                                        <article
                                          className={`w-full rounded-xl border bg-[#181B22] p-3 transition-colors ${
                                            cardHighlighted
                                              ? "border-[#5682D4]"
                                              : isLive
                                                ? "border-[#6E3843]"
                                                : isGrandFinal
                                                  ? "border-[#5E4E2E]"
                                                  : "border-[#2B303C]"
                                          }`}
                                        >
                                          {/* Match Top Strip */}
                                          <div className="mb-2 flex items-center justify-between text-[11px] font-semibold">
                                            <span className="tabular-nums text-[#949BA8]">
                                              Match #{matchIdx + 1}
                                              {m.roomCode
                                                ? ` · ${m.roomCode}`
                                                : ""}
                                            </span>
                                            {isLive ? (
                                              <span className="inline-flex items-center gap-1 text-[#E68A95]">
                                                <span className="h-1.5 w-1.5 rounded-full bg-[#D96B78]" />
                                                Live
                                              </span>
                                            ) : m.status === "FINISHED" ? (
                                              <span className="text-[#8EB0EC]">
                                                Selesai
                                              </span>
                                            ) : (
                                              <span className="text-[#949BA8]">
                                                TBD
                                              </span>
                                            )}
                                          </div>

                                          {/* Player Slots */}
                                          <div className="space-y-1.5 text-xs">
                                            {[m.player1, m.player2].map(
                                              (slot, sIdx) => {
                                                const won = Boolean(
                                                  slot &&
                                                    m.winnerUserId ===
                                                      slot.userId
                                                );
                                                const lost = Boolean(
                                                  m.winnerUserId &&
                                                    slot &&
                                                    m.winnerUserId !==
                                                      slot.userId
                                                );
                                                const hovered = Boolean(
                                                  slot &&
                                                    hoveredUserId ===
                                                      slot.userId
                                                );
                                                return (
                                                  <div
                                                    key={
                                                      slot?.userId ??
                                                      `empty-${sIdx}`
                                                    }
                                                    onMouseEnter={() =>
                                                      slot &&
                                                      setHoveredUserId(
                                                        slot.userId
                                                      )
                                                    }
                                                    onMouseLeave={() =>
                                                      setHoveredUserId(null)
                                                    }
                                                    className={`flex min-h-[36px] items-center justify-between rounded-lg border px-2.5 py-1.5 font-semibold transition-colors ${
                                                      won
                                                        ? "border-[#3D67B5] bg-[#1F232C] text-[#8EB0EC]"
                                                        : hovered
                                                          ? "border-[#5682D4] bg-[#181B22] text-[#ECEAE4]"
                                                          : lost
                                                            ? "border-[#252B3B] bg-[#111318] text-[#949BA8]"
                                                            : "border-[#2B303C] bg-[#111318] text-[#ECEAE4]"
                                                    }`}
                                                  >
                                                    <span className="truncate">
                                                      {slot?.nickname ??
                                                        "Menunggu Lawan"}
                                                    </span>
                                                    {won ? (
                                                      <span className="ml-2 shrink-0 text-[10px] font-bold text-[#8EB0EC]">
                                                        Menang
                                                      </span>
                                                    ) : null}
                                                  </div>
                                                );
                                              }
                                            )}
                                          </div>

                                          {/* Match Action Row */}
                                          {isLive && m.roomCode ? (
                                            <div className="mt-2.5 flex flex-wrap gap-1.5">
                                              {isMyMatch ? (
                                                <Link
                                                  href={`/room/${m.roomCode}`}
                                                  className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-lg bg-[#3D67B5] px-3 text-xs font-semibold text-white hover:bg-[#4974C4]"
                                                >
                                                  Masuk Match
                                                </Link>
                                              ) : null}
                                              <Link
                                                href={`/room/${m.roomCode}?spectate=1`}
                                                className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-lg border border-[#6E3843] bg-[#331F25] px-3 text-xs font-semibold text-[#E68A95] transition-colors hover:bg-[#442830]"
                                              >
                                                Tonton Live
                                              </Link>
                                              <button
                                                type="button"
                                                disabled={busy}
                                                onClick={() =>
                                                  void runTournamentAction(
                                                    activeTournament.id,
                                                    {
                                                      action: "sync_match",
                                                      matchId: m.id,
                                                    }
                                                  )
                                                }
                                                aria-label="Sinkronkan hasil match"
                                                className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-[#2B303C] bg-[#111318] px-3 text-[11px] font-semibold text-[#B8BDC8] hover:border-[#4A5366] hover:text-[#ECEAE4] disabled:opacity-50"
                                              >
                                                Sync
                                              </button>
                                            </div>
                                          ) : null}

                                          {/* Admin 2-Step Guarded WO Decision */}
                                          {isSuperAdmin &&
                                          m.status !== "FINISHED" &&
                                          m.player1 &&
                                          m.player2 ? (
                                            <div className="mt-2.5 border-t border-[#252B3B] pt-2.5">
                                              {isConfirmingP1Wo ||
                                              isConfirmingP2Wo ? (
                                                <div className="space-y-2 rounded-lg border border-[#5E4E2E] bg-[#2B2418] p-2.5">
                                                  <p className="text-[11px] font-semibold text-[#CFA861]">
                                                    Konfirmasi menang WO untuk{" "}
                                                    <strong>
                                                      {confirmWo?.nickname}
                                                    </strong>
                                                    ?
                                                  </p>
                                                  <div className="flex gap-1.5">
                                                    <button
                                                      type="button"
                                                      disabled={busy}
                                                      onClick={() =>
                                                        confirmWo &&
                                                        void runTournamentAction(
                                                          activeTournament.id,
                                                          {
                                                            action:
                                                              "force_winner",
                                                            matchId:
                                                              confirmWo.matchId,
                                                            winnerUserId:
                                                              confirmWo.winnerUserId,
                                                          }
                                                        )
                                                      }
                                                      className="min-h-[44px] flex-1 rounded-lg bg-[#CFA861] px-2.5 text-[11px] font-bold text-[#121318] disabled:opacity-50"
                                                    >
                                                      Ya, Sahkan WO
                                                    </button>
                                                    <button
                                                      type="button"
                                                      onClick={() =>
                                                        setConfirmWo(null)
                                                      }
                                                      className="min-h-[44px] rounded-lg border border-[#2B303C] bg-[#181B22] px-3 text-[11px] font-semibold text-[#ECEAE4]"
                                                    >
                                                      Batal
                                                    </button>
                                                  </div>
                                                </div>
                                              ) : (
                                                <div className="flex gap-1.5">
                                                  <button
                                                    type="button"
                                                    disabled={busy}
                                                    onClick={() =>
                                                      setConfirmWo({
                                                        matchId: m.id,
                                                        winnerUserId:
                                                          m.player1!.userId,
                                                        nickname:
                                                          m.player1!.nickname,
                                                      })
                                                    }
                                                    className="min-h-[44px] flex-1 rounded-lg border border-[#2B303C] bg-[#111318] px-2 text-[11px] font-semibold text-[#CFA861] hover:border-[#5E4E2E] hover:bg-[#2B2418]"
                                                  >
                                                    WO: {m.player1.nickname}
                                                  </button>
                                                  <button
                                                    type="button"
                                                    disabled={busy}
                                                    onClick={() =>
                                                      setConfirmWo({
                                                        matchId: m.id,
                                                        winnerUserId:
                                                          m.player2!.userId,
                                                        nickname:
                                                          m.player2!.nickname,
                                                      })
                                                    }
                                                    className="min-h-[44px] flex-1 rounded-lg border border-[#2B303C] bg-[#111318] px-2 text-[11px] font-semibold text-[#CFA861] hover:border-[#5E4E2E] hover:bg-[#2B2418]"
                                                  >
                                                    WO: {m.player2.nickname}
                                                  </button>
                                                </div>
                                              )}
                                            </div>
                                          ) : null}
                                        </article>

                                        {/* Outgoing Orthogonal Bracket Connector */}
                                        {hasNextCol ? (
                                          <svg
                                            aria-hidden="true"
                                            viewBox="0 0 24 24"
                                            className="pointer-events-none absolute -right-6 top-1/2 h-6 w-6 -translate-y-1/2 text-[#2B303C]"
                                          >
                                            <path
                                              d="M 0 12 H 18 L 14 8 M 18 12 L 14 16"
                                              fill="none"
                                              stroke={
                                                cardHighlighted
                                                  ? "#5682D4"
                                                  : "currentColor"
                                              }
                                              strokeWidth="1.75"
                                            />
                                          </svg>
                                        ) : null}
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            );
                          })}
                      </div>
                    </div>
                  </div>
                )}
              </section>
            ) : null}
          </>
        )}
      </main>
    </div>
  );
}
