import { test, expect, type Page } from "@playwright/test";
import { installSyntheticMic } from "./synthetic-mic";
import { spokenLanguages } from "../src/lib/profile";
import { examples, question } from "../src/lib/scenario";
import { htmlLanguage } from "../src/lib/languages";

// The E2E server intentionally has no API key. All live scenarios below intercept
// the local endpoint, so normal test runs never use Sarvam credits.
async function loadExample(page: Page) {
  await page.goto("/practice");
  await expect(
    page.getByRole("link", { name: /Sign in for AI feedback/ }),
  ).toBeVisible();
  await expect(page.getByRole("img")).toHaveJSProperty("complete", true, {
    timeout: 20000,
  });
  await page.evaluate(() => document.fonts.ready.then(() => true));
}

test("guest practice supports all question and callback languages on mobile", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await loadExample(page);
  const picker = page.getByLabel("Practice language");
  await expect(picker.locator("option")).toHaveCount(spokenLanguages.length);
  for (const language of spokenLanguages) {
    await picker.selectOption(language);
    const quote = page.locator(".caller .quote");
    await expect(quote).toHaveAttribute("lang", htmlLanguage(language));
    await expect(quote).toContainText(question[language]);
    await expect(page.locator(".samples .example")).toHaveCount(3);
    const accurate = examples[language].find((example) => example.verdict === "accurate")!;
    await page.locator(".samples .example").filter({ hasText: accurate.text }).click();
    await expect(quote).toContainText(accurate.reply);
    await expect(page.locator(".feedback")).toContainText(accurate.feedback);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    await page.getByRole("button", { name: "Try again" }).click();
  }
  await page.locator("[data-app-language]").selectOption("bn");
  await page.reload();
  await expect(page.locator(".caller .quote")).toContainText(question.bn);
});

test("a sample callback changes with the promise and can be reset", async ({
  page,
}) => {
  await loadExample(page);
  await page.getByRole("button", { name: /your money back/ }).click();
  await expect(page.getByText("6:01 PM", { exact: true })).toBeVisible();
  await expect(page.getByText("An unconfirmed promise")).toBeVisible();
  await page.getByRole("button", { name: "Try again" }).click();
  await page.getByRole("button", { name: /bank hasn’t confirmed/ }).click();
  await expect(page.getByText("Clear expectations")).toBeVisible();
  await page.getByLabel("Practice language").selectOption("hinglish");
  await expect(page.getByText("5:40 PM")).toBeVisible();
  await page.getByRole("button", { name: /पैसे आ जाएँगे/ }).click();
  await expect(page.getByText(/फिर SMS/)).toBeVisible();
  await page.getByRole("button", { name: "How it works" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
});

for (const width of [360, 768, 1024, 1366]) {
  test("layout at " + width, async ({ page }, info) => {
    await page.setViewportSize({ width, height: width === 360 ? 800 : 890 });
    await loadExample(page);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
    expect(
      await page
        .getByRole("img")
        .evaluate((el) => (el as HTMLImageElement).naturalWidth),
    ).toBeGreaterThan(0);
    await page.screenshot({
      path: info.outputPath("sample.png"),
      fullPage: true,
    });
    await expect(page.getByRole("link", { name: /Sign in for AI feedback/ })).toHaveAttribute("href", "/login");
    await expect(page.getByRole("button", { name: "Start recording" })).toHaveCount(0);
  });
}

async function withWallet(page: Page, enabled = true, balance = 6) {
  await page.route("**/api/account/credits", route => route.fulfill({
    json: {
      id: "test-only", admin: false,
      wallet: { balance, enabled, free: balance, mock: 0, judge: 0, remaining: 10, history: [], consumed: 0 },
    },
  }));
  await page.goto("/practice");
}

for (const [enabled, balance] of [[true, 6], [true, 0], [false, 6]] as const) {
  test("free skip and samples use no provider or wallet POST, enabled " + enabled + " balance " + balance, async ({page}) => {
    let posts = 0;
    page.on("request", req => { if (req.method() === "POST") posts++; });
    await page.route("**/api/practice", route => route.fulfill({ json: { live: true } }));
    await withWallet(page, enabled, balance);
    const start = page.getByRole("button", { name: "Start · 1 LoopCredit" });
    await expect(start).toBeVisible();
    await expect(start).toBeEnabled({enabled: enabled && balance > 0});
    if (balance === 0) {
      await start.press("Enter");
      await expect(page.getByRole("alert")).toContainText("Insufficient balance. You need 1 LoopCredit");
      await page.getByRole("button", { name: "Request credits" }).click();
      await expect(page.getByRole("combobox", { name: "Credits to request" }).locator("option")).toHaveCount(10);
      await expect(page.getByRole("button", { name: "Send request" })).toBeEnabled();
      await expect(page.getByRole("button", { name: "Start recording" })).toHaveCount(0);
    }
    await page.getByRole("button", { name: "Skip to free samples" }).click();
    await page.getByRole("button", { name: /your money back/ }).click();
    await expect(page.getByText("An unconfirmed promise")).toBeVisible();
    expect(posts).toBe(0);
  });
}

test("microphone denial allows a typed answer and playback failure keeps the text", async ({
  page,
}, info) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator.mediaDevices, "getUserMedia", {
      value: () =>
        Promise.reject(new DOMException("denied", "NotAllowedError")),
    });
  });
  await page.route("**/api/practice", (route) => {
    if (route.request().method() === "GET")
      return route.fulfill({ json: { live: true } });
    const action = route.request().postDataJSON();
    if (action.kind === "speech")
      return route.fulfill({ status: 503, json: { error: "Offline" } });
    return route.fulfill({
      json: {
        speechId: "sample",
        verdict: "unclear",
        reply: "What do I do next?",
        feedback: "Name the SMS.",
      },
    });
  });
  await withWallet(page);
  await page.getByRole("button", { name: "Start · 1 LoopCredit" }).click();
  await expect(
    page.getByRole("button", { name: "Start recording" }),
  ).toBeVisible();
  await page.evaluate(() => document.fonts.ready.then(() => true));
  await page.screenshot({ path: info.outputPath("voice.png"), fullPage: true });
  await page.getByRole("button", { name: "Start recording" }).click();
  await expect(
    page.getByRole("region", { name: "Response" }).getByRole("alert"),
  ).toContainText("denied");
  await page.getByRole("button", { name: "Type instead" }).click();
  await page.getByRole("textbox").fill("I'll check on that.");
  await page.getByRole("button", { name: "Send reply" }).click();
  await expect(page.getByText("Audio unavailable")).toBeVisible();
  await expect(page.getByText(/What do I do next/)).toBeVisible();
});

test("a synthetic recording can be reviewed, edited and sent", async ({
  page,
}) => {
  await installSyntheticMic(page);
  let sentText = "";
  let wav = false;
  const attempts = new Set<string>();
  await page.route("**/api/practice", (route) => {
    const req = route.request();
    if (req.method() === "GET") return route.fulfill({ json: { live: true } });
    expect(req.headers()["x-loopcredit-action"]).toBe("evaluation");
    attempts.add(req.headers()["idempotency-key"]);
    if (req.headers()["content-type"].startsWith("multipart/")) {
      const body = req.postDataBuffer();
      wav = !!body?.includes("RIFF") && body.includes("WAVEfmt ");
      return route.fulfill({ json: { text: "I'll give you an update" } });
    }
    const payload = req.postDataJSON();
    sentText = payload.text;
    return route.fulfill({
      json: {
        verdict: "accurate",
        reply: "Can I use R42?",
        feedback: "Good correction.",
      },
    });
  });
  await withWallet(page);
  await page.getByRole("button", { name: "Start · 1 LoopCredit" }).click();
  await page.getByRole("button", { name: "Start recording" }).click();
  await expect(page.getByText("0:01 / 0:20")).toBeVisible();
  await page.getByRole("button", { name: "Stop recording" }).click();
  const transcript = page.getByRole("textbox", {
    name: "Check your transcript",
  });
  await expect(transcript).toHaveValue("I'll give you an update");
  expect(wav).toBe(true);
  expect(sentText).toBe("");
  const corrected =
    "I'll give you an SMS update by six. I can't guarantee the refund time.";
  await transcript.fill(corrected);
  await page.getByRole("button", { name: "Send reply" }).click();
  await expect(page.getByText("Good correction.")).toBeVisible();
  expect(sentText).toBe(corrected);
  expect(attempts.size).toBe(1);
});

test("server rejects paid operations without an authenticated account", async ({
  request,
  baseURL,
}) => {
  const r = await request.post("/api/practice", {
    headers: { Origin: baseURL! },
    data: { kind: "answer", language: "en", text: "Hello" },
  });
  expect(r.status()).toBe(401);
  expect(
    (
      await request.post("/api/practice", {
        headers: { Origin: "https://example.com" },
      })
    ).status(),
  ).toBe(403);
});
