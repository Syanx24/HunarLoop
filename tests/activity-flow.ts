import { expect, type Page } from "@playwright/test";
import { spokenLanguages, type Skill, type SpokenLanguage } from "../src/lib/profile";
import { translate } from "../src/lib/interface-copy";
import { miniCopy } from "../src/lib/mini-copy";

const origin = "http://127.0.0.1:3137";

export async function expectPath(page: Page, cursor: number, locale: SpokenLanguage = "en") {
  await expect(page.getByRole("progressbar", { name: translate(locale, "Lessons completed") }))
    .toHaveAttribute("aria-valuenow", String(cursor));
  await expect(page.locator("[data-step-id]")).toHaveCount(24);
  await expect(page.locator("[data-step-id]:disabled")).toHaveCount(
    Math.max(0, 23 - cursor),
  );
  if (cursor < 24)
    await expect(page.locator('[data-step-id="' + cursor + '"]'))
      .toHaveAttribute("aria-current", "step");
}

export async function seedSteps(
  page: Page,
  skill: Skill,
  language: string,
  start: number,
  until: number,
) {
  for (let step = start; step < until; step++) {
    const response = await page.request.post("/api/account", {
      headers: { origin },
      data: { action: "activity", skill, language, step, result: "pass" },
    });
    await expect(response).toBeOK();
    expect((await response.json()).profile.journey.cursor).toBe(step + 1);
  }
  await page.reload();
  const locale = skill === "sales" ? spokenLanguages.find((id) => id === language) : undefined;
  await expectPath(page, until, locale);
}

export async function resume(page: Page, step: number, locale: SpokenLanguage = "en") {
  await expectPath(page, step, locale);
  await page.locator("[data-resume]").click();
  await expect(page.locator('[data-activity="' + step + '"]')).toBeVisible();
}

// Deliberately keep the expected answers independent of the production keys.
export async function mini(page: Page, step: number, answers: number[] = [], locale: SpokenLanguage = "en") {
  const card = page.locator('[data-mini-step="' + step + '"]');
  const submit = card.locator("button.filled");
  await expect(card).toBeVisible();
  if (answers.length) {
    await expect(submit).toBeDisabled();
    const choices = card.locator('[data-pieces="true"] button');
    if (answers.length === 1) {
      const radios = card.getByRole("radio");
      if (step === 1) {
        await radios.nth((answers[0] + 1) % 3).check();
        await submit.click();
        await expect(card.locator('[data-pass="false"]')).toBeVisible();
        await submit.click();
        await expect(submit).toBeDisabled();
      }
      await radios.nth(answers[0]).check();
    } else {
      await choices.nth(answers[0]).click();
      await card.getByRole("button", { name: miniCopy[locale].remove }).click();
      for (const index of answers) await choices.nth(index).click();
    }
    await submit.click();
    await expect(card.locator('[data-pass="true"]')).toBeVisible();
  }
  await expect(submit).toHaveText(translate(locale, "Continue"));
  await submit.click();
  await expect(card).toHaveCount(0);
}

export async function collectReward(page: Page, step: number, locale: SpokenLanguage = "en") {
  await expect(page.locator(".victory-card")).toContainText("+30 XP");
  await page.locator(".victory-card button").click();
  await expectPath(page, step + 1, locale);
}
