import "server-only";

const rate = 24_000;
const ms = rate / 1000;
const maxBytes = 30 * rate * 2;

function invalid(): never {
  throw new Error("Invalid podcast audio.");
}

// REST WAV responses can include padded ancillary chunks before or after PCM.
function pcm(bytes: Uint8Array) {
  if (bytes.length < 44 || bytes.length > maxBytes + 65_536) invalid();
  const wav = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (i: number) => wav.toString("latin1", i, i + 4);
  if (
    tag(0) !== "RIFF" ||
    wav.readUInt32LE(4) !== wav.length - 8 ||
    tag(8) !== "WAVE"
  )
    invalid();

  let format = false;
  let data: Buffer | undefined;
  for (let pos = 12; pos < wav.length;) {
    const start = pos + 8;
    if (start > wav.length) invalid();
    const size = wav.readUInt32LE(pos + 4);
    const end = start + size;
    if (end + (size % 2) > wav.length) invalid();
    if (tag(pos) === "fmt ") {
      if (
        format ||
        size < 16 ||
        wav.readUInt16LE(start) !== 1 ||
        wav.readUInt16LE(start + 2) !== 1 ||
        wav.readUInt32LE(start + 4) !== rate ||
        wav.readUInt32LE(start + 8) !== rate * 2 ||
        wav.readUInt16LE(start + 12) !== 2 ||
        wav.readUInt16LE(start + 14) !== 16
      )
        invalid();
      format = true;
    } else if (tag(pos) === "data") {
      if (!format || data || size < 200 * ms || size > maxBytes || size % 2)
        invalid();
      data = wav.subarray(start, end);
    }
    pos = end + (size % 2);
  }
  return data ?? invalid();
}

function prepare(bytes: Uint8Array) {
  const data = pcm(bytes);
  const length = data.length / 2;
  let first = length;
  let last = 0;
  let peak = 0;
  let power = 0;
  let voiced = 0;
  // Estimate speaking level in 10 ms windows, ignoring pauses. Only trim the
  // outer silence, leaving breathing room around soft consonants.
  for (let i = 0; i < length; i += 10 * ms) {
    const end = Math.min(i + 10 * ms, length);
    let energy = 0;
    for (let j = i; j < end; j++) {
      const sample = data.readInt16LE(j * 2);
      energy += sample * sample;
      peak = Math.max(peak, Math.abs(sample));
    }
    if (energy < 90 ** 2 * (end - i)) continue;
    first = Math.min(first, i);
    last = end;
    voiced += end - i;
    power += energy;
  }
  if (voiced < 40 * ms) invalid();
  const start = Math.max(0, first - 65 * ms);
  const end = Math.min(length, last + 95 * ms);
  // Apply one modest adjustment per line to preserve the speaker's dynamics.
  const rms = Math.sqrt(power / voiced);
  const gain = Math.min(30_000 / peak, 1.5, Math.max(0.65, 4000 / rms));
  return {
    data: data.subarray(start * 2, end * 2),
    gain,
    lead: first - start,
    tail: end - last,
  };
}

export function validateTurn(bytes: Uint8Array) {
  prepare(bytes);
}

export function assembleEpisode(turns: readonly Uint8Array[]): {
  audio: Buffer;
  cues: number[];
  duration: number;
} {
  if (turns.length !== 4) invalid();
  const clips = turns.map(prepare);
  // Target speech-to-speech pauses. Allow a little extra time for the
  // learner's follow-up after the first explanation.
  const gaps = [205, 275, 220];
  const cues: number[] = [];
  let samples = 0;
  for (const [i, clip] of clips.entries()) {
    if (i) samples += gaps[i - 1] * ms - clips[i - 1].tail - clip.lead;
    cues.push(samples / rate);
    samples += clip.data.length / 2;
  }

  const audio = Buffer.alloc(44 + samples * 2);
  audio.write("RIFF", 0);
  audio.writeUInt32LE(audio.length - 8, 4);
  audio.write("WAVEfmt ", 8);
  audio.writeUInt32LE(16, 16);
  audio.writeUInt16LE(1, 20);
  audio.writeUInt16LE(1, 22);
  audio.writeUInt32LE(rate, 24);
  audio.writeUInt32LE(rate * 2, 28);
  audio.writeUInt16LE(2, 32);
  audio.writeUInt16LE(16, 34);
  audio.write("data", 36);
  audio.writeUInt32LE(samples * 2, 40);

  for (const [i, { data, gain }] of clips.entries()) {
    const offset = 44 + Math.round(cues[i] * rate) * 2;
    const length = data.length / 2;
    for (let j = 0; j < length; j++) {
      const fade = Math.min(1, j / (4 * ms), (length - 1 - j) / (4 * ms));
      const value = data.readInt16LE(j * 2) * gain * fade;
      audio.writeInt16LE(Math.round(value), offset + j * 2);
    }
  }
  return { audio, cues, duration: samples / rate };
}
