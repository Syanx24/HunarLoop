type Phase = "waiting" | "speaking" | "pause" | "finished";

const onsetWindowMs = 680;
const minimumVoiceMs = 240;
const endPauseMs = 1320;

/** One detector per answer. Feed capture.level() and a monotonic clock in ms. */
export function createSpeechEndpoint() {
  const recent: { level: number; ms: number }[] = [];
  let previousMs = 0;
  let windowMs = 0;
  let quietMs = 0;
  let floor = 0;
  let phase: Phase = "waiting";

  return {
    get hasSpeech() {
      return phase !== "waiting";
    },
    update(level: number, elapsedMs: number): Phase {
      if (phase === "finished" || !Number.isFinite(elapsedMs) ||
          elapsedMs <= previousMs || !Number.isFinite(level)) return phase;
      // A stalled or backgrounded tab provides no evidence of speech or silence.
      const ms = Math.min(80, elapsedMs - previousMs);
      previousMs = elapsedMs;

      if (phase === "waiting") {
        recent.push({ level, ms });
        windowMs += ms;
        while (windowMs > onsetWindowMs) windowMs -= recent.shift()!.ms;
        if (windowMs < minimumVoiceMs) return phase;

        // Estimate room noise from the quietest quarter of the recent signal.
        // Recheck the whole window so the first word can start immediately.
        const levels = recent.map((frame) => frame.level).sort((a, b) => a - b);
        floor = Math.min(0.09, levels[Math.floor(levels.length / 4)]);
        const onset = Math.max(0.022, floor * 1.9);
        let voiced = 0;
        quietMs = 0;
        for (const frame of recent) {
          if (frame.level >= onset) {
            voiced += frame.ms;
            quietMs = 0;
          } else {
            quietMs += frame.ms;
          }
        }
        if (voiced < minimumVoiceMs) return phase;
        recent.length = 0;
      } else if (level >= Math.max(0.014, floor * 1.45)) {
        // A lower continuation threshold keeps soft syllables inside a turn.
        quietMs = 0;
      } else {
        quietMs += ms;
      }

      if (quietMs >= endPauseMs) phase = "finished";
      else phase = quietMs >= 160 ? "pause" : "speaking";
      return phase;
    },
  };
}
