import { expect, test, type Page } from "@playwright/test";
import { callText } from "../src/lib/roleplay-copy";
import { voiceCreditsCopy } from "../src/lib/voice-credits-copy";
import type { RoleState } from "../src/lib/roleplay";
import { mockVoiceWallet } from "./voice-credit-fixture";

const scripts = {
  communication: {
    language: "en" as const,
    prompts: ["What did you build?", "What was your part?", "Did it help?"],
    replies: ["We made a booking app.", "I designed the calendar.", "Conflicts fell by half."],
  },
  sales: {
    language: "bn" as const,
    prompts: ["কোন প্ল্যান নেব?", "মাসে ৩৫টি। আর কিছু?", "৪৫০ টাকা। আপনার পরামর্শ কী?"],
    replies: ["মাসে কত অর্ডার পান?", "আপনার বাজেট কত?", "প্রো নিলে সব অর্ডার নিতে পারবেন।"],
  },
};

type MicWindow = Window & typeof globalThis & {
  callMic: {
    tracks: MediaStreamTrack[];
    playback: boolean[];
    speak: () => void;
  };
};

// A finite, changing signal with an inside pause. Both bursts must travel
// through the browser's real recorder and encoder as one answer.
async function installMic(page: Page) {
  await page.addInitScript(() => {
    const probe: MicWindow["callMic"] = { tracks: [], playback: [], speak: () => {} };
    (window as MicWindow).callMic = probe;
    document.addEventListener("playing", (event) => {
      if (event.target instanceof HTMLAudioElement)
        probe.playback.push(probe.tracks.every(track => !track.enabled || track.readyState === "ended"));
    }, true);
    Object.defineProperty(navigator.mediaDevices, "getUserMedia", {
      value: async () => {
        const ctx = new AudioContext();
        await ctx.resume();
        const destination = ctx.createMediaStreamDestination();
        const [track] = destination.stream.getAudioTracks();
        probe.tracks.push(track);
        const source = ctx.createOscillator();
        const gain = ctx.createGain();
        gain.gain.value = 0;
        source.connect(gain).connect(destination);
        source.start();
        probe.speak = () => {
          if (!track.enabled || track.readyState !== "live") throw Error("Microphone unavailable");
          const start = ctx.currentTime + 0.08;
          gain.gain.setValueAtTime(0.08, start);
          gain.gain.linearRampToValueAtTime(0.13, start + 0.44);
          gain.gain.setValueAtTime(0, start + 0.45);
          gain.gain.setValueAtTime(0.1, start + 0.85);
          gain.gain.linearRampToValueAtTime(0.07, start + 1.34);
          gain.gain.setValueAtTime(0, start + 1.35);
        };
        return destination.stream;
      },
    });
  });
}

function promptAudio() {
  const wav = Buffer.alloc(44 + 24000);
  wav.write("RIFF");
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(24000, 24);
  wav.writeUInt32LE(48000, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write("data", 36);
  wav.writeUInt32LE(wav.length - 44, 40);
  for (let i = 44; i < wav.length; i += 2)
    wav.writeInt16LE(Math.round(1900 * Math.sin(i / 14)), i);
  return wav;
}

async function start(page: Page, skill: keyof typeof scripts) {
  const status = await page.request.get("/api/practice");
  expect((await status.json()).live).toBe(false);
  await mockVoiceWallet(page);
  await installMic(page);
  const { language, prompts, replies } = scripts[skill];
  const sent: string[] = [];
  const voices: number[] = [];
  const uploads: boolean[] = [];
  await page.route("**/api/practice/roleplay", async route => {
    const request = route.request();
    if (request.headers()["content-type"]?.startsWith("multipart/")) {
      const data = request.postDataBuffer()!;
      uploads.push(data.includes("transcribe") && data.includes("RIFF") && data.includes("WAVEfmt "));
      return route.fulfill({ json: { text: replies[uploads.length - 1] } });
    }
    const input = request.postDataJSON();
    expect(input).toMatchObject({ skill, language });
    if (input.kind === "start") expect(input).toMatchObject({ live: true, requestId: expect.any(String) });
    if (input.kind === "end") return route.fulfill({ json: { ended: true } });
    if (input.kind === "voice") {
      voices.push(input.turn);
      return route.fulfill({ contentType: "audio/wav", body: promptAudio() });
    }
    if (input.kind === "reply") {
      expect(input.turn).toBe(sent.length);
      sent.push(input.text);
    }
    const state: RoleState = {
      id: "mock-call", live: true, partner: "Parthi", mood: "interested", samples: [],
      goal: prompts[0],
      turns: prompts.slice(0, sent.length + 1).map((prompt, i) => ({ prompt, answer: sent[i] })),
    };
    if (sent.length === replies.length) {
      state.report = {
        score: 100, liveTurns: 3, coaching: "Good attention to detail.", improved: "", next: "Keep going.",
        criteria: [15, 10, 15, 20, 15, 25].map((max, i) => ({
          label: "Criterion " + (i + 1), max, points: max, evidence: sent[i % 3], advice: "",
        })),
      };
    }
    await route.fulfill({ json: state });
  });
  await page.goto("/practice/" + skill);
  if (skill === "sales") await page.locator("[data-app-language]").selectOption(language);
  await page.locator("[data-role-live]").click();
  return { sent, voices, uploads };
}

async function speak(page: Page) {
  await page.locator('[data-roleplay][data-stage="listening"]').waitFor({ timeout: 15_000 });
  await page.evaluate(() => (window as MicWindow).callMic.speak());
}

for (const skill of ["communication", "sales"] as const) {
  test(skill + " goes from Start call to feedback without another click", async ({ page }) => {
    test.setTimeout(75_000);
    const { sent, voices, uploads } = await start(page, skill);
    const { prompts, replies } = scripts[skill];
    for (const question of prompts) {
      await expect(page.locator("[data-roleplay] h1")).toHaveText(question, { timeout: 15_000 });
      await expect(page.locator("[data-roleplay]")).not.toContainText("LoopCredit");
      await speak(page);
    }
    const report = page.locator("[data-role-report]");
    await expect(report).toBeVisible({ timeout: 15_000 });
    await expect(report).toContainText("Good attention to detail.");
    await expect(report.locator("[data-call-cost]")).toHaveText(voiceCreditsCopy[scripts[skill].language].used + " · 3");
    for (const answer of replies) await expect(report.locator("details")).toContainText(answer);
    expect(sent).toEqual(replies);
    expect(uploads).toEqual([true, true, true]);
    expect(voices).toEqual([0, 1, 2]);
    const capture = await page.evaluate(() => {
      const { tracks, playback } = (window as MicWindow).callMic;
      return { tracks: tracks.map(t => t.readyState), playback };
    });
    expect(capture.tracks).toEqual(["ended"]);
    expect(capture.playback).toEqual([true, true, true]);
  });
}

test("mute and hang-up discard unsent speech", async ({ page }) => {
  const { sent, uploads } = await start(page, "communication");
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  await speak(page);
  await button("Mute").click();
  await expect(button("Unmute")).toBeVisible();
  expect(await page.evaluate(() => (window as MicWindow).callMic.tracks[0].enabled)).toBe(false);
  await button("Unmute").click();
  await speak(page);
  await button("End call").click();
  await expect(button("Start call · 1 LoopCredit per question")).toBeVisible();
  expect(await page.evaluate(() => (window as MicWindow).callMic.tracks[0].readyState)).toBe("ended");
  expect(uploads).toEqual([]);
  expect(sent).toEqual([]);
});

test("silence pauses the mic without submitting a guessed answer", async ({ page }) => {
  test.setTimeout(45_000);
  const { sent, uploads } = await start(page, "sales");
  const copy = callText[scripts.sales.language];
  await expect(page.locator("[data-roleplay]")).toHaveAttribute("data-stage", "listening", { timeout: 15_000 });
  await expect(page.getByRole("main").getByRole("alert")).toContainText(copy.noSpeech, { timeout: 18_000 });
  await expect(page.getByRole("button", { name: copy.unmute })).toBeVisible();
  expect(await page.evaluate(() => (window as MicWindow).callMic.tracks[0].enabled)).toBe(false);
  await page.getByRole("button", { name: copy.endCall }).click();
  expect(sent).toEqual([]);
  expect(uploads).toEqual([]);
});
