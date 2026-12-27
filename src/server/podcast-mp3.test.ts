import { mkdtempDisposableSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, it, vi } from "vitest";
import { assembleEpisode } from "./podcast-audio";
import { openCache } from "./podcast-cache";
import { podcastMp3 } from "./podcast-mp3";

vi.mock("server-only", () => ({}));
afterEach(() => { vi.unstubAllEnvs(); });

function mix(frequency = 440) {
  // Four short synthetic clips exercise the production mixer and partial frame.
  const samples = 4_811;
  const clip = Buffer.alloc(44 + samples * 2);
  clip.write("RIFF");
  clip.writeUInt32LE(clip.length - 8, 4);
  clip.write("WAVEfmt ", 8);
  clip.writeUInt32LE(16, 16);
  clip.writeUInt16LE(1, 20);
  clip.writeUInt16LE(1, 22);
  clip.writeUInt32LE(24_000, 24);
  clip.writeUInt32LE(48_000, 28);
  clip.writeUInt16LE(2, 32);
  clip.writeUInt16LE(16, 34);
  clip.write("data", 36);
  clip.writeUInt32LE(samples * 2, 40);
  for (let i = 0; i < samples; i++) {
    const tone = Math.sin(2 * Math.PI * frequency * i / 24_000);
    clip.writeInt16LE(Math.round(4_000 * tone), 44 + i * 2);
  }
  return assembleEpisode([clip, clip, clip, clip]);
}

it("encodes a complete mono 24 kHz, 128 kbps MP3 once and reuses it across requests", async () => {
  using folder = mkdtempDisposableSync(join(tmpdir(), "hunarloop-mp3-"));
  vi.stubEnv("HUNARLOOP_DATA_DIR", folder.path);
  const { audio, duration } = mix();
  const original = Buffer.from(audio);
  const [first, concurrent] = await Promise.all([
    podcastMp3(audio), podcastMp3(Buffer.from(audio)),
  ]);
  expect(first).toBe(concurrent);
  expect(audio.equals(original)).toBe(true);
  expect(first.length % 384).toBe(0);
  expect(first.length / 16_000).toBeGreaterThanOrEqual(duration);
  expect(first.length / 16_000).toBeLessThan(duration + 0.1);
  for (let i = 0; i < first.length; i += 384) {
    expect(first.readUInt16BE(i)).toBe(0xfff3);
    expect(first[i + 2] & 0xfe).toBe(0xc4);
    expect(first[i + 3] & 0xc0).toBe(0xc0);
  }

  const db = openCache();
  try {
    db.exec(`CREATE TABLE writes (id TEXT);
      CREATE TRIGGER track_writes AFTER INSERT ON podcast_mp3
      BEGIN INSERT INTO writes VALUES (NEW.id); END;`);
    expect((await podcastMp3(original)).equals(first)).toBe(true);
    expect(db.prepare("SELECT COUNT(*) n FROM writes").get()?.n).toBe(0);
    expect((await podcastMp3(mix(610).audio)).equals(first)).toBe(false);
    expect(db.prepare("SELECT COUNT(*) n FROM writes").get()?.n).toBe(1);
    expect(db.prepare("SELECT COUNT(*) n FROM podcast_mp3").get()?.n).toBe(2);
    expect(db.prepare("SELECT COUNT(*) n FROM pending_lines").get()?.n).toBe(0);
  } finally {
    db.close();
  }
});

it("rebuilds a damaged cache entry without trusting a valid-looking header", async () => {
  using folder = mkdtempDisposableSync(join(tmpdir(), "hunarloop-mp3-"));
  vi.stubEnv("HUNARLOOP_DATA_DIR", folder.path);
  const { audio } = mix();
  const original = await podcastMp3(audio);
  const corrupt = Buffer.from(original);
  corrupt[37] ^= 1;
  const db = openCache();
  try {
    db.prepare("UPDATE podcast_mp3 SET audio=?").run(corrupt);
    expect((await podcastMp3(audio)).equals(original)).toBe(true);
    const row = db.prepare("SELECT audio FROM podcast_mp3").get();
    expect(row?.audio instanceof Uint8Array && original.equals(row.audio)).toBe(true);
  } finally {
    db.close();
  }
});

it("can encode locally even when the cache directory is unavailable", async () => {
  using folder = mkdtempDisposableSync(join(tmpdir(), "hunarloop-mp3-"));
  vi.stubEnv("HUNARLOOP_DATA_DIR", folder.path);
  writeFileSync(join(folder.path, "podcasts"), "unavailable");
  const mp3 = await podcastMp3(mix().audio);
  expect(mp3.readUInt16BE(0)).toBe(0xfff3);
});

it("rejects malformed, truncated, incompatible and oversized mixes before encoding", async () => {
  using folder = mkdtempDisposableSync(join(tmpdir(), "hunarloop-mp3-"));
  vi.stubEnv("HUNARLOOP_DATA_DIR", folder.path);
  const { audio } = mix();
  const stereo = Buffer.from(audio);
  stereo.writeUInt16LE(2, 22);
  const wrongRate = Buffer.from(audio);
  wrongRate.writeUInt32LE(16_000, 24);
  for (const bad of [
    Buffer.alloc(12), audio.subarray(0, -1), audio.subarray(0, -2),
    stereo, wrongRate, Buffer.alloc(6_000_000),
  ]) await expect(podcastMp3(bad)).rejects.toThrow("Invalid podcast mix.");
});
