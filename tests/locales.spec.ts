import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { spokenLanguages } from "../src/lib/profile";
import { htmlLanguage, nativeNames } from "../src/lib/languages";
import { translate } from "../src/lib/interface-copy";
import { salesLesson } from "../src/lib/sales";
import { miniCopy } from "../src/lib/mini-copy";
import { seedSteps } from "./activity-flow";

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
  await page.goto("/login");
  await expect(picker).toHaveCount(0);
  await expect(page.locator("html")).toHaveAttribute("lang", "ml");
  await widthCheck();
  await page.goto("/");
  await expect(picker).toHaveValue("ml");
  await picker.selectOption("bn");
  await page.goto("/signup");
  await expect(picker).toHaveCount(0);
  await expect(page.locator("html")).toHaveAttribute("lang", "bn");
  await widthCheck();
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
  await expect(picker).toHaveCount(0);
  const settings = page.locator(".path-title button");
  async function changeDisplay(code: typeof spokenLanguages[number]) {
    await settings.click();
    await expect(page.locator('.schedule-dsa input[value="cpp"]')).toBeChecked();
    const grid = page.locator(".schedule-display");
    await expect(grid.getByRole("radio")).toHaveCount(10);
    await grid.locator('label:has(input[value="' + code + '"])').click();
    await page.locator(".advance").click();
    await expect(settings).toHaveText(nativeNames[code]);
    await expect(page.locator("html")).toHaveAttribute("lang", htmlLanguage(code));
    await expect(page.locator(".path-title")).toContainText("C++");
    await widthCheck();
  }
  for (const code of spokenLanguages) await changeDisplay(code);
  await changeDisplay("bn");
  await page.screenshot({path:info.outputPath("path-bengali.png"),animations:"disabled"});
  await page.locator("[data-resume]").click();
  await expect(page.locator("[data-mini-step='0']")).toBeVisible();
  await expect(picker).toHaveCount(0);
  await page.getByRole("button", {name: translate("bn", "My path")}).click();
  await changeDisplay("ta");
  await page.reload();
  await page.locator("[data-resume]").click();
  await expect(page.locator("[data-mini-step='0'] h1")).toContainText(/[\u0b80-\u0bff]/u);
  await widthCheck();
  expect((await (await page.request.get("/api/account")).json()).profile)
    .toMatchObject({skill:"dsa",language:"cpp",completed:0});
});

test("Sales uses one saved language for the path, matching exercise and feedback", async ({page}, info) => {
  test.setTimeout(90_000);
  await page.goto("/");
  await page.locator("[data-app-language]").selectOption("kn");
  const signup = await page.request.post("/api/account", {
    headers: { Origin: "http://127.0.0.1:3137" },
    data: { action: "signup", name: "Ria", email: randomUUID() + "@example.test",
      password: randomUUID(), role: "student", goal: "job", skill: "sales", language: "bn" },
  });
  await expect(signup).toBeOK();
  await page.goto("/learn");
  const settings = page.locator(".path-title button");
  const grid = page.locator(".schedule-sales");
  const current = page.locator('[aria-current="step"] > span:first-child');
  async function checkNode() {
    const node = await current.evaluate((el) => {
      const css = getComputedStyle(el);
      return [css.width, css.height, css.outlineOffset, css.outlineStyle];
    });
    expect(node[0]).toBe(node[1]);
    expect(node.slice(2)).toEqual(["8px", "dashed"]);
  }
  async function checkMatching(language: "bn" | "kn") {
    const otherScript = language === "bn" ? /[\u0c80-\u0cff]/u : /[\u0980-\u09ff]/u;
    await expect(settings).toHaveText(nativeNames[language]);
    await expect(page.locator("html")).toHaveAttribute("lang", language);
    await expect(page.locator("header [data-app-language]")).toHaveCount(0);
    await expect(page.locator(".path-main")).not.toContainText(otherScript);
    await expect(page.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "4");
    await page.locator("[data-resume]").click();
    const card = page.locator('[data-mini-step="4"]');
    const lesson = salesLesson(language, 1);
    await expect(card.locator("h1")).toHaveText(lesson.title);
    await expect(card.locator("legend")).toHaveText(miniCopy[language].match);
    await expect(card).toContainText(lesson.prompt);
    await expect(card).toContainText(lesson.questions[0][0]);
    await expect(card).toContainText(lesson.questions[1][1]);
    await expect(page.locator("body")).not.toContainText(otherScript);
    await expect(page.locator("[data-app-language]")).toHaveCount(0);
    const choices = card.locator('[data-pieces="true"] button');
    await choices.nth(0).click();
    await choices.nth(2).click();
    await card.locator(".filled").click();
    await expect(card.locator('[data-pass="false"]')).toContainText(translate(language, "One thing to fix"));
    await expect(card).not.toContainText(otherScript);
    await page.screenshot({path:info.outputPath("matching-" + language + ".png"), animations:"disabled"});
    await page.getByRole("button", {name:translate(language, "My path")}).click();
  }
  await expect(settings).toHaveText(nativeNames.bn);
  await checkNode();
  await page.screenshot({path:info.outputPath("roadmap.png"),animations:"disabled"});
  await seedSteps(page, "sales", "bn", 0, 4);
  await checkMatching("bn");
  await settings.click();
  await expect(grid.getByRole("radio")).toHaveCount(10);
  await expect(grid.locator('input[value="bn"]')).toBeChecked();
  await grid.locator('label:has(input[value="kn"])').click();
  await page.locator(".round-back").click();
  await expect(settings).toHaveText(nativeNames.bn);
  await settings.click();
  await expect(grid.locator('input[value="bn"]')).toBeChecked();
  await grid.locator('label:has(input[value="kn"])').click();
  await page.locator(".advance").click();
  await expect(settings).toHaveText(nativeNames.kn);
  await expect(page.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "0");
  await page.setViewportSize({width: 360, height: 800});
  await checkNode();
  await seedSteps(page, "sales", "kn", 0, 4);
  await checkMatching("kn");
  await settings.click();
  await grid.locator('label:has(input[value="bn"])').click();
  await page.locator(".advance").click();
  await expect(settings).toHaveText(nativeNames.bn);
  await expect(page.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "4");
  await page.reload();
  await expect(settings).toHaveText(nativeNames.bn);
  await expect(page.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "4");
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
