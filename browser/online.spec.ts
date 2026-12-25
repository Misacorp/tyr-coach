import { gzipSync } from "node:zlib";
import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { example } from "../src/example";
// The server is made up here. Its own tests are in platform/cloudflare.
type Match = { hash: string; played: string };
async function serve(page: Page, matches: Match[]) {
  await page.route(/\/mine(\?|$)/, (route) =>
    route.fulfill({ json: matches.map(({ hash }, at) => ({ hash, at })) }),
  );
  await page.route(/\/mine\/\w+/, (route) => {
    const name = new URL(route.request().url()).pathname.split("/").at(-1);
    const { played } = matches.find((m) => m.hash === name)!;
    return route.fulfill({
      contentType: "application/gzip",
      body: gzipSync(
        JSON.stringify({ version: 2, matches: [{ ...example, played }] }),
      ),
    });
  });
}
const clean = async (page: Page) =>
  expect(
    (await new AxeBuilder({ page }).analyze()).violations.map((x) => x.id),
  ).toEqual([]);

test("a visitor sees only the way in", async ({ page }) => {
  await page.route(/\/mine/, (route) => route.fulfill({ status: 401 }));
  await page.goto("/?failed");
  await expect(page.getByRole("alert")).toHaveText(/Try again/);
  const way = page.getByRole("link", { name: "Sign in with Discord" });
  await expect(way).toHaveAttribute("href", "/sign-in");
  await expect(page.getByRole("navigation")).toHaveCount(0);
  await page.screenshot({ path: "test-results/sign-in.png" });
  await clean(page);
  // The message belongs to one attempt.
  await page.reload();
  await expect(way).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);
});
test("an unknown account can read its number", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const id = "333333333333333333";
  await page.route(/\/mine/, (route) =>
    route.fulfill({ status: 403, json: { id } }),
  );
  await page.goto("/");
  await expect(page.getByText(id)).toBeVisible();
  await clean(page);
  const asked = page.waitForRequest("**/sign-out");
  await page.route("**/sign-out", (route) => route.fulfill({ status: 204 }));
  await page.getByRole("button", { name: "Use another account" }).click();
  expect((await asked).method()).toBe("POST");
});
test("matches load, and a new one appears by itself", async ({ page }) => {
  await page.clock.install();
  const matches = [
    { hash: "a", played: "2026-12-01T10:00:00" },
    { hash: "b", played: "2026-12-02T10:00:00" },
  ];
  await serve(page, matches);
  await page.goto("/");
  const drawer = page.getByRole("dialog").getByRole("link");
  const recent = page.getByRole("button", { name: "Recent matches" });
  await recent.click();
  await expect(drawer).toHaveCount(2);
  // Nothing of it is kept in the browser, so there is nothing to forget.
  await expect(page.getByRole("button", { name: /Forget/ })).toHaveCount(0);
  matches.push({ hash: "c", played: "2026-12-03T10:00:00" });
  await page.clock.runFor(61_000);
  await expect(drawer).toHaveCount(3);
  await page.keyboard.press("Escape");
  await clean(page);
  // Trouble says so, and goes away by itself.
  await page.route(/\/mine\?/, (route) => route.fulfill({ status: 503 }));
  await page.clock.runFor(61_000);
  await expect(page.getByRole("alert")).toHaveText(/Trying again/);
  await page.unroute(/\/mine\?/);
  await page.clock.runFor(61_000);
  await expect(page.getByRole("alert")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
});
