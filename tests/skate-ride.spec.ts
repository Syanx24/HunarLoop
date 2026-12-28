import { expect, test } from "@playwright/test";

for (const width of [390, 1366]) {
  test(`the skateboarder moves against a stationary background at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 850 });
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto("/");
    const scene = page.locator(".hero-visual");
    const position = () => scene.evaluate(stage => {
      const rider = stage.querySelector("img")!;
      const hero = stage.closest(".hero")!;
      const sky = getComputedStyle(stage);
      return {
        rider: rider.getBoundingClientRect().left - stage.getBoundingClientRect().left,
        background: {
          image: sky.backgroundImage,
          position: sky.backgroundPosition,
          transform: sky.transform,
          hills: ["::before", "::after"].map(layer => {
            const style = getComputedStyle(hero, layer);
            return [style.translate, style.transform];
          }),
        },
      };
    });
    const scroll = (top: number) => page.evaluate(y => window.scrollTo({ top: y, behavior: "instant" }), top);
    await expect(scene).toBeVisible();
    const initial = await position();
    expect(initial.rider).toBe(0);
    expect(initial.background.image).toContain("/skate-sky.svg");
    await scroll(120);
    await expect.poll(async () => (await position()).rider).toBeGreaterThan(5);
    expect((await position()).background).toEqual(initial.background);
    await scroll(0);
    await expect.poll(position).toEqual(initial);

    await page.emulateMedia({ reducedMotion: "reduce" });
    await scroll(150);
    await expect.poll(() => scene.evaluate(el => el.querySelector("img")!.currentSrc)).toContain("/skate-still.svg");
    await expect.poll(async () => (await position()).rider).toBe(0);
    expect((await position()).background.image).toBe("none");
  });
}
