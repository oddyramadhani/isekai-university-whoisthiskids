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
  user: {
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

  const loadTournaments = useCallback(async () => {
    try {
      const res = await fetch("/api/tournaments", { cache: "no-store" });
      const json = (await res.json()) as TournamentsResponse;
      if (!res.ok) {
        throw new Error(json.error ?? "Gagal memuat daftar turnamen.");
      }
      setPayload(json);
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
    void loadTournaments();
    const poll = window.setInterval(() => {
      void loadTournaments();
    }, 8000);
    return () => window.clearInterval(poll);
  }, [loadTournaments]);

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
    <div className="relative min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <ThemeBackdrop themeId="aizome" />

      <header className="hud-header-bar sticky top-0 z-30">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="esports-chamfer-sm inline-flex min-h-[44px] items-center gap-1.5 border border-[#283248] bg-[#13161F] px-3.5 py-2 font-mono text-xs font-bold uppercase tracking-wider text-[#F2F5FA] transition-colors hover:border-[#2979FF] hover:text-white"
            >
              <ChevronLeftIcon className="h-4 w-4 text-[#2979FF]" />
              <span>Beranda</span>
            </Link>
            <div className="flex items-center gap-2.5">
              <span className="esports-chamfer-sm flex h-9 w-9 items-center justify-center border border-[#FF3355]/50 bg-[#FF3355]/15 text-[#FF3355]">
                <ToriiCrestIcon className="h-4 w-4" />
              </span>
              <div>
                <h1 className="font-display text-base uppercase tracking-wide text-[#F2F5FA] sm:text-lg">
                  Championship Bracket
                </h1>
                <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#9BA7C2]">
                  ELIMINASI 1V1 // MAPPOOL PER BABAK
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/characters"
              className="esports-chamfer-sm inline-flex min-h-[44px] items-center border border-[#283248] bg-[#13161F] px-3.5 py-2 font-mono text-xs font-bold uppercase tracking-wider text-[#9BA7C2] transition-colors hover:border-[#2979FF]/60 hover:text-[#F2F5FA]"
            >
              Mappool
            </Link>
            <Link
              href="/daily"
              className="esports-chamfer-sm inline-flex min-h-[44px] items-center border border-[#18E299]/40 bg-[#18E299]/12 px-3.5 py-2 font-mono text-xs font-extrabold uppercase tracking-wider text-[#18E299] transition-colors hover:bg-[#18E299]/22"
            >
              Daily
            </Link>
            {isSuperAdmin ? (
              <button
                type="button"
                onClick={() => setCreateOpen((v) => !v)}
                className="esports-chamfer-sm inline-flex min-h-[44px] items-center bg-[#2979FF] px-4 py-2 font-mono text-xs font-extrabold uppercase tracking-wider text-white transition-colors hover:bg-[#448AFF]"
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
            className="flex items-center justify-between gap-3 rounded-sm border border-[#FFC83B]/50 bg-[#FFC83B]/12 px-4 py-3 font-mono text-xs font-bold text-[#FFC83B]"
          >
            <span>{notice}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="min-h-[36px] rounded-sm border border-[#FFC83B]/40 px-2.5 text-[11px] uppercase hover:bg-[#FFC83B]/20"
            >
              Tutup
            </button>
          </div>
        ) : null}

        {/* Super Admin Creator Form */}
        {isSuperAdmin && createOpen ? (
          <form
            onSubmit={handleCreateTournament}
            className="hud-panel esports-chamfer space-y-4 border-[#2979FF]/50 p-5"
          >
            <div className="flex items-center justify-between border-b border-[#283248] pb-3">
              <div>
                <p className="font-mono text-[10px] font-extrabold uppercase tracking-widest text-[#68A3FF]">
                  TOURNAMENT DIRECTOR // ADMIN CONSOLE
                </p>
                <h2 className="font-display text-lg uppercase tracking-wide text-[#F2F5FA]">
                  Buka Bracket Turnamen Resmi Baru
                </h2>
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="trn-title"
                  className="mb-1.5 block font-mono text-[11px] font-bold uppercase tracking-wider text-[#9BA7C2]"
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
                  className="min-h-[44px] w-full rounded-sm border border-[#283248] bg-[#0B0C10] px-3.5 text-xs font-semibold text-[#F2F5FA] placeholder:text-[#697796] focus:border-[#2979FF] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="trn-size"
                  className="mb-1.5 block font-mono text-[11px] font-bold uppercase tracking-wider text-[#9BA7C2]"
                >
                  Kapasitas Bracket
                </label>
                <select
                  id="trn-size"
                  value={sizeInput}
                  onChange={(e) =>
                    setSizeInput(Number(e.target.value) as 4 | 8 | 16)
                  }
                  className="min-h-[44px] w-full rounded-sm border border-[#283248] bg-[#0B0C10] px-3.5 font-mono text-xs font-bold text-[#F2F5FA] focus:border-[#2979FF] focus:outline-none"
                >
                  <option value={4}>4 PEMAIN // 2 BABAK</option>
                  <option value={8}>8 PEMAIN // 3 BABAK</option>
                  <option value={16}>16 PEMAIN // 4 BABAK</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="trn-champ-title"
                  className="mb-1.5 block font-mono text-[11px] font-bold uppercase tracking-wider text-[#9BA7C2]"
                >
                  Gelar Profil Juara 1
                </label>
                <input
                  id="trn-champ-title"
                  type="text"
                  value={champTitleInput}
                  onChange={(e) => setChampTitleInput(e.target.value)}
                  className="min-h-[44px] w-full rounded-sm border border-[#283248] bg-[#0B0C10] px-3.5 text-xs font-semibold text-[#F2F5FA] focus:border-[#2979FF] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <p className="mb-2 font-mono text-[11px] font-extrabold uppercase tracking-widest text-[#18E299]">
                MAPPOOL TEMA KARAKTER PER BABAK
              </p>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {roundNamesForCreate.map((rName, idx) => (
                  <div
                    key={rName}
                    className="rounded-sm border border-[#283248] bg-[#0B0C10] p-3"
                  >
                    <label
                      htmlFor={`round-theme-${idx}`}
                      className="mb-1.5 block font-mono text-[11px] font-extrabold uppercase tracking-wider text-[#FFC83B]"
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
                      className="min-h-[44px] w-full rounded-sm border border-[#283248] bg-[#13161F] px-2.5 text-xs font-bold text-[#F2F5FA] focus:border-[#2979FF] focus:outline-none"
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
                className="esports-chamfer-sm min-h-[44px] bg-[#18E299] px-6 font-mono text-xs font-black uppercase tracking-wider text-[#071510] transition-colors hover:bg-[#34F0AC] disabled:opacity-50"
              >
                {busy ? "MENYIMPAN..." : "TERBITKAN TURNAMEN"}
              </button>
            </div>
          </form>
        ) : null}

        {loading ? (
          <div className="hud-panel esports-chamfer p-8 text-center font-mono text-xs font-bold uppercase tracking-widest text-[#9BA7C2]">
            MEMUAT JADWAL DAN BRACKET CHAMPIONSHIP...
          </div>
        ) : error ? (
          <div className="hud-panel esports-chamfer border-[#FF3355]/50 p-8 text-center">
            <p className="text-sm font-bold text-[#FF5C77]">{error}</p>
            <button
              type="button"
              onClick={() => void loadTournaments()}
              className="esports-chamfer-sm mt-4 min-h-[44px] bg-[#2979FF] px-5 font-mono text-xs font-extrabold uppercase tracking-wider text-white"
            >
              Coba Lagi
            </button>
          </div>
        ) : !payload || payload.tournaments.length === 0 ? (
          <div className="hud-panel esports-chamfer space-y-2 p-10 text-center">
            <p className="font-mono text-[11px] font-bold uppercase tracking-widest text-[#68A3FF]">
              CHAMPIONSHIP STAGE // STANDBY
            </p>
            <h2 className="font-display text-xl uppercase tracking-wide text-[#F2F5FA]">
              Belum Ada Turnamen Aktif
            </h2>
            <p className="mx-auto max-w-lg text-xs leading-relaxed text-[#9BA7C2]">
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
                      className={`esports-chamfer-sm min-h-[44px] px-4 font-mono text-xs font-extrabold uppercase tracking-wider transition-colors ${
                        selected
                          ? "bg-[#2979FF] text-white"
                          : "border border-[#283248] bg-[#13161F] text-[#9BA7C2] hover:border-[#2979FF]/60 hover:text-[#F2F5FA]"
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
                <div className="hud-panel esports-chamfer p-5 sm:p-6">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-sm px-2.5 py-1 font-mono text-[11px] font-extrabold uppercase tracking-wider ${
                            activeTournament.status === "ACTIVE"
                              ? "bg-[#FF3355]/18 text-[#FF5C77] ring-1 ring-[#FF3355]/50"
                              : activeTournament.status === "OPEN"
                                ? "bg-[#2979FF]/18 text-[#78ACFF] ring-1 ring-[#2979FF]/50"
                                : "bg-[#18E299]/16 text-[#18E299] ring-1 ring-[#18E299]/40"
                          }`}
                        >
                          {activeTournament.status === "ACTIVE" ? (
                            <span className="h-2 w-2 rounded-full bg-[#FF3355]" />
                          ) : null}
                          {activeTournament.status === "OPEN"
                            ? "REGISTRATION OPEN"
                            : activeTournament.status === "ACTIVE"
                              ? "LIVE BRACKET"
                              : "COMPLETED"}
                        </span>
                        <span className="font-mono text-xs font-bold uppercase tracking-wider text-[#9BA7C2]">
                          {activeTournament.maxPlayers}-PLAYER SINGLE ELIMINATION
                          {" // "}TITLE:{" "}
                          <strong className="text-[#FFC83B]">
                            {activeTournament.championTitle}
                          </strong>
                        </span>
                      </div>

                      <h2 className="font-display text-2xl uppercase tracking-wide text-[#F2F5FA] sm:text-3xl">
                        {activeTournament.title}
                      </h2>

                      <div className="flex flex-wrap gap-2 pt-1">
                        {activeTournament.roundThemes.map((rt) => (
                          <span
                            key={rt.roundIndex}
                            className="rounded-sm border border-[#283248] bg-[#0B0C10] px-2.5 py-1 font-mono text-[11px] font-bold text-[#9BA7C2]"
                          >
                            {rt.roundName.toUpperCase()}:{" "}
                            <strong className="text-[#18E299]">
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
                              className="esports-chamfer-sm min-h-[44px] border border-[#FF3355]/50 bg-[#FF3355]/14 px-4 font-mono text-xs font-extrabold uppercase tracking-wider text-[#FF5C77] hover:bg-[#FF3355]/24 disabled:opacity-50"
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
                              className="esports-chamfer-sm min-h-[44px] bg-[#18E299] px-5 font-mono text-xs font-black uppercase tracking-wider text-[#071510] hover:bg-[#34F0AC] disabled:opacity-50"
                            >
                              Daftar Bracket
                            </button>
                          )
                        ) : (
                          <a
                            href="/api/auth/discord"
                            className="esports-chamfer-sm inline-flex min-h-[44px] items-center bg-[#2979FF] px-4 font-mono text-xs font-extrabold uppercase tracking-wider text-white hover:bg-[#448AFF]"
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
                          className="esports-chamfer-sm min-h-[44px] bg-[#FFC83B] px-5 font-mono text-xs font-black uppercase tracking-wider text-[#0B0C10] hover:bg-[#FFD566] disabled:opacity-50"
                        >
                          Kunci Bracket & Buat Room Match
                        </button>
                      ) : null}
                    </div>
                  </div>

                  {/* Champion Podium Callout */}
                  {activeTournament.status === "FINISHED" &&
                  activeTournament.championUserId ? (
                    <div className="mt-5 rounded-sm border border-[#FFC83B]/55 bg-[#FFC83B]/10 p-4 text-center">
                      <p className="font-mono text-[11px] font-extrabold uppercase tracking-widest text-[#FFC83B]">
                        GRAND CHAMPION // TOURNAMENT WINNER
                      </p>
                      <p className="mt-1 font-display text-2xl uppercase tracking-wide text-[#F2F5FA]">
                        {activeTournament.participants.find(
                          (p) => p.userId === activeTournament.championUserId
                        )?.nickname ?? "Champion"}{" "}
                        <span className="text-[#FFC83B]">
                          // {activeTournament.championTitle}
                        </span>
                      </p>
                    </div>
                  ) : null}
                </div>

                {/* OPEN Phase: Seeded Roster Grid */}
                {activeTournament.status === "OPEN" ? (
                  <div className="hud-panel rounded-sm p-5">
                    <div className="flex items-center justify-between border-b border-[#283248] pb-3">
                      <h3 className="font-display text-sm uppercase tracking-wide text-[#F2F5FA]">
                        Roster Peserta Terdaftar
                      </h3>
                      <span className="font-mono text-xs font-extrabold tabular-nums text-[#68A3FF]">
                        {activeTournament.participants.length} /{" "}
                        {activeTournament.maxPlayers} SEED
                      </span>
                    </div>
                    {activeTournament.participants.length === 0 ? (
                      <p className="mt-4 text-xs text-[#9BA7C2]">
                        Belum ada peserta yang mengambil slot seed. Jadilah
                        pendaftar pertama di bracket ini.
                      </p>
                    ) : (
                      <div className="mt-4 grid gap-2.5 sm:grid-cols-2 md:grid-cols-4">
                        {activeTournament.participants.map((p, idx) => (
                          <div
                            key={p.userId}
                            className="flex items-center justify-between rounded-sm border border-[#283248] bg-[#0B0C10] px-3.5 py-2.5 text-xs"
                          >
                            <div className="flex min-w-0 items-center gap-2">
                              <span className="font-mono text-[11px] font-extrabold tabular-nums text-[#68A3FF]">
                                #{String(idx + 1).padStart(2, "0")}
                              </span>
                              <span className="truncate font-bold text-[#F2F5FA]">
                                {p.nickname}
                              </span>
                            </div>
                            <span className="rounded-sm bg-[#18E299]/16 px-2 py-0.5 font-mono text-[10px] font-extrabold uppercase text-[#18E299]">
                              LOCKED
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
                        className={`min-h-[44px] shrink-0 rounded-sm px-3.5 font-mono text-xs font-extrabold uppercase tracking-wider ${
                          mobileRoundFilter === "ALL"
                            ? "bg-[#2979FF] text-white"
                            : "border border-[#283248] bg-[#13161F] text-[#9BA7C2]"
                        }`}
                      >
                        Semua Babak
                      </button>
                      {activeTournament.roundThemes.map((rt) => (
                        <button
                          key={rt.roundIndex}
                          type="button"
                          onClick={() => setMobileRoundFilter(rt.roundIndex)}
                          className={`min-h-[44px] shrink-0 rounded-sm px-3.5 font-mono text-xs font-extrabold uppercase tracking-wider ${
                            mobileRoundFilter === rt.roundIndex
                              ? "bg-[#2979FF] text-white"
                              : "border border-[#283248] bg-[#13161F] text-[#9BA7C2]"
                          }`}
                        >
                          {rt.roundName}
                        </button>
                      ))}
                    </div>

                    {/* Horizontal Connected Bracket Stage (never wraps 4-round 16P brackets!) */}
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
                                  className={`mb-4 rounded-sm border p-3 ${
                                    isGrandFinal
                                      ? "border-[#FFC83B]/50 bg-[#181712]"
                                      : "border-[#283248] bg-[#13161F]"
                                  }`}
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <span
                                      className={`font-display text-xs uppercase tracking-wider ${
                                        isGrandFinal
                                          ? "text-[#FFC83B]"
                                          : "text-[#F2F5FA]"
                                      }`}
                                    >
                                      {roundMeta.roundName}
                                    </span>
                                    <span className="font-mono text-[10px] font-bold uppercase text-[#697796]">
                                      R{roundMeta.roundIndex + 1}
                                    </span>
                                  </div>
                                  <div className="mt-1 font-mono text-[11px] font-bold text-[#18E299]">
                                    MAPPOOL: {roundMeta.themeLabel}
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
                                          className={`w-full rounded-sm border bg-[#13161F] p-3 transition-colors ${
                                            cardHighlighted
                                              ? "border-[#2979FF] shadow-[0_0_0_1px_rgba(41,121,255,0.45)]"
                                              : isLive
                                                ? "border-[#FF3355]/60"
                                                : isGrandFinal
                                                  ? "border-[#FFC83B]/45"
                                                  : "border-[#283248]"
                                          }`}
                                        >
                                          {/* Match Telemetry Top Strip */}
                                          <div className="mb-2 flex items-center justify-between font-mono text-[10px] font-bold uppercase tracking-wider">
                                            <span className="text-[#697796]">
                                              MATCH #{matchIdx + 1}
                                              {m.roomCode
                                                ? ` // ${m.roomCode}`
                                                : ""}
                                            </span>
                                            {isLive ? (
                                              <span className="inline-flex items-center gap-1 text-[#FF5C77]">
                                                <span className="h-1.5 w-1.5 rounded-full bg-[#FF3355]" />
                                                LIVE
                                              </span>
                                            ) : m.status === "FINISHED" ? (
                                              <span className="text-[#18E299]">
                                                FINAL
                                              </span>
                                            ) : (
                                              <span className="text-[#697796]">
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
                                                    className={`flex min-h-[36px] items-center justify-between rounded-sm border px-2.5 py-1.5 font-bold transition-colors ${
                                                      won
                                                        ? "border-[#18E299]/50 bg-[#18E299]/14 text-[#18E299]"
                                                        : hovered
                                                          ? "border-[#2979FF] bg-[#2979FF]/16 text-white"
                                                          : lost
                                                            ? "border-[#1E2536] bg-[#0B0C10]/60 text-[#697796]"
                                                            : "border-[#242D40] bg-[#0B0C10] text-[#F2F5FA]"
                                                    }`}
                                                  >
                                                    <span className="truncate">
                                                      {slot?.nickname ??
                                                        "Menunggu Lawan"}
                                                    </span>
                                                    {won ? (
                                                      <span className="ml-2 shrink-0 font-mono text-[10px] font-black uppercase tracking-wider text-[#18E299]">
                                                        WIN
                                                      </span>
                                                    ) : null}
                                                  </div>
                                                );
                                              }
                                            )}
                                          </div>

                                          {/* Match Action Row (All >=44px touch targets) */}
                                          {isLive && m.roomCode ? (
                                            <div className="mt-2.5 flex flex-wrap gap-1.5">
                                              {isMyMatch ? (
                                                <Link
                                                  href={`/room/${m.roomCode}`}
                                                  className="esports-chamfer-sm inline-flex min-h-[44px] flex-1 items-center justify-center bg-[#2979FF] px-3 font-mono text-xs font-extrabold uppercase tracking-wider text-white hover:bg-[#448AFF]"
                                                >
                                                  Masuk Match
                                                </Link>
                                              ) : null}
                                              <Link
                                                href={`/room/${m.roomCode}?spectate=1`}
                                                className="esports-chamfer-sm inline-flex min-h-[44px] flex-1 items-center justify-center border border-[#FF3355]/50 bg-[#FF3355]/14 px-3 font-mono text-xs font-extrabold uppercase tracking-wider text-[#FF5C77] transition-colors hover:bg-[#FF3355] hover:text-white"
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
                                                className="inline-flex min-h-[44px] items-center justify-center rounded-sm border border-[#283248] bg-[#0B0C10] px-3 font-mono text-[11px] font-bold uppercase text-[#9BA7C2] hover:border-[#2979FF] hover:text-white disabled:opacity-50"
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
                                            <div className="mt-2.5 border-t border-[#242D40] pt-2.5">
                                              {isConfirmingP1Wo ||
                                              isConfirmingP2Wo ? (
                                                <div className="space-y-2 rounded-sm border border-[#FFC83B]/50 bg-[#FFC83B]/10 p-2.5">
                                                  <p className="font-mono text-[11px] font-bold text-[#FFC83B]">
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
                                                      className="min-h-[44px] flex-1 rounded-sm bg-[#FFC83B] px-2.5 font-mono text-[11px] font-black uppercase text-[#0B0C10] disabled:opacity-50"
                                                    >
                                                      Ya, Sahkan WO
                                                    </button>
                                                    <button
                                                      type="button"
                                                      onClick={() =>
                                                        setConfirmWo(null)
                                                      }
                                                      className="min-h-[44px] rounded-sm border border-[#283248] bg-[#0B0C10] px-3 font-mono text-[11px] font-bold uppercase text-[#F2F5FA]"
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
                                                    className="min-h-[44px] flex-1 rounded-sm border border-[#283248] bg-[#0B0C10] px-2 font-mono text-[10px] font-bold uppercase text-[#FFC83B] hover:border-[#FFC83B]/60 hover:bg-[#FFC83B]/12"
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
                                                    className="min-h-[44px] flex-1 rounded-sm border border-[#283248] bg-[#0B0C10] px-2 font-mono text-[10px] font-bold uppercase text-[#FFC83B] hover:border-[#FFC83B]/60 hover:bg-[#FFC83B]/12"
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
                                            className="pointer-events-none absolute -right-6 top-1/2 h-6 w-6 -translate-y-1/2 text-[#2B3856]"
                                          >
                                            <path
                                              d="M 0 12 H 18 L 14 8 M 18 12 L 14 16"
                                              fill="none"
                                              stroke={
                                                cardHighlighted
                                                  ? "#2979FF"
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
