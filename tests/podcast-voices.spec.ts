import { randomUUID } from "node:crypto";
import { test, expect } from "@playwright/test";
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

test("language selector, on-demand Bulbul timing, replay and outage fallback", async ({
  page,
}, info) => {
  test.setTimeout(70_000);
  const signup = await page.request.post("/api/account", {
    headers: { Origin: "http://127.0.0.1:3137" },
    data: {
      action: "signup",
      name: "Mina",
      email: randomUUID() + "@example.test",
      password: "Local sample only",
      role: "student",
      goal: "job",
      skill: "dsa",
      language: "cpp",
    },
  });
  await expect(signup).toBeOK();
  let calls = 0;
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const language = page.getByLabel("Podcast language");
  const lines = page.locator("ol button");
  await page.route("**/api/account/podcast**", async (route) => {
    const request = route.request();
    if (request.method() === "GET") {
      const response = await route.fetch();
      const data = await response.json();
      expect(response.ok()).toBe(true);
      const code = new URL(request.url()).searchParams.get("spoken");
      return route.fulfill({
        response,
        json: { ...data, available: code !== "ta" },
      });
    }
    calls++;
    const body = request.postDataJSON();
    if (body.spoken === "en")
      return route.fulfill({ status: 503, json: { error: "Mock outage" } });
    expect(body).toEqual({
      skill: "dsa",
      language: "cpp",
      lesson: 0,
      spoken: "bn",
      generate: true,
    });
    return route.fulfill({
      status: 200,
      contentType: "audio/wav",
      headers: { "x-podcast-cues": "[0,3,6,9]", "x-podcast-duration": "12" },
      body: sound(),
    });
  });
  await page.goto("/learn");
  await seedSteps(page, "dsa", "cpp", 0, 2);
  await resume(page, 2);
  await expect(language).toHaveValue("en");
  await expect(language.locator("option")).toHaveCount(10);
  const generate = button("Start AI narration · 0 LoopCredits");
  await expect(generate).toBeVisible();
  await button("Play podcast").click();
  await button("Pause podcast").click();
  expect(calls).toBe(0);
  await language.selectOption("bn");
  await expect(lines.first()).toContainText(/[\u0980-\u09ff]/);
  await expect(lines).toHaveCount(4);
  expect(calls).toBe(0);
  await expect(lines.nth(2)).toBeDisabled();
  await generate.click();
  await lines.nth(2).click();
  await expect(button("Pause podcast")).toBeVisible();
  await expect(page.getByRole("slider")).toHaveAttribute("max", "12");
  await expect(lines.nth(2)).toHaveAttribute("aria-current", "true");
  await button("Pause podcast").click();
  await expect(page.locator("audio")).toHaveJSProperty("duration", 12);
  await button("Previous speaker").click();
  await expect(lines.nth(1)).toHaveAttribute("aria-current", "true");
  await button("Play podcast").click();
  await button("Pause podcast").click();
  expect(calls).toBe(1);
  await page.screenshot({
    path: info.outputPath("bengali.png"),
    fullPage: true,
    animations: "disabled",
  });
  await button("My path").click();
  await resume(page, 2);
  await expect(language).toHaveValue("bn");
  await language.selectOption("ta");
  await expect(lines.first()).toContainText(/[\u0b80-\u0bff]/);
  await expect(page.getByText("Transcript only")).toBeVisible();
  await expect(button("Start practice")).toBeEnabled();
  await button("Switch to English").click();
  await generate.click();
  await expect(page.getByText("Offline recording")).toBeVisible();
  await expect(page.locator("audio")).toHaveAttribute("src", /dsa-0\.mp3/);
  await expect(button("Pause podcast")).toBeVisible();
  expect(calls).toBe(2);
  await button("Start practice").click();
  await expect(page.locator('[data-activity="3"]')).toBeVisible();
  await expect(page.locator("pre")).toContainText("std::cout");
});
