import { randomUUID } from "node:crypto";
import { test, expect, type Page } from "@playwright/test";
import { allowedLanguages } from "../src/lib/profile";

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
        minutes: 10,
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

test("English communication progresses to a callback and preserves completed lessons", async ({
  page,
}) => {
  const button = (name: string | RegExp) => page.getByRole("button", { name });
  await select(page, "communication", "en", true);
  await expect(button(/Ask for clarification/)).toBeDisabled();
  await button("Start practice").click();
  await button(/Almost done/).click();
  await expect(page.getByText("One thing to fix")).toBeVisible();
  await button("Try again").click();
  await button(/The figures are in/).click();
  await expect(page.getByText("Clear communication")).toBeVisible();
  await snapshot(page, "feedback");
  await button("Back to my path").click();
  await button("Continue practice").click();
  await button(/Do you need online/).click();
  await button("Back to my path").click();
  await button("Continue practice").click();
  await expect(page.getByLabel("Practice language")).toHaveCount(0);
  await button(/your money back/).click();
  await expect(button("Back to my path")).toHaveCount(0);
  await button("Try again").click();
  await button(/bank hasn’t confirmed/).click();
  await button("Back to my path").click();
  await expect(page.getByText("3 of 3 complete")).toBeVisible();
  await page.reload();
  await expect(button("Practise again")).toBeVisible();
});

test("sales opens all ten localizations and progresses independently in Bengali", async ({
  page,
}) => {
  test.setTimeout(120000);
  await page.setViewportSize({ width: 360, height: 800 });
  const titles = new Set<string>();
  const languages = allowedLanguages.sales;
  expect(languages).toHaveLength(10);
  for (const language of languages) {
    await select(page, "sales", language, language === languages[0]);
    await page.getByRole("button", { name: "Start practice" }).click();
    const screen = page.locator('[data-sales-lesson="0"]');
    await expect(screen).toBeVisible();
    const title = await page.getByRole("heading", { level: 1 }).innerText();
    titles.add(title);
    await snapshot(page, "sales-" + language);
  }
  expect(titles.size).toBeGreaterThanOrEqual(9);
  await select(page, "sales", "bn");
  for (const [index, correct] of [0, 2, 1].entries()) {
    await page
      .getByRole("button", {
        name: index === 0 ? "Start practice" : "Continue practice",
      })
      .click();
    const screen = page.locator('[data-sales-lesson="' + index + '"]');
    await screen.locator('[data-sales-question="0"]').click();
    await screen.locator('[data-sales-question="1"]').click();
    await screen.getByRole("radio").nth(correct).check();
    await screen.locator("button.filled").click();
    await expect(screen.locator('[data-pass="true"]')).toBeVisible();
    await snapshot(page, "feedback-bn-" + index);
    await screen.locator("button.filled").click();
    await expect(page.getByText(index + 1 + " of 3 complete")).toBeVisible();
  }
  await select(page, "sales", "en");
  await expect(page.getByText("0 of 3 complete")).toBeVisible();
  await select(page, "sales", "bn");
  await expect(page.getByText("3 of 3 complete")).toBeVisible();
});
