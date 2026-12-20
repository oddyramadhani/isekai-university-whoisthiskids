"use client";

import React, { useState } from "react";
import type { ImpostorClientDTO } from "@/lib/modes/impostor-mode";
import type { TriviaClientDTO } from "@/lib/modes/trivia-mode";

export function ImpostorArenaPanel({
  data,
  myPlayerId,
  actionBusy,
  onRunAction,
}: {
  data: ImpostorClientDTO;
  myPlayerId?: string;
  actionBusy: boolean;
  onRunAction: (payload: Record<string, unknown>) => Promise<unknown> | unknown;
}) {
  const [clueInput, setClueInput] = useState("");
  const mySeat = data.seats.find((s) => s.seatId === myPlayerId);
  const amAlive = Boolean(mySeat?.alive);
  const currentClues = data.clues.filter((c) => c.round === data.round);

  async function handleSubmitClue(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = clueInput.trim();
    if (trimmed.length < 2 || actionBusy) return;
    await onRunAction({ type: "impostor_clue", clue: trimmed });
    setClueInput("");
  }

  return (
    <div className="relative z-10 flex h-full flex-col justify-between gap-3 p-4 min-[600px]:absolute min-[600px]:inset-0 min-[600px]:overflow-y-auto min-[600px]:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/15 bg-[#0d111c]/90 px-4 py-2.5">
        <div>
          <p className="font-display text-sm font-black text-[#F0C457]">
            Undercover Impostor · Ronde {data.round} dari {data.maxRounds}
          </p>
          <p className="text-xs text-[#C4CADB]">
            {data.phase === "CLUE"
              ? "Tulis 1 petunjuk halus tentang kartumu tanpa menyebut namanya"
              : "Diskusikan petunjuk lalu vote siapa yang memegang kartu berbeda"}
          </p>
        </div>
        <span className="rounded-full bg-[#41DFB3]/16 px-3 py-1 text-xs font-black text-[#41DFB3]">
          {data.phase === "CLUE" ? "Fase Petunjuk" : "Fase Voting"}
        </span>
      </div>

      {data.lastElimination ? (
        <div className="rounded-xl border border-[#F0C457]/40 bg-[#0d111c]/88 px-3.5 py-2 text-xs font-bold text-[#F6F3EC]">
          {data.lastElimination.tie
            ? `Hasil Vote Ronde ${data.lastElimination.round}: Seri, belum ada yang tereliminasi.`
            : `Hasil Vote Ronde ${data.lastElimination.round}: ${data.lastElimination.nickname} tereliminasi · ${
                data.lastElimination.wasImpostor
                  ? "Terbukti Undercover!"
                  : "Ternyata Warga Asli"
              }`}
        </div>
      ) : null}

      <div className="grid gap-3 min-[600px]:grid-cols-[200px_1fr]">
        <div className="rounded-2xl border border-white/15 bg-[#0d111c]/90 p-3">
          <p className="mb-2 text-[11px] font-black uppercase tracking-wider text-[#F0C457]">
            Kartu Rahasiamu
          </p>
          {data.myCard ? (
            <div className="space-y-2">
              <div className="aspect-[5/6] w-full overflow-hidden rounded-xl border border-white/20 bg-[#161f36]">
                {data.myCard.imageUrl ? (
                  <img
                    src={data.myCard.imageUrl}
                    alt={data.myCard.name}
                    className="h-full w-full object-cover object-top"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center font-display text-3xl font-black text-[#F0C457]">
                    {data.myCard.kanjiMark}
                  </div>
                )}
              </div>
              <div>
                <p className="truncate text-sm font-black text-[#F6F3EC]">
                  {data.myCard.name}
                </p>
                <p className="truncate text-xs text-[#9CA8C2]">
                  {data.myCard.origin}
                </p>
              </div>
              {data.myCard.traits.length > 0 ? (
                <div className="flex flex-wrap gap-1">
                  {data.myCard.traits.slice(0, 3).map((tr) => (
                    <span
                      key={tr}
                      className="rounded bg-white/8 px-1.5 py-0.5 text-[10px] font-semibold text-[#C4CADB]"
                    >
                      {tr}
                    </span>
                  ))}
                </div>
              ) : null}
            </div>
          ) : (
            <p className="text-xs text-[#9CA8C2]">Mode penonton aktif.</p>
          )}
        </div>

        <div className="flex flex-col justify-between gap-3 rounded-2xl border border-white/15 bg-[#0d111c]/90 p-3.5">
          <div className="grid gap-2 sm:grid-cols-2">
            {data.seats.map((seat) => {
              const clue = currentClues.find((c) => c.seatId === seat.seatId);
              const hasVoted = data.votedSeatIds.includes(seat.seatId);
              const isMyVote = data.myVote === seat.seatId;
              const canVoteTarget =
                data.phase === "VOTE" &&
                amAlive &&
                seat.alive &&
                seat.seatId !== myPlayerId &&
                !actionBusy;

              return (
                <div
                  key={seat.seatId}
                  className={`flex flex-col justify-between gap-2 rounded-xl border p-2.5 ${
                    !seat.alive
                      ? "border-white/8 bg-black/30 opacity-55"
                      : isMyVote
                        ? "border-[#F47C87] bg-[#B42336]/20"
                        : "border-white/12 bg-[#161f36]/90"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-extrabold text-[#F6F3EC]">
                      {seat.nickname}
                      {seat.isBot ? " · Bot" : ""}
                    </span>
                    <span className="text-[10px] font-bold text-[#9CA8C2]">
                      {!seat.alive
                        ? "Gugur"
                        : data.phase === "VOTE"
                          ? hasVoted
                            ? "Sudah Vote"
                            : "Menimbang"
                          : clue
                            ? "Siap"
                            : "Mengetik"}
                    </span>
                  </div>

                  <p className="min-h-[20px] rounded bg-[#0d111c]/75 px-2 py-1 text-xs text-[#F6F3EC]">
                    {clue ? `"${clue.text}"` : "Belum ada petunjuk..."}
                  </p>

                  {data.phase === "VOTE" && seat.alive && seat.seatId !== myPlayerId ? (
                    <button
                      type="button"
                      disabled={!canVoteTarget}
                      onClick={() =>
                        onRunAction({
                          type: "impostor_vote",
                          targetSeatId: seat.seatId,
                        })
                      }
                      className={`min-h-[38px] rounded-lg px-3 text-xs font-black transition-colors ${
                        isMyVote
                          ? "bg-[#F47C87] text-[#1A090D]"
                          : "bg-white/10 text-[#F6F3EC] hover:bg-[#F0C457] hover:text-[#0D111C] disabled:opacity-45"
                      }`}
                    >
                      {isMyVote ? "Pilihan Vote Kamu" : `Vote ${seat.nickname}`}
                    </button>
                  ) : null}
                </div>
              );
            })}
          </div>

          {data.phase === "CLUE" && amAlive ? (
            data.mySubmittedClue ? (
              <p className="rounded-xl bg-[#41DFB3]/14 px-3 py-2 text-xs font-bold text-[#41DFB3]">
                Petunjukmu sudah terkirim. Menunggu pemain lain selesai...
              </p>
            ) : (
              <form onSubmit={handleSubmitClue} className="flex gap-2">
                <input
                  type="text"
                  value={clueInput}
                  maxLength={60}
                  onChange={(e) => setClueInput(e.target.value)}
                  placeholder="Tulis 1 petunjuk singkat..."
                  className="min-h-[42px] flex-1 rounded-xl border border-white/15 bg-[#161f36] px-3 text-xs text-[#F6F3EC] placeholder:text-[#9CA8C2]"
                />
                <button
                  type="submit"
                  disabled={actionBusy || clueInput.trim().length < 2}
                  className="min-h-[42px] rounded-xl bg-[#F0C457] px-4 text-xs font-black text-[#0D111C] hover:bg-[#f7d57b] disabled:opacity-45"
                >
                  Kirim Petunjuk
                </button>
              </form>
            )
          ) : null}
        </div>
      </div>
    </div>
  );
}

export function TriviaArenaPanel({
  data,
  isHost,
  actionBusy,
  onRunAction,
}: {
  data: TriviaClientDTO;
  isHost: boolean;
  actionBusy: boolean;
  onRunAction: (payload: Record<string, unknown>) => Promise<unknown> | unknown;
}) {
  const [guessText, setGuessText] = useState("");
  const attemptsLeft = Math.max(0, data.maxAttempts - data.myAttemptsUsed);
  const canGuess = !data.mySolved && attemptsLeft > 0 && !actionBusy;

  async function handleGuess(e: React.FormEvent) {
    e.preventDefault();
    const clean = guessText.trim();
    if (clean.length < 2 || !canGuess) return;
    await onRunAction({ type: "trivia_guess", guess: clean });
    setGuessText("");
  }

  return (
    <div className="relative z-10 flex h-full flex-col justify-between gap-3 p-4 min-[600px]:absolute min-[600px]:inset-0 min-[600px]:overflow-y-auto min-[600px]:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/15 bg-[#0d111c]/90 px-4 py-2.5">
        <div>
          <p className="font-display text-sm font-black text-[#F0C457]">
            Speed Trivia · Soal {data.roundNumber} dari {data.totalQuestions}
          </p>
          <p className="text-xs text-[#C4CADB]">
            Tahap Petunjuk {data.effectiveStage}/4 · Semakin cepat menebak semakin tinggi skor
          </p>
        </div>
        <div className="flex items-center gap-2">
          {data.effectiveStage < 4 ? (
            <button
              type="button"
              disabled={actionBusy}
              onClick={() => onRunAction({ type: "trivia_reveal_clue" })}
              className="min-h-[38px] rounded-xl bg-white/10 px-3 text-xs font-bold text-[#F6F3EC] hover:bg-white/20 disabled:opacity-45"
            >
              Buka Petunjuk
            </button>
          ) : null}
          {isHost || data.canAnyoneSkip ? (
            <button
              type="button"
              disabled={actionBusy}
              onClick={() => onRunAction({ type: "trivia_next" })}
              className="min-h-[38px] rounded-xl bg-[#F0C457]/18 px-3 text-xs font-black text-[#F0C457] ring-1 ring-[#F0C457]/45 hover:bg-[#F0C457] hover:text-[#0D111C] disabled:opacity-45"
            >
              Soal Berikutnya
            </button>
          ) : null}
        </div>
      </div>

      {data.previousAnswer ? (
        <div className="flex items-center gap-3 rounded-xl border border-[#41DFB3]/40 bg-[#0d111c]/88 px-3.5 py-2 text-xs">
          {data.previousAnswer.imageUrl ? (
            <img
              src={data.previousAnswer.imageUrl}
              alt={data.previousAnswer.name}
              className="h-9 w-9 rounded-lg object-cover object-top"
            />
          ) : null}
          <div>
            <p className="font-extrabold text-[#41DFB3]">
              Jawaban Soal {data.previousAnswer.roundNumber}: {data.previousAnswer.name}
            </p>
            <p className="text-[#9CA8C2]">
              {data.previousAnswer.origin}
              {data.previousAnswer.firstSolverName
                ? ` · Tercepat: ${data.previousAnswer.firstSolverName}`
                : ""}
            </p>
          </div>
        </div>
      ) : null}

      <div className="grid gap-3 min-[600px]:grid-cols-[1fr_240px]">
        <div className="flex flex-col justify-between gap-3 rounded-2xl border border-white/15 bg-[#0d111c]/90 p-4">
          <div className="space-y-2">
            <p className="text-[11px] font-black uppercase tracking-wider text-[#F0C457]">
              Petunjuk Terbuka
            </p>
            {data.clues.map((cl, i) => (
              <div
                key={i}
                className="rounded-xl border border-white/10 bg-[#161f36] px-3.5 py-2.5 text-xs font-bold text-[#F6F3EC]"
              >
                {i + 1}. {cl}
              </div>
            ))}
          </div>

          {data.mySolved ? (
            <div className="rounded-xl border border-[#41DFB3]/50 bg-[#41DFB3]/16 px-3.5 py-2.5 text-xs font-black text-[#41DFB3]">
              Tebakanmu Benar! +{data.mySolved.points} Skor · Menunggu pemain lain selesai
            </div>
          ) : attemptsLeft <= 0 ? (
            <div className="rounded-xl border border-[#F47C87]/50 bg-[#B42336]/20 px-3.5 py-2.5 text-xs font-bold text-[#F47C87]">
              Kesempatan menebak di soal ini habis. Tunggu soal berikutnya!
            </div>
          ) : (
            <form onSubmit={handleGuess} className="flex gap-2">
              <input
                type="text"
                value={guessText}
                onChange={(e) => setGuessText(e.target.value)}
                placeholder={`Ketik nama karakter · Sisa ${attemptsLeft} percobaan`}
                className="min-h-[44px] flex-1 rounded-xl border border-white/15 bg-[#161f36] px-3.5 text-xs text-[#F6F3EC] placeholder:text-[#9CA8C2]"
              />
              <button
                type="submit"
                disabled={!canGuess || guessText.trim().length < 2}
                className="min-h-[44px] rounded-xl bg-[#41DFB3] px-5 text-xs font-black text-[#091512] hover:bg-[#5ce8c2] disabled:opacity-45"
              >
                Tebak
              </button>
            </form>
          )}
        </div>

        <div className="rounded-2xl border border-white/15 bg-[#0d111c]/90 p-3.5">
          <p className="mb-2 text-[11px] font-black uppercase tracking-wider text-[#F0C457]">
            Klasemen Live
          </p>
          <div className="space-y-1.5">
            {data.scores.map((sc, idx) => {
              const solvedNow = data.solvedPlayerIds.includes(sc.playerId);
              return (
                <div
                  key={sc.playerId}
                  className="flex items-center justify-between gap-2 rounded-xl bg-[#161f36] px-3 py-2 text-xs"
                >
                  <span className="truncate font-bold text-[#F6F3EC]">
                    #{idx + 1} {sc.nickname}
                    {solvedNow ? " · Benar" : ""}
                  </span>
                  <span className="rounded-full bg-[#F0C457]/18 px-2 py-0.5 font-mono text-[11px] font-black text-[#F0C457]">
                    {sc.score}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

export function PartyFinishedSummary({
  impostor,
  trivia,
}: {
  impostor?: ImpostorClientDTO | null;
  trivia?: TriviaClientDTO | null;
}) {
  if (impostor && impostor.reveal) {
    return (
      <div className="mb-6 space-y-3">
        <h2 className="font-display text-xl font-extrabold text-[#F0C457]">
          Hasil Undercover ·{" "}
          {impostor.winner === "IMPOSTORS"
            ? "Kemenangan Undercover!"
            : "Kemenangan Warga Asli!"}
        </h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-2xl bg-[var(--bg-card)]/90 p-4 ring-1 ring-white/10">
            <p className="text-xs font-black uppercase text-[#41DFB3]">
              Kartu Warga Mayoritas
            </p>
            <p className="mt-1 text-base font-extrabold text-[#F6F3EC]">
              {impostor.reveal.civilian.name}
            </p>
            <p className="text-xs text-[#9CA8C2]">
              {impostor.reveal.civilian.origin}
            </p>
          </div>
          <div className="rounded-2xl bg-[var(--bg-card)]/90 p-4 ring-1 ring-[#F47C87]/40">
            <p className="text-xs font-black uppercase text-[#F47C87]">
              Kartu Undercover Impostor
            </p>
            <p className="mt-1 text-base font-extrabold text-[#F6F3EC]">
              {impostor.reveal.impostor.name}
            </p>
            <p className="text-xs text-[#9CA8C2]">
              Pemegang:{" "}
              {impostor.seats
                .filter((s) =>
                  impostor.reveal?.impostorIds.includes(s.seatId)
                )
                .map((s) => s.nickname)
                .join(", ")}
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (trivia) {
    return (
      <div className="mb-6 space-y-3">
        <h2 className="font-display text-xl font-extrabold text-[#F0C457]">
          Klasemen Akhir Speed Trivia
        </h2>
        <div className="grid gap-2.5 sm:grid-cols-2">
          {trivia.scores.map((sc, idx) => (
            <div
              key={sc.playerId}
              className="flex items-center justify-between rounded-2xl bg-[var(--bg-card)]/90 px-4 py-3 ring-1 ring-white/10"
            >
              <span className="text-sm font-extrabold text-[#F6F3EC]">
                #{idx + 1} · {sc.nickname} · {sc.solvedCount}/{trivia.totalQuestions} Benar
              </span>
              <span className="rounded-full bg-[#41DFB3]/18 px-3 py-1 font-mono text-xs font-black text-[#41DFB3]">
                {sc.score} Skor
              </span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return null;
}
