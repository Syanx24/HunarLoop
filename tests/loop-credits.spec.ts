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

test("20 free credits once, then a request stays pending until an administrator acts", async ({page}) => {
  await page.setViewportSize({width:360,height:800});
  await createTestAccount(page);
  const welcome = page.locator('[data-credit-toast="welcome"]');
  await expect(welcome).toContainText("You got 20 free LoopCredits!");
  await welcome.getByRole("button", {name:"Close"}).click();
  await expect(welcome).toBeHidden();
  const balance = page.getByRole("button", {name:"20 LoopCredits", exact:true});
  await balance.click();
  const wallet = page.getByRole("dialog",{name:"LoopCredits",exact:true});
  await expect(wallet.getByText("Welcome credits")).toBeVisible();
  await expect(wallet.getByText("Admin dashboard")).toHaveCount(0);
  await wallet.getByRole("button",{name:"Request credits"}).click();
  const amount = wallet.getByRole("combobox",{name:"Credits to request"});
  await expect(amount.locator("option")).toHaveCount(10);
  await amount.selectOption("4");
  await wallet.getByRole("button", {name:"Send request"}).click();
  const sent = page.locator('[data-credit-toast="sent"]');
  await expect(sent).toContainText("Request sent");
  await expect(sent).toContainText("within 24 hours");
  await expect(sent.getByRole("button", {name:"Close"})).toBeVisible();
  await expect(sent).toBeHidden({timeout:7500});
  await expect(wallet.locator("[data-credit-pending]")).toContainText("4 LoopCredits");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);

  await page.reload();
  await balance.click();
  await expect(welcome).toHaveCount(0);
  await expect(wallet.getByRole("button", {name:"Request credits"})).toHaveCount(0);
  await expect(wallet.locator("[data-credit-pending]")).toContainText("4 LoopCredits");
  const result = await (await page.request.get("/api/account/credits")).json();
  expect(result.wallet).toMatchObject({balance:20, welcomePending:false, pending:{amount:4}});
  await page.goto("/admin");
  await expect(page.getByText("Administrator access required.")).toBeVisible();
  await expect(page.getByRole("heading",{name:"Accounts"})).toHaveCount(0);
});

test("the ID is copied from My profile and absent from LoopCredits", async ({page}) => {
  await page.setViewportSize({width: 360, height: 800});
  await createTestAccount(page);
  await page.getByRole("button", {name: "20 LoopCredits", exact: true}).click();
  const wallet = page.getByRole("dialog", {name: "LoopCredits", exact: true});
  const { id } = await (await page.request.get("/api/account/credits")).json();
  await expect(wallet).toBeVisible();
  await expect(wallet).not.toContainText(id);
  await expect(wallet).not.toContainText("Account ID");
  await page.keyboard.press("Escape");

  await page.evaluate(() => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: async (text: string) => { document.body.dataset.copied = text; } },
    });
  });
  await page.getByRole("button", {name: "My profile"}).click();
  const profile = page.getByRole("dialog", {name: "My profile"});
  await expect(profile.locator("code")).toHaveText(id);
  await profile.getByRole("button", {name: "Copy account ID"}).click();
  await expect(profile.getByRole("status")).toHaveText("Copied");
  await expect(page.locator("body")).toHaveAttribute("data-copied", id);
});

test("welcome disappears after five seconds without blocking the path", async ({page}) => {
  await createTestAccount(page);
  const welcome = page.locator('[data-credit-toast="welcome"]');
  await expect(welcome).toBeVisible();
  const start = Date.now();
  await expect(page.locator("[data-resume]")).toBeEnabled();
  await expect(welcome).toBeHidden({timeout:7500});
  expect(Date.now()-start).toBeGreaterThan(3500);
  await page.reload();
  await expect(page.getByRole("button",{name:"20 LoopCredits",exact:true})).toBeVisible();
  await expect(welcome).toHaveCount(0);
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
  await expect(page.locator('[data-credit-toast="welcome"]')).toBeVisible();
  const paid:string[]=[];
  page.on("request",request=>{
    if(request.method()==="POST" && request.url().includes("/api/account/")) paid.push(request.url());
  });
  await page.reload();
  await page.locator('[data-step-id="2"]').click();
  await expect(page.getByRole("main")).not.toContainText("LoopCredit");
  await page.getByRole("button",{name:"Skip podcast",exact:true}).click();
  await expect(page.locator('[data-activity="3"]')).toBeVisible();
  await page.goto("/learn");
  await expect(page.locator('[data-step-id="2"]')).toHaveAttribute("data-skipped","true");
  await expect(page.locator('[data-step-id="2"]')).toBeEnabled();
  await expect(page.getByText("20 XP")).toBeAttached();
  await expect(page.getByRole("button",{name:"20 LoopCredits"})).toBeAttached();
  expect(paid).toEqual([]);
});

test("the admin budget panel can set a daily cap and pause new requests",async({page})=>{
  await page.setViewportSize({width:390,height:844});
  const report = {
    day:"2026-12-26", accounts:[], requests:[], enabled:false, dailyLimit:0, spentToday:0, spentMonth:0, users:[],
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

test("admin decisions refer to a single pending request and refresh the queue", async ({page}) => {
  await page.setViewportSize({width:360,height:800});
  const requests = [3,7].map((amount) => ({
    id: randomUUID().replaceAll("-", ""), requestId: randomUUID(), amount,
    createdAt: Date.now(), expiresAt: Date.now()+86_400_000,
  }));
  const accounts = requests.map(({ id }, index) => ({
    id, name:"Ria Das", email:"ria"+index+"@example.test", blocked:false, admin:false,
  }));
  const decisions:string[] = [];
  await page.route("**/api/account/credits/admin", async route => {
    if (route.request().method() === "POST") {
      const request = requests.shift()!;
      const body = route.request().postDataJSON();
      expect(body).toEqual({action:decisions.length ? "decline" : "approve",id:request.id,requestId:request.requestId});
      decisions.push(body.action);
    }
    return route.fulfill({json:{configured:false, report:{
      day:"2026-12-26", accounts, requests, enabled:false, dailyLimit:0, spentToday:0, spentMonth:0,
      users:[], features:[], available:0, consumed:0, savingsToday:0, savingsMonth:0, cacheHits:0,
    }}});
  });
  await page.goto("/admin");
  const queue = page.getByRole("region", {name:"Credit requests"});
  await expect(queue.getByRole("listitem")).toHaveCount(2);
  await expect(queue.getByText("Ria Das")).toHaveCount(2);
  await expect(queue.getByRole("listitem").first()).toContainText("ria0@example.test");
  await expect(queue.getByRole("listitem").last()).toContainText("ria1@example.test");
  await expect(queue.getByText(/Review by .* IST/).first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await queue.getByRole("button",{name:"Approve"}).first().click();
  await expect(queue.getByRole("listitem")).toHaveCount(1);
  await queue.getByRole("button",{name:"Decline"}).click();
  await expect(queue.getByText("No pending requests.")).toBeVisible();
  expect(decisions).toEqual(["approve","decline"]);
});

test("admin can find and block a registered user who has no wallet yet", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const learner = { id:"a".repeat(32), name:"Ria Das", email:"ria.very.long.email.address.for.mobile@example.test", blocked:false, admin:false };
  const owner = { id:"b".repeat(32), name:"Admin", email:"admin@example.test", blocked:false, admin:true };
  const actions:string[] = [];
  await page.route("**/api/account/credits/admin", async route => {
    if (route.request().method() === "POST") {
      const body = route.request().postDataJSON();
      expect(body).toEqual({ action: learner.blocked ? "unblock" : "block", id:learner.id });
      learner.blocked = !learner.blocked;
      actions.push(body.action);
    }
    return route.fulfill({ json:{configured:false, report:{
      day:"2026-12-26", accounts:[owner,learner], users:[], requests:[], enabled:false, dailyLimit:0,
      spentToday:0, spentMonth:0, features:[], available:0, consumed:0, savingsToday:0, savingsMonth:0, cacheHits:0,
    }}});
  });
  await page.goto("/admin");
  const directory = page.getByRole("region", {name:"Accounts"});
  await expect(page.getByText("Registered users").locator("..")).toContainText("2");
  await directory.getByRole("button",{name:/admin@example/}).click();
  await expect(directory.getByRole("button",{name:"Block user"})).toHaveCount(0);
  const search = directory.getByRole("searchbox");
  for (const query of ["RIA D", learner.email.toUpperCase(), learner.id]) {
    await search.fill(query);
    await expect(directory.getByRole("button",{name:/Ria Das/})).toBeVisible();
    await expect(directory.getByRole("button",{name:/admin@example/})).toHaveCount(0);
  }
  await directory.getByRole("button",{name:/Ria Das/}).click();
  await expect(directory.getByText("Wallet not yet activated.")).toBeVisible();
  const block = directory.getByRole("button",{name:"Block user",exact:true});
  page.once("dialog", dialog => dialog.dismiss());
  await block.click();
  expect(actions).toEqual([]);
  page.on("dialog", dialog => dialog.accept());
  await block.click();
  await expect(directory.getByText("Blocked",{exact:true})).toHaveCount(2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await directory.getByRole("button",{name:"Unblock user"}).click();
  await expect(block).toBeVisible();
  expect(actions).toEqual(["block","unblock"]);
});
