import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { spokenLanguages } from "../src/lib/profile";
import { nativeNames } from "../src/lib/languages";

test("switching between the ten app languages preserves a learner's track", async ({page}, info) => {
  test.setTimeout(120_000);
  const languages = ["en", "hinglish", "bn", "ta", "te", "mr", "hi", "gu", "kn", "ml"];
  expect(spokenLanguages).toEqual(languages);
  expect(Object.keys(nativeNames)).toEqual(languages);
  await page.setViewportSize({width: 370, height: 830});
  const picker = page.locator("[data-app-language]");
  await page.goto("/");
  await expect(picker.locator("option")).toHaveCount(10);
  const widthCheck = async () => {
    await page.evaluate(() => document.fonts.ready.then(() => true));
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(370);
  };
  for (const code of languages) {
    await picker.selectOption(code);
    await expect(page.locator("html")).toHaveAttribute("lang", code === "hinglish" ? "hi" : code);
    await widthCheck();
  }
  await page.goto("/signup");
  await expect(picker).toHaveValue("ml");
  await widthCheck();
  await picker.selectOption("bn");
  await page.reload();
  await expect(picker).toHaveValue("bn");
  await expect(page.getByRole("heading",{level:1})).toContainText(/[\u0980-\u09ff]/u);
  const response = await page.request.post("/api/account", {
    headers:{Origin:"http://127.0.0.1:3137"},
    data:{action:"signup", name:"Ria", email:randomUUID()+"@example.test",password:"Only sample",role:"student",goal:"job",skill:"dsa",language:"cpp"},
  });
  expect(response.ok()).toBe(true);
  await page.goto("/learn");
  await expect(page.locator("[data-step-id]")).toHaveCount(24);
  await expect(page.locator(".path-intro img")).toHaveAttribute("src", "/ride.svg");
  await expect(page.locator(".path-title")).toContainText("C++");
  for(const code of languages) {
    await picker.selectOption(code);
    await expect(page.locator(".path-title")).toContainText("C++");
    await widthCheck();
  }
  await picker.selectOption("bn");
  await page.screenshot({path:info.outputPath("path-bengali.png"),animations:"disabled"});
  await page.locator("[data-resume]").click();
  await expect(page.locator("[data-mini-step='0']")).toBeVisible();
  await picker.selectOption("ta");
  await expect(page.locator("[data-mini-step='0'] h1")).toContainText(/[\u0b80-\u0bff]/u);
  await widthCheck();
  expect((await (await page.request.get("/api/account")).json()).profile)
    .toMatchObject({skill:"dsa",language:"cpp",completed:0});
});

test("landing mascots and shared language pickers keep their intended UI", async ({page}) => {
  await page.setViewportSize({ width: 1516, height: 768 });
  await page.goto("/");
  await expect(page.locator(".hero-art")).toHaveAttribute("src", "/skate.svg");
  await expect(page.locator(".hero img")).toHaveCount(1);
  const heroBox = await page.locator(".hero").boundingBox();
  const artBox = await page.locator(".hero-art").boundingBox();
  const skillsBox = await page.locator("#skills").boundingBox();
  const howBox = await page.locator("#how").boundingBox();
  if (!heroBox || !artBox || !skillsBox || !howBox)
    throw new Error("A landing-page section is missing its layout box.");
  expect(artBox.x).toBeGreaterThan(heroBox.x + heroBox.width / 2);
  expect(howBox.x).toBe(skillsBox.x);
  expect(howBox.x + howBox.width).toBe(skillsBox.x + skillsBox.width);
  const companions = page.locator("#how .companion");
  await expect(companions).toHaveCount(3);
  await expect(companions.nth(0)).toHaveClass(/pal-purple/);
  await expect(companions.nth(1)).toHaveClass(/pal-green/);
  await expect(companions.nth(2)).toHaveClass(/pal-white/);
  await page.goto("/signup");
  const mascot = page.locator(".friendly-band .pal-peek");
  await expect(mascot).toBeVisible();
  await expect(mascot).toHaveClass(/pal-purple/);
  const eyes = mascot.locator(".pal-eyes");
  await expect.poll(() => eyes.evaluate((el) => getComputedStyle(el).scale)).toBe("none");
  await page.getByLabel("Password", { exact: true }).focus();
  await expect.poll(() => eyes.evaluate((el) => getComputedStyle(el).scale)).toBe("1 0.09");
  await page.goto("/practice");
  await expect(page.locator(".tools .display-language")).toBeVisible();
  await expect(page.locator(".tools .display-language")).toContainText("English");
  await expect(page.getByLabel("Practice language")).toBeVisible();
});
