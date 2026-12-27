import "server-only";
import { createHash } from "node:crypto";
import { join } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { setImmediate as yieldToServer } from "node:timers/promises";
import { dataDirectory } from "./data-directory";
import { openCache, withLineClaim } from "./podcast-cache";

const rate = 24_000;
const header = 44;
const maxAudio = 122 * rate * 2;
const version = "podcast-mp3:mono-24k-128:v1:";
const pending = new Map<string, Promise<Buffer>>();

// Only accept the fixed PCM layout emitted by assembleEpisode. This is not an
// upload decoder. The private cache is for server-authored lesson mixes only.
function validateMix(wav: Buffer) {
  if (
    !Buffer.isBuffer(wav) || wav.length <= header ||
    wav.length > header + maxAudio || wav.length % 2 !== 0 ||
    wav.toString("latin1", 0, 4) !== "RIFF" ||
    wav.readUInt32LE(4) !== wav.length - 8 ||
    wav.toString("latin1", 8, 16) !== "WAVEfmt " ||
    wav.readUInt32LE(16) !== 16 ||
    wav.readUInt16LE(20) !== 1 || wav.readUInt16LE(22) !== 1 ||
    wav.readUInt32LE(24) !== rate || wav.readUInt32LE(28) !== rate * 2 ||
    wav.readUInt16LE(32) !== 2 || wav.readUInt16LE(34) !== 16 ||
    wav.toString("latin1", 36, 40) !== "data" ||
    wav.readUInt32LE(40) !== wav.length - header
  ) throw new Error("Invalid podcast mix.");
}

// At 24 kHz and 128 kbps each MPEG-2 Layer III frame carries 576 samples
// in 384 bytes. LAME adds a small number of frames for delay and padding.
function validFrames(bytes: Uint8Array, samples: number) {
  const frames = Math.ceil(samples / 576);
  if (bytes.length % 384 || bytes.length < frames * 384 ||
    bytes.length > (frames + 3) * 384) return false;
  for (let i = 0; i < bytes.length; i += 384) {
    if (bytes[i] !== 0xff || bytes[i + 1] !== 0xf3 ||
      (bytes[i + 2] & 0xfe) !== 0xc4 || (bytes[i + 3] & 0xc0) !== 0xc0)
      return false;
  }
  return true;
}

async function encode(wav: Buffer) {
  const { Mp3Encoder } = await import("@breezystack/lamejs");
  const encoder = new Mp3Encoder(1, rate, 128);
  const pcm = new Int16Array(1152);
  const chunks: Buffer[] = [];
  const samples = (wav.length - header) / 2;
  for (let i = 0; i < samples; i += pcm.length) {
    const count = Math.min(pcm.length, samples - i);
    for (let j = 0; j < count; j++)
      pcm[j] = wav.readInt16LE(header + 2 * (i + j));
    chunks.push(Buffer.from(encoder.encodeBuffer(pcm.subarray(0, count))));
    if (chunks.length % 20 === 0) await yieldToServer();
  }
  chunks.push(Buffer.from(encoder.flush()));
  const mp3 = Buffer.concat(chunks);
  if (!validFrames(mp3, samples)) throw new Error("Invalid podcast MP3.");
  return mp3;
}

function checksum(id: string, bytes: Uint8Array) {
  return createHash("sha256").update(id).update(bytes).digest("hex");
}

async function cachedMix(id: string, wav: Buffer) {
  let db: DatabaseSync | undefined;
  try {
    db = openCache();
    db.exec(`CREATE TABLE IF NOT EXISTS podcast_mp3 (
      id TEXT PRIMARY KEY, audio BLOB NOT NULL, checksum TEXT NOT NULL
    ) STRICT`);
  } catch {
    db?.close();
    return encode(wav);
  }
  try {
    const samples = (wav.length - header) / 2;
    const query = db.prepare(`SELECT audio, checksum FROM podcast_mp3
      WHERE id = ? AND length(audio) <= ? AND length(checksum) = 64`);
    function saved() {
      const row = query.get(id, (Math.ceil(samples / 576) + 3) * 384);
      if (row?.audio instanceof Uint8Array && validFrames(row.audio, samples) &&
          row.checksum === checksum(id, row.audio)) return Buffer.from(row.audio);
    }
    const hit = saved();
    if (hit) return hit;
    const save = db.prepare(`INSERT OR REPLACE INTO podcast_mp3
      (id, audio, checksum) VALUES (?, ?, ?)`);
    // Share the same cross-worker claim mechanism as the lossless clips.
    return await withLineClaim(db, id + ".mp3", async () => {
      const existing = saved();
      if (existing) return existing;
      const mp3 = await encode(wav);
      save.run(id, mp3, checksum(id, mp3));
      return mp3;
    });
  } finally {
    db.close();
  }
}

export async function podcastMp3(wav: Buffer): Promise<Buffer> {
  validateMix(wav);
  const id = createHash("sha256").update(version).update(wav).digest("hex");
  const key = join(dataDirectory(), id);
  const active = pending.get(key);
  if (active) return active;
  const result = cachedMix(id, wav).finally(() => pending.delete(key));
  pending.set(key, result);
  return result;
}
