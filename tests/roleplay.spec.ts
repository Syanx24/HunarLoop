import { randomUUID } from "node:crypto";
import { test, expect, type Page } from "@playwright/test";
import { installSyntheticMic } from "./synthetic-mic";
import { mockVoiceWallet } from "./voice-credit-fixture";
import { translate } from "../src/lib/interface-copy";
import { callText } from "../src/lib/roleplay-copy";

type Path = { skill: "communication" | "sales"; language: "en" | "bn" };
const sales: Path = { skill: "sales", language: "bn" };
const communication: Path = { skill: "communication", language: "en" };
const action = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });

async function account(page: Page, data: object) {
  const response = await page.request.post("/api/account", {
    headers: { Origin: "http://127.0.0.1:3137" },
    data,
  });
  await expect(response).toBeOK();
}

async function setup(page: Page, path: Path) {
  // Guard the real, local simulation tests against an accidental live server.
  const status = await page.request.get("/api/practice");
  expect((await status.json()).live).toBe(false);
  await account(page, {
    action: "signup", name: "Tara", email: randomUUID() + "@example.test",
    password: randomUUID(), role: "student", goal: "job", ...path,
  });
}

async function openCall(page: Page, path: Path, milestone: number, live = false) {
  const target = milestone * 8 + 7;
  for (let step = milestone * 8; step < target; step++)
    await account(page, { ...path, action: "activity", step, result: "pass" });
  await page.goto("/learn");
  await page.locator('[data-step-id="' + target + '"]').click();
  await page.locator(live ? "[data-role-live]" : "[data-role-guided]").click();
  await expect(page.locator("[data-roleplay]")).toHaveAttribute("data-roleplay", path.skill);
}

async function answerSamples(page: Page, path: Path, good: boolean) {
  const scene = page.locator("[data-roleplay]");
  for (let i = 1; i <= 3; i++) {
    await expect(scene.getByText(i + " / 3", { exact: true })).toBeVisible();
    const options = scene.locator("details[open] button");
    await (good ? options.first() : options.last()).click();
    if (i < 3) {
      await expect(scene.locator("[data-mood]")).toHaveAttribute(
        "data-mood", good ? "interested" : "skeptical",
      );
    }
  }
  const report = page.locator("[data-role-report]");
  await expect(report.getByRole("heading", { name: callText[path.language].report })).toBeVisible();
  await expect(report.locator("progress")).toHaveCount(6);
  await expect(report.locator("blockquote")).toHaveCount(6);
  return report;
}

test("offline Sales and Communication calls, retries, three milestones and saved scores", async ({ page }, info) => {
  test.setTimeout(160_000);
  await page.setViewportSize({ width: 375, height: 844 });
  await setup(page, sales);
  for (const path of [sales, communication]) {
    const labels = callText[path.language];
    if (path === communication) {
      await account(page, { action: "update", ...path });
      await page.setViewportSize({ width: 1366, height: 850 });
    }
    for (let milestone = 0; milestone < 3; milestone++) {
      await openCall(page, path, milestone);
      const call = page.locator("[data-roleplay]");
      await expect(call.getByText(milestone === 1 ? "Sayan" : "Parthi", { exact: true })).toBeVisible();
      await expect(call.getByText(labels.offline)).toBeVisible();
      const heading = call.getByRole("heading", { level: 1 });
      if (path === sales) await expect(heading).toContainText(/[\u0980-\u09ff]/);
      if (!milestone) {
        await page.screenshot({ path: info.outputPath(path.skill + "-call.png"), fullPage: true });
        const failed = await answerSamples(page, path, false);
        await expect(failed.locator("[data-pass]")).toHaveAttribute("data-pass", "false");
        await expect(action(page, translate(path.language, "Finish lesson"))).toHaveCount(0);
        await action(page, translate(path.language, "Try again")).click();
      }
      const passed = await answerSamples(page, path, true);
      await expect(passed.locator("[data-pass]")).toHaveAttribute("data-pass", "true");
      const score = passed.locator('[data-pass] strong').filter({ hasText: /^100$/ });
      await expect(score).toBeVisible();
      expect(await score.evaluate((node) => {
        const range = document.createRange();
        range.selectNodeContents(node);
        return range.getClientRects().length;
      })).toBe(1);
      if (!milestone) {
        await expect(passed.getByText(labels.previous).filter({ hasText: /\(\+/ })).toBeVisible();
        await page.screenshot({ path: info.outputPath(path.skill + "-report.png"), fullPage: true });
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth))
        .toBeLessThanOrEqual(page.viewportSize()!.width);
      await action(page, translate(path.language, "Finish lesson")).click();
      await expect(page.getByText(translate(path.language, "Milestone reward"))).toBeVisible();
      const { profile } = await (await page.request.get("/api/account")).json();
      expect(profile.journey.cursor).toBe((milestone + 1) * 8);
      expect(profile.journey.scores[milestone * 8 + 7]).toBe(100);
    }
  }
});

test("skipping a voice milestone advances immediately, stays replayable and never starts a call", async ({ page }) => {
  test.setTimeout(90_000);
  await setup(page, communication);
  let calls = 0;
  await page.route("**/api/**/roleplay", (route) => {
    calls++;
    return route.abort();
  });
  const progress = async () => (await (await page.request.get("/api/account")).json()).profile.journey;
  const balance = async () => (await (await page.request.get("/api/account/credits")).json()).wallet.balance;
  const credits = await balance();
  for (let step = 0; step < 24; step++) {
    if (step !== 7 && step !== 23) {
      await account(page, { ...communication, action: "activity", step, result: "pass" });
      continue;
    }
    const previous = await progress();
    await page.goto("/learn");
    const node = page.locator('[data-step-id="' + step + '"]');
    await node.click();
    await expect(page.locator("[data-role-live]")).toBeDisabled();
    await expect(page.locator("[data-role-guided]")).toBeEnabled();
    await page.locator("[data-role-skip]").click();
    if (step === 7) await expect(page.locator('[data-activity="8"]')).toBeVisible();
    else await expect(page.locator("[data-roadmap-scroll]")).toBeVisible();
    await expect(page.locator(".victory-card, [data-role-report]")).toHaveCount(0);
    const current = await progress();
    expect(current.cursor).toBe(step + 1);
    expect(current.skipped).toContain(step);
    expect(current.scores).toEqual(previous.scores);
    expect(current.xp).toBe(previous.xp);
    expect(await balance()).toBe(credits);
    await page.reload();
    await node.click();
    await expect(page.locator("[data-role-guided]")).toBeEnabled();
  }
  expect(calls).toBe(0);
});

function promptAudio() {
  const wav = Buffer.alloc(44 + 48000 * 3);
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
    wav.writeInt16LE(Math.round(2100 * Math.sin(i / 14)), i);
  return wav;
}

test("speaker replay, synthetic mic, editable transcription and a follow-up after voice failure", async ({ page }) => {
  test.setTimeout(70_000);
  await setup(page, communication);
  await mockVoiceWallet(page);
  await installSyntheticMic(page);

  const first = "How would you handle a delay?";
  const second = "Which part of your project would you reschedule?";
  const corrected = "I would tell the project team and agree on a new date.";
  let voices = 0;
  let submitted = "";
  let recording = false;

  await page.route("**/api/account/roleplay", async (route) => {
    const request = route.request();
    if (request.headers()["content-type"]?.startsWith("multipart/")) {
      const body = request.postDataBuffer();
      recording = !!body?.includes("RIFF") && body.includes("WAVEfmt ") && body.includes("transcribe");
      return route.fulfill({ json: { text: "I would tell the team." } });
    }
    const payload = request.postDataJSON();
    if (payload.kind === "voice") {
      voices++;
      return payload.turn === 0
        ? route.fulfill({ contentType: "audio/wav", body: promptAudio() })
        : route.fulfill({ status: 503, json: { error: "No speech" } });
    }
    const turns = [{ prompt: first }];
    if (payload.kind === "reply") {
      submitted = payload.text;
      Object.assign(turns[0], { answer: submitted });
      turns.push({ prompt: second });
    }
    return route.fulfill({ json: {
      id: "simulation", live: true, partner: "Parthi", mood: submitted ? "interested" : "neutral",
      goal: "Give a clear update.", turns, samples: [],
    } });
  });

  await openCall(page, communication, 0, true);
  const scene = page.locator("[data-roleplay]");
  await expect(scene).toHaveAttribute("data-stage", "speaking");
  await action(page, "Stop").click();
  await action(page, "Replay question").click();
  await expect(scene).toHaveAttribute("data-stage", "speaking");
  expect(voices).toBe(1);
  await action(page, "Tap to speak").click();
  await expect(scene).toHaveAttribute("data-stage", "listening");
  await expect(page.getByText("0:01 / 0:20")).toBeVisible();
  await action(page, "Stop").click();
  const input = page.getByRole("textbox", { name: "Check your transcript" });
  await expect(input).toHaveValue("I would tell the team.");
  expect(recording).toBe(true);
  expect(submitted).toBe("");
  await input.fill(corrected);
  await action(page, "Send reply").click();
  await expect(scene.getByRole("heading", { name: second })).toBeVisible();
  expect(submitted).toBe(corrected);
  await expect(scene.getByRole("alert")).toContainText("retry audio");
  expect(voices).toBe(2);
  await action(page, "Type instead").click();
  await expect(input).toBeEditable();
  await scene.getByText(/Transcript · 1/).click();
  await expect(scene.getByText(corrected)).toBeVisible();
});
