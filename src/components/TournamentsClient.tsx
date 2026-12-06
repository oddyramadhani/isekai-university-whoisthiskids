"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import type {
  TournamentMatch,
  TournamentParticipant,
  TournamentRoundTheme,
  TournamentThemePreset,
} from "@/lib/tournament-engine";

function getRoundNamesForSize(maxPlayers: number): string[] {
  if (maxPlayers <= 4) return ["Semifinal", "Grand Final"];
  if (maxPlayers <= 8) return ["Perempat Final", "Semifinal", "Grand Final"];
  return ["Babak 16 Besar", "Perempat Final", "Semifinal", "Grand Final"];
}
import { ChevronLeftIcon, ToriiCrestIcon } from "./Icons";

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
      await loadTournaments();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0D111C] text-[#F4EFE6]">
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#0D111C]/92 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-white/12 bg-[#151D2F] px-3.5 py-2 text-xs font-bold text-[#F4EFE6] transition-colors hover:border-[#F0C457]/45 hover:text-[#F0C457]"
            >
              <ChevronLeftIcon className="h-4 w-4" />
              <span>Beranda</span>
            </Link>
            <div className="flex items-center gap-2">
              <ToriiCrestIcon className="h-5 w-5 text-[#F0C457]" />
              <div>
                <h1 className="font-display text-base font-bold tracking-tight text-[#F4EFE6] sm:text-lg">
                  Arena Turnamen Mingguan
                </h1>
                <p className="text-[11px] font-semibold text-[#9CA8C2]">
                  Bracket Gugur 1v1 · Tema Berbeda Setiap Babak
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/daily"
              className="inline-flex min-h-[44px] items-center rounded-xl border border-[#41DFB3]/35 bg-[#41DFB3]/12 px-3.5 py-2 text-xs font-bold text-[#41DFB3] hover:bg-[#41DFB3]/22"
            >
              Daily Challenge
            </Link>
            {isSuperAdmin ? (
              <button
                type="button"
                onClick={() => setCreateOpen((v) => !v)}
                className="inline-flex min-h-[44px] items-center rounded-xl bg-[#F0C457] px-4 py-2 text-xs font-black text-[#0D111C] hover:bg-[#f7d57b]"
              >
                {createOpen ? "Tutup Form" : "Buat Turnamen Baru"}
              </button>
            ) : null}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6">
        {notice ? (
          <div
            role="status"
            className="rounded-xl border border-[#F0C457]/40 bg-[#F0C457]/14 px-4 py-3 text-xs font-bold text-[#F0C457]"
          >
            {notice}
          </div>
        ) : null}

        {/* Super Admin Creator Form */}
        {isSuperAdmin && createOpen ? (
          <form
            onSubmit={handleCreateTournament}
            className="space-y-4 rounded-2xl border border-[#F0C457]/35 bg-[#151D2F] p-5"
          >
            <h2 className="font-display text-lg font-extrabold text-[#F0C457]">
              Buka Turnamen Resmi Baru
            </h2>
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="trn-title"
                  className="mb-1 block text-xs font-bold text-[#B8C4DF]"
                >
                  Nama Turnamen
                </label>
                <input
                  id="trn-title"
                  type="text"
                  required
                  value={titleInput}
                  onChange={(e) => setTitleInput(e.target.value)}
                  placeholder="Contoh: Piala Musim Gugur Pekan 1"
                  className="min-h-[44px] w-full rounded-xl border border-white/15 bg-[#0D111C] px-3.5 text-xs font-semibold text-[#F4EFE6]"
                />
              </div>

              <div>
                <label
                  htmlFor="trn-size"
                  className="mb-1 block text-xs font-bold text-[#B8C4DF]"
                >
                  Kapasitas Bracket
                </label>
                <select
                  id="trn-size"
                  value={sizeInput}
                  onChange={(e) =>
                    setSizeInput(Number(e.target.value) as 4 | 8 | 16)
                  }
                  className="min-h-[44px] w-full rounded-xl border border-white/15 bg-[#0D111C] px-3.5 text-xs font-bold text-[#F4EFE6]"
                >
                  <option value={4}>4 Pemain · 2 Babak</option>
                  <option value={8}>8 Pemain · 3 Babak</option>
                  <option value={16}>16 Pemain · 4 Babak</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="trn-champ-title"
                  className="mb-1 block text-xs font-bold text-[#B8C4DF]"
                >
                  Hadiah Gelar Profil Juara 1
                </label>
                <input
                  id="trn-champ-title"
                  type="text"
                  value={champTitleInput}
                  onChange={(e) => setChampTitleInput(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-white/15 bg-[#0D111C] px-3.5 text-xs font-semibold text-[#F4EFE6]"
                />
              </div>
            </div>

            <div>
              <p className="mb-2 text-xs font-extrabold uppercase tracking-wider text-[#41DFB3]">
                Tema Karakter per Babak
              </p>
              <div className="grid gap-3 sm:grid-cols-4">
                {roundNamesForCreate.map((rName, idx) => (
                  <div
                    key={rName}
                    className="rounded-xl border border-white/10 bg-[#0D111C] p-3"
                  >
                    <label
                      htmlFor={`round-theme-${idx}`}
                      className="mb-1.5 block text-[11px] font-extrabold text-[#F0C457]"
                    >
                      {rName}
                    </label>
                    <select
                      id={`round-theme-${idx}`}
                      value={roundThemeIds[idx] ?? "all-star"}
                      onChange={(e) => {
                        const next = [...roundThemeIds];
                        next[idx] = e.target.value;
                        setRoundThemeIds(next);
                      }}
                      className="min-h-[40px] w-full rounded-lg border border-white/12 bg-[#151D2F] px-2.5 text-xs font-bold text-[#F4EFE6]"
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
                className="min-h-[44px] rounded-xl bg-[#41DFB3] px-6 text-xs font-black text-[#091512] disabled:opacity-50"
              >
                {busy ? "Menyimpan..." : "Terbitkan Turnamen"}
              </button>
            </div>
          </form>
        ) : null}

        {loading ? (
          <div className="rounded-2xl border border-white/10 bg-[#151D2F] p-8 text-center text-sm font-bold text-[#B8C4DF]">
            Memuat jadwal dan bracket turnamen...
          </div>
        ) : error ? (
          <div className="rounded-2xl border border-[#F47C87]/40 bg-[#151D2F] p-8 text-center text-sm font-bold text-[#F47C87]">
            {error}
          </div>
        ) : !payload || payload.tournaments.length === 0 ? (
          <div className="rounded-2xl border border-white/10 bg-[#151D2F] p-8 text-center space-y-2">
            <h2 className="font-display text-xl font-bold text-[#F4EFE6]">
              Belum Ada Turnamen Aktif
            </h2>
            <p className="mx-auto max-w-lg text-xs leading-relaxed text-[#9CA8C2]">
              Super Admin dapat membuka turnamen 4, 8, atau 16 pemain lengkap
              dengan tema khusus per babak seperti Dunia Isekai, Romance, Game,
              hingga VTuber.
            </p>
          </div>
        ) : (
          <>
            {/* Tournament Selector Pills */}
            {payload.tournaments.length > 1 ? (
              <div className="flex flex-wrap gap-2">
                {payload.tournaments.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSelectedId(t.id)}
                    className={`min-h-[42px] rounded-xl px-4 text-xs font-bold transition-colors ${
                      activeTournament?.id === t.id
                        ? "bg-[#F0C457] text-[#0D111C]"
                        : "border border-white/12 bg-[#151D2F] text-[#B8C4DF] hover:text-[#F4EFE6]"
                    }`}
                  >
                    {t.title} · {t.status}
                  </button>
                ))}
              </div>
            ) : null}

            {activeTournament ? (
              <section className="space-y-6">
                {/* Tournament Banner Header */}
                <div className="rounded-2xl border border-white/10 bg-[#151D2F] p-5 sm:p-6">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded-full px-3 py-0.5 text-[11px] font-extrabold ${
                            activeTournament.status === "ACTIVE"
                              ? "bg-[#41DFB3]/18 text-[#41DFB3]"
                              : activeTournament.status === "OPEN"
                                ? "bg-[#F0C457]/18 text-[#F0C457]"
                                : "bg-white/12 text-[#B8C4DF]"
                          }`}
                        >
                          {activeTournament.status === "OPEN"
                            ? "Pendaftaran Dibuka"
                            : activeTournament.status === "ACTIVE"
                              ? "Bracket Berlangsung"
                              : "Turnamen Selesai"}
                        </span>
                        <span className="text-xs font-bold text-[#9CA8C2]">
                          Format {activeTournament.maxPlayers} Pemain · Hadiah Gelar:{" "}
                          <strong className="text-[#F0C457]">
                            {activeTournament.championTitle}
                          </strong>
                        </span>
                      </div>
                      <h2 className="font-display text-2xl font-extrabold text-[#F4EFE6]">
                        {activeTournament.title}
                      </h2>
                      <div className="flex flex-wrap gap-2 pt-1">
                        {activeTournament.roundThemes.map((rt) => (
                          <span
                            key={rt.roundIndex}
                            className="rounded-lg border border-white/10 bg-[#0D111C] px-2.5 py-1 text-[11px] font-bold text-[#B8C4DF]"
                          >
                            {rt.roundName}:{" "}
                            <strong className="text-[#41DFB3]">
                              {rt.themeLabel}
                            </strong>
                          </span>
                        ))}
                      </div>
                    </div>

                    {/* Action Controls */}
                    <div className="flex flex-wrap items-center gap-2">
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
                              className="min-h-[44px] rounded-xl border border-[#F47C87]/40 bg-[#F47C87]/14 px-4 text-xs font-bold text-[#F47C87]"
                            >
                              Batalkan Pendaftaran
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
                              className="min-h-[44px] rounded-xl bg-[#41DFB3] px-5 text-xs font-black text-[#091512] disabled:opacity-50"
                            >
                              Daftar Sekarang
                            </button>
                          )
                        ) : (
                          <a
                            href="/api/auth/discord"
                            className="inline-flex min-h-[44px] items-center rounded-xl bg-[#F0C457] px-4 text-xs font-black text-[#0D111C]"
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
                          className="min-h-[44px] rounded-xl bg-[#F0C457] px-5 text-xs font-black text-[#0D111C] disabled:opacity-50"
                        >
                          Kunci Bracket dan Buat Room Match
                        </button>
                      ) : null}
                    </div>
                  </div>

                  {/* Champion Callout */}
                  {activeTournament.status === "FINISHED" &&
                  activeTournament.championUserId ? (
                    <div className="mt-4 rounded-xl border border-[#F0C457]/45 bg-[#F0C457]/12 p-4 text-center">
                      <p className="text-xs font-extrabold uppercase tracking-wider text-[#F0C457]">
                        Juara Utama Turnamen
                      </p>
                      <p className="mt-1 font-display text-xl font-extrabold text-[#F4EFE6]">
                        {activeTournament.participants.find(
                          (p) => p.userId === activeTournament.championUserId
                        )?.nickname ?? "Champion"}{" "}
                        · Gelar {activeTournament.championTitle}
                      </p>
                    </div>
                  ) : null}
                </div>

                {/* OPEN Phase: Registered Roster */}
                {activeTournament.status === "OPEN" ? (
                  <div className="rounded-2xl border border-white/10 bg-[#151D2F] p-5">
                    <h3 className="text-sm font-extrabold text-[#F4EFE6]">
                      Peserta Terdaftar · {activeTournament.participants.length}/
                      {activeTournament.maxPlayers}
                    </h3>
                    {activeTournament.participants.length === 0 ? (
                      <p className="mt-3 text-xs text-[#9CA8C2]">
                        Belum ada peserta yang mendaftar. Jadilah pendaftar
                        pertama!
                      </p>
                    ) : (
                      <div className="mt-3 grid gap-2.5 sm:grid-cols-2 md:grid-cols-4">
                        {activeTournament.participants.map((p, idx) => (
                          <div
                            key={p.userId}
                            className="flex items-center justify-between rounded-xl border border-white/10 bg-[#0D111C] px-3.5 py-2.5 text-xs"
                          >
                            <span className="truncate font-bold text-[#F4EFE6]">
                              #{idx + 1} · {p.nickname}
                            </span>
                            <span className="rounded-full bg-[#41DFB3]/16 px-2 py-0.5 text-[10px] font-extrabold text-[#41DFB3]">
                              Siap
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  /* ACTIVE / FINISHED Phase: Multi-Column Bracket */
                  <div className="grid gap-4 lg:grid-cols-3">
                    {activeTournament.roundThemes.map((roundMeta) => {
                      const matchesInRound = activeTournament.bracket.filter(
                        (m) => m.roundIndex === roundMeta.roundIndex
                      );
                      return (
                        <div
                          key={roundMeta.roundIndex}
                          className="space-y-3 rounded-2xl border border-white/10 bg-[#151D2F] p-4"
                        >
                          <div className="border-b border-white/10 pb-2.5">
                            <div className="text-xs font-extrabold uppercase tracking-wider text-[#F0C457]">
                              {roundMeta.roundName}
                            </div>
                            <div className="text-[11px] font-bold text-[#41DFB3]">
                              Tema: {roundMeta.themeLabel}
                            </div>
                          </div>

                          <div className="space-y-3">
                            {matchesInRound.map((m) => {
                              const isMyMatch = Boolean(
                                payload.user &&
                                  (m.player1?.userId === payload.user.id ||
                                    m.player2?.userId === payload.user.id)
                              );
                              return (
                                <div
                                  key={m.id}
                                  className="space-y-2.5 rounded-xl border border-white/10 bg-[#0D111C] p-3.5"
                                >
                                  <div className="space-y-1.5 text-xs">
                                    <div
                                      className={`flex items-center justify-between rounded-lg px-2.5 py-1.5 font-bold ${
                                        m.winnerUserId &&
                                        m.winnerUserId === m.player1?.userId
                                          ? "bg-[#41DFB3]/18 text-[#41DFB3]"
                                          : "bg-white/5 text-[#F4EFE6]"
                                      }`}
                                    >
                                      <span className="truncate">
                                        {m.player1?.nickname ?? "Menunggu Lawan"}
                                      </span>
                                      {m.winnerUserId &&
                                      m.winnerUserId === m.player1?.userId ? (
                                        <span className="text-[10px] font-black">
                                          MENANG
                                        </span>
                                      ) : null}
                                    </div>
                                    <div
                                      className={`flex items-center justify-between rounded-lg px-2.5 py-1.5 font-bold ${
                                        m.winnerUserId &&
                                        m.winnerUserId === m.player2?.userId
                                          ? "bg-[#41DFB3]/18 text-[#41DFB3]"
                                          : "bg-white/5 text-[#F4EFE6]"
                                      }`}
                                    >
                                      <span className="truncate">
                                        {m.player2?.nickname ?? "Menunggu Lawan"}
                                      </span>
                                      {m.winnerUserId &&
                                      m.winnerUserId === m.player2?.userId ? (
                                        <span className="text-[10px] font-black">
                                          MENANG
                                        </span>
                                      ) : null}
                                    </div>
                                  </div>

                                  {m.roomCode && m.status !== "FINISHED" ? (
                                    <div className="flex flex-wrap gap-1.5 pt-1">
                                      {isMyMatch ? (
                                        <Link
                                          href={`/room/${m.roomCode}`}
                                          className="inline-flex min-h-[38px] flex-1 items-center justify-center rounded-lg bg-[#F0C457] px-3 text-xs font-black text-[#0D111C]"
                                        >
                                          Masuk Match
                                        </Link>
                                      ) : null}
                                      <Link
                                        href={`/room/${m.roomCode}?spectate=1`}
                                        className="inline-flex min-h-[38px] flex-1 items-center justify-center rounded-lg border border-white/15 bg-[#151D2F] px-3 text-xs font-bold text-[#F4EFE6] hover:border-[#41DFB3]/50"
                                      >
                                        Tonton Live
                                      </Link>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          void runTournamentAction(
                                            activeTournament.id,
                                            {
                                              action: "sync_match",
                                              matchId: m.id,
                                            }
                                          )
                                        }
                                        className="inline-flex min-h-[38px] items-center justify-center rounded-lg bg-white/8 px-2.5 text-[11px] font-bold text-[#9CA8C2] hover:text-[#F4EFE6]"
                                      >
                                        Sync
                                      </button>
                                    </div>
                                  ) : null}

                                  {isSuperAdmin &&
                                  m.status !== "FINISHED" &&
                                  m.player1 &&
                                  m.player2 ? (
                                    <div className="flex flex-wrap gap-1.5 border-t border-white/8 pt-2">
                                      <button
                                        type="button"
                                        disabled={busy}
                                        onClick={() =>
                                          void runTournamentAction(
                                            activeTournament.id,
                                            {
                                              action: "force_winner",
                                              matchId: m.id,
                                              winnerUserId: m.player1!.userId,
                                            }
                                          )
                                        }
                                        className="min-h-[34px] flex-1 rounded-lg bg-white/8 px-2 text-[10px] font-bold text-[#F0C457] hover:bg-[#F0C457]/20"
                                      >
                                        WO: {m.player1.nickname}
                                      </button>
                                      <button
                                        type="button"
                                        disabled={busy}
                                        onClick={() =>
                                          void runTournamentAction(
                                            activeTournament.id,
                                            {
                                              action: "force_winner",
                                              matchId: m.id,
                                              winnerUserId: m.player2!.userId,
                                            }
                                          )
                                        }
                                        className="min-h-[34px] flex-1 rounded-lg bg-white/8 px-2 text-[10px] font-bold text-[#F0C457] hover:bg-[#F0C457]/20"
                                      >
                                        WO: {m.player2.nickname}
                                      </button>
                                    </div>
                                  ) : null}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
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
