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
    const res = await onRunAction({ type: "impostor_clue", clue: trimmed });
    if (res) setClueInput("");
  }

  return (
    <div className="relative z-10 flex flex-col justify-between gap-3 p-3.5 sm:p-4 tabletop:absolute tabletop:inset-0 tabletop:h-full tabletop:overflow-y-auto tabletop:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#2B303C] bg-[#111318] px-4 py-2.5">
        <div className="min-w-0 flex-1">
          <p className="font-display text-sm font-bold text-[#8EB0EC]">
            Undercover Impostor · Ronde {data.round}/{data.maxRounds}
          </p>
          <p className="text-xs text-[#949BA8]">
            {data.phase === "CLUE"
              ? "Tulis 1 petunjuk singkat tentang kartumu tanpa membocorkan namanya"
              : "Analisis petunjuk semua kursi lalu vote pemegang kartu berbeda"}
          </p>
        </div>
        <span
          className={`rounded-md border px-3 py-1 text-xs font-semibold ${
            data.phase === "CLUE"
              ? "border-[#3D67B5] bg-[#181B22] text-[#8EB0EC]"
              : "border-[#6E3843] bg-[#331F25] text-[#E68A95]"
          }`}
        >
          {data.phase === "CLUE" ? "Fase Petunjuk" : "Fase Voting"}
        </span>
      </div>

      {data.lastElimination ? (
        <div className="rounded-lg border border-[#5E4E2E] bg-[#2B2418] px-3.5 py-2 text-xs font-semibold text-[#ECEAE4]">
          {data.lastElimination.tie
            ? `Vote Ronde ${data.lastElimination.round}: Seri, tidak ada eliminasi`
            : `Vote Ronde ${data.lastElimination.round}: ${data.lastElimination.nickname} gugur · ${
                data.lastElimination.wasImpostor
                  ? "Terbukti Undercover!"
                  : "Warga Asli"
              }`}
        </div>
      ) : null}

      <div className="flex min-w-0 flex-col gap-3 md:flex-row">
        <div className="w-full min-w-0 rounded-xl border border-[#2B303C] bg-[#111318] p-3 md:w-[204px] md:shrink-0">
          <p className="mb-2 text-[11px] font-semibold text-[#8EB0EC]">
            Identitas Rahasiamu
          </p>
          {data.myCard ? (
            <div className="space-y-2">
              <div className="relative aspect-[734/1024] w-full overflow-hidden rounded-lg border border-[#2B303C] bg-[#181B22]">
                {data.myCard.imageUrl ? (
                  <img
                    src={data.myCard.imageUrl}
                    alt={data.myCard.name}
                    className="absolute inset-0 h-full w-full object-cover object-top"
                  />
                ) : (
                  <div className="absolute inset-0 flex h-full w-full items-center justify-center font-display text-3xl font-bold text-[#8EB0EC]">
                    {data.myCard.kanjiMark}
                  </div>
                )}
              </div>
              <div>
                <p className="truncate text-sm font-bold text-[#ECEAE4]">
                  {data.myCard.name}
                </p>
                <p className="truncate text-xs text-[#949BA8]">
                  {data.myCard.origin}
                </p>
              </div>
              {data.myCard.traits.length > 0 ? (
                <div className="flex flex-wrap gap-1">
                  {data.myCard.traits.slice(0, 3).map((tr) => (
                    <span
                      key={tr}
                      className="rounded-md border border-[#2B303C] bg-[#181B22] px-1.5 py-0.5 text-[10px] font-semibold text-[#B8BDC8]"
                    >
                      {tr}
                    </span>
                  ))}
                </div>
              ) : null}
            </div>
          ) : (
            <p className="text-xs text-[#949BA8]">Mode penonton aktif.</p>
          )}
        </div>

        <div className="flex min-w-0 flex-1 flex-col justify-between gap-3 rounded-xl border border-[#2B303C] bg-[#111318] p-3.5">
          <div className="flex flex-wrap gap-2">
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
                  className={`flex w-full min-w-0 flex-col justify-between gap-2 rounded-lg border p-2.5 sm:w-[calc(50%-0.25rem)] ${
                    !seat.alive
                      ? "border-[#252B3B] bg-[#0D1019] opacity-55"
                      : isMyVote
                        ? "border-[#6E3843] bg-[#331F25]"
                        : "border-[#2B303C] bg-[#181B22]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-bold text-[#ECEAE4]">
                      {seat.nickname}
                      {seat.isBot ? " · Bot" : ""}
                    </span>
                    <span className="text-[10px] font-semibold text-[#949BA8]">
                      {!seat.alive
                        ? "Gugur"
                        : data.phase === "VOTE"
                          ? hasVoted
                            ? "Terkunci"
                            : "Memilih"
                          : clue
                            ? "Siap"
                            : "Mengetik"}
                    </span>
                  </div>

                  <p className="min-h-[24px] rounded-md border border-[#252B3B] bg-[#111318] px-2 py-1 text-xs text-[#ECEAE4]">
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
                      className={`min-h-[44px] rounded-lg px-3 text-xs font-semibold transition-colors ${
                        isMyVote
                          ? "bg-[#D96B78] text-[#121318]"
                          : "border border-[#2B303C] bg-[#111318] text-[#ECEAE4] hover:border-[#6E3843] hover:bg-[#331F25] disabled:opacity-45"
                      }`}
                    >
                      {isMyVote ? "Target Terkunci" : `Vote ${seat.nickname}`}
                    </button>
                  ) : null}
                </div>
              );
            })}
          </div>

          {data.phase === "CLUE" && amAlive ? (
            data.mySubmittedClue ? (
              <p className="rounded-lg border border-[#3D67B5] bg-[#1F232C] px-3 py-2 text-xs font-semibold text-[#8EB0EC]">
                Petunjuk terkirim. Menunggu pemain lain...
              </p>
            ) : (
              <form onSubmit={handleSubmitClue} className="flex flex-wrap gap-2 sm:flex-nowrap">
                <input
                  type="text"
                  aria-label="Tulis petunjuk singkat kartumu"
                  value={clueInput}
                  maxLength={60}
                  onChange={(e) => setClueInput(e.target.value)}
                  placeholder="Tulis 1 petunjuk singkat..."
                  className="min-h-[44px] min-w-0 flex-1 rounded-lg border border-[#2B303C] bg-[#181B22] px-3 text-xs text-[#ECEAE4] placeholder:text-[#949BA8] focus:border-[#5682D4] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={actionBusy || clueInput.trim().length < 2}
                  className="min-h-[44px] shrink-0 rounded-lg bg-[#3D67B5] px-4 text-xs font-semibold text-white hover:bg-[#4974C4] disabled:opacity-45"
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
  const [wrongNotice, setWrongNotice] = useState("");
  const [lastRoundNumber, setLastRoundNumber] = useState(data.roundNumber);
  if (lastRoundNumber !== data.roundNumber) {
    setLastRoundNumber(data.roundNumber);
    setWrongNotice("");
  }
  const attemptsLeft = Math.max(0, data.maxAttempts - data.myAttemptsUsed);
  const canGuess = !data.mySolved && attemptsLeft > 0 && !actionBusy;

  async function handleGuess(e: React.FormEvent) {
    e.preventDefault();
    const clean = guessText.trim();
    if (clean.length < 2 || !canGuess) return;
    setWrongNotice("");
    const res = (await onRunAction({
      type: "trivia_guess",
      guess: clean,
    })) as { ok?: boolean; correct?: boolean } | null;
    if (res) {
      setGuessText("");
      if (res.correct === false) {
        setWrongNotice(`"${clean}" belum tepat. Coba lagi!`);
      }
    }
  }

  return (
    <div className="relative z-10 flex flex-col justify-between gap-3 p-3.5 sm:p-4 tabletop:absolute tabletop:inset-0 tabletop:h-full tabletop:overflow-y-auto tabletop:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#2B303C] bg-[#111318] px-4 py-2.5">
        <div className="min-w-0 flex-1">
          <p className="font-display text-sm font-bold text-[#8EB0EC]">
            Speed Trivia · Soal {data.roundNumber}/{data.totalQuestions}
          </p>
          <p className="text-xs text-[#949BA8]">
            Tahap Petunjuk {data.effectiveStage}/4 · Semakin cepat menebak semakin tinggi poin
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {data.effectiveStage < 4 ? (
            <button
              type="button"
              disabled={actionBusy}
              onClick={() => onRunAction({ type: "trivia_reveal_clue" })}
              className="min-h-[44px] rounded-lg border border-[#2B303C] bg-[#181B22] px-3 text-xs font-semibold text-[#ECEAE4] hover:border-[#4A5366] disabled:opacity-45"
            >
              + Buka Clue
            </button>
          ) : null}
          {isHost || data.canAnyoneSkip ? (
            <button
              type="button"
              disabled={actionBusy}
              onClick={() => onRunAction({ type: "trivia_next" })}
              className="min-h-[44px] rounded-lg border border-[#5E4E2E] bg-[#2B2418] px-3 text-xs font-semibold text-[#CFA861] hover:bg-[#CFA861] hover:text-[#121318] disabled:opacity-45"
            >
              Soal Berikutnya
            </button>
          ) : null}
        </div>
      </div>

      {data.previousAnswer ? (
        <div className="flex items-center gap-3 rounded-lg border border-[#3D67B5] bg-[#1F232C] px-3.5 py-2 text-xs">
          {data.previousAnswer.imageUrl ? (
            <img
              src={data.previousAnswer.imageUrl}
              alt={data.previousAnswer.name}
              className="h-9 w-9 rounded-md border border-[#3D67B5] object-cover object-top"
            />
          ) : null}
          <div>
            <p className="font-bold text-[#8EB0EC]">
              Jawaban Soal #{data.previousAnswer.roundNumber}:{" "}
              {data.previousAnswer.name}
            </p>
            <p className="text-[#ECEAE4]">
              {data.previousAnswer.origin}
              {data.previousAnswer.firstSolverName
                ? ` · Tercepat: ${data.previousAnswer.firstSolverName}`
                : ""}
            </p>
          </div>
        </div>
      ) : null}

      <div className="flex min-w-0 flex-col gap-3 md:flex-row">
        <div className="flex min-w-0 flex-1 flex-col justify-between gap-3 rounded-xl border border-[#2B303C] bg-[#111318] p-4">
          <div className="space-y-2">
            <p className="text-[11px] font-semibold text-[#8EB0EC]">
              Petunjuk Terbuka
            </p>
            {data.clues.map((cl, i) => (
              <div
                key={i}
                className="rounded-lg border border-[#2B303C] bg-[#181B22] px-3.5 py-2.5 text-xs font-semibold text-[#ECEAE4]"
              >
                <span className="mr-2 font-bold tabular-nums text-[#CFA861]">
                  0{i + 1}
                </span>
                {cl}
              </div>
            ))}
          </div>

          {data.mySolved ? (
            <div className="rounded-lg border border-[#3D67B5] bg-[#1F232C] px-3.5 py-2.5 text-xs font-semibold text-[#8EB0EC]">
              Tepat! +{data.mySolved.points} pt · Menunggu soal berikutnya
            </div>
          ) : attemptsLeft <= 0 ? (
            <div className="rounded-lg border border-[#6E3843] bg-[#331F25] px-3.5 py-2.5 text-xs font-semibold text-[#E68A95]">
              Percobaan habis · Tunggu soal berikutnya
            </div>
          ) : (
            <div className="space-y-1.5">
              <form onSubmit={handleGuess} className="flex flex-wrap gap-2 sm:flex-nowrap">
                <input
                  type="text"
                  aria-label="Ketik tebakan karakter Speed Trivia"
                  value={guessText}
                  onChange={(e) => {
                    setGuessText(e.target.value);
                    if (wrongNotice) setWrongNotice("");
                  }}
                  placeholder={`Ketik nama karakter · Sisa ${attemptsLeft} percobaan`}
                  className="min-h-[44px] min-w-0 flex-1 rounded-lg border border-[#2B303C] bg-[#181B22] px-3.5 text-xs text-[#ECEAE4] placeholder:text-[#949BA8] focus:border-[#5682D4] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!canGuess || guessText.trim().length < 2}
                  className="min-h-[44px] shrink-0 rounded-lg bg-[#3D67B5] px-5 text-xs font-semibold text-white hover:bg-[#4974C4] disabled:opacity-45"
                >
                  Tebak
                </button>
              </form>
              {wrongNotice ? (
                <p
                  role="status"
                  className="rounded-md border border-[#6E3843] bg-[#331F25] px-3 py-1.5 text-xs font-semibold text-[#E68A95]"
                >
                  {wrongNotice}
                </p>
              ) : null}
            </div>
          )}
        </div>

        <div className="w-full min-w-0 rounded-xl border border-[#2B303C] bg-[#111318] p-3.5 md:w-[248px] md:shrink-0">
          <p className="mb-2 text-[11px] font-semibold text-[#CFA861]">
            Papan Skor Live
          </p>
          <div className="space-y-1.5">
            {data.scores.map((sc, idx) => {
              const solvedNow = data.solvedPlayerIds.includes(sc.playerId);
              return (
                <div
                  key={sc.playerId}
                  className="flex items-center justify-between gap-2 rounded-lg border border-[#252B3B] bg-[#181B22] px-3 py-2 text-xs"
                >
                  <span className="truncate font-semibold text-[#ECEAE4]">
                    <span className="mr-1.5 font-bold tabular-nums text-[#8EB0EC]">
                      #{idx + 1}
                    </span>
                    {sc.nickname}
                    {solvedNow ? (
                      <span className="ml-1 text-[10px] font-bold text-[#8EB0EC]">
                        Benar
                      </span>
                    ) : null}
                  </span>
                  <span className="rounded-md border border-[#5E4E2E] bg-[#2B2418] px-2 py-0.5 text-[11px] font-bold tabular-nums text-[#CFA861]">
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
        <h2 className="font-display text-xl font-bold tracking-tight text-[#CFA861]">
          Hasil Undercover ·{" "}
          {impostor.winner === "IMPOSTORS"
            ? "Undercover Menang"
            : "Warga Menang"}
        </h2>
        <div className="flex flex-wrap gap-3">
          <div className="w-full min-w-0 rounded-xl border border-[#3D67B5] bg-[#181B22] p-4 sm:w-[calc(50%-0.375rem)]">
            <p className="text-xs font-semibold text-[#8EB0EC]">
              Kartu Warga Mayoritas
            </p>
            <p className="mt-1 text-base font-bold text-[#ECEAE4]">
              {impostor.reveal.civilian.name}
            </p>
            <p className="text-xs text-[#949BA8]">
              {impostor.reveal.civilian.origin}
            </p>
          </div>
          <div className="w-full min-w-0 rounded-xl border border-[#6E3843] bg-[#181B22] p-4 sm:w-[calc(50%-0.375rem)]">
            <p className="text-xs font-semibold text-[#E68A95]">
              Kartu Undercover Impostor
            </p>
            <p className="mt-1 text-base font-bold text-[#ECEAE4]">
              {impostor.reveal.impostor.name}
            </p>
            <p className="text-xs text-[#949BA8]">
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
        <h2 className="font-display text-xl font-bold tracking-tight text-[#CFA861]">
          Klasemen Akhir Speed Trivia
        </h2>
        <div className="flex flex-wrap gap-2.5">
          {trivia.scores.map((sc, idx) => (
            <div
              key={sc.playerId}
              className="flex w-full min-w-0 items-center justify-between gap-2 rounded-xl border border-[#2B303C] bg-[#181B22] px-4 py-3 sm:w-[calc(50%-0.3125rem)]"
            >
              <span className="text-sm font-bold text-[#ECEAE4]">
                <span className="mr-1.5 tabular-nums text-[#8EB0EC]">
                  #{idx + 1}
                </span>
                {sc.nickname} · {sc.solvedCount}/{trivia.totalQuestions} benar
              </span>
              <span className="rounded-md border border-[#3D67B5] bg-[#1F232C] px-3 py-1 text-xs font-bold tabular-nums text-[#8EB0EC]">
                {sc.score} pt
              </span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return null;
}
