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

async function startEpisode(page: Page, index: number) {
  await expect(
    page.getByText(index + " of 6 complete", { exact: true }),
  ).toBeVisible();
  const steps = page.locator(".roadmap button");
  await expect(steps).toHaveCount(6);
  await expect(steps.nth(index)).toBeEnabled();
  await expect(page.locator(".roadmap button:disabled")).toHaveCount(5 - index);
  const name = index === 0 ? "Start lesson" : "Continue learning";
  await page.getByRole("button", { name, exact: true }).click();
  await page
    .getByRole("button", { name: "Start practice", exact: true })
    .click();
}

async function expectComplete(page: Page) {
  await expect(
    page.getByText("6 of 6 complete", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Path complete!" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Practise again" }),
  ).toBeVisible();
  await expect(page.locator(".roadmap button:disabled")).toHaveCount(0);
}

test("English communication completes six lessons including the callback", async ({
  page,
}) => {
  test.setTimeout(90_000);
  const button = (name: string | RegExp) => page.getByRole("button", { name });
  await select(page, "communication", "en", true);
  await expect(button(/Ask for clarification/)).toBeDisabled();
  const replies = [
    /The figures are in/,
    /Do you need online/,
    /bank hasn’t confirmed/,
    /The chart covers/,
    /I’m on the returns desk/,
    /Priya, can you/,
  ];
  for (const [index, answer] of replies.entries()) {
    await startEpisode(page, index);
    if (index === 0) {
      await button(/Almost done/).click();
      await expect(page.getByText("One thing to fix")).toBeVisible();
      await button("Try again").click();
    }
    if (index === 2) {
      await expect(page.getByLabel("Practice language")).toHaveCount(0);
      await button(/your money back/).click();
      await expect(button("Back to my path")).toHaveCount(0);
      await button("Try again").click();
    }
    await button(answer).click();
    if (index !== 2) {
      await expect(page.getByText("Clear communication")).toBeVisible();
    }
    if (index === 0 || index === 5) await snapshot(page, "feedback-" + index);
    await button("Back to my path").click();
    await expect(
      page.getByText(index + 1 + " of 6 complete", { exact: true }),
    ).toBeVisible();
  }

  await expectComplete(page);
  await page.reload();
  await expectComplete(page);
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
    await startEpisode(page, 0);
    const screen = page.locator('[data-sales-lesson="0"]');
    await expect(screen).toBeVisible();
    const title = await page.getByRole("heading", { level: 1 }).innerText();
    titles.add(title);
    await snapshot(page, "sales-" + language);
  }
  expect(titles.size).toBeGreaterThanOrEqual(9);
  await select(page, "sales", "bn");
  // The localization pass already confirmed lesson one’s theory for each
  // language. Returning to Bengali should resume at the exercise.
  for (const [index, correct] of [0, 2, 1, 2, 0, 1].entries()) {
    if (index === 0) {
      await page
        .getByRole("button", { name: "Continue practice", exact: true })
        .click();
    } else {
      await startEpisode(page, index);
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
    await expect(
      page.getByText(index + 1 + " of 6 complete", { exact: true }),
    ).toBeVisible();
  }
  await expectComplete(page);
  await select(page, "sales", "en");
  await expect(
    page.getByText("0 of 6 complete", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Continue practice" }),
  ).toBeVisible();
  await select(page, "sales", "bn");
  await expectComplete(page);
});
