import { expect, test } from "@playwright/test";

for (const width of [390, 1366]) {
  test(`skill cards and How it works steps rise once at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 850 });
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto("/");
    await page.evaluate(() => document.fonts.ready);
    const grid = page.locator(".skill-cards");
    const cards = grid.locator(".skill-card[data-arrived]");
    const showCards = () => grid.evaluate(el => el.scrollIntoView({ block: "center", behavior: "instant" }));
    await showCards();
    await expect(cards).toHaveCount(4);
    await expect(cards.first()).toHaveCSS("--card-lift", width <= 800 ? "28px" : "32px");
    await expect(cards.last()).toHaveCSS("translate", "none");
    const settled = () => cards.evaluateAll(links => links.every(link => {
      const style = getComputedStyle(link);
      return style.opacity === "1" && style.translate === "none" && !link.getAnimations().length;
    }));
    await expect.poll(settled).toBe(true);

    const showSteps = () => page.locator("#how ol").evaluate(el =>
      el.scrollIntoView({ block: "center", behavior: "instant" }));
    await showSteps();
    await expect(grid).not.toBeInViewport();
    expect(await settled()).toBe(true);
    const steps = page.locator("#how li[data-arrived]");
    await expect(steps).toHaveCount(3);
    const spring = await cards.first().evaluate(el => getComputedStyle(el).animationName);
    for (const [index, delay] of ["0s", "0.09s", "0.18s"].entries()) {
      await expect(steps.nth(index)).toHaveCSS("animation-name", spring);
      await expect(steps.nth(index)).toHaveCSS("animation-delay", delay);
    }
    await expect(steps.last()).toHaveCSS("translate", "none");
    await showCards();
    await expect(grid).toBeInViewport();
    expect(await settled()).toBe(true);
    await showSteps();
    await expect(steps.first()).toBeInViewport();
    expect(await steps.evaluateAll(items => items.every(el =>
      getComputedStyle(el).opacity === "1" && el.getAnimations().length === 0))).toBe(true);
  });
}
