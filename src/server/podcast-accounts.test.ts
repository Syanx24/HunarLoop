import { mkdtempDisposableSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NextRequest } from "next/server";
import { afterEach, expect, it, vi } from "vitest";
import { spokenLanguages } from "@/lib/profile";
import { changeAccount } from "./local-accounts";
import { configureCredits } from "./credits";
import { cookieName } from "./local-request";

vi.mock("server-only", () => ({}));

const host = "127.0.0.1:3137";
const origin = "http://" + host;
const url = origin + "/api/account/podcast";
const episode = { skill: "sales", lesson: 0, spoken: "bn" };

async function learner(name: string, language: string) {
  const { token } = await changeAccount({
    action: "signup",
    name,
    email: name + "@example.test",
    password: "test-only",
    goal: "job",
    role: "student",
    skill: episode.skill,
    language,
  });
  const headers = { host, origin, cookie: cookieName + "=" + token };
  return {
    preview(spoken = episode.spoken) {
      const query = new URLSearchParams({
        skill: episode.skill,
        lesson: String(episode.lesson),
        spoken,
        language,
      });
      return new NextRequest(url + "?" + query, { headers });
    },
    play(spoken = episode.spoken, generate = true) {
      const body = JSON.stringify({ ...episode, language, spoken, generate });
      return new NextRequest(url, {
        method: "POST",
        headers: {
          ...headers,
          "content-type": "application/json",
          "content-length": String(Buffer.byteLength(body)),
        },
        body,
      });
    },
  };
}

function testAudio() {
  const wave = Buffer.alloc(44 + 9600);
  wave.write("RIFF");
  wave.writeUInt32LE(wave.length - 8, 4);
  wave.write("WAVEfmt ", 8);
  wave.writeUInt32LE(16, 16);
  wave.writeUInt16LE(1, 20);
  wave.writeUInt16LE(1, 22);
  wave.writeUInt32LE(24_000, 24);
  wave.writeUInt32LE(48_000, 28);
  wave.writeUInt16LE(2, 32);
  wave.writeUInt16LE(16, 34);
  wave.write("data", 36);
  wave.writeUInt32LE(wave.length - 44, 40);
  for (let i = 44; i < wave.length; i += 2)
    wave.writeInt16LE(Math.round(4000 * Math.sin(i / 16)), i);
  return wave.toString("base64");
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

it("replays a saved Bengali lesson for a different account after a module reload without Sarvam", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "hunarloop-listeners-"));
  vi.stubEnv("HUNARLOOP_DATA_DIR", data.path);
  configureCredits(true, 20);
  vi.stubEnv("SARVAM_API_KEY", "mock-only");
  const wav = testAudio();
  const send = vi.fn(async () => Response.json({ audios: [wav] }));
  vi.stubGlobal("fetch", send);

  const first = await learner("Ria", "en");
  const initial = await import("@/app/api/account/podcast/route");
  const recording = await initial.POST(first.play());
  expect(recording.status).toBe(200);
  expect(send).toHaveBeenCalledTimes(4);

  // The practice language differs, but both accounts chose Bengali audio.
  vi.resetModules();
  vi.stubEnv("SARVAM_API_KEY", "");
  send.mockClear();
  const second = await learner("Nila", "bn");
  const { GET, POST } = await import("@/app/api/account/podcast/route");
  expect(await (await GET(second.preview())).json()).toMatchObject({
    available: true,
    cached: true,
  });
  expect(await (await GET(second.preview("ta"))).json()).toMatchObject({
    available: false,
    cached: false,
  });
  const replay = await POST(second.play("bn", false));
  expect(replay.status).toBe(200);
  for (const key of ["x-podcast-language", "x-podcast-cues", "x-podcast-duration"])
    expect(replay.headers.get(key)).toBe(recording.headers.get(key));
  const saved = Buffer.from(await recording.arrayBuffer());
  expect(saved.equals(Buffer.from(await replay.arrayBuffer()))).toBe(true);
  expect(send).not.toHaveBeenCalled();
});

it("routes all spoken languages independently of the Sales path and replays each cached mix", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "hunarloop-voices-"));
  vi.stubEnv("HUNARLOOP_DATA_DIR", data.path);
  configureCredits(true, 20);
  vi.stubEnv("SARVAM_API_KEY", "mock-only");
  const wav = testAudio();
  const send = vi.fn<typeof fetch>(async () => Response.json({ audios: [wav] }));
  vi.stubGlobal("fetch", send);

  const user = await learner("Mina", "mr");
  for (const spoken of spokenLanguages) {
    // Simulate separate workers sharing the same storage and budget.
    vi.resetModules();
    const { GET, POST } = await import("@/app/api/account/podcast/route");
    const preview = await (await GET(user.preview(spoken))).json();
    expect(preview).toMatchObject({ spoken, available: true, cached: false });
    expect(send).not.toHaveBeenCalled();
    const play = await POST(user.play(spoken));
    expect(play.status).toBe(200);
    expect(play.headers.get("x-podcast-language")).toBe(spoken);
    expect(send).toHaveBeenCalledTimes(4);
    const requests = send.mock.calls.map(([, init]) => JSON.parse(String(init?.body)));
    for (const text of preview.lines) {
      expect(requests).toContainEqual(expect.objectContaining({
        text,
        language_code: (spoken === "hinglish" ? "hi" : spoken) + "-IN",
        speaker: expect.stringContaining("_" + (spoken === "hinglish" ? "enhi" : spoken === "od" ? "or" : spoken) + "_"),
      }));
    }
    send.mockClear();
  }

  configureCredits(false, 0);
  const { GET, POST } = await import("@/app/api/account/podcast/route");
  for (const spoken of spokenLanguages) {
    expect(await (await GET(user.preview(spoken))).json()).toMatchObject({
      spoken, available: true, cached: true,
    });
    const replay = await POST(user.play(spoken, false));
    expect(replay.status).toBe(200);
    expect(replay.headers.get("x-podcast-language")).toBe(spoken);
  }
  expect(send).not.toHaveBeenCalled();
});
