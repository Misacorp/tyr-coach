import { gzipSync } from "node:zlib";
import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { briefOf } from "../src/brief";
import { minuteOf } from "../src/online";
import { example } from "../src/example";
// The server is made up here. Its own tests are in platform/cloudflare.
type Match = { hash: string; played: string };
function pageOf(matches: Match[], query: URLSearchParams) {
  const before = query.get("before") || "9";
  return matches
    .filter((m) => m.played < before && m.played >= (query.get("from") ?? ""))
    .sort((a, b) => b.played.localeCompare(a.played))
    .slice(0, Number(query.get("most")) || 20)
    .map(({ hash, played }) => ({
      game: hash,
      hash,
      seat: "p1",
      own: 1,
      at: 1,
      played,
      brief: JSON.stringify(briefOf({ ...example, played })),
    }));
}
async function serve(page: Page, matches: Match[]) {
  await page.route(/\/mine(\?|$)/, (route) =>
    route.fulfill({
      json: {
        name: "Ada",
        now: matches.length,
        matches: pageOf(matches, new URL(route.request().url()).searchParams),
      },
    }),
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
const players = [
  { id: 1, name: "Ada", seen: 12 },
  { id: 2, name: "Bea", seen: 1 },
  { id: 3, name: "Cleo".repeat(20), seen: 0 },
];
async function choices(page: Page) {
  const chosen: string[] = [];
  await page.route(/\/players\?/, (route) => {
    const name = new URL(route.request().url()).searchParams.get("name")!;
    return route.fulfill({
      json: players.filter((p) => p.name.toLowerCase().startsWith(name)),
    });
  });
  await page.route(/\/player\/\d+$/, (route) => {
    chosen.push(route.request().method() + route.request().url().slice(-2));
    return route.fulfill({ status: 204 });
  });
  return chosen;
}
test("a new player picks a name once, and is in", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route(/\/mine/, (route) =>
    route.fulfill({ status: 403, json: {} }),
  );
  const chosen = await choices(page);
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Which player are you?" }),
  ).toBeVisible();
  const names = page.getByRole("listitem");
  await expect(names).toHaveCount(3);
  await expect(names.first()).toHaveText(/Ada\s*12 matches/);
  // A name of any length stays inside.
  const { x, width } = (await names.last().boundingBox())!;
  expect(x).toBeGreaterThan(16);
  expect(x + width).toBeLessThan(390 - 16);
  await page.screenshot({ path: "test-results/welcome.png" });
  await clean(page);
  const field = page.getByRole("searchbox", { name: "Your name in the game" });
  await field.fill("x");
  await expect(page.getByRole("status")).toHaveText(/No player here/);
  await field.fill("b");
  await expect(names).toHaveCount(1);
  await serve(page, [{ hash: "a", played: "2026-12-01T10:00:00" }]);
  await names.getByRole("button").click();
  await expect(page.getByRole("link", { name: "Settings" })).toBeVisible();
  expect(chosen).toEqual(["PUT/2"]);
});
test("settings are at the bottom of the menu and change the player", async ({
  page,
}) => {
  await serve(page, [{ hash: "a", played: "2026-12-01T10:00:00" }]);
  const chosen = await choices(page);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/");
  const entry = page.getByRole("link", { name: "Settings" });
  const box = (await entry.boundingBox())!;
  expect(720 - box.y - box.height).toBeLessThan(16);
  await entry.click();
  await expect(page).toHaveTitle(/^Settings/);
  await expect(entry).toHaveAttribute("aria-current", "page");
  const view = page.getByRole("region", { name: "Settings" });
  await expect(view.getByText("Ada", { exact: true })).toBeVisible();
  await clean(page);
  await page.screenshot({ path: "test-results/settings.png" });
  await view.getByRole("button", { name: "Change player" }).click();
  await page.route(/\/player\/1$/, (route) => route.fulfill({ status: 503 }));
  await view.getByRole("button", { name: /^Ada/ }).click();
  await expect(page.getByRole("alert")).toHaveText(/Try again/);
  await clean(page);
  await page.screenshot({ path: "test-results/settings-change.png" });
  await view.getByRole("button", { name: /^Bea/ }).click();
  // The last match of the other player.
  await expect(
    page.getByRole("region", { name: "Report", exact: true }),
  ).toBeVisible();
  expect(chosen).toEqual(["PUT/2"]);
  await page.goto("/#/settings");
  const asked = page.waitForRequest("**/sign-out");
  await page.route("**/sign-out", (route) => route.fulfill({ status: 204 }));
  await page.getByRole("button", { name: "Sign out" }).click();
  expect((await asked).method()).toBe("POST");
});
test("without a server there are no settings", async ({ page }) => {
  await page.goto("/#/settings");
  await expect(
    page.getByRole("region", { name: "Report", exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Settings" })).toHaveCount(0);
});
test("matches load, and a new one appears by itself", async ({ page }) => {
  await page.clock.install();
  const matches = [
    { hash: "a", played: "2026-12-01T10:00:00" },
    { hash: "b", played: "2026-12-02T10:00:00" },
  ];
  await serve(page, matches);
  await page.goto("/");
  const drawer = page
    .getByRole("region", { name: "Recent matches" })
    .getByRole("listitem");
  await page.getByRole("link", { name: "Recent matches" }).first().click();
  await expect(drawer).toHaveCount(2);
  // Nothing of it is kept in the browser, so there is nothing to forget.
  await expect(page.getByRole("button", { name: /Forget/ })).toHaveCount(0);
  matches.push({ hash: "c", played: "2026-12-03T10:00:00" });
  await page.clock.runFor(61_000);
  await expect(drawer).toHaveCount(3);
  await clean(page);
  // Trouble says so, and goes away by itself.
  await page.route(/\/mine\?/, (route) => route.fulfill({ status: 503 }));
  await page.clock.runFor(61_000);
  await expect(page.getByRole("alert")).toHaveText(/Trying again/);
  await page.unroute(/\/mine\?/);
  await page.clock.runFor(61_000);
  await expect(page.getByRole("alert")).toHaveCount(0);
});
test("a long list loads as it is read, and reports only when opened", async ({
  page,
}) => {
  const matches = Array.from({ length: 50 }, (_, i) => ({
    hash: "m" + i,
    played: new Date(Date.UTC(2026, 10, 1) + i * 36e5)
      .toISOString()
      .slice(0, 19),
  }));
  await serve(page, matches);
  const asked: string[] = [];
  page.on("request", (r) => {
    if (/\/mine/.test(r.url())) asked.push(new URL(r.url()).pathname);
  });
  await page.goto("/#/matches");
  const rows = page
    .getByRole("region", { name: "Recent matches" })
    .getByRole("listitem");
  await expect(rows).toHaveCount(20);
  expect(asked.filter((x) => x !== "/mine")).toEqual([]);
  await expect(async () => {
    await rows.last().scrollIntoViewIfNeeded();
    await expect(rows).toHaveCount(50, { timeout: 200 });
  }).toPass();
  await expect(page.getByText("Loading older matches")).toHaveCount(0);
  await clean(page);
  // Opening one loads one, and going back returns to the same place.
  const place = rows.nth(44).getByRole("link").first();
  await place.click();
  await expect(page.getByRole("slider")).toBeVisible();
  expect(asked.filter((x) => x !== "/mine")).toEqual(["/mine/m5"]);
  await page.goBack();
  await expect(rows.nth(44).getByRole("link").first()).toBeInViewport();
});
test("an address of an old match works, and a removed one says so", async ({
  page,
}) => {
  const matches = Array.from({ length: 30 }, (_, i) => ({
    hash: "m" + i,
    played: "2026-11-" + String(i + 1).padStart(2, "0") + "T10:00:00",
  }));
  await serve(page, matches);
  await page.goto("/#/match/" + minuteOf(matches[2].played));
  const report = page.getByRole("region", { name: "Report", exact: true });
  await expect(report.getByText(/3 Nov/)).toBeVisible();
  await page.route(/\/mine\/m1\?/, (route) => route.fulfill({ status: 404 }));
  await page.goto("/#/match/" + minuteOf(matches[1].played) + "/replay");
  await expect(page.getByText(/could not be loaded/)).toBeVisible();
  await clean(page);
});
