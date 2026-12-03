const SFX_MUTED_KEY = "isu_sfx_muted";

let sharedCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedCtx) {
    sharedCtx = new Ctor();
  }
  if (sharedCtx.state === "suspended") {
    sharedCtx.resume().catch(() => {});
  }
  return sharedCtx;
}

export function isSfxMuted(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(SFX_MUTED_KEY) === "1";
  } catch {
    return false;
  }
}

export function setSfxMuted(muted: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SFX_MUTED_KEY, muted ? "1" : "0");
  } catch {
    // ignore storage errors
  }
}

function playTone(
  freq: number,
  durationSec: number,
  options?: {
    type?: OscillatorType;
    gain?: number;
    delaySec?: number;
    endFreq?: number;
  }
) {
  if (isSfxMuted()) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime + (options?.delaySec ?? 0);
  const osc = ctx.createOscillator();
  const gainNode = ctx.createGain();
  const peak = options?.gain ?? 0.08;

  osc.type = options?.type ?? "sine";
  osc.frequency.setValueAtTime(freq, now);
  if (options?.endFreq) {
    osc.frequency.exponentialRampToValueAtTime(
      options.endFreq,
      now + durationSec
    );
  }

  gainNode.gain.setValueAtTime(0.0001, now);
  gainNode.gain.exponentialRampToValueAtTime(peak, now + 0.015);
  gainNode.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

  osc.connect(gainNode);
  gainNode.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + durationSec + 0.02);
}

/** Crisp 2-note ascending chime when it becomes your turn */
export function playTurnAlert(): void {
  playTone(587.33, 0.14, { type: "triangle", gain: 0.08 });
  playTone(880, 0.22, { type: "triangle", gain: 0.08, delaySec: 0.11 });
}

/** Soft single ping when a new question arrives on the table */
export function playQuestionPing(): void {
  playTone(659.25, 0.13, { type: "sine", gain: 0.06, endFreq: 783.99 });
}

/** Bright 3-note arpeggio when you guess correctly */
export function playVictoryChime(): void {
  playTone(523.25, 0.14, { type: "triangle", gain: 0.09 });
  playTone(659.25, 0.14, { type: "triangle", gain: 0.09, delaySec: 0.1 });
  playTone(1046.5, 0.3, { type: "triangle", gain: 0.09, delaySec: 0.2 });
}

/** Gentle low thud for wrong guess or forfeit */
export function playErrorThud(): void {
  playTone(220, 0.18, { type: "sine", gain: 0.07, endFreq: 146.83 });
}

/** Subtle confirmation chime when phase transitions or SFX is unmuted */
export function playPhaseReady(): void {
  playTone(440, 0.12, { type: "sine", gain: 0.06 });
  playTone(659.25, 0.18, { type: "sine", gain: 0.06, delaySec: 0.09 });
}
