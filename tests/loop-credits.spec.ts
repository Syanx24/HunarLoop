import { test, expect, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";

test.use({reducedMotion:"reduce"});

async function createTestAccount(page: Page) {
  await page.goto("/");
  const response = await page.request.post("/api/account", {
    headers: {origin:new URL(page.url()).origin},
    data:{action:"signup", email:randomUUID()+"@example.test", password:"test-only-demo",
      name:"Demo", role:"student", goal:"job", skill:"dsa", language:"cpp"},
  });
  expect(response.ok()).toBeTruthy();
  await page.goto("/learn");
}

test("mock credits persist across reloads, with a lifetime limit across split purchases", async ({page}) => {
  await createTestAccount(page);
  await page.getByRole("button",{name:"6 LoopCredits"}).click();
  const wallet = page.getByRole("dialog",{name:"LoopCredits",exact:true});
  await expect(wallet.getByText("Welcome credits")).toBeVisible();
  await expect(wallet.getByText("Admin dashboard")).toHaveCount(0);
  for(const n of [3,7]) {
    await wallet.getByRole("button",{name:"Demo top-up"}).click();
    const checkout=page.getByRole("dialog",{name:"Demo top-up"});
    await checkout.locator("label").nth(n-1).click();
    await checkout.getByRole("button",{name:/Add credits/}).click();
    const success=page.getByRole("dialog",{name:"Credits added!"});
    await expect(success.getByRole("status")).toHaveText("+"+n+" LoopCredits");
    await success.getByRole("button",{name:"Close"}).last().click();
  }
  await expect(wallet.getByRole("button",{name:"All 10 demo credits claimed"})).toBeDisabled();
  await page.reload();
  await page.getByRole("button",{name:"16 LoopCredits"}).click();
  await expect(wallet.getByRole("button",{name:"All 10 demo credits claimed"})).toBeDisabled();
  await page.goto("/admin");
  await expect(page.getByText("Administrator access required.")).toBeVisible();
  await expect(page.getByRole("heading",{name:"Accounts"})).toHaveCount(0);
});

test("podcast skip advances to practice, stays replayable and never spends",async({page})=>{
  await page.setViewportSize({width:360,height:800});
  await createTestAccount(page);
  for(const step of [0,1]) {
    const response=await page.request.post("/api/account",{
      headers:{origin:new URL(page.url()).origin},
      data:{action:"activity",step,result:"pass",skill:"dsa",language:"cpp"},
    });
    expect(response.ok()).toBeTruthy();
  }
  const paid:string[]=[];
  page.on("request",request=>{
    if(request.method()==="POST" && request.url().includes("/api/account/")) paid.push(request.url());
  });
  await page.reload();
  await page.locator('[data-step-id="2"]').click();
  await page.getByRole("button",{name:"Skip for free"}).click();
  await expect(page.locator('[data-activity="3"]')).toBeVisible();
  await page.goto("/learn");
  await expect(page.locator('[data-step-id="2"]')).toHaveAttribute("data-skipped","true");
  await expect(page.locator('[data-step-id="2"]')).toBeEnabled();
  await expect(page.getByText("20 XP")).toBeAttached();
  await expect(page.getByRole("button",{name:"6 LoopCredits"})).toBeAttached();
  expect(paid).toEqual([]);
});

test("the admin budget panel can set a daily cap and pause new requests",async({page})=>{
  await page.setViewportSize({width:390,height:844});
  const report = {
    day:"2026-12-26", enabled:false, dailyLimit:0, spentToday:0, spentMonth:0, users:[],
    features:["voice","evaluation","podcast"].map(feature=>({feature,spentToday:0,spentMonth:0})),
    available:0, consumed:0, savingsToday:0, savingsMonth:0, cacheHits:0,
  };
  await page.route("**/api/account/credits/admin",async route=>{
    if(route.request().method()==="POST") {
      const action=route.request().postDataJSON();
      expect(action).toMatchObject({action:"configure", dailyLimit:4.5});
      report.enabled=action.enabled;
      report.dailyLimit=action.dailyLimit;
    }
    return route.fulfill({json:{report,configured:true}});
  });
  await page.goto("/admin");
  await page.getByLabel(/Limit per day/).fill("4.50");
  await page.getByRole("button",{name:"Save and enable"}).click();
  await expect(page.getByText(/Enabled ·/)).toBeVisible();
  await page.getByRole("button",{name:"Stop new paid requests"}).click();
  await expect(page.getByText(/Paused ·/)).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
