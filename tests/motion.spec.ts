import { expect, test, type Page } from "@playwright/test";

test("screen changes reveal content without blocking controls", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  await page.addStyleTag({
    content:
      "main::after { animation-play-state: paused !important; animation-delay:-110ms !important; }",
  });
  await page.getByRole("link", { name: "Sign up" }).click();
  await expect(
    page.getByRole("heading", { name: "Create your account" }),
  ).toBeVisible();
  const main = page.getByRole("main");
  const ring = await main.evaluate((el) => {
    const css = getComputedStyle(el, "::after");
    return { name: css.animationName, pointer: css.pointerEvents };
  });
  expect(ring).toEqual({ name: "open-ring", pointer: "none" });
  await page.getByLabel("Your name").click();
  await expect(page.getByLabel("Your name")).toBeFocused();
  await page.screenshot({ path: info.outputPath("transition.png") });
});

// Record effects in the page so an assertion never has to catch a short-lived
// animation or particle between its first and last frame.
async function observeMotion(page: Page) {
  await page.addInitScript(() => {
    document.addEventListener("animationstart", ({ target }) => {
      if (!(target instanceof Element)) return;
      if (target.matches('[data-step="1"] .step-in'))
        performance.mark("role-step");
      if (target.matches('[data-step="1"] .step-in h1'))
        performance.mark("role-title");
    });
    new MutationObserver((records) => {
      for (const record of records) {
        for (const node of record.addedNodes) {
          if (!(node instanceof Element)) continue;
          const pop = node.matches(".shape-pop")
            ? node
            : node.querySelector(".shape-pop");
          if (!pop) continue;
          const layer = pop.closest(".motion-layer");
          const css = layer && getComputedStyle(layer);
          performance.mark("choice-pop", {
            detail: {
              position: css?.position,
              pointerEvents: css?.pointerEvents,
            },
          });
        }
      }
    }).observe(document, { subtree: true, childList: true });
  });
}

async function openRoles(page: Page) {
  await page
    .getByRole("main")
    .getByRole("link", { name: "Start learning" })
    .press("Enter");
  await page.getByLabel("Your name").fill("Mira");
  await page.getByLabel("Email address").fill("motion@example.test");
  await page
    .getByLabel("Password", { exact: true })
    .fill("Sample for UI tests");
  const next = page.getByRole("button", { name: "Continue" });
  await next.click();
  await expect(
    page.getByRole("heading", { name: "What do you do?" }),
  ).toBeFocused();
  await expect(next).toBeDisabled();
  return next;
}

test("entry effects and label particles leave native radio navigation intact", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await observeMotion(page);
  await page.goto("/");
  const next = await openRoles(page);
  await expect
    .poll(() =>
      page.evaluate(() =>
        performance.getEntriesByType("mark").map((mark) => mark.name),
      ),
    )
    .toEqual(expect.arrayContaining(["role-step", "role-title"]));

  // Ignore bursts from earlier navigation. The label itself must cause one.
  await page.evaluate(() => performance.clearMarks("choice-pop"));
  await page.getByText("I’m a student", { exact: true }).click();
  await expect(
    page.getByRole("radio", { name: "I’m a student" }),
  ).toBeChecked();
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          (performance.getEntriesByName("choice-pop")[0] as PerformanceMark)
            ?.detail,
      ),
    )
    .toEqual({ position: "fixed", pointerEvents: "none" });
  await expect(page.locator(".shape-pop")).toHaveCount(0, { timeout: 1000 });

  const graduate = page.getByRole("radio", { name: "I recently graduated" });
  await page.keyboard.press("ArrowDown");
  await expect(graduate).toBeFocused();
  await expect(graduate).toBeChecked();
  await expect(page.getByRole("radio", { checked: true })).toHaveCount(1);
  await next.press("Enter");
  await expect(
    page.getByRole("heading", { name: "What brings you here?" }),
  ).toBeFocused();
});

async function expectStill(page: Page) {
  const effects = await page.evaluate(() => ({
    active: document
      .getAnimations()
      .filter((a) => a.pending || a.playState === "running").length,
    particles: performance.getEntriesByName("choice-pop").length,
    entries:
      performance.getEntriesByName("role-step").length +
      performance.getEntriesByName("role-title").length,
  }));
  expect(effects).toEqual({ active: 0, particles: 0, entries: 0 });
}

test("reduced motion keeps FAQ, registration and selection usable without effects", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await observeMotion(page);
  await page.goto("/");
  const summary = page.getByText("Can I switch skills later?", { exact: true });
  const answer = page.getByText(/Each skill and language has its own progress/);
  await summary.press("Enter");
  await expect(answer).toBeVisible();
  await expectStill(page);
  await summary.press("Space");
  await expect(answer).toBeHidden();

  const next = await openRoles(page);
  await expectStill(page);
  await page.keyboard.press("Tab");
  const student = page.getByRole("radio", { name: "I’m a student" });
  await expect(student).toBeFocused();
  await page.keyboard.press("Space");
  await expect(student).toBeChecked();
  await page.getByText("I recently graduated", { exact: true }).click();
  await expect(
    page.getByRole("radio", { name: "I recently graduated" }),
  ).toBeChecked();
  await expect(next).toBeEnabled();
  await expectStill(page);
});
