import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";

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
  await page.goto("/learn");
  await expect(button("Start lesson")).toBeEnabled();
  await page.locator(".roadmap button").first().click();
  await expect(
    page.getByRole("heading", { name: "Give a clear update" }),
  ).toBeVisible();
  const media = page.locator("audio");
  const lines = page.locator("ol button");
  await expect(lines).toHaveCount(4);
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
  await expect(button("Start lesson")).toBeEnabled();
  // A missing audio file should leave the full lesson accessible to read.
  await page.route("**/episodes/communication-0.mp3*", (route) =>
    route.abort(),
  );
  for (const name of [/The figures are in/, /Do you need online/]) {
    await page.locator('.roadmap button[aria-current="step"]').click();
    if (name.source === "The figures are in") {
      await expect(page.getByRole("status")).toContainText("Audio unavailable");
      await expect(lines).toHaveCount(4);
    }
    await button("Start practice").click();
    await page.getByRole("button", { name }).click();
    await button("Back to my path").click();
  }
  await expect(page.getByText("1 of 3 milestones")).toBeVisible();
  await expect(page.getByText("Earned", { exact: true })).toBeVisible();
  await expect(page.locator(".roadmap button:disabled")).toHaveCount(3);
  await shot("milestone");
  await page.setViewportSize({ width: 390, height: 844 });
  await shot("mobile-milestone");
  await page.locator(".roadmap button").first().click();
  await button("Start practice").click();
  await page.getByRole("button", { name: /The figures are in/ }).click();
  await button("Back to my path").click();
  await expect(page.getByText("2 of 6 complete")).toBeVisible();
  await expect(page.locator(".roadmap button").nth(2)).toHaveAttribute(
    "aria-current",
    "step",
  );
});
