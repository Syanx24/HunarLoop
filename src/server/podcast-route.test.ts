import {
  mkdtempSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { setTimeout as delay } from "node:timers/promises";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { GET, POST } from "@/app/api/account/podcast/route";
import { currentProfile } from "@/server/local-accounts";
import { configureCredits, creditReport } from "@/server/credits";
import { speechCost } from "@/server/meter";
import type { Profile } from "@/lib/profile";

vi.mock("server-only", () => ({}));
vi.mock("@/server/local-accounts", () => ({ currentProfile: vi.fn(), creditAccounts: () => ["podcast-test"] }));

const host = "127.0.0.1:3137";
const origin = "http://" + host;
const url = origin + "/api/account/podcast";
const headers = { host, origin, cookie: "hunarloop_session=test-session" };
const dsa = { skill: "dsa", language: "cpp", lesson: 0, spoken: "bn" } as const;
const learner: Profile = {
  name: "Ria",
  email: "ria@example.test",
  goal: "job",
  role: "student",
  skill: dsa.skill,
  language: dsa.language,
  completed: 0,
  readyForPractice: false,
};
const send = vi.fn<typeof fetch>();
let directory: string;

function metadata(input: Record<string, string | number> = dsa) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(input))
    query.set(key, String(value));
  return GET(new NextRequest(url + "?" + query, { headers }));
}

function render(input: object = dsa, extra: Record<string, string> = {}) {
  const body = JSON.stringify({generate:true, ...input});
  return POST(
    new NextRequest(url, {
      method: "POST",
      headers: {
        ...headers,
        "content-type": "application/json",
        "content-length": String(Buffer.byteLength(body)),
        ...extra,
      },
      body,
    }),
  );
}

function tone() {
  const clip = Buffer.alloc(44 + 12_000);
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
  clip.writeUInt32LE(clip.length - 44, 40);
  for (let i = 0; i < 6000; i++) {
    clip.writeInt16LE(Math.round(4000 * Math.sin(i / 8)), 44 + i * 2);
  }
  return clip.toString("base64");
}

beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), "hunarloop-podcast-"));
  vi.stubEnv("HUNARLOOP_DATA_DIR", directory);
  vi.stubEnv("SARVAM_API_KEY", "mock-only");
  configureCredits(true, 100);
  vi.stubGlobal("fetch", send);
  vi.mocked(currentProfile).mockReturnValue(learner);
  const wav = tone();
  send.mockImplementation(async () => Response.json({ audios: [wav] }));
});

afterEach(() => {
  send.mockReset();
  vi.mocked(currentProfile).mockReset();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  rmSync(directory, { recursive: true, force: true });
});

it("requires an explicit start for a cache miss and keeps free replays during a freeze", async () => {
  expect((await render({...dsa, generate:false})).status).toBe(409);
  configureCredits(false, 20);
  expect(await (await metadata()).json()).toMatchObject({
    spoken: "bn", cached: false, available: false, reason: "paused",
  });
  expect(await (await render()).json()).toMatchObject({ reason: "paused" });
  // Enough for the first pair, but just below the cost of all four lines.
  const { lines } = await (await metadata()).json();
  const total = (lines as string[]).reduce((sum, text) => sum + speechCost(text), 0);
  configureCredits(true, Math.floor((total - 1) / 10_000) / 100);
  expect(await (await metadata()).json()).toMatchObject({
    spoken: "bn", cached: false, available: false, reason: "budget", lines,
  });
  const blocked = await render();
  expect(blocked.status).toBe(503);
  expect(await blocked.json()).toMatchObject({ reason: "budget" });
  expect(creditReport(["podcast-test"]).spentToday).toBe(0);
  expect(send).not.toHaveBeenCalled();
  configureCredits(true, 20);
  expect((await render()).status).toBe(200);
  configureCredits(false, 20);
  expect(await (await metadata()).json()).toEqual({
    spoken: "bn", cached: true, available: true, lines,
  });
  const before = creditReport(["podcast-test"]);
  expect(before.spentToday).toBeGreaterThan(0);
  expect((await render({...dsa,generate:false})).status).toBe(200);
  expect(send).toHaveBeenCalledTimes(4);
  const after = creditReport(["podcast-test"]);
  expect(after.spentToday).toBe(before.spentToday);
  expect(after.savingsToday).toBeGreaterThan(0);
  expect(after.consumed).toBe(0);
});

function expectVoices(lines: string[], language: string, voices: string[]) {
  expect(send).toHaveBeenCalledTimes(4);
  const bodies = send.mock.calls.map(([endpoint, init]) => {
    expect(endpoint).toBe("https://api.sarvam.ai/text-to-speech");
    expect(init?.method).toBe("POST");
    expect(new Headers(init?.headers).get("api-subscription-key")).toBe(
      "mock-only",
    );
    return JSON.parse(String(init?.body));
  });
  for (const [index, text] of lines.entries()) {
    expect(bodies).toContainEqual(
      expect.objectContaining({
        model: "bulbul:v4-flash",
        output_audio_codec: "wav",
        speech_sample_rate: 24_000,
        language_code: language,
        speaker: voices[index % 2],
        text,
      }),
    );
  }
}

it("keeps Communication audio and transcripts in English before any synthesis", async () => {
  const track = { skill: "communication", language: "en" } as const;
  vi.mocked(currentProfile).mockReturnValue({ ...learner, ...track });
  const other = { ...track, lesson: 0, spoken: "bn" };
  expect((await metadata(other)).status).toBe(400);
  expect((await render(other)).status).toBe(400);
  expect((await metadata({ ...other, spoken: "en" })).ok).toBe(true);
  expect(send).not.toHaveBeenCalled();
});

it("reads Bengali DSA for free and shares a single render across concurrent and repeat plays", async () => {
  const preview = await metadata();
  expect(preview.status).toBe(200);
  expect(currentProfile).toHaveBeenCalledWith("test-session");
  const info = await preview.json();
  expect(info).toMatchObject({ available: true, cached: false });
  expect(info.lines).toHaveLength(4);
  expect(info.lines.join(" ")).toMatch(/[\u0980-\u09ff]/);
  expect(send).not.toHaveBeenCalled();

  const [first, second] = await Promise.all([render(), render()]);
  vi.stubEnv("SARVAM_API_KEY", "");
  const cached = await metadata();
  expect(await cached.json()).toMatchObject({
    available: true,
    cached: true,
    lines: info.lines,
  });
  const replay = await render();
  const copies = [];
  for (const result of [first, second, replay]) {
    expect(result.status).toBe(200);
    expect(result.headers.get("content-type")).toMatch(/^audio\/wav/);
    expect(result.headers.get("x-podcast-language")).toBe("bn");
    const bytes = Buffer.from(await result.arrayBuffer());
    expect(bytes.toString("ascii", 0, 4)).toBe("RIFF");
    expect(bytes.readUInt32LE(40)).toBe(bytes.length - 44);
    const duration = Number(result.headers.get("x-podcast-duration"));
    const cues = JSON.parse(result.headers.get("x-podcast-cues") ?? "null");
    expect(duration).toBeCloseTo((bytes.length - 44) / 48_000, 3);
    expect(cues).toHaveLength(4);
    expect(cues[0]).toBe(0);
    for (let i = 1; i < 4; i++) {
      expect(cues[i]).toBeGreaterThan(cues[i - 1]);
      expect(cues[i]).toBeLessThan(duration);
    }
    copies.push(bytes);
  }
  expect(copies[0].equals(copies[1])).toBe(true);
  expect(copies[0].equals(copies[2])).toBe(true);
  expectVoices(info.lines, "bn-IN", [
    "roopa_bn_conversational",
    "arnab_bn_conversation",
  ]);
});

it("uses code-mixed Hinglish voices and the lesson's bilingual script", async () => {
  const sales = { skill: "sales", language: "hinglish" } as const;
  vi.mocked(currentProfile).mockReturnValue({ ...learner, ...sales });
  const input = { ...sales, lesson: 0, spoken: "hinglish" };
  const { lines } = await (await metadata(input)).json();
  expect(lines).toHaveLength(4);
  expect(lines.join(" ")).toMatch(/[\u0900-\u097f]/);
  expect(lines.join(" ")).toMatch(/[a-z]/i);
  expect((await render(input)).status).toBe(200);
  expectVoices(lines, "hi-IN", [
    "sanchita_enhi_companion",
    "shubh_enhi_companion",
  ]);
});

it("blocks unauthenticated, cross-origin, stale, locked and arbitrary speech requests before synthesis", async () => {
  vi.mocked(currentProfile).mockReturnValue(null);
  expect((await metadata()).status).toBe(401);
  expect((await render()).status).toBe(401);
  vi.mocked(currentProfile).mockReturnValue(learner);
  expect((await render(dsa, { origin: "https://example.test" })).status).toBe(
    403,
  );
  for (const patch of [
    { language: "java" },
    { skill: "aiml", language: "python" },
    { lesson: 1 },
  ]) {
    expect((await render({ ...dsa, ...patch })).status).toBe(409);
  }
  for (const patch of [
    { text: "Speak arbitrary text" },
    { speaker: "custom" },
    { lesson: -1 },
    { spoken: "cpp" },
  ]) {
    expect((await render({ ...dsa, ...patch })).status).toBe(400);
  }
  expect(send).not.toHaveBeenCalled();
});

it("keeps an uncached transcript readable without a key", async () => {
  vi.stubEnv("SARVAM_API_KEY", "");
  const input = { ...dsa, spoken: "en" };
  const info = await (await metadata(input)).json();
  expect(info).toMatchObject({ spoken: "en", available: false, cached: false, reason: "unconfigured" });
  expect(info.lines).toHaveLength(4);
  expect((await render(input)).status).toBe(503);
  expect(await (await metadata(input)).json()).toEqual(info);
  expect(send).not.toHaveBeenCalled();
});

it("sanitizes provider failures and never marks the failed render as cached", async () => {
  send.mockImplementation(async () =>
    Response.json({ error: "sensitive-provider-detail" }, { status: 401 }),
  );
  const input = { ...dsa, spoken: "hi" };
  const result = await render(input);
  await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(2));
  expect(result.status).toBe(503);
  expect(await result.text()).not.toMatch(
    /sensitive-provider-detail|mock-only/,
  );
  expect(await (await metadata(input)).json()).toMatchObject({ cached: false });
});

it("reuses good lines when a late turn is invalid and only retries that turn", async () => {
  const input = { ...dsa, spoken: "ta" };
  const { lines } = await (await metadata(input)).json();
  const wav = tone();
  let fail = true;
  send.mockImplementation(async (_url, init) => {
    const text = JSON.parse(String(init?.body)).text;
    const clip =
      fail && text === lines[3] ? Buffer.alloc(256).toString("base64") : wav;
    return Response.json({ audios: [clip] });
  });
  expect((await render(input)).status).toBe(503);
  expect(send).toHaveBeenCalledTimes(4);
  expect(await (await metadata(input)).json()).toMatchObject({ cached: false });
  fail = false;
  // The remaining budget covers just the failed line. Previously saved lines
  // must be excluded from the preflight estimate and the actual requests.
  const spent = creditReport(["podcast-test"]).spentToday;
  configureCredits(true, Math.ceil((spent + speechCost(lines[3]) / 1_000_000) * 100) / 100);
  expect(await (await metadata(input)).json()).toEqual({
    spoken: "ta", available: true, cached: false, lines,
  });
  expect((await render(input)).status).toBe(200);
  expect(send).toHaveBeenCalledTimes(5);
  expect(JSON.parse(String(send.mock.calls[4][1]?.body)).text).toBe(lines[3]);
  expect(await (await metadata(input)).json()).toMatchObject({ cached: true });
});

it("shares first play across workers with independent in-memory state", async () => {
  vi.resetModules();
  const workerA = await import("./podcast");
  const meterA = await import("./meter");
  vi.resetModules();
  const workerB = await import("./podcast");
  const meterB = await import("./meter");
  const turns = workerA.podcastTurns("sales", 0, "hi");
  const wav = tone();
  send.mockImplementation(async () => {
    await delay(45);
    return Response.json({ audios: [wav] });
  });
  const [a, b] = await Promise.all([
    meterA.withSpend({userId:"listener-a",feature:"podcast"}, () => workerA.renderPodcast(turns)),
    meterB.withSpend({userId:"listener-b",feature:"podcast"}, () => workerB.renderPodcast(turns)),
  ]);
  expect(send).toHaveBeenCalledTimes(4);
  expect(a.audio.equals(b.audio)).toBe(true);
  expect(a.cues).toEqual(b.cues);
});

it("repairs a broken mix from old WAVs and can replay the mix alone", async () => {
  const first = await render();
  expect(first.status).toBe(200);
  const bytes = Buffer.from(await first.arrayBuffer());
  const folder = join(directory, "podcasts");
  const db = new DatabaseSync(join(folder, "cache.sqlite"));
  try {
    db.exec("UPDATE episodes SET audio = zeroblob(64)");
  } finally {
    db.close();
  }
  vi.stubEnv("SARVAM_API_KEY", "");
  const repaired = await render();
  expect(bytes.equals(Buffer.from(await repaired.arrayBuffer()))).toBe(true);
  for (const name of readdirSync(folder)) {
    if (name.endsWith(".wav"))
      renameSync(join(folder, name), join(directory, name));
  }
  expect(await (await metadata()).json()).toMatchObject({ cached: true });
  const replay = await render();
  expect(bytes.equals(Buffer.from(await replay.arrayBuffer()))).toBe(true);
  expect(send).toHaveBeenCalledTimes(4);
});

it("does not buy speech when the cache directory cannot be created", async () => {
  writeFileSync(join(directory, "podcasts"), "blocked");
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  try {
    expect(await (await metadata()).json()).toMatchObject({
      spoken: "bn", available: false, cached: false, reason: "storage",
    });
    expect((await render()).status).toBe(503);
    expect(send).not.toHaveBeenCalled();
  } finally {
    warn.mockRestore();
  }
});

it("falls back to saved WAVs if the episode database becomes unreadable", async () => {
  const first = await render();
  expect(first.status).toBe(200);
  const bytes = Buffer.from(await first.arrayBuffer());
  writeFileSync(join(directory, "podcasts", "cache.sqlite"), "unreadable");
  expect(await (await metadata()).json()).toMatchObject({ cached: true });
  const replay = await render();
  expect(bytes.equals(Buffer.from(await replay.arrayBuffer()))).toBe(true);
  expect((await render({ ...dsa, spoken: "en" })).status).toBe(503);
  expect(send).toHaveBeenCalledTimes(4);
});

it("encodes a Bulbul mix for MP3 playback once and replays it without buying more audio", async () => {
  const accept = { accept: "audio/mpeg, audio/wav" };
  const first = await render(dsa, accept);
  expect(first.status).toBe(200);
  expect(first.headers.get("content-type")).toBe("audio/mpeg");
  expect(first.headers.get("x-podcast-language")).toBe(dsa.spoken);
  const mp3 = Buffer.from(await first.arrayBuffer());
  expect(mp3.readUInt16BE(0)).toBe(0xfff3);
  expect(send).toHaveBeenCalledTimes(4);
  vi.stubEnv("SARVAM_API_KEY", "");
  configureCredits(false, 0);
  const replay = await render({ ...dsa, generate:false }, accept);
  expect(replay.headers.get("content-type")).toBe("audio/mpeg");
  expect(Buffer.from(await replay.arrayBuffer()).equals(mp3)).toBe(true);
  const wav = await render({ ...dsa, generate:false });
  expect(wav.headers.get("content-type")).toBe("audio/wav");
  expect(wav.headers.get("x-podcast-cues")).toBe(first.headers.get("x-podcast-cues"));
  expect(send).toHaveBeenCalledTimes(4);
});
