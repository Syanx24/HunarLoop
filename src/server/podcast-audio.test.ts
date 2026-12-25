import { expect, it, vi } from "vitest";
import { assembleEpisode } from "./podcast-audio";

vi.mock("server-only", () => ({}));

const rate = 24_000;
const toneSamples = rate / 5;

function wav(amplitude = 6000, pad = 0) {
  const bytes = (toneSamples + 2 * pad) * 2;
  const clip = Buffer.alloc(44 + bytes);
  clip.write("RIFF");
  clip.writeUInt32LE(clip.length - 8, 4);
  clip.write("WAVEfmt ", 8);
  clip.writeUInt32LE(16, 16);
  clip.writeUInt16LE(1, 20);
  clip.writeUInt16LE(1, 22);
  clip.writeUInt32LE(rate, 24);
  clip.writeUInt32LE(rate * 2, 28);
  clip.writeUInt16LE(2, 32);
  clip.writeUInt16LE(16, 34);
  clip.write("data", 36);
  clip.writeUInt32LE(bytes, 40);
  for (let i = 0; i < toneSamples; i++) {
    const tone = Math.cos((2 * Math.PI * 500 * i) / rate);
    clip.writeInt16LE(Math.round(amplitude * tone), 44 + 2 * (pad + i));
  }
  return clip;
}

it("joins four voices with sample-accurate cues, quiet gaps and soft edges", () => {
  const turns = [wav(3000), wav(-6000), wav(32767), wav(-4000)];
  const before = Buffer.from(turns[0]);
  const { audio, duration, cues } = assembleEpisode(turns);
  expect(turns[0]).toEqual(before);
  expect(audio.toString("ascii", 0, 4)).toBe("RIFF");
  expect(audio.toString("ascii", 8, 16)).toBe("WAVEfmt ");
  expect(audio.readUInt32LE(4)).toBe(audio.length - 8);
  expect(audio.readUInt32LE(40)).toBe(audio.length - 44);
  expect(audio.readUInt32LE(24)).toBe(rate);
  expect(audio.readUInt16LE(22)).toBe(1);
  expect(audio.readUInt16LE(34)).toBe(16);
  expect(cues).toEqual([0, 0.405, 0.88, 1.3]);
  expect(duration).toBe(1.5);
  expect(duration).toBe((audio.length - 44) / (2 * rate));

  const sample = (i: number) => audio.readInt16LE(44 + i * 2);
  const levels = cues.map((cue) => {
    const first = Math.round(cue * rate);
    expect(sample(first)).toBe(0);
    expect(sample(first + toneSamples - 1)).toBe(0);
    if (first) expect(sample(first - 500)).toBe(0);
    return sample(first + toneSamples / 2);
  });
  expect(levels[0]).toBeGreaterThan(3000);
  expect(levels[1]).toBeLessThan(0);
  expect(Math.abs(levels[1] / levels[0])).toBeLessThan(1.4);
  expect(levels[2]).toBeLessThanOrEqual(30_000);
  expect(levels[3]).toBeLessThan(0);
});

it("trims long leading and trailing silence and accepts padded metadata", () => {
  const clip = wav(6000, rate);
  const annotated = Buffer.concat([
    clip.subarray(0, 36),
    Buffer.from("JUNK\x01\0\0\0x\0"),
    clip.subarray(36),
  ]);
  annotated.writeUInt32LE(annotated.length - 8, 4);
  const { duration, cues, audio } = assembleEpisode([
    annotated,
    clip,
    clip,
    clip,
  ]);
  expect(duration).toBe(1.66);
  expect(cues).toEqual([0, 0.405, 0.88, 1.3]);
  for (const cue of cues) {
    const first = Math.round(cue * rate) + 1560;
    expect(audio.readInt16LE(44 + 2 * (first - 1))).toBe(0);
    expect(audio.readInt16LE(44 + 2 * first)).toBeGreaterThan(0);
  }
});

it("rejects incomplete, silent, malformed or incompatible turns", () => {
  const clip = wav();
  expect(() => assembleEpisode([clip, clip, clip])).toThrow();
  for (const invalid of [
    wav(0),
    Buffer.alloc(20),
    clip.subarray(0, -1),
    Buffer.alloc(2_000_000),
  ]) {
    expect(() => assembleEpisode([clip, invalid, clip, clip])).toThrow();
  }
  for (const [offset, value] of [
    [0, 0],
    [8, 0],
    [16, 14],
    [20, 3],
    [22, 2],
    [24, 16000],
    [28, 32000],
    [32, 1],
    [34, 8],
    [40, 4200],
    [40, 9599],
    [40, 65535],
  ]) {
    const invalid = Buffer.from(clip);
    invalid.writeUInt16LE(value, offset);
    expect(() => assembleEpisode([invalid, clip, clip, clip])).toThrow(
      "Invalid podcast audio.",
    );
  }
});
