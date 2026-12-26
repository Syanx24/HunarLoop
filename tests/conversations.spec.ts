import { randomUUID } from "node:crypto";
import { test, expect, type Page } from "@playwright/test";
import { collectReward, expectPath, mini, resume, seedSteps } from "./activity-flow";
import { spokenLanguages, type SpokenLanguage } from "../src/lib/profile";
import { translate } from "../src/lib/interface-copy";
import { callText } from "../src/lib/roleplay-copy";

async function select(
  page: Page,
  skill: "communication" | "sales",
  language: string,
  create = false,
) {
  const data = create
    ? {
        action: "signup",
        name: "Ananya",
        email: randomUUID() + "@example.test",
        password: "ExampleOnly-55",
        role: "student",
        goal: "job",
        skill,
        language,
      }
    : { action: "update", skill, language };
  const response = await page.request.post("/api/account", {
    headers: { Origin: "http://127.0.0.1:3137" },
    data,
  });
  await expect(response).toBeOK();
  await page.goto("/learn");
}

async function snapshot(page: Page, file: string) {
  await page.evaluate(() => document.fonts.ready.then(() => true));
  await page.screenshot({
    path: test.info().outputPath(file + ".png"),
    fullPage: true,
    animations: "disabled",
  });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(page.viewportSize()!.width);
}

async function expectComplete(page: Page, locale: SpokenLanguage = "en") {
  await expectPath(page, 24, locale);
  await expect(page.getByRole("heading", { name: translate(locale, "Path complete!") })).toBeVisible();
  await expect(page.getByRole("button", { name: translate(locale, "Practise again") })).toBeVisible();
  await expect(page.getByText("330 XP", { exact: true })).toBeVisible();
}

// Playwright starts a separate server without a Sarvam key. Every guided
// sample follows the real three-turn route and the same grading rules.
async function guidedCall(page: Page, step: number, locale: SpokenLanguage = "en", failFirst = false) {
  const scene = page.locator("[data-roleplay]");
  const report = page.locator("[data-role-report]");
  await scene.locator("[data-role-guided]").click();
  for (const fail of failFirst ? [true, false] : [false]) {
    for (let i = 1; i <= 3; i++) {
      await expect(scene.getByText(i + " / 3", { exact: true })).toBeVisible();
      await expect(scene.getByText(callText[locale].offline)).toBeVisible();
      const samples = scene.locator("details[open] button");
      if (step === 11 && i === 2) {
        await expect(samples.first()).toContainText("status SMS");
        await expect(samples.last()).toContainText("definitely");
      }
      await (fail ? samples.last() : samples.first()).click();
    }
    await expect(report.locator("[data-pass]")).toHaveAttribute(
      "data-pass", String(!fail),
    );
    await expect(report.locator("progress")).toHaveCount(6);
    if (fail) {
      await expect(report.getByRole("button", { name: translate(locale, "Finish lesson") })).toHaveCount(0);
      await report.getByRole("button", { name: translate(locale, "Try again") }).click();
    }
  }
  await report.getByRole("button", { name: translate(locale, "Finish lesson") }).click();
  if (step % 8 === 7) await collectReward(page, step, locale);
}

test("English communication completes 24 activities including a callback retry", async ({ page }) => {
  test.setTimeout(200_000);
  const button = (name: string | RegExp) => page.getByRole("button", { name });
  await select(page, "communication", "en", true);
  const replies = [
    /The figures are in/,
    /Do you need online/,
    null,
    /The chart covers/,
    /I’m on the returns desk/,
    /Priya, can you/,
  ];
  for (let stage = 0; stage < 3; stage++) {
    const start = stage * 8;
    await resume(page, start);
    await mini(page, start);
    await mini(page, start + 1, [[1], [2], [0]][stage]);
    await button("Start practice").click();
    const first = replies[stage * 2];
    if (first) {
      if (stage === 0) {
        await button(/Almost done/).click();
        await expect(page.getByText("One thing to fix")).toBeVisible();
        await button("Try again").click();
      }
      await button(first).click();
      await expect(page.getByText("Clear communication")).toBeVisible();
      if (stage === 0) await snapshot(page, "feedback-0");
      await button("Back to my path").click();
      await resume(page, start + 4);
    } else {
      await guidedCall(page, start + 3, "en", true);
    }
    await mini(page, start + 4, [2, 0, 1]);
    await mini(page, start + 5, [stage]);
    await button(replies[stage * 2 + 1]!).click();
    await expect(page.getByText("Clear communication")).toBeVisible();
    if (stage === 2) await snapshot(page, "feedback-5");
    await button("Back to my path").click();
    await resume(page, start + 7);
    await guidedCall(page, start + 7);
  }
  await expectComplete(page);
  await page.reload();
  await expectComplete(page);
});

test("sales opens all ten localizations and progresses independently in Bengali", async ({ page }) => {
  test.setTimeout(240_000);
  await page.setViewportSize({ width: 360, height: 800 });
  const titles = new Set<string>();
  const languages = spokenLanguages;
  expect(languages).toHaveLength(10);
  for (const language of languages) {
    await select(page, "sales", language, language === languages[0]);
    await seedSteps(page, "sales", language, 0, 3);
    await resume(page, 3, language);
    await expect(page.getByRole("button", { name: translate(language, "My path") })).toBeVisible();
    await expect(page.locator('[data-sales-lesson="0"]')).toBeVisible();
    const title = await page.getByRole("heading", { level: 1 }).innerText();
    titles.add(title);
    await snapshot(page, "sales-" + language);
  }
  expect(titles.size).toBeGreaterThanOrEqual(9);
  await select(page, "sales", "bn");
  for (const [index, correct] of [0, 2, 1, 2, 0, 1].entries()) {
    const start = index * 4;
    if (index === 0) {
      await resume(page, 3, "bn");
    } else if (index % 2 === 0) {
      await resume(page, start, "bn");
      await mini(page, start, [], "bn");
      await mini(page, start + 1, [(index + 1) % 3], "bn");
      await expect(page.locator('ol button span[lang="bn"]').first()).toContainText(/[\u0980-\u09ff]/u);
      await page.getByRole("button", { name: translate("bn", "Start practice") }).click();
    } else {
      await resume(page, start, "bn");
      await mini(page, start, [[2, 0], [0, 1], [1, 2]][Math.floor(index / 2)], "bn");
      await mini(page, start + 1, [(index + 1) % 3], "bn");
    }
    const screen = page.locator('[data-sales-lesson="' + index + '"]');
    await expect(screen).toHaveAttribute("lang", "bn");
    await expect(screen.getByRole("radio").first()).toBeDisabled();
    await screen.locator('[data-sales-question="0"]').click();
    await expect(screen.getByRole("radio").first()).toBeDisabled();
    await screen.locator('[data-sales-question="1"]').click();
    await screen.getByRole("radio").nth(correct).check();
    await screen.locator("button.filled").click();
    await expect(screen.locator('[data-pass="true"]')).toBeVisible();
    await snapshot(page, "feedback-bn-" + index);
    await screen.locator("button.filled").click();
    if (index % 2) {
      await resume(page, start + 3, "bn");
      await guidedCall(page, start + 3, "bn");
    }
  }
  await expectComplete(page, "bn");
  await select(page, "sales", "en");
  await expectPath(page, 3);
  await select(page, "sales", "bn");
  await expectComplete(page, "bn");
});
