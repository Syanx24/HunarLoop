import { randomUUID } from "node:crypto";
import { translate } from "../src/lib/interface-copy";
import { mini } from "./activity-flow";
import { expect, test, type Page, type TestInfo } from "@playwright/test";

async function capture(page: Page, info: TestInfo, name: string) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(
      document
        .getAnimations()
        // The podcast hosts loop while idle. Wait only for finite transitions.
        .filter((a) => a.playState === "running" && Number.isFinite(a.effect?.getComputedTiming().endTime))
        .map((a) => a.finished.catch(() => {})),
    );
  });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(page.viewportSize()!.width);
  await page.screenshot({
    path: info.outputPath(name + ".png"),
    fullPage: true,
    animations: "disabled",
  });
}
for (const width of [360, 768, 1366]) {
  test("landing and footer at " + width, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 850 });
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toContainText(
      "Learn a skill",
    );
    await expect(page.locator(".hero-art")).toHaveJSProperty("complete", true);
    await capture(page, info, "landing");
    const copy = (await page.locator(".hero-copy").boundingBox())!;
    const art = (await page.locator(".hero-art").boundingBox())!;
    if (width > 700) {
      expect(art.x).toBeGreaterThanOrEqual(copy.x + copy.width - 1);
      expect(art.y).toBeLessThan(copy.y + copy.height);
    } else {
      expect(art.y).toBeGreaterThanOrEqual(copy.y + copy.height - 1);
    }
    await page.getByText("Can I switch skills later?").click();
    await expect(
      page.getByText(/Each skill and language has its own progress/),
    ).toBeVisible();
    await expect(page.locator('a[href="/practice"]')).toHaveCount(0);
    await expect(page.locator(".hero-actions a")).toHaveAttribute("href", "/signup");
    await page.getByText("Is it free to get started?").click();
    await expect(page.getByText(/20 free LoopCredits/)).toBeVisible();
    const footer = page.getByRole("contentinfo");
    await expect(footer.getByText("Made with ❤️ for Sarvam Year-End Hackathon.")).toBeVisible();
    const status = footer.getByText("In building mode");
    await expect(status).toBeVisible();
    const dotAnimation = () => status.evaluate(el => getComputedStyle(el, "::before").animationName);
    await expect.poll(dotAnimation).toBe("build-blink");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect.poll(dotAnimation).toBe("none");
  });
}

test("Start learning waits for the learner to confirm a skill", async ({
  page,
}, info) => {
  const next = page.getByRole("button", { name: "Continue" });
  await page.goto("/");
  await page
    .getByRole("main")
    .getByRole("link", { name: "Start learning" })
    .click();
  await page.getByLabel("Your name").fill("Dev");
  await page.getByLabel("Email address").fill(randomUUID() + "@example.test");
  await page.getByLabel("Password", { exact: true }).fill("Test password only");
  await next.click();
  await page.getByText("I recently graduated").click();
  await next.click();
  await page.getByText("Explore a new skill").click();
  await next.click();
  await expect(next).toBeDisabled();
  await expect(page.getByRole("radio", { checked: true })).toHaveCount(0);
  await page.getByText("Algorithms (DSA)").click();
  await next.click();
  const submit = page.getByRole("button", { name: "Create account" });
  await expect(submit).toBeDisabled();
  await expect(
    page
      .getByRole("group", { name: "Programming language" })
      .getByRole("radio"),
  ).toHaveCount(4);
  expect(await (await page.request.get("/api/account")).json()).toEqual({
    profile: null,
  });
  await page.getByText("C++", { exact: true }).click();
  await capture(page, info, "plan");
  await submit.click();
  await expect(page).toHaveURL(/\/learn$/);
  await expect(
    page.getByRole("heading", { name: "Read an array" }),
  ).toBeVisible({ timeout: 15000 });
  await capture(page, info, "account");
  const { profile } = await (await page.request.get("/api/account")).json();
  expect(profile).toMatchObject({
    role: "graduate",
    goal: "explore",
    readyForPractice: false,
    language: "cpp",
    skill: "dsa",
  });
});

test("Communication sign-up skips language selection", async ({ page }) => {
  await page.goto("/signup?skill=communication");
  await page.getByLabel("Your name").fill("Ria");
  await page.getByLabel("Email address").fill(randomUUID() + "@example.test");
  await page.getByLabel("Password", { exact: true }).fill("Sample account only");
  const next = page.getByRole("button", { name: "Continue" });
  await next.click();
  await page.getByText("I’m a student").click();
  await next.click();
  await page.getByText("Explore a new skill").click();
  await next.click();
  await expect(page.getByRole("radio", {name:"Communication skills"})).toBeChecked();
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.locator(".path-title span")).toHaveText("English");
  await expect(page.locator(".path-title button.display-language, [data-app-language]")).toHaveCount(0);
  expect((await (await page.request.get("/api/account")).json()).profile)
    .toMatchObject({ skill: "communication", language: "en" });
});

test("mobile sign-up, step history, sign-in, saved settings and changing skills", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const email = randomUUID() + "@example.test";
  const password = "Playwright sample only";
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const radio = (name: string) =>
    page.getByRole("radio", { name, exact: true });
  const choose = (name: string) =>
    page.getByRole("main").getByText(name, { exact: true }).click();
  await page.goto("/");
  await page.getByRole("link", { name: /AI & ML/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Create your account",
  );
  await capture(page, info, "signup");
  await page.getByLabel("Your name").fill("Ria");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await button("Continue").click();
  await expect(button("Continue")).toBeDisabled();
  await choose("I’m a student");
  await button("Continue").click();
  await choose("Prepare for a new job");
  await button("Back").click();
  await expect(radio("I’m a student")).toBeChecked();
  await button("Continue").click();
  await expect(radio("Prepare for a new job")).toBeChecked();
  await button("Continue").click();
  await expect(radio("AI & ML")).toBeChecked();
  await button("Continue").click();
  await expect(radio("Python")).toBeChecked();
  await expect(
    page
      .getByRole("group", { name: "Programming language" })
      .getByRole("radio"),
  ).toHaveCount(1);
  await button("Back").click();
  await choose("Sales");
  await capture(page, info, "skill-picker");
  await button("Continue").click();
  await expect(
    page.getByRole("group", { name: "Practice language" }).getByRole("radio"),
  ).toHaveCount(10);
  await choose("Hinglish");
  await expect(page.getByText(/daily goal|\d+ min/i)).toHaveCount(0);
  await capture(page, info, "sales-languages");
  await button("Create account").click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Hi, Ria!");
  await capture(page, info, "path");
  await button(translate("hinglish", "Start lesson")).click();
  await mini(page, 0, [], "hinglish");
  await mini(page, 1, [1], "hinglish");
  await capture(page, info, "podcast");
  await button(translate("hinglish", "Start practice")).click();
  await expect(page.locator('[data-sales-lesson="0"]')).toBeVisible();
  await button(translate("hinglish", "My path")).click();
  await button(translate("hinglish", "My profile")).click();
  await button(translate("hinglish", "Log out")).click();
  await expect(page).toHaveURL(/\/$/);
  await page.goto("/learn");
  await expect(page).toHaveURL(/\/login$/);
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill("wrong password");
  await button("Log in").click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "Incorrect",
  );
  await page.getByLabel("Password", { exact: true }).fill(password);
  await button("Log in").click();
  await expect(button(translate("hinglish", "Continue learning"))).toBeVisible();
  await expect(page.locator(".path-title button.display-language")).toHaveText("Hinglish");
  await expect(page.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "3");
  await button(translate("hinglish", "Change skill")).click();
  await choose("Communication skills");
  await button(translate("hinglish", "Save changes")).click();
  await expect(page.locator(".path-title")).toContainText("Communication skills");
  await expect(page.locator(".path-title button.display-language, [data-app-language]")).toHaveCount(0);
  await expect(button("Start lesson")).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Give a clear update" }),
  ).toBeVisible();
  await expect(page.locator(".path-title span")).toHaveText("English");
  await expect(page.locator(".path-title button.display-language")).toHaveCount(0);
  await page.getByRole("link", { name: "HunarLoop home" }).click();
  await expect(
    page.getByRole("link", { name: "My path", exact: true }).first(),
  ).toBeVisible();
  await page.getByRole("link", { name: /Sales/ }).click();
  await expect(radio("Sales")).toBeChecked();
  await button("Back").click();
  await expect(
    page.getByRole("heading", { name: "Give a clear update" }),
  ).toBeVisible();
});
