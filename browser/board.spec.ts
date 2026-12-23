import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { example } from "../src/example";
for (const width of [1280, 720, 390]) {
  test("Board " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 1280 ? 900 : 844 });
    await page.goto("/");
    const slider = page.getByRole("slider");
    await expect(slider).toBeVisible();
    await expect(page.getByText("Net health lost")).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
    await page.screenshot({
      path: "test-results/board-" + width + ".png",
      fullPage: true,
    });
    if (process.env.TYR_VISUAL_COMPARE === "1")
      await expect(page).toHaveScreenshot("board-" + width + ".png", {
        fullPage: true,
        animations: "disabled",
      });
    const issues = (await new AxeBuilder({ page }).analyze()).violations;
    expect(issues.map((x) => [x.id, x.nodes.map((n) => n.target)])).toEqual([]);
    const zoom = page.getByRole("button", { name: "Follow selected tank" });
    await zoom.click();
    await expect(zoom).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "Routes" }).click();
    await slider.focus();
    await page.keyboard.press("Home");
    await expect(page.getByRole("button", { name: "Restart" })).toBeDisabled();
    await slider.press("ArrowRight");
    await expect(slider).toHaveValue("1");
    await page.getByLabel("Select player").selectOption("p2");
    await page.getByRole("button", { name: "Remove from squad" }).click();
    await expect(page.getByText("Edited group")).toBeVisible();
    await page.getByRole("button", { name: "Play", exact: true }).click();
    await page.getByRole("button", { name: "Pause" }).click();
    await page.getByRole("button", { name: "Compare" }).click();
    await page.getByRole("button", { name: "Your spacing" }).click();
    await expect(page.getByText(/Missing positions/)).toBeVisible();
    await page.getByRole("button", { name: /Northbank/ }).click();
    await expect(page.getByText("1:00 – 1:30")).toBeVisible();
  });
}
test("errors and recovery", async ({ page }) => {
  await page.goto("/");
  const input = page.locator("input[type=file]");
  for (const [text, pattern] of [
    ["", /No matches/],
    ["{}", /Could not read/],
  ] as const) {
    await input.setInputFiles({
      name: "invalid.json",
      mimeType: "application/json",
      buffer: Buffer.from(text),
    });
    await expect(page.getByRole("alert")).toHaveText(pattern);
  }
  const long = { ...example, map: "Northbank".repeat(10) };
  await input.setInputFiles({
    name: "review.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify({ version: 1, matches: [long] })),
  });
  await expect(page.getByText("Private review")).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);
});
