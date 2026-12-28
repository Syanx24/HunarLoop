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
        page.locator("[data-interview-entry]"),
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

test("the profile shows signup details and logs out through the account endpoint", async ({ page }) => {
  let loggedOut = false;
  const profile: Profile = {
    name: "Ria Sen", email: "ria.sen@example.test", role: "graduate", goal: "explore",
    skill: "dsa", language: "cpp", completed: 0, readyForPractice: false,
  };
  await page.route("**/api/account", route => {
    if (route.request().method() === "POST") {
      expect(route.request().postDataJSON()).toEqual({ action: "logout" });
      loggedOut = true;
    }
    return route.fulfill({ json: { profile: loggedOut ? null : profile } });
  });
  await page.goto("/learn");
  const button = page.getByRole("button", { name: "My profile" });
  const dialog = page.getByRole("dialog", { name: "My profile" });
  await button.click();
  for (const field of [profile.name, profile.email, "I recently graduated", "Explore a new skill", "Algorithms (DSA)"]) {
    await expect(dialog).toContainText(field);
  }
  await expect(dialog.locator("dt")).toHaveText(["About you", "Your goal", "Current skill"]);
  await expect(dialog).not.toContainText("C++");
  await expect(dialog.getByText("Admin", { exact: true })).toHaveCount(0);
  await expect(dialog.locator('a[href="/admin"]')).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(button).toBeFocused();
  await expect(page.getByText(profile.email)).toHaveCount(0);
  await button.press("Enter");
  await dialog.getByRole("button", { name: "Log out" }).click();
  await expect(page).toHaveURL(/\/$/);
  expect(loggedOut).toBe(true);
});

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
    const interview = page.locator("[data-interview-entry]");
    await expect(interview).toBeInViewport({ ratio: 0.99 });
    await expect(interview).toContainText("Grand interview");
    const summary = (await page.locator(".path-main > div").boundingBox())!;
    const entry = (await interview.boundingBox())!;
    expect(entry.y).toBeGreaterThan(summary.y + summary.height);
    expect(entry.x).toBe(summary.x);
    await expect(interview).toBeEnabled();
    if (cursor === activityCount) {
      await expect(interview).toContainText("Advanced complete · Free");
      await expect(page.locator('[aria-current="step"]')).toHaveCount(0);
      await expect(page.locator("[data-resume]")).toBeEnabled();
    } else {
      await expect(interview).toContainText("6 LoopCredits now or free after Advanced");
      await expect(page.locator('[aria-current="step"]')).toBeInViewport({ ratio: 0.999 });
    }
    const calls: string[] = [];
    await page.route("**/api/account/roleplay", route => {
      calls.push(route.request().method());
      return route.abort();
    });
    await page.route("**/api/account/credits", route => route.fulfill({
      json: { wallet: { balance: 0, spendable: 0, enabled: true, history: [], remaining: 0 } },
    }));
    await interview.click();
    await expect(page.locator("[data-interview=true]")).toBeVisible();
    const start = page.locator("[data-role-live]");
    if (cursor === activityCount) {
      await expect(start).toContainText("Free");
      await expect(start).toBeEnabled();
    } else {
      await expect(start).toContainText("1 LoopCredit per question");
      await expect(start).toHaveAttribute("aria-disabled", "true");
      await expect(page.getByText(/You need 6 LoopCredits/)).toBeVisible();
    }
    expect(calls).toEqual([]);
  });
}

test.describe("Phone roadmap", () => {
  test.use({ viewport: { width: 360, height: 800 } });

  test("resumes in the page and keeps the skill card reachable above the trail", async ({ page }) => {
    await openPath(page);
    await expectCentered(page, 8, true);
    await expect(page.locator("[data-interview-entry]")).toBeInViewport({ ratio: 0.99 });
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

for (const skill of ["dsa", "aiml", "sales", "communication"] as const) {
  test("the " + skill + " admin profile links directly to the dashboard", async ({ page }) => {
    const profile: Profile = {
      name: "Ria Sen", email: "ria@example.test", role: "student", goal: "job", admin: true,
      skill, language: skill === "dsa" || skill === "aiml" ? "python" : "en",
      completed: 0, readyForPractice: false,
    };
    await page.route("**/api/account", route => route.fulfill({ json: { profile } }));
    await page.goto("/learn");
    await page.getByRole("button", { name: "My profile" }).click();
    const dialog = page.getByRole("dialog", { name: "My profile" });
    await expect(dialog.getByText("Admin", { exact: true })).toBeVisible();
    await expect(dialog.getByRole("link", { name: "Admin dashboard" })).toHaveAttribute("href", "/admin");
  });

  test("the " + skill + " guide matches the map and leaves progress unchanged", async ({ page }) => {
    const profile: Profile = {
      name: "Learner", email: "learner@example.test", role: "student", goal: "job",
      skill, language: skill === "dsa" || skill === "aiml" ? "python" : "en",
      completed: 3, readyForPractice: false,
      journey: { cursor: 12, review: [], skipped: [10], scores: {}, xp: 140, streak: 1 },
    };
    await page.route("**/api/account", route => {
      expect(route.request().method()).toBe("GET");
      return route.fulfill({ json: { profile } });
    });
    await page.goto("/learn");
    const eye = page.getByRole("button", { name: /How this path works/ });
    await expect(eye).toBeVisible();
    await expect(page.getByRole("banner").getByRole("button", { name: "Log out" })).toHaveCount(0);
    await expect(page.locator(".path-title .display-language")).toHaveCount(skill === "communication" ? 0 : 1);
    const map = page.locator("[data-roadmap-scroll]");
    await expectCentered(page, 12);
    const scroll = await map.evaluate(el => el.scrollTop);
    await eye.click();
    const guide = page.getByRole("dialog", { name: /How this path works/ });
    const rows = guide.getByRole("listitem");
    await expect(rows).toHaveCount(3);
    const difficulties = ["Beginner", "Intermediate", "Advanced"];
    await expect(rows.locator("strong")).toHaveText(difficulties);
    await expect(map.locator("[data-difficulty]")).toHaveText(difficulties);
    await expect(rows.locator("b")).toHaveText(["Earned", "3 / 8", "0 / 8"]);
    await expect(guide).toContainText(skill === "sales" || skill === "communication" ? "3 LoopCredits" : "No LoopCredits needed");
    await expect(guide).toContainText("Skipping is free");
    await page.keyboard.press("Escape");
    await expect(eye).toBeFocused();
    await eye.press("Enter");
    await guide.getByRole("button", { name: "Got it" }).click();
    await expect(guide).toHaveCount(0);
    expect(await map.evaluate(el => el.scrollTop)).toBe(scroll);
    await expect(page.locator('[aria-current="step"]')).toHaveAttribute("data-step-id", "12");
  });
}
