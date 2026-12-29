import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
test.use({ hasTouch: true, isMobile: true });
const map = (page: Page) =>
  page.getByRole("img", { name: "Replay positions in metres" });
const bar = (page: Page) => page.getByRole("navigation", { name: "Menu" });
async function replay(page: Page) {
  await page.goto("/");
  await page.getByRole("link", { name: "View full replay" }).last().tap();
  await expect(map(page)).toBeVisible();
}
/** Nothing sticks out, a finger can hit every button, and axe is content. */
async function fits(page: Page) {
  const wide = await page.evaluate(
    () => document.documentElement.scrollWidth - innerWidth,
  );
  expect(wide).toBe(0);
  const small = await page.evaluate(() =>
    [...document.querySelectorAll("button, a")]
      .filter((x) => x.checkVisibility({ visibilityProperty: true }))
      // Its whole card takes the press, or the timeline below it does.
      .filter((x) => getComputedStyle(x, "::after").position !== "absolute")
      .filter((x) => getComputedStyle(x).pointerEvents !== "none")
      .map((x) => {
        const { width, height } = x.getBoundingClientRect();
        return [x.ariaLabel ?? x.textContent, width, height] as const;
      })
      .filter(([, width, height]) => Math.min(width, height) < 24)
      .map((x) => x.join(" ")),
  );
  expect(small).toEqual([]);
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.map((x) => [x.id, x.nodes.map((n) => n.target)])).toEqual(
    [],
  );
}
for (const [width, height] of [
  [360, 640],
  [390, 844],
  [844, 390],
]) {
  test("every page fits a phone of " + width, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    await expect(
      page.getByRole("link", { name: "View full replay" }).last(),
    ).toBeVisible();
    await fits(page);
    for (const name of ["Recent matches", "Patterns", "Openings"]) {
      await bar(page).getByRole("link", { name }).tap();
      await expect(
        bar(page).getByRole("link", { name, exact: true }),
      ).toHaveAttribute("aria-current", "page");
      await fits(page);
    }
    await replay(page);
    await fits(page);
  });
}
test.describe("upright", () => {
  test.use({ viewport: { width: 390, height: 844 } });
  test("the menu is a bar with names at the bottom", async ({ page }) => {
    await page.goto("/");
    const box = (await bar(page).boundingBox())!;
    expect(Math.round(box.y + box.height)).toBe(844);
    await expect(bar(page).getByText("Matches")).toBeVisible();
    await expect(bar(page).getByRole("button")).toHaveCount(0);
  });
  test("a chosen fight shows on the map above the list", async ({ page }) => {
    await replay(page);
    const last = page
      .getByRole("toolbar", { name: "Fights" })
      .getByRole("button")
      .last();
    await last.scrollIntoViewIfNeeded();
    // The map stays in place while the page scrolls.
    await expect(map(page)).toBeInViewport({ ratio: 0.9 });
    await last.tap();
    await expect(map(page)).toBeInViewport({ ratio: 0.9 });
  });
  test("a pressed tank tells what a pointer would find", async ({ page }) => {
    await replay(page);
    const rings = map(page).getByText(/^Sees|spotted within/i);
    await expect(rings).toHaveCount(0);
    const tank = map(page).locator("[data-player]").last();
    await tank.tap({ force: true });
    await expect(rings.first()).toBeVisible();
    await map(page).tap({ position: { x: 5, y: 380 } });
    await expect(rings).toHaveCount(0);
  });
  test("two fingers change the zoom level", async ({ page, context }) => {
    await replay(page);
    const client = await context.newCDPSession(page);
    const fingers = (type: string, gap: number) =>
      client.send("Input.dispatchTouchEvent", {
        type: type as "touchStart",
        touchPoints:
          type === "touchEnd"
            ? []
            : [
                { x: 195 - gap, y: 200, id: 0 },
                { x: 195 + gap, y: 200, id: 1 },
              ],
      });
    const level = page.getByRole("group", { name: "Map zoom" });
    async function pinch(from: number, to: number) {
      await fingers("touchStart", from);
      for (let i = 1; i <= 5; i++)
        await fingers("touchMove", from + ((to - from) * i) / 5);
      await fingers("touchEnd", 0);
    }
    await pinch(40, 70);
    await expect(level).toContainText("2×");
    await pinch(100, 60);
    await expect(level).toContainText("1×");
  });
});
