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
    if (!/^(file|data):/.test(req.url())) failures.push("external request");
  });
  await page.goto(pathToFileURL(html).href);
  await expect(page.getByRole("region", { name: "Match report" })).toBeVisible();
  await page.screenshot({ path: join(dir, "Home.png"), fullPage: true });
  await page.getByRole("button", { name: "Recent matches" }).click();
  const rows = page.getByRole("dialog").getByRole("link", { name: /\d\d:\d\d|Just now|#\d/ });
  const matches = await rows.count();
  await page.keyboard.press("Escape");
  await page.getByRole("link", { name: "View full replay" }).first().click();
  await page.screenshot({ path: join(dir, "Board.png"), fullPage: true });
  await page.getByRole("link", { name: "Patterns", exact: true }).click();
  await page.screenshot({ path: join(dir, "Patterns.png"), fullPage: true });
  for (let n = 0; n < matches; n++) {
    await page.getByRole("button", { name: "Recent matches" }).click();
    await rows.nth(n).click();
    await page.getByRole("link", { name: "View full replay" }).or(page.getByRole("slider")).first().waitFor();
    if (!n) await page.getByRole("link", { name: "View full replay" }).first().click();
    await expect(page.getByRole("slider")).toBeVisible();
    await page.getByRole("button", { name: "Lost tanks" }).click();
    await page.getByRole("slider").press("End");
    await page.getByRole("button", { name: "Restart" }).click();
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: join(dir, "Phone.png"), fullPage: true });
  expect(failures).toEqual([]);
  console.log(
    matches,
    "matches opened offline with no outbound requests",
  );
} finally {
  await browser.close();
}
