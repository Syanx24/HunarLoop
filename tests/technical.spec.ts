import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";

const headers = { Origin: "http://127.0.0.1:3137" };

async function signup(page: Page, skill: "dsa" | "aiml", language: string) {
  const response = await page.request.post("/api/account", {
    headers,
    data: {
      action: "signup",
      name: "Demo Learner",
      email: skill + "-" + randomUUID() + "@example.com",
      password: "PracticeOnly12",
      role: "student",
      goal: "explore",
      language,
      skill,
    },
  });
  await expect(response).toBeOK();
  await page.goto("/learn");
}

async function capture(page: Page, stage: string) {
  const desktop = page.viewportSize()!;
  for (const viewport of [{ width: 360, height: 800 }, desktop]) {
    await page.setViewportSize(viewport);
    await page.evaluate(() => document.fonts.ready.then(() => true));
    await page.screenshot({
      path: test.info().outputPath(stage + "-" + viewport.width + ".png"),
      fullPage: true,
      animations: "disabled",
    });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(viewport.width);
  }
}

async function solve(
  page: Page,
  index: number,
  title: string,
  snippet: string,
  wrong: string,
  right: string,
  preview: string,
) {
  const start = index === 0 ? "Start lesson" : "Continue learning";
  await expect(
    page.getByRole("heading", { level: 2, name: title, exact: true }),
  ).toBeVisible();
  const roadmap = page.locator(".roadmap button");
  await expect(roadmap).toHaveCount(6);
  await expect(roadmap.nth(index)).toHaveAccessibleName(new RegExp(title));
  await expect(roadmap.nth(index)).toBeEnabled();
  await expect(page.locator(".roadmap button:disabled")).toHaveCount(5 - index);
  await page.getByRole("button", { name: start, exact: true }).click();
  await page
    .getByRole("button", { name: "Start practice", exact: true })
    .click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
  await expect(page.locator("pre code")).toContainText(snippet);
  const check = page.getByRole("button", { name: "Check answer" });
  await expect(check).toBeDisabled();
  if (index === 0) {
    await page.reload();
    await page
      .getByRole("button", { name: "Continue practice", exact: true })
      .click();
    await expect(check).toBeDisabled();
  }
  await capture(page, "challenge-" + index);

  await page.getByRole("radio", { name: wrong, exact: true }).check();
  await check.click();
  await expect(page.getByText("One thing to fix")).toBeVisible();
  const progress = await page.request.get("/api/account");
  expect((await progress.json()).profile).toMatchObject({
    completed: index,
    readyForPractice: true,
  });
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(check).toBeDisabled();
  await page.getByRole("radio", { name: right, exact: true }).check();
  await expect(page.locator("pre mark")).toHaveText(right);
  await expect(page.locator("figure")).toContainText(preview);
  await check.click();
  await expect(
    page.getByText("Challenge complete", { exact: true }),
  ).toBeVisible();
  await capture(page, "feedback-" + index);
  await page.getByRole("button", { name: "Back to my path" }).click();
  const next = index === 5 ? "Practise again" : "Continue learning";
  await expect(
    page.getByText(index + 1 + " of 6 complete", { exact: true }),
  ).toBeVisible();
  if (index === 5) {
    await expect(
      page.getByRole("heading", { name: "Path complete!" }),
    ).toBeVisible();
  }
  await expect(
    page.getByRole("button", { name: next, exact: true }),
  ).toBeVisible();
  const saved = await page.request.get("/api/account");
  expect((await saved.json()).profile).toMatchObject({
    completed: index + 1,
    readyForPractice: false,
  });
}

test("DSA progresses from array indexing to a sliding window in C++", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await signup(page, "dsa", "cpp");
  await solve(
    page,
    0,
    "Read an array",
    "std::cout",
    "stock[3]",
    "stock[2]",
    "Printed value · 13",
  );
  await solve(
    page,
    1,
    "Find a match",
    "stock.size()",
    "stock[i] > 5",
    "stock[i] == 5",
    "Stopped at index 1",
  );
  await solve(
    page,
    2,
    "Search a sorted array",
    "stock[mid] < 13",
    "low = mid",
    "low = mid + 1",
    "3 to 4",
  );
  await solve(
    page,
    3,
    "Build running totals",
    "int total = 0;",
    "stock[i]",
    "total + stock[i]",
    "Final count · 50",
  );
  await solve(
    page,
    4,
    "Query a range",
    "prefix",
    "prefix[3] - prefix[1]",
    "prefix[4] - prefix[1]",
    "47 − 8 = 39",
  );
  await solve(
    page,
    5,
    "Slide a window",
    "int total = 39;",
    "total + stock[4]",
    "total - stock[1] + stock[4]",
    "Your new total · 37",
  );
});

test("DSA uses the selected language for the code preview", async ({
  page,
}) => {
  await signup(page, "dsa", "c");
  for (const [language, print] of [
    ["c", 'printf("%d",'],
    ["java", "System.out.println("],
    ["python", "print("],
  ]) {
    if (language !== "c") {
      const update = await page.request.post("/api/account", {
        headers,
        data: { action: "update", skill: "dsa", language },
      });
      await expect(update).toBeOK();
      await page.reload();
    }
    await page.getByRole("button", { name: "Start lesson" }).click();
    await page.getByRole("button", { name: "Start practice" }).click();
    await page.getByRole("radio", { name: "stock[2]" }).check();
    await expect(page.locator("pre code")).toContainText(print);
    await expect(page.locator("pre mark")).toHaveText("stock[2]");
  }
});

test("Python ML progresses from identifying labels to evaluating predictions", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await signup(page, "aiml", "python");
  await solve(
    page,
    0,
    "Choose the target",
    "X = orders",
    'orders["km"]',
    'orders["late"]',
    "1 means late",
  );
  await solve(
    page,
    1,
    "Split the data",
    "train_test_split",
    "test_size=0.80",
    "test_size=0.20",
    "80 training orders · 20 test orders",
  );
  await solve(
    page,
    2,
    "Measure accuracy",
    "zip(actual, pred)",
    "correct / sum(actual)",
    "correct / len(actual)",
    "75%",
  );
  await solve(
    page,
    3,
    "Spot a false alarm",
    "false_alarms = sum(",
    "a == 1 and p == 0",
    "a == 0 and p == 1",
    "Count · 1 | Matching orders · #2",
  );
  await solve(
    page,
    4,
    "Measure precision",
    "precision =",
    "hits / sum(actual)",
    "hits / sum(pred)",
    "2 out of 3 · 66.7%",
  );
  await solve(
    page,
    5,
    "Measure recall",
    "recall =",
    "hits / sum(pred)",
    "hits / sum(actual)",
    "2 out of 4 · 50%",
  );
});
