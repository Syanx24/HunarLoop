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

test("the original illustrations appear on the home and account screens", async ({page}) => {
  await page.goto("/");
  await expect(page.locator(".hero-art")).toHaveAttribute("src", "/skate.svg");
  await expect(page.locator(".hero img")).toHaveCount(1);
  await page.goto("/signup");
  await expect(page.locator(".friendly-band .pal-peek")).toBeVisible();
});
