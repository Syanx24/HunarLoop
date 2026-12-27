import "server-only";
import { createHash } from "node:crypto";
import type { assembleEpisode } from "./podcast-audio";

type Episode = ReturnType<typeof assembleEpisode>;

export const rate = 24_000;
export const header = 44;
const maxAudio = 122 * rate * 2;
const version = "podcast-mp3:mono-24k-128:v1:";

// Only accept the fixed PCM layout emitted by assembleEpisode. This is not an
// upload decoder. The private cache is for server-authored lesson mixes only.
export function validateMix(wav: Buffer) {
  if (
    !Buffer.isBuffer(wav) ||
    wav.length <= header ||
    wav.length > header + maxAudio ||
    wav.length % 2 !== 0 ||
    wav.toString("latin1", 0, 4) !== "RIFF" ||
    wav.readUInt32LE(4) !== wav.length - 8 ||
    wav.toString("latin1", 8, 16) !== "WAVEfmt " ||
    wav.readUInt32LE(16) !== 16 ||
    wav.readUInt16LE(20) !== 1 ||
    wav.readUInt16LE(22) !== 1 ||
    wav.readUInt32LE(24) !== rate ||
    wav.readUInt32LE(28) !== rate * 2 ||
    wav.readUInt16LE(32) !== 2 ||
    wav.readUInt16LE(34) !== 16 ||
    wav.toString("latin1", 36, 40) !== "data" ||
    wav.readUInt32LE(40) !== wav.length - header
  )
    throw new Error("Invalid podcast mix.");
}

// At 24 kHz and 128 kbps each MPEG-2 Layer III frame carries 576 samples
// in 384 bytes. LAME adds a small number of frames for delay and padding.
export function validFrames(bytes: Uint8Array, samples: number) {
  const frames = Math.ceil(samples / 576);
  if (
    bytes.length % 384 ||
    bytes.length < frames * 384 ||
    bytes.length > (frames + 3) * 384
  )
    return false;
  for (let i = 0; i < bytes.length; i += 384) {
    if (
      bytes[i] !== 0xff ||
      bytes[i + 1] !== 0xf3 ||
      (bytes[i + 2] & 0xfe) !== 0xc4 ||
      (bytes[i + 3] & 0xc0) !== 0xc0
    )
      return false;
  }
  return true;
}

export function mp3Id(wav: Buffer) {
  return createHash("sha256").update(version).update(wav).digest("hex");
}

export function parseTiming(text: string) {
  const { cues, duration } = JSON.parse(text) as Pick<
    Episode,
    "cues" | "duration"
  >;
  if (
    !Number.isFinite(duration) ||
    duration <= 0 ||
    duration > 122 ||
    !Array.isArray(cues) ||
    cues.length !== 4 ||
    cues[0] !== 0 ||
    cues.some(
      (cue, i) =>
        !Number.isFinite(cue) ||
        cue >= duration ||
        (i > 0 && cue <= cues[i - 1]),
    )
  )
    throw new Error("Invalid podcast timing.");
  return { cues, duration };
}
