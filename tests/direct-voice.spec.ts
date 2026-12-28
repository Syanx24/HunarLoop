import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { callText } from "../src/lib/roleplay-copy";
import { spokenLanguages } from "../src/lib/profile";
import { nativeNames } from "../src/lib/languages";
import { installSyntheticMic } from "./synthetic-mic";
import { mockVoiceWallet } from "./voice-credit-fixture";

const calls = { communication: "en", sales: "bn" } as const;
type Skill = keyof typeof calls;

test.use({ viewport: { width: 360, height: 800 }, reducedMotion: "reduce" });

test.beforeEach(async ({ page }) => {
  // Fail closed if the test runner ever points at a configured server.
  const status = await page.request.get("/api/practice");
  await expect(status).toBeOK();
  expect((await status.json()).live).toBe(false);
});

async function profile(page: Page) {
  const response = await page.request.get("/api/account");
  await expect(response).toBeOK();
  return (await response.json()).profile;
}

async function checkWidth(page: Page) {
  await page.evaluate(() => document.fonts.ready.then(() => true));
  expect(await page.evaluate(() => document.documentElement.scrollWidth))
    .toBeLessThanOrEqual(page.viewportSize()!.width);
}

test("low balances explain the three-credit minimum without opening a paid call", async ({ page }) => {
  let spendable = 2;
  let starts = 0;
  await page.route("**/api/account/credits", route => route.fulfill({
    json: { id: "test-only", wallet: { enabled: true, balance: 3, spendable, remaining: 10, pending: null } },
  }));
  await page.route("**/api/practice/roleplay", route => {
    starts++;
    return route.abort();
  });
  await page.goto("/practice/communication");
  const start = page.locator("[data-role-live]");
  for (const amount of [2, 1, 0]) {
    spendable = amount;
    await page.evaluate(() => window.dispatchEvent(new Event("hunarloop:wallet")));
    await expect(start).toHaveAccessibleDescription(new RegExp("Available · " + amount));
    await expect(start).toBeDisabled();
    await start.press("Enter");
    await expect(page.getByRole("alert")).toContainText("Insufficient balance. You need 3 LoopCredits");
    await expect(page.locator("[data-role-guided]")).toBeEnabled();
    await expect(page.getByRole("button", { name: "Request credits" })).toBeEnabled();
  }
  spendable = 3;
  await page.evaluate(() => window.dispatchEvent(new Event("hunarloop:wallet")));
  await expect(start).toBeEnabled();
  await expect(page.getByRole("button", { name: "Request credits" })).toHaveCount(0);
  await expect(page.getByRole("alert")).toHaveCount(0);
  expect(starts).toBe(0);
});

async function practice(page: Page, skill: Skill) {
  const language = calls[skill];
  await page.goto("/practice/" + skill);
  const scene = page.locator("[data-roleplay]");
  await expect(scene).toHaveAttribute("data-roleplay", skill);
  await expect(scene).toHaveAttribute("data-stage", "idle");
  if (skill === "communication") {
    await expect(page.locator("[data-app-language]")).toHaveCount(0);
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
  } else {
    await page.locator("[data-app-language]").selectOption(language);
  }
  await checkWidth(page);
  await expect(scene.locator("[data-role-live]")).toBeDisabled();
  await scene.locator("[data-role-guided]").click();
  if (skill === "sales") await expect(page.locator("[data-app-language]")).toBeDisabled();
  for (let turn = 1; turn <= 3; turn++) {
    await expect(scene.getByText(turn + " / 3", { exact: true })).toBeVisible();
    const prompt = scene.getByRole("heading", { level: 1 });
    await expect(prompt).toHaveAttribute("lang", language);
    await expect(prompt).toContainText(language === "bn" ? /[\u0980-\u09ff]/u : /[a-z]/i);
    await checkWidth(page);
    await scene.locator("details[open] button").first().click();
  }
  const report = page.locator("[data-role-report]");
  await expect(report.getByRole("heading", { level: 1 }))
    .toHaveText(/^(Readiness Gap Report|প্রস্তুতির রিপোর্ট)$/u);
  await expect(report.locator("progress")).toHaveCount(6);
  await expect(report.locator('blockquote[lang="' + language + '"]')).toHaveCount(6);
  if (skill === "sales") await expect(page.locator("[data-app-language]")).toBeEnabled();
  await checkWidth(page);
}

test("standalone Sales follows the selected app language and leaves Communication in English", async ({ page }) => {
  await page.goto("/practice/sales");
  const practiceLinks = page.locator('a[href^="/practice"]');
  await expect(page.locator('[data-roleplay="sales"]')).toBeVisible();
  await expect(practiceLinks).toHaveCount(0);
  const picker = page.locator("[data-app-language]");
  await expect(picker.locator("option")).toHaveCount(spokenLanguages.length);
  for (const language of spokenLanguages) {
    await picker.selectOption(language);
    await expect(page.locator('[data-roleplay="sales"] aside')).toContainText(nativeNames[language]);
    await expect(page.locator("[data-roleplay] h1")).toHaveText(callText[language].sales);
    await checkWidth(page);
  }
  await page.reload();
  await expect(picker).toHaveValue("od");
  await page.goto("/practice/communication");
  await expect(page.locator('[data-roleplay="communication"]')).toBeVisible();
  await expect(practiceLinks).toHaveCount(0);
  await expect(page.locator("[data-roleplay] h1")).toHaveText(callText.en.communication);
  await expect(picker).toHaveCount(0);
  await page.goto("/practice/sales");
  await expect(picker).toHaveValue("od");
});

for (const skill of ["communication", "sales"] as const) {
  test("guest can open " + skill + " directly and get feedback", async ({ page }) => {
    expect(await profile(page)).toBeNull();
    if (skill === "communication") {
      await page.context().addCookies([{ name: "hunarloop_locale", value: "bn", url: "http://127.0.0.1:3137" }]);
    }
    await practice(page, skill);
    expect(await profile(page)).toBeNull();
  });

  test("direct " + skill + " records after consent and lets me review my words", async ({ page }, info) => {
    await mockVoiceWallet(page);
    await installSyntheticMic(page);
    const language = calls[skill];
    const text = language === "bn" ? "আপনার বাজেট কত?" : "We built a booking app.";
    let recorded = false;
    await page.route("**/api/practice/roleplay", async route => {
      const req = route.request();
      if (req.headers()["content-type"].startsWith("multipart/")) {
        const audio = req.postDataBuffer()!;
        recorded = audio.includes("RIFF") && audio.includes("WAVEfmt ") && audio.includes("transcribe");
        return route.fulfill({ json: { text } });
      }
      const input = req.postDataJSON();
      expect(input).toMatchObject({ skill, language, lesson: 1 });
      if (input.kind === "voice") return route.fulfill({ status: 503, json: { error: "Offline" } });
      expect(input).toMatchObject({ kind: "start", live: true, requestId: expect.any(String) });
      const original = await route.fetch({ postData: { ...input, live: false } });
      await route.fulfill({ response: original, json: { ...await original.json(), live: true } });
    });
    await page.goto("/practice/" + skill);
    if (skill === "sales") await page.locator("[data-app-language]").selectOption(language);
    const copy = callText[language];
    const scene = page.locator("[data-roleplay]");
    await expect(scene.locator("[data-role-live]")).toBeEnabled();
    await page.screenshot({ path: info.outputPath(skill + ".png"), fullPage: true });
    await scene.locator("[data-role-live]").click();
    await expect(scene).toHaveAttribute("data-stage", "ready");
    await scene.getByRole("button", { name: copy.talk }).click();
    await expect(scene.getByText("0:01 / 0:20")).toBeVisible();
    await scene.getByRole("button", { name: copy.stop, exact: true }).click();
    await expect(scene.getByRole("textbox")).toHaveValue(text);
    expect(recorded).toBe(true);
  });
}

test("direct practice preserves the signed-in learner's course, progress and XP", async ({
  page, baseURL,
}) => {
  test.setTimeout(90_000);
  const headers = { Origin: new URL(baseURL!).origin };
  const track = { skill: "dsa", language: "cpp" };
  const signup = await page.request.post("/api/account", {
    headers,
    data: {
      action: "signup", name: "Tara", email: randomUUID() + "@example.test",
      password: randomUUID(), role: "student", goal: "job", ...track,
    },
  });
  await expect(signup).toBeOK();
  const activity = await page.request.post("/api/account", {
    headers,
    data: { action: "activity", ...track, step: 0, result: "pass" },
  });
  await expect(activity).toBeOK();
  const before = await profile(page);
  expect(before).toMatchObject({ ...track, journey: { cursor: 1 } });
  for (const skill of ["communication", "sales"] as const) {
    await practice(page, skill);
    expect(await profile(page)).toEqual(before);
  }
});

test("request credits from a blocked call, keep the pending request and unlock after approval", async ({ page }) => {
  let pending: { amount: number; requestId: string; expiresAt: number } | null = null;
  let balance = 1;
  let requests = 0;
  let starts = 0;
  await page.route("**/api/account/credits", async route => {
    if (route.request().method() === "POST") {
      const { amount, requestId } = route.request().postDataJSON();
      expect(amount).toBe(3);
      expect(requestId).toEqual(expect.any(String));
      requests++;
      pending = { amount, requestId, expiresAt: Date.now() + 86_400_000 };
    }
    await route.fulfill({ json: {
      id: "test-only", wallet: { balance, spendable: balance, remaining: balance === 1 ? 4 : 1, pending, enabled: true },
    } });
  });
  await page.route("**/api/practice/roleplay", route => { starts++; return route.abort(); });
  await page.goto("/practice/sales");
  const start = page.locator("[data-role-live]");
  const request = page.getByRole("button", { name: "Request credits" });
  await request.click();
  const amount = page.getByRole("combobox", { name: "Credits to request" });
  await expect(amount.locator("option")).toHaveCount(4);
  await amount.selectOption("3");
  await page.getByRole("button", { name: "Send request" }).click();
  const toast = page.locator('[data-credit-toast="sent"]');
  await expect(toast).toContainText("within 24 hours");
  await toast.getByRole("button", { name: "Close" }).click();
  await expect(page.locator("[data-credit-pending]")).toContainText("3 LoopCredits");
  await expect(request).toHaveCount(0);
  await expect(start).toBeDisabled();
  await expect(page.locator("[data-role-guided]")).toBeEnabled();
  await checkWidth(page);
  await page.reload();
  await expect(page.locator("[data-credit-pending]")).toBeVisible();
  balance = 4;
  pending = null;
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(start).toBeEnabled();
  await expect(page.locator("[data-credit-pending]")).toHaveCount(0);
  await expect(request).toHaveCount(0);
  await expect(page).toHaveURL(/\/practice\/sales$/);
  expect(requests).toBe(1);
  expect(starts).toBe(0);
});
