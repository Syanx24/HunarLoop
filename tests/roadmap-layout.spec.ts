import { expect, test, type Page } from "@playwright/test";
import { activityCount, type Profile } from "../src/lib/profile";
import { mini } from "./activity-flow";

test.use({ reducedMotion: "reduce" });

async function openPath(page: Page, cursor = 8) {
  await page.route("**/api/account", (route) => {
    if (route.request().method() === "POST") {
      const action = route.request().postDataJSON();
      expect(action).toMatchObject({ action: "activity", step: cursor, result: "pass" });
      cursor++;
    }
    const profile: Profile = {
      name: "Demo",
      email: "demo@example.test",
      role: "student",
      goal: "job",
      skill: "communication",
      language: "en",
      completed: Math.floor(cursor / 4),
      readyForPractice: false,
      journey: {
        cursor, review: cursor > 1 ? [1] : [], scores: {}, streak: 1,
        xp: cursor * 10 + Math.floor(cursor / 8) * 30,
      },
    };
    return route.fulfill({ json: { profile } });
  });
  await page.goto("/learn");
  await expect(page.locator(".path-title")).toContainText("Communication skills");
  await page.evaluate(() => document.fonts.ready.then(() => true));
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
}

async function expectCentered(page: Page, step: number, phone = false) {
  const current = page.locator('[aria-current="step"]');
  await expect(current).toHaveAttribute("data-step-id", String(step));
  await expect(current).toBeInViewport({ ratio: 0.999 });
  await expect.poll(() => current.evaluate((el, mobile) => {
    const box = el.getBoundingClientRect();
    const map = el.closest("[data-roadmap-scroll]")!.getBoundingClientRect();
    const center = mobile ? innerHeight / 2 : map.top + map.height / 2;
    return Math.abs(box.top + box.height / 2 - center);
  }, phone)).toBeLessThan(24);
}

for (const [width, height] of [[1366, 768], [1280, 640]]) {
  test.describe("Roadmap at " + width + "x" + height, () => {
    test.use({ viewport: { width, height } });

    test("opens at the current step and lets the learner scroll without moving the card", async ({ page }) => {
      await openPath(page);
      await expectCentered(page, 8);
      const card = page.locator(".path-main > div");
      const map = page.locator("[data-roadmap-scroll]");
      for (const item of [
        card,
        card.getByText("110 XP"),
        card.locator(".next-task [data-resume]"),
        card.getByRole("button", { name: /Review mistakes/ }),
        card.getByRole("status"),
        card.locator(".nav-link"),
      ]) await expect(item).toBeInViewport({ ratio: 0.999 });

      const pinned = (await card.boundingBox())!;
      expect(pinned.x + pinned.width).toBeLessThan((await map.boundingBox())!.x);
      await map.evaluate((el) => el.scrollTo({ top: 0, behavior: "instant" }));
      await expect(page.locator('[data-step-id="0"]')).toBeInViewport();
      await expect(page.locator('[aria-current="step"]')).not.toBeInViewport();
      expect(await page.evaluate(() => window.scrollY)).toBe(0);
      expect(await card.boundingBox()).toEqual(pinned);
    });
  });
}

test("returning after a pass centers the newly unlocked step", async ({ page }) => {
  await openPath(page);
  await expectCentered(page, 8);
  await page.locator('[aria-current="step"]').click();
  await mini(page, 8);
  await expect(page.locator('[data-mini-step="9"]')).toBeVisible();
  await page.getByRole("button", { name: "My path" }).click();
  await expectCentered(page, 9);
  await expect(page.locator('[data-step-id="8"]')).toHaveAttribute("data-done", "true");
  await expect(page.locator('[data-step-id="10"]')).toBeDisabled();
});

for (const cursor of [0, activityCount - 1, activityCount]) {
  test("handles the boundary at step " + cursor, async ({ page }) => {
    await openPath(page, cursor);
    if (cursor === activityCount) {
      await expect(page.locator('[aria-current="step"]')).toHaveCount(0);
      await expect(page.locator("[data-resume]")).toBeEnabled();
    } else {
      await expect(page.locator('[aria-current="step"]')).toBeInViewport({ ratio: 0.999 });
    }
  });
}

test.describe("Phone roadmap", () => {
  test.use({ viewport: { width: 360, height: 800 } });

  test("resumes in the page and keeps the skill card reachable above the trail", async ({ page }) => {
    await openPath(page);
    await expectCentered(page, 8, true);
    const card = page.locator(".path-main > div");
    await expect(card).not.toBeInViewport();
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await expect(card).toBeInViewport({ ratio: 0.999 });
    const box = (await card.boundingBox())!;
    const trail = page.locator(".path-main > section");
    expect(box.y + box.height).toBeLessThanOrEqual((await trail.boundingBox())!.y);
  });
});

test("hovering each milestone companion blinks only its eyes", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await openPath(page, 0);
  const icons = page.locator("[data-roadmap-scroll] .companion");
  await expect(icons).toHaveCount(3);
  // Hold the blink so the assertion is independent of rendering and test speed.
  await page.addStyleTag({ content: "[data-roadmap-scroll] .pal-eyes { animation-play-state: paused !important; }" });
  for (const icon of await icons.all()) {
    await page.mouse.move(0, 0);
    const eyes = icon.locator(".pal-eyes");
    const openHeight = await eyes.evaluate((el) => el.getBoundingClientRect().height);
    await icon.hover();
    await expect.poll(() => eyes.evaluate((el) => el.getAnimations().length)).toBe(1);
    const closedHeight = await eyes.evaluate((el) => {
      const [blink] = el.getAnimations();
      const { duration, delay = 0 } = blink.effect!.getTiming();
      blink.currentTime = delay + Number(duration) / 2;
      return el.getBoundingClientRect().height;
    });
    expect(closedHeight).toBeLessThan(openHeight / 4);
    await expect(icon).toHaveCSS("rotate", "none");
    await expect(icon).toHaveCSS("translate", "none");
  }
});
