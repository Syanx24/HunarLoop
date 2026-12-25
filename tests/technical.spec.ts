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
      minutes: 5,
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
  const start = index === 0 ? "Start practice" : "Continue practice";
  await page.getByRole("button", { name: start, exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
  await expect(page.locator("pre code")).toContainText(snippet);
  const check = page.getByRole("button", { name: "Check answer" });
  await expect(check).toBeDisabled();
  await capture(page, "challenge-" + index);

  await page.getByRole("radio", { name: wrong, exact: true }).check();
  await check.click();
  await expect(page.getByText("One thing to fix")).toBeVisible();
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
  const next = index === 2 ? "Practise again" : "Continue practice";
  await expect(
    page.getByRole("button", { name: next, exact: true }),
  ).toBeVisible();
  const saved = await page.request.get("/api/account");
  expect((await saved.json()).profile.completed).toBe(index + 1);
}

test("DSA progresses from array indexing to binary search in C++", async ({
  page,
}) => {
  test.setTimeout(60_000);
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
    await page.getByRole("button", { name: "Start practice" }).click();
    await page.getByRole("radio", { name: "stock[2]" }).check();
    await expect(page.locator("pre code")).toContainText(print);
    await expect(page.locator("pre mark")).toHaveText("stock[2]");
  }
});

test("Python ML progresses from identifying labels to evaluating predictions", async ({
  page,
}) => {
  test.setTimeout(60_000);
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
});
