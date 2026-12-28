import { randomUUID } from "node:crypto";
import { test, expect, type Page } from "@playwright/test";
import { htmlLanguage } from "../src/lib/languages";
import { spokenLanguages } from "../src/lib/profile";
import { resume, seedSteps } from "./activity-flow";

// Synthetic speech substitute. Host boundaries deliberately differ from
// the offline recordings, so a stale cursor or timestamp is observable.
function sound() {
  const data = Buffer.alloc(44 + 24000 * 2 * 12);
  data.write("RIFF");
  data.writeUInt32LE(data.length - 8, 4);
  data.write("WAVEfmt ", 8);
  data.writeUInt32LE(16, 16);
  data.writeUInt16LE(1, 20);
  data.writeUInt16LE(1, 22);
  data.writeUInt32LE(24000, 24);
  data.writeUInt32LE(48000, 28);
  data.writeUInt16LE(2, 32);
  data.writeUInt16LE(16, 34);
  data.write("data", 36);
  data.writeUInt32LE(data.length - 44, 40);
  for (let i = 44; i < data.length; i += 2)
    data.writeInt16LE(Math.round(1600 * Math.sin(i / 26)), i);
  return data;
}

const paths = { dsa: "cpp", aiml: "python", sales: "en" } as const;
type Mode = "new" | "cached" | "paused" | "budget" | "outage" | "wrong-language";

async function openPodcast(page: Page, skill: keyof typeof paths) {
  const language = paths[skill];
  const signup = await page.request.post("/api/account", {
    headers: { Origin: "http://127.0.0.1:3137" },
    data: {
      action: "signup", name: "Mina", email: randomUUID() + "@example.test",
      password: randomUUID(), role: "student", goal: "job", skill, language,
    },
  });
  await expect(signup).toBeOK();

  const server = {
    mode: "new" as Mode,
    previews: [] as string[],
    posts: [] as { spoken: string; generate: boolean }[],
    mp3s: [] as string[],
    holdEnglish: undefined as Promise<void> | undefined,
    replies: [] as string[],
  };
  const wav = sound();
  await page.route("**/episodes/*.mp3*", (route) => {
    server.mp3s.push(route.request().url());
    return route.abort();
  });
  // Keep the local server's real transcript and access checks. No synthesis
  // request reaches it, including when a retry or a late response is tested.
  await page.route("**/api/account/podcast**", async (route) => {
    const request = route.request();
    if (request.method() === "GET") {
      const response = await route.fetch();
      await expect(response).toBeOK();
      const { spoken, lines } = await response.json();
      expect(spoken).toBe(new URL(request.url()).searchParams.get("spoken"));
      server.previews.push(spoken);
      const reason = ["paused", "budget"].includes(server.mode) ? server.mode : undefined;
      return route.fulfill({
        response,
        json: { spoken, lines, available: !reason, cached: server.mode === "cached", reason },
      });
    }
    const { spoken, generate, ...path } = request.postDataJSON();
    expect(path).toEqual({ skill, language, lesson: 0 });
    server.posts.push({ spoken, generate });
    if (server.mode === "outage")
      return route.fulfill({ status: 503, json: { error: "Mock outage" } });
    if (spoken === "en") await server.holdEnglish;
    await route.fulfill({
      contentType: "audio/wav",
      headers: {
        "X-Podcast-Cues": "[0,3,6,9]",
        "X-Podcast-Duration": "12",
        "X-Podcast-Language": server.mode === "wrong-language" ? "en" : spoken,
      },
      body: wav,
    });
    server.replies.push(spoken);
  });
  await page.goto("/learn");
  await seedSteps(page, skill, language, 0, 2);
  await resume(page, 2);
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const start = button("Play podcast");
  await expect(start).toBeEnabled();
  return {
    server, start, button,
    picker: page.getByLabel("Podcast language"),
    lines: page.locator("ol button"),
    audio: page.locator("audio"),
  };
}

for (const skill of ["dsa", "aiml", "sales"] as const) {
  test(skill + " plays every chosen podcast language only after explicit start", async ({ page }) => {
    test.setTimeout(90_000);
    const { server, start, button, picker, lines, audio } = await openPodcast(page, skill);
    await expect(picker).toHaveValue("en");
    await expect(picker.locator("option")).toHaveCount(spokenLanguages.length);
    for (const [index, spoken] of spokenLanguages.entries()) {
      if (index) await picker.selectOption(spoken);
      await expect(start).toBeEnabled();
      await expect(page.getByRole("main")).not.toContainText("LoopCredit");
      await expect(button("Skip podcast")).toBeEnabled();
      const lang = htmlLanguage(spoken);
      await expect(lines.locator('span[lang="' + lang + '"]')).toHaveCount(4);
      await expect(lines.first()).toBeDisabled();
      await expect(audio).not.toHaveAttribute("src", /.+/);
      expect(server.posts).toHaveLength(index);
      await start.click();
      await expect(button("Pause podcast")).toBeVisible();
      await expect(audio).toHaveAttribute("src", /^blob:/);
      await expect(audio).toHaveJSProperty("paused", false);
      expect(server.posts[index]).toEqual({ spoken, generate: true });
      await button("Pause podcast").click();
    }
    await lines.nth(2).click();
    await expect(lines.nth(2)).toHaveAttribute("aria-current", "true");
    await button("Pause podcast").click();
    await button("Play podcast").click();
    await expect(button("Pause podcast")).toBeVisible();
    expect(server.posts).toHaveLength(spokenLanguages.length);
    expect(server.mp3s).toEqual([]);
  });
}

test("retries preserve the language and never spend on a preview or cached replay", async ({ page }) => {
  test.setTimeout(60_000);
  const { server, start, button, picker, lines, audio } = await openPodcast(page, "dsa");
  const retry = button("Retry Bulbul");
  server.mode = "paused";
  await picker.selectOption("ta");
  await expect(page.getByRole("status").filter({ hasText: "paused by the administrator" })).toBeVisible();
  await expect(lines.first()).toContainText(/[\u0b80-\u0bff]/);
  await expect(button("Switch to English")).toHaveCount(0);
  await expect(button("Start practice")).toBeEnabled();

  server.mode = "budget";
  await retry.click();
  await expect(page.getByRole("status").filter({ hasText: "audio budget is too low" })).toBeVisible();
  expect(server.posts).toHaveLength(0);

  for (const mode of ["outage", "wrong-language"] as const) {
    server.mode = mode;
    const count = server.posts.length;
    await retry.click();
    await expect(start).toBeEnabled();
    expect(server.posts).toHaveLength(count);
    await start.click();
    await expect(retry).toBeEnabled();
    await expect(picker).toHaveValue("ta");
    await expect(audio).not.toHaveAttribute("src", /.+/);
    expect(server.posts[count]).toEqual({ spoken: "ta", generate: true });
  }

  server.mode = "cached";
  await retry.click();
  await expect(button("Play podcast")).toBeEnabled();
  expect(server.previews).toEqual(["en", "ta", "ta", "ta", "ta", "ta"]);
  expect(server.posts).toHaveLength(2);
  await button("Play podcast").click();
  await expect(button("Pause podcast")).toBeVisible();
  await expect(audio).toHaveJSProperty("duration", 12);
  await lines.nth(2).click();
  await expect(lines.nth(2)).toHaveAttribute("aria-current", "true");
  await button("Pause podcast").click();
  await button("Previous speaker").click();
  await expect(lines.nth(1)).toHaveAttribute("aria-current", "true");
  await button("Play podcast").click();
  await button("Pause podcast").click();
  expect(server.posts.slice(2)).toEqual([{ spoken: "ta", generate: false }]);
  expect(server.mp3s).toEqual([]);
  await button("My path").click();
  await resume(page, 2);
  await expect(picker).toHaveValue("ta");
  await button("Start practice").click();
  await expect(page.locator("pre")).toContainText("std::cout");
});

test("switching languages discards an in-flight generation", async ({ page }) => {
  const { server, start, button, picker, lines, audio } = await openPodcast(page, "sales");
  const held = Promise.withResolvers<void>();
  server.holdEnglish = held.promise;
  await start.click();
  try {
    await expect.poll(() => server.posts).toEqual([{ spoken: "en", generate: true }]);
    await picker.selectOption("bn");
    await expect(lines.first()).toContainText(/[\u0980-\u09ff]/);
    await start.click();
    await expect(button("Pause podcast")).toBeVisible();
    const selected = await audio.evaluate((el) => (el as HTMLAudioElement).src);
    held.resolve();
    await expect.poll(() => server.replies).toEqual(["bn", "en"]);
    await button("Pause podcast").click();
    await expect(picker).toHaveValue("bn");
    await expect(audio).toHaveAttribute("src", selected);
    await expect(lines.first()).toContainText(/[\u0980-\u09ff]/);
    expect(server.mp3s).toEqual([]);
  } finally {
    held.resolve();
  }
});
