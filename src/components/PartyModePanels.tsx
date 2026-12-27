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
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-sm border border-[#283248] bg-[#0B0C10]/94 px-4 py-2.5">
        <div>
          <p className="font-display text-sm uppercase tracking-wide text-[#68A3FF]">
            UNDERCOVER IMPOSTOR // RONDE {data.round}/{data.maxRounds}
          </p>
          <p className="text-xs text-[#9BA7C2]">
            {data.phase === "CLUE"
              ? "Tulis 1 petunjuk taktis tentang kartumu tanpa membocorkan namanya"
              : "Analisis petunjuk semua kursi lalu vote pemegang kartu berbeda"}
          </p>
        </div>
        <span
          className={`rounded-sm px-3 py-1 font-mono text-xs font-extrabold uppercase tracking-wider ${
            data.phase === "CLUE"
              ? "bg-[#2979FF]/18 text-[#78ACFF] ring-1 ring-[#2979FF]/45"
              : "bg-[#FF3355]/18 text-[#FF5C77] ring-1 ring-[#FF3355]/45"
          }`}
        >
          {data.phase === "CLUE" ? "CLUE PHASE" : "VOTE PHASE"}
        </span>
      </div>

      {data.lastElimination ? (
        <div className="rounded-sm border border-[#FFC83B]/45 bg-[#0B0C10]/92 px-3.5 py-2 font-mono text-xs font-bold text-[#F2F5FA]">
          {data.lastElimination.tie
            ? `VOTE RONDE ${data.lastElimination.round}: SERI // TIDAK ADA ELIMINASI`
            : `VOTE RONDE ${data.lastElimination.round}: ${data.lastElimination.nickname} GUGUR // ${
                data.lastElimination.wasImpostor
                  ? "TERBUKTI UNDERCOVER!"
                  : "WARGA ASLI"
              }`}
        </div>
      ) : null}

      <div className="grid gap-3 min-[600px]:grid-cols-[204px_1fr]">
        <div className="rounded-sm border border-[#283248] bg-[#0B0C10]/94 p-3">
          <p className="mb-2 font-mono text-[10px] font-extrabold uppercase tracking-widest text-[#68A3FF]">
            IDENTITAS RAHASIAMU
          </p>
          {data.myCard ? (
            <div className="space-y-2">
              <div className="aspect-[5/6] w-full overflow-hidden rounded-sm border border-[#283248] bg-[#13161F]">
                {data.myCard.imageUrl ? (
                  <img
                    src={data.myCard.imageUrl}
                    alt={data.myCard.name}
                    className="h-full w-full object-cover object-top"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center font-display text-3xl text-[#68A3FF]">
                    {data.myCard.kanjiMark}
                  </div>
                )}
              </div>
              <div>
                <p className="truncate text-sm font-black text-[#F2F5FA]">
                  {data.myCard.name}
                </p>
                <p className="truncate text-xs text-[#9BA7C2]">
                  {data.myCard.origin}
                </p>
              </div>
              {data.myCard.traits.length > 0 ? (
                <div className="flex flex-wrap gap-1">
                  {data.myCard.traits.slice(0, 3).map((tr) => (
                    <span
                      key={tr}
                      className="rounded-sm border border-[#283248] bg-[#13161F] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#9BA7C2]"
                    >
                      {tr}
                    </span>
                  ))}
                </div>
              ) : null}
            </div>
          ) : (
            <p className="text-xs text-[#9BA7C2]">Mode penonton aktif.</p>
          )}
        </div>

        <div className="flex flex-col justify-between gap-3 rounded-sm border border-[#283248] bg-[#0B0C10]/94 p-3.5">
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
                  className={`flex flex-col justify-between gap-2 rounded-sm border p-2.5 ${
                    !seat.alive
                      ? "border-[#1E2433] bg-black/40 opacity-55"
                      : isMyVote
                        ? "border-[#FF3355] bg-[#FF3355]/16"
                        : "border-[#283248] bg-[#13161F]/95"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-extrabold text-[#F2F5FA]">
                      {seat.nickname}
                      {seat.isBot ? " · BOT" : ""}
                    </span>
                    <span className="font-mono text-[10px] font-bold uppercase text-[#9BA7C2]">
                      {!seat.alive
                        ? "ELIMINATED"
                        : data.phase === "VOTE"
                          ? hasVoted
                            ? "LOCKED"
                            : "VOTING"
                          : clue
                            ? "READY"
                            : "TYPING"}
                    </span>
                  </div>

                  <p className="min-h-[24px] rounded-sm border border-[#242D40] bg-[#0B0C10] px-2 py-1 text-xs text-[#F2F5FA]">
                    {clue ? `"${clue.text}"` : "Belum ada petunjuk..."}
                  </p>

                  {data.phase === "VOTE" &&
                  seat.alive &&
                  seat.seatId !== myPlayerId ? (
                    <button
                      type="button"
                      disabled={!canVoteTarget}
                      onClick={() =>
                        onRunAction({
                          type: "impostor_vote",
                          targetSeatId: seat.seatId,
                        })
                      }
                      className={`esports-chamfer-sm min-h-[44px] px-3 font-mono text-xs font-extrabold uppercase tracking-wider transition-colors ${
                        isMyVote
                          ? "bg-[#FF3355] text-white"
                          : "border border-[#283248] bg-[#0B0C10] text-[#F2F5FA] hover:border-[#FF3355] hover:bg-[#FF3355]/20 disabled:opacity-45"
                      }`}
                    >
                      {isMyVote ? "TARGET TERKUNCI" : `VOTE ${seat.nickname}`}
                    </button>
                  ) : null}
                </div>
              );
            })}
          </div>

          {data.phase === "CLUE" && amAlive ? (
            data.mySubmittedClue ? (
              <p className="rounded-sm border border-[#18E299]/40 bg-[#18E299]/14 px-3 py-2 font-mono text-xs font-bold text-[#18E299]">
                PETUNJUK TERKIRIM // MENUNGGU PEMAIN LAIN...
              </p>
            ) : (
              <form onSubmit={handleSubmitClue} className="flex gap-2">
                <input
                  type="text"
                  aria-label="Tulis petunjuk singkat kartumu"
                  value={clueInput}
                  maxLength={60}
                  onChange={(e) => setClueInput(e.target.value)}
                  placeholder="Tulis 1 petunjuk singkat..."
                  className="min-h-[44px] flex-1 rounded-sm border border-[#283248] bg-[#13161F] px-3 text-xs text-[#F2F5FA] placeholder:text-[#697796] focus:border-[#2979FF] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={actionBusy || clueInput.trim().length < 2}
                  className="esports-chamfer-sm min-h-[44px] bg-[#2979FF] px-4 font-mono text-xs font-extrabold uppercase tracking-wider text-white hover:bg-[#448AFF] disabled:opacity-45"
                >
                  Kirim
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
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-sm border border-[#283248] bg-[#0B0C10]/94 px-4 py-2.5">
        <div>
          <p className="font-display text-sm uppercase tracking-wide text-[#68A3FF]">
            SPEED TRIVIA // SOAL {data.roundNumber}/{data.totalQuestions}
          </p>
          <p className="text-xs text-[#9BA7C2]">
            CLUE STAGE {data.effectiveStage}/4 · Semakin cepat menebak semakin
            tinggi poin
          </p>
        </div>
        <div className="flex items-center gap-2">
          {data.effectiveStage < 4 ? (
            <button
              type="button"
              disabled={actionBusy}
              onClick={() => onRunAction({ type: "trivia_reveal_clue" })}
              className="esports-chamfer-sm min-h-[44px] border border-[#283248] bg-[#13161F] px-3 font-mono text-xs font-bold uppercase text-[#F2F5FA] hover:border-[#2979FF] disabled:opacity-45"
            >
              + Buka Clue
            </button>
          ) : null}
          {isHost || data.canAnyoneSkip ? (
            <button
              type="button"
              disabled={actionBusy}
              onClick={() => onRunAction({ type: "trivia_next" })}
              className="esports-chamfer-sm min-h-[44px] border border-[#FFC83B]/50 bg-[#FFC83B]/15 px-3 font-mono text-xs font-extrabold uppercase text-[#FFC83B] hover:bg-[#FFC83B] hover:text-[#0B0C10] disabled:opacity-45"
            >
              Soal Berikutnya
            </button>
          ) : null}
        </div>
      </div>

      {data.previousAnswer ? (
        <div className="flex items-center gap-3 rounded-sm border border-[#18E299]/45 bg-[#0B0C10]/92 px-3.5 py-2 text-xs">
          {data.previousAnswer.imageUrl ? (
            <img
              src={data.previousAnswer.imageUrl}
              alt={data.previousAnswer.name}
              className="h-9 w-9 rounded-sm border border-[#283248] object-cover object-top"
            />
          ) : null}
          <div>
            <p className="font-extrabold text-[#18E299]">
              JAWABAN SOAL #{data.previousAnswer.roundNumber}:{" "}
              {data.previousAnswer.name}
            </p>
            <p className="text-[#9BA7C2]">
              {data.previousAnswer.origin}
              {data.previousAnswer.firstSolverName
                ? ` · FIRST BLOOD: ${data.previousAnswer.firstSolverName}`
                : ""}
            </p>
          </div>
        </div>
      ) : null}

      <div className="grid gap-3 min-[600px]:grid-cols-[1fr_248px]">
        <div className="flex flex-col justify-between gap-3 rounded-sm border border-[#283248] bg-[#0B0C10]/94 p-4">
          <div className="space-y-2">
            <p className="font-mono text-[10px] font-extrabold uppercase tracking-widest text-[#68A3FF]">
              DECRYPTED CLUES // PETUNJUK TERBUKA
            </p>
            {data.clues.map((cl, i) => (
              <div
                key={i}
                className="rounded-sm border border-[#283248] bg-[#13161F] px-3.5 py-2.5 text-xs font-bold text-[#F2F5FA]"
              >
                <span className="mr-2 font-mono text-[#FFC83B]">0{i + 1}</span>
                {cl}
              </div>
            ))}
          </div>

          {data.mySolved ? (
            <div className="rounded-sm border border-[#18E299]/50 bg-[#18E299]/16 px-3.5 py-2.5 font-mono text-xs font-extrabold text-[#18E299]">
              TARGET CONFIRMED! +{data.mySolved.points} PTS // MENUNGGU SOAL
              BERIKUTNYA
            </div>
          ) : attemptsLeft <= 0 ? (
            <div className="rounded-sm border border-[#FF3355]/50 bg-[#FF3355]/16 px-3.5 py-2.5 font-mono text-xs font-bold text-[#FF5C77]">
              PERCOBAAN HABIS // TUNGGU SOAL BERIKUTNYA
            </div>
          ) : (
            <form onSubmit={handleGuess} className="flex gap-2">
              <input
                type="text"
                aria-label="Ketik tebakan karakter Speed Trivia"
                value={guessText}
                onChange={(e) => setGuessText(e.target.value)}
                placeholder={`Ketik nama karakter · Sisa ${attemptsLeft} percobaan`}
                className="min-h-[44px] flex-1 rounded-sm border border-[#283248] bg-[#13161F] px-3.5 text-xs text-[#F2F5FA] placeholder:text-[#697796] focus:border-[#2979FF] focus:outline-none"
              />
              <button
                type="submit"
                disabled={!canGuess || guessText.trim().length < 2}
                className="esports-chamfer-sm min-h-[44px] bg-[#18E299] px-5 font-mono text-xs font-black uppercase tracking-wider text-[#071510] hover:bg-[#34F0AC] disabled:opacity-45"
              >
                Tebak
              </button>
            </form>
          )}
        </div>

        <div className="rounded-sm border border-[#283248] bg-[#0B0C10]/94 p-3.5">
          <p className="mb-2 font-mono text-[10px] font-extrabold uppercase tracking-widest text-[#FFC83B]">
            LIVE SCOREBOARD
          </p>
          <div className="space-y-1.5">
            {data.scores.map((sc, idx) => {
              const solvedNow = data.solvedPlayerIds.includes(sc.playerId);
              return (
                <div
                  key={sc.playerId}
                  className="flex items-center justify-between gap-2 rounded-sm border border-[#242D40] bg-[#13161F] px-3 py-2 text-xs"
                >
                  <span className="truncate font-bold text-[#F2F5FA]">
                    <span className="mr-1.5 font-mono text-[#68A3FF]">
                      #{idx + 1}
                    </span>
                    {sc.nickname}
                    {solvedNow ? (
                      <span className="ml-1 font-mono text-[10px] text-[#18E299]">
                        OK
                      </span>
                    ) : null}
                  </span>
                  <span className="rounded-sm bg-[#FFC83B]/16 px-2 py-0.5 font-mono text-[11px] font-black tabular-nums text-[#FFC83B]">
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
        <h2 className="font-display text-xl uppercase tracking-wide text-[#FFC83B]">
          HASIL UNDERCOVER //{" "}
          {impostor.winner === "IMPOSTORS"
            ? "UNDERCOVER VICTORY"
            : "CIVILIAN VICTORY"}
        </h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-sm border border-[#18E299]/45 bg-[#13161F] p-4">
            <p className="font-mono text-xs font-extrabold uppercase tracking-wider text-[#18E299]">
              KARTU WARGA MAYORITAS
            </p>
            <p className="mt-1 text-base font-extrabold text-[#F2F5FA]">
              {impostor.reveal.civilian.name}
            </p>
            <p className="text-xs text-[#9BA7C2]">
              {impostor.reveal.civilian.origin}
            </p>
          </div>
          <div className="rounded-sm border border-[#FF3355]/50 bg-[#13161F] p-4">
            <p className="font-mono text-xs font-extrabold uppercase tracking-wider text-[#FF5C77]">
              KARTU UNDERCOVER IMPOSTOR
            </p>
            <p className="mt-1 text-base font-extrabold text-[#F2F5FA]">
              {impostor.reveal.impostor.name}
            </p>
            <p className="text-xs text-[#9BA7C2]">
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
        <h2 className="font-display text-xl uppercase tracking-wide text-[#FFC83B]">
          KLASEMEN AKHIR SPEED TRIVIA
        </h2>
        <div className="grid gap-2.5 sm:grid-cols-2">
          {trivia.scores.map((sc, idx) => (
            <div
              key={sc.playerId}
              className="flex items-center justify-between rounded-sm border border-[#283248] bg-[#13161F] px-4 py-3"
            >
              <span className="text-sm font-extrabold text-[#F2F5FA]">
                <span className="mr-1.5 font-mono text-[#68A3FF]">
                  #{idx + 1}
                </span>
                {sc.nickname} · {sc.solvedCount}/{trivia.totalQuestions} Benar
              </span>
              <span className="rounded-sm bg-[#18E299]/16 px-3 py-1 font-mono text-xs font-black tabular-nums text-[#18E299]">
                {sc.score} PTS
              </span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return null;
}
