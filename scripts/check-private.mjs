import { chromium, expect } from "@playwright/test";
import { pathToFileURL } from "node:url";
import { dirname, join } from "node:path";
import { realpathSync } from "node:fs";
const html = realpathSync(process.argv[2]);
const dir = dirname(html);
if (dir === process.cwd() || dir.startsWith(process.cwd() + "/"))
  throw Error("Keep private reports outside the project");
const browser = await chromium.launch({
  channel: process.platform === "darwin" ? "chrome" : undefined,
});
try {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 900 },
    offline: true,
  });
  const failures = [];
  page.on("pageerror", () => failures.push("page error"));
  page.on("request", (req) => {
    if (!req.url().startsWith("file:")) failures.push("external request");
  });
  await page.goto(pathToFileURL(html).href);
  await expect(page.getByText("Private review")).toBeVisible();
  const select = page.getByLabel("Change match");
  const matches = await select
    .locator("option")
    .evaluateAll((options) => options.map((o) => o.value));
  await page.screenshot({ path: join(dir, "Board.png"), fullPage: true });
  await page.getByRole("button", { name: "Compare" }).click();
  await page.screenshot({ path: join(dir, "Openings.png"), fullPage: true });
  await page.getByRole("button", { name: "Your spacing" }).click();
  await page.screenshot({ path: join(dir, "Spacing.png"), fullPage: true });
  await page.getByRole("button", { name: "Back", exact: true }).click();
  for (const n of matches) {
    await select.selectOption(n);
    await expect(page.getByRole("slider")).toBeVisible();
    await page.getByRole("button", { name: "Last positions at death" }).click();
    await page.getByRole("slider").press("End");
    await page.getByRole("button", { name: "Restart" }).click();
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Opening", exact: true }).click();
  await page.screenshot({ path: join(dir, "Phone.png"), fullPage: true });
  expect(failures).toEqual([]);
  console.log(
    matches.length,
    "matches opened offline with no outbound requests",
  );
} finally {
  await browser.close();
}
