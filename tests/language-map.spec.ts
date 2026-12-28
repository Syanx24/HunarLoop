import { expect, test } from "@playwright/test";
import { spokenLanguages } from "../src/lib/profile";
import { htmlLanguage } from "../src/lib/languages";
import { languageMapCopy } from "../src/lib/language-map-copy";

test("the landing map switches the shared language, including English and Hinglish", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 790 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const map = page.locator("[data-language-map]");
  const picker = page.locator("[data-app-language]");
  await expect(page.locator("#skills + [data-language-map] + #how")).toHaveCount(1);
  await expect(map).toContainText("10 regional languages, plus English and Hinglish.");
  await expect(map.locator("button:not([data-marker], [data-language])")).toHaveCount(0);
  for (const code of ["en", "hinglish"]) {
    const link = map.locator(`[data-language="${code}"]`);
    await expect(link).toHaveCSS("color", "rgb(174, 37, 69)");
    await expect(link).toHaveCSS("text-decoration-line", "none");
  }

  const group = map.getByRole("group");
  await expect(group.locator("[data-marker]")).toHaveCount(10);
  const codes = ["pa", "gu", "mr", "kn", "ml", "bn", "od", "hi", "te", "ta"] as const;
  const touched = new Set<string>();
  for (const code of codes) {
    const marker = group.locator(`[data-marker="${code}"]`);
    const before = await picker.inputValue();
    await marker.click();
    await expect(picker).toHaveValue(before);
    await expect(marker).toHaveAttribute("aria-expanded", "true");
    await expect(group.locator('[data-marker][aria-expanded="true"]')).toHaveCount(1);
    await expect(group.locator("[data-language]:visible")).toHaveCount(1);
    await expect(group.locator("path[stroke-dasharray]:visible")).toHaveCount(1);
    const bubble = group.locator(`[data-language="${code}"]`);
    await bubble.click();
    await expect(bubble).toHaveAttribute("aria-pressed", "true");
    await expect(picker).toHaveValue(code);
    await expect(page.locator("html")).toHaveAttribute("lang", htmlLanguage(code));
    await expect(map.getByRole("heading")).toHaveText(languageMapCopy[code].title.join(""));
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    touched.add(code);
  }
  for (const code of ["hinglish", "en"] as const) {
    await map.locator(`[data-language="${code}"]`).click();
    await expect(picker).toHaveValue(code);
    touched.add(code);
  }
  expect(touched).toEqual(new Set(spokenLanguages));
  await group.locator('[data-marker="pa"]').press("Enter");
  await page.keyboard.press("Tab");
  await expect(group.locator('[data-language="pa"]')).toBeFocused();
  await page.keyboard.press("Enter");
  await page.reload();
  await expect(picker).toHaveValue("pa");
});

test("the map cycles in view and pauses for keyboard users", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  const map = page.locator("[data-language-map]");
  await map.scrollIntoViewIfNeeded();
  await expect(map.locator('[data-visible="true"]')).toBeVisible();
  const group = map.getByRole("group");
  await expect(group).toHaveAttribute("data-pair", "1", { timeout: 7000 });
  await map.locator('[data-marker="od"]').press("Enter");
  await page.keyboard.press("Tab");
  await expect(map.locator('[data-language="od"]')).toBeFocused();
  await page.waitForTimeout(3500);
  await expect(group).toHaveAttribute("data-pair", "1");
  await map.locator('[data-marker="pa"]').click();
  await expect(group).toHaveAttribute("data-pair", "0");
  await expect(group.locator("[data-language]:visible")).toHaveCount(1);
  await expect(group).toHaveAttribute("data-pair", "1", { timeout: 7000 });
  await expect(group.locator("[data-language]:visible")).toHaveCount(2);
  await map.locator('[data-language="gu"]').click();
  await expect(group).toHaveAttribute("data-pair", "2", { timeout: 7000 });
});
