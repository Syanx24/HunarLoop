import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { expectPath, resume, seedSteps } from "./activity-flow";

test("podcast playback, transcript navigation and first earned milestone", async ({
  page,
}, info) => {
  test.setTimeout(60000);
  const response = await page.request.post("/api/account", {
    headers: { Origin: "http://127.0.0.1:3137" },
    data: {
      action: "signup",
      name: "Asha",
      email: randomUUID() + "@example.test",
      password: "Sample only 42",
      role: "graduate",
      goal: "job",
      skill: "communication",
      language: "en",
    },
  });
  await expect(response).toBeOK();
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const shot = async (file: string) => {
    await page.evaluate(() => document.fonts.ready.then(() => true));
    await page.screenshot({
      path: info.outputPath(file + ".png"),
      fullPage: true,
      animations: "disabled",
    });
  };
  // Reproduce a non-English app preference and a stale podcast choice.
  await page.context().addCookies([{name:"hunarloop_locale", value:"kn", url:"http://127.0.0.1:3137"}]);
  await page.addInitScript(() => sessionStorage.setItem("hunarloop.podcast.communication.en.en", "bn"));
  await page.goto("/learn");
  await expect(button("Start lesson")).toBeEnabled();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.locator(".path-title button.display-language, [data-app-language]")).toHaveCount(0);
  await expect(page.locator(".path-title span")).toHaveText("English");
  await shot("communication-path");
  await seedSteps(page, "communication", "en", 0, 2);
  await expect(button("Continue learning")).toBeEnabled();
  const podcast = page.locator('[data-step-id="2"]');
  await podcast.click();
  await expect(
    page.getByRole("heading", { name: "Give a clear update" }),
  ).toBeVisible();
  const media = page.locator("audio");
  const lines = page.locator("ol button");
  await expect(lines).toHaveCount(4);
  await expect(page.getByRole("combobox")).toHaveCount(0);
  await expect(lines.locator('span[lang="en"]')).toHaveCount(4);
  await button("Play podcast").click();
  await expect
    .poll(() => media.evaluate((el) => (el as HTMLAudioElement).currentTime))
    .toBeGreaterThan(0.15);
  await expect(lines.first()).toHaveAttribute("aria-current", "true");
  await button("Pause podcast").click();
  await expect(media).toHaveJSProperty("paused", true);
  await button("Next speaker").click();
  await expect(lines.nth(1)).toHaveAttribute("aria-current", "true");
  await button("Playback speed, 1 times").click();
  await expect(media).toHaveJSProperty("playbackRate", 1.25);
  await lines.nth(2).click();
  await expect(lines.nth(2)).toHaveAttribute("aria-current", "true");
  await expect(media).toHaveJSProperty("paused", false);
  await expect(lines.nth(2)).toHaveCSS(
    "background-color",
    "rgb(255, 218, 226)",
  );
  await shot("podcast");
  await button("Pause podcast").click();
  await button("Previous speaker").click();
  await expect(lines.nth(1)).toHaveAttribute("aria-current", "true");
  await button("Restart podcast").click();
  await expect(media).toHaveJSProperty("currentTime", 0);
  await button("My path").click();
  await expectPath(page, 2);
  // A missing audio file should leave the full lesson accessible to read.
  await page.route("**/episodes/communication-0.mp3*", (route) =>
    route.abort(),
  );
  await resume(page, 2);
  await expect(page.getByRole("status").filter({ hasText: "Audio unavailable" }).first()).toBeVisible();
  await expect(lines).toHaveCount(4);
  await button("Start practice").click();
  await expect(page.locator('[data-activity="3"]')).toBeVisible();
  await page.getByRole("button", { name: /The figures are in/ }).click();
  await button("Back to my path").click();
  await expectPath(page, 4);
  await seedSteps(page, "communication", "en", 4, 6);
  await resume(page, 6);
  await page.getByRole("button", { name: /Do you need online/ }).click();
  await button("Back to my path").click();
  await expectPath(page, 7);
  await expect(page.locator('[data-won="true"]')).toHaveCount(0);
  // The separate roleplay test exercises the live practice at step 7.
  await seedSteps(page, "communication", "en", 7, 8);
  await expect(page.getByText("Milestones · 1 / 3")).toBeVisible();
  await expect(page.locator('[data-won="true"]')).toHaveCount(1);
  await expect(page.getByText("Earned", { exact: true })).toBeVisible();
  await shot("milestone");
  await page.setViewportSize({ width: 390, height: 844 });
  await shot("mobile-milestone");
  await podcast.click();
  await expect(lines).toHaveCount(4);
  await button("Start practice").click();
  // Reviewing a completed podcast returns to the path without moving the cursor.
  await expectPath(page, 8);
  await page.locator('[data-step-id="3"]').click();
  await page.getByRole("button", { name: /The figures are in/ }).click();
  await button("Back to my path").click();
  await expectPath(page, 8);
  await expect(page.locator('[data-won="true"]')).toHaveCount(1);
  await page.getByRole("link", {name:"HunarLoop home"}).click();
  await expect(page.locator("[data-app-language]")).toHaveValue("kn");
});
