import { gzipSync } from "node:zlib";
import { test, expect, type Locator, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { briefOf } from "../src/brief";
import { minuteOf } from "../src/online";
import { pageSize } from "../src/rows";
import type { Insight } from "../src/insight";
import { example } from "../src/example";
// The server is made up here. Its own tests are in platform/cloudflare.
type Match = { hash: string; played: string };
function pageOf(matches: Match[], query: URLSearchParams) {
  const before = query.get("before") || "9";
  const all = matches
    .filter((m) => m.played < before && m.played >= (query.get("from") ?? ""))
    .sort((a, b) => b.played.localeCompare(a.played));
  const page = all.slice(0, Number(query.get("most")) || pageSize);
  return {
    down: page.at(-1)?.played ?? before,
    more: page.length < all.length,
    matches: page.map(({ hash, played }) => ({
      game: hash,
      hash,
      seat: "p1",
      own: 1,
      at: 1,
      played,
      brief: JSON.stringify(briefOf({ ...example, played })),
    })),
  };
}
async function serve(page: Page, matches: Match[]) {
  // Nobody wrote anything yet.
  await page.route(/\/insights$/, (route) => route.fulfill({ json: [] }));
  await page.route(/\/uploads$/, (route) =>
    route.fulfill({ json: { sent: [] } }),
  );
  await page.route(/\/mine(\?|$)/, (route) =>
    route.fulfill({
      json: {
        name: "Ada",
        now: matches.length,
        ...pageOf(matches, new URL(route.request().url()).searchParams),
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
  const matches = Array.from({ length: 90 }, (_, i) => ({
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
    await expect(rows).toHaveCount(90, { timeout: 200 });
  }).toPass();
  await expect(page.getByText("Loading older matches")).toHaveCount(0);
  await clean(page);
  // Opening one loads one, and going back returns to the same place.
  const place = rows.nth(44).getByRole("link").first();
  await place.click();
  await expect(page.getByRole("slider")).toBeVisible();
  expect(asked.filter((x) => x !== "/mine")).toEqual(["/mine/m45"]);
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

/** The part of the server that keeps what players write. */
async function writing(page: Page) {
  const said = new Map<string, Insight>();
  await page.route(/\/insights$/, (route) =>
    route.fulfill({ json: [...said.values()] }),
  );
  await page.route(/\/insights\/about\/\w+$/, (route) => {
    const about = route.request().url().split("/").at(-1)!;
    const words = route.request().postDataJSON();
    if (words.text || words.fits !== null)
      said.set(about, {
        ...words,
        about,
        game: "a",
        tank: "Maul",
        map: example.map,
        at: 1,
      });
    else said.delete(about);
    return route.fulfill({ status: 204 });
  });
  return said;
}
test("a player answers a question and says whether a tip fits", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1024, height: 600 });
  const matches = [{ hash: "a", played: "2026-12-01T10:00:00" }];
  await serve(page, matches);
  const said = await writing(page);
  await page.goto("/");
  await expect(page.getByText("Action replay")).toBeVisible();
  // The page still fits without scrolling.
  expect(
    await page.evaluate(
      () => document.documentElement.scrollHeight - window.innerHeight,
    ),
  ).toBeLessThanOrEqual(0);
  await page.getByRole("button", { name: /this match\?$/ }).click();
  const box = page.getByRole("dialog", { name: "Your insight" });
  const text = box.getByRole("textbox");
  const save = box.getByRole("button", { name: /^(Send|Update)$/ });
  const about = box.getByRole("group", { name: "Subject" });
  await expect(save).toHaveText("Send");
  await expect(save).toBeDisabled();
  await text.fill("We held the corner.");
  await clean(page);
  await page.screenshot({ path: "test-results/insight.png" });
  // What was begun stays while looking at another subject.
  await about.getByRole("button", { name: "Teammates" }).click();
  await expect(
    box.getByLabel(/^What do you want your teammates to do on/),
  ).toHaveValue("");
  await about.getByRole("button", { name: "This match" }).click();
  await expect(text).toHaveValue("We held the corner.");
  await save.click();
  await expect(box.getByRole("status")).toHaveText(/^Sent/);
  expect(said.size).toBe(1);
  // Sending again changes the same answer, and the button says so.
  await expect(save).toHaveText("Update");
  await text.fill("We held the corner to the end.");
  await save.click();
  await expect(box.getByRole("status")).toHaveText(/^Sent/);
  expect([...said.values()].map((x) => x.text)).toEqual([
    "We held the corner to the end.",
  ]);
  // The keyboard still closes it after sending.
  await page.keyboard.press("Escape");
  await expect(box).toHaveCount(0);

  await page.getByRole("button", { name: "Does this tip fit" }).first().click();
  await box.getByRole("button", { name: "Does not fit" }).click();
  await page.route(/\/insights\/about/, (route) =>
    route.fulfill({ status: 503 }),
  );
  await save.click();
  await expect(box.getByRole("alert")).toHaveText(/Try again/);
  await page.unroute(/\/insights\/about/);
  await save.click();
  await expect(box.getByRole("status")).toHaveText(/^Sent/);
  expect([...said.values()].filter((x) => x.fits === false)).toHaveLength(1);
  await page.keyboard.press("Escape");

  await page.getByRole("link", { name: "Settings" }).click();
  const list = page.getByRole("region", { name: "Settings" });
  await expect(list.getByRole("listitem")).toHaveCount(2);
  await clean(page);
  await list
    .getByRole("button", { name: "Remove this insight" })
    .first()
    .click();
  await expect(list.getByRole("listitem")).toHaveCount(1);
});
test("writing in the replay keeps the moment, and space is a letter", async ({
  page,
}) => {
  await serve(page, [{ hash: "a", played: "2026-12-01T10:00:00" }]);
  const said = await writing(page);
  await page.goto("/#/replay?t=20");
  await page.getByRole("button", { name: "Write about this moment" }).click();
  const box = page.getByRole("dialog", { name: "Your insight" });
  await box.getByRole("textbox").pressSequentially("a b");
  await expect(box.getByRole("textbox")).toHaveValue("a b");
  await box.getByRole("button", { name: "Send" }).click();
  await expect(box.getByRole("status")).toHaveText(/^Sent/);
  expect([...said.values()][0].t).toBe(20);
});
test("a replay that nobody could read is not missing without a word", async ({
  page,
}) => {
  await serve(page, [{ hash: "a", played: "2026-12-01T10:00:00" }]);
  await page.route(/\/mine(\?|$)/, async (route) => {
    const found = pageOf(
      [{ hash: "a", played: "2026-12-01T10:00:00" }],
      new URLSearchParams(),
    );
    const at = Date.parse("2026-12-02T10:00:00");
    return route.fulfill({
      json: { name: "Ada", now: 2, ...found, unread: [at, at - 36e5] },
    });
  });
  await page.goto("/");
  await expect(
    page.getByText(/Your replay from .*10:00 could not/),
  ).toBeVisible();
  await page.getByRole("link", { name: "Recent matches" }).first().click();
  await expect(page.getByText(/^2 replays could not be read/)).toBeVisible();
});
test("without a match nobody sees made-up ones", async ({ page }) => {
  await serve(page, []);
  for (const address of ["/#/", "/#/matches", "/#/patterns", "/#/replay"]) {
    await page.goto(address);
    await expect(
      page.getByRole("heading", { name: "No matches yet" }),
    ).toBeVisible();
    await expect(page.getByText(/Northbank/)).toHaveCount(0);
  }
  await clean(page);
  await page.getByRole("link", { name: "Change player" }).click();
  await page.getByRole("button", { name: "Change player" }).click();
  // Ready to type, and Escape changes nothing.
  await expect(page.getByRole("searchbox")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("searchbox")).toHaveCount(0);
});
test("a server that is away at first is asked again soon", async ({ page }) => {
  await page.clock.install();
  await page.route(/\/mine(\?|$)/, (r) => r.fulfill({ status: 503 }));
  await page.goto("/");
  await expect(page.getByRole("alert")).toHaveText(/cannot be loaded/);
  await expect(page.getByText(/Northbank/)).toHaveCount(0);
  await serve(page, [{ hash: "a", played: "2026-12-01T10:00:00" }]);
  // The first answer may still be on its way.
  await expect(async () => {
    await page.clock.fastForward(16_000);
    await expect(
      page.getByRole("region", { name: "Report", exact: true }),
    ).toBeVisible({ timeout: 500 });
    // The jump in time also ends a request that has just begun. The app then
    // asks again after another jump.
    await expect(page.getByRole("alert")).toHaveCount(0, { timeout: 500 });
  }).toPass();
});
test("a replay that did not load is asked for again, and says so", async ({
  page,
}) => {
  await page.clock.install();
  await serve(page, [{ hash: "a", played: "2026-12-01T10:00:00" }]);
  await page.route(/\/mine\/a/, (r) => r.fulfill({ status: 503 }));
  await page.goto("/#/replay");
  await expect(page.getByRole("alert")).toHaveText(/Trying again/);
  await page.unroute(/\/mine\/a/);
  await serve(page, [{ hash: "a", played: "2026-12-01T10:00:00" }]);
  await page.clock.fastForward(11_000);
  await expect(page.getByRole("slider")).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);
});
test("a message leaves the replay where it is, and can be closed", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1000, height: 640 });
  await serve(page, [{ hash: "a", played: "2026-12-01T10:00:00" }]);
  await page.goto("/#/match/999/replay");
  await expect(page.getByText(/That match is not loaded/)).toBeVisible();
  const bar = await page.getByRole("slider").boundingBox();
  expect(bar!.y + bar!.height).toBeLessThanOrEqual(640);
  await page.locator("input[type=file]").setInputFiles({
    name: "x.replay",
    mimeType: "application/octet-stream",
    buffer: Buffer.from("x"),
  });
  const alert = page.getByRole("alert");
  await expect(alert).toBeVisible();
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await expect(alert).toHaveCount(0);
});
test("whoever could not sign out is told", async ({ page }) => {
  await serve(page, [{ hash: "a", played: "2026-12-01T10:00:00" }]);
  await page.route(/\/sign-out$/, (r) => r.fulfill({ status: 503 }));
  await page.goto("/#/settings");
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByText(/still signed in/)).toBeVisible();
  await expect(page).toHaveURL(/#\/settings/);
});
test("the report takes one column where two do not fit", async ({ page }) => {
  await serve(page, [{ hash: "a", played: "2026-12-01T10:00:00" }]);
  for (const [width, below] of [
    [1000, false],
    [820, true],
  ] as const) {
    await page.setViewportSize({ width, height: 640 });
    await page.goto("/");
    const words = await page.getByText("Taken", { exact: true }).boundingBox();
    const map = await page.getByText("Action replay").boundingBox();
    // In one column the moment comes first, and the numbers below it.
    if (below) {
      expect(map!.x).toBeLessThan(words!.x);
      expect(map!.y).toBeLessThan(words!.y);
    } else expect(map!.x).toBeGreaterThan(words!.x + words!.width);
  }
});
test("each graph is one stop for the keyboard", async ({ page }) => {
  await serve(
    page,
    Array.from({ length: 9 }, (_, i) => ({
      hash: "m" + i,
      played: `2026-12-0${i + 1}T10:00:00`,
    })),
  );
  await page.goto("/#/patterns");
  const marks = page.getByRole("toolbar", { name: "Trade" }).getByRole("link");
  await expect(marks).toHaveCount(9);
  await marks.first().focus();
  await page.keyboard.press("ArrowRight");
  await expect(marks.nth(1)).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(marks.nth(2)).not.toBeFocused();
  expect(
    await page.evaluate(
      () => !!document.activeElement?.closest("[role=toolbar]"),
    ),
  ).toBe(false);
});
test("a player who waits can look for the match that just ended", async ({
  page,
}) => {
  const matches = [{ hash: "a", played: "2026-12-01T10:00:00" }];
  await serve(page, matches);
  await page.goto("/");
  const others = page.getByRole("navigation", { name: "Other matches" });
  const look = others.getByRole("button", { name: "Look for a new match" });
  await look.click();
  await expect(others.getByRole("status")).toHaveText("Nothing new yet");
  // The answer stands on the same line as the sign beside it.
  const middle = (part: Locator) =>
    part.evaluate((element) => {
      // What is inside, because the box around it can be taller.
      const range = document.createRange();
      range.selectNodeContents(element);
      const box = range.getBoundingClientRect();
      return box.y + box.height / 2;
    });
  const answer = await middle(others.getByRole("status"));
  expect(Math.abs(answer - (await middle(look)))).toBeLessThan(1.5);
  await clean(page);
  await page.screenshot({ path: "test-results/refresh.png" });
  // Pressing again and again does not ask the server each time.
  let asked = 0;
  page.on("request", (r) => (asked += /\/mine(\?|$)/.test(r.url()) ? 1 : 0));
  await look.click();
  await look.click();
  expect(asked).toBe(0);
  matches.unshift({ hash: "b", played: "2026-12-01T10:10:00" });
  await expect(others.getByRole("status")).toHaveText("", { timeout: 8000 });
  await look.click();
  await expect(
    others.getByRole("link", { name: "Previous match" }),
  ).toBeVisible();
  expect(asked).toBe(1);
  // This row is for going from match to match only.
  await expect(others.getByRole("link")).toHaveCount(1);
  // An older match is not the place to wait for a new one.
  await others.getByRole("link", { name: "Previous match" }).click();
  await expect(others.getByRole("link", { name: "Next match" })).toBeVisible();
  await expect(look).toHaveCount(0);
});
