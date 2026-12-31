import { test, expect, type Locator, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { example } from "../src/example";
import type { Report } from "../src/report";
import { match } from "../tests/recording";
// The main page comes first. Most tests are about the replay behind it.
async function replay(page: Page) {
  await page.goto("/");
  await page.getByRole("link", { name: "View full replay" }).first().click();
  // It opens at the moment of the tip. The tests start at the beginning.
  await page.getByRole("slider").press("Home");
  await page.mouse.move(0, 0);
}
/** One of the switches behind the button for the map. */
async function layer(page: Page, name: string) {
  const all = page.getByRole("region", { name: "Show on the map" });
  if (!(await all.count()))
    await page.getByRole("button", { name: "Show on the map" }).click();
  await all.getByRole("button", { name }).click();
  return all.getByRole("button", { name });
}
const clean = async (page: Page, part = "html") => {
  const axe = new AxeBuilder({ page }).include(part);
  const issues = (await axe.analyze()).violations;
  expect(issues.map((x) => [x.id, x.nodes.map((n) => n.target)])).toEqual([]);
};
const sizes = [
  [1280, 720],
  [1024, 600],
  [390, 844],
];
for (const [width, height] of sizes) {
  test("Board " + width, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await replay(page);
    const slider = page.getByRole("slider");
    await expect(slider).toBeVisible();
    await expect(page.getByRole("region", { name: "Our team" })).toBeVisible();
    // The number has a name, and nothing in the header is cut off.
    for (const name of ["Our team", "Opponents"]) {
      const team = page.getByRole("region", { name });
      const head = team.locator("header");
      await expect(head).toHaveText(/^8/);
      expect(await head.evaluate((x) => x.scrollWidth - x.clientWidth)).toBe(0);
      await expect(team.getByRole("button")).toHaveCount(8);
    }
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
    // Beside the bar, the map gets all the height a desktop panel has.
    const plot = (await page
      .getByRole("img", { name: "Replay positions in metres" })
      .boundingBox())!;
    if (width > height) {
      expect(plot.height).toBe(height - 80);
      expect(
        await page.evaluate(() => document.documentElement.scrollHeight),
      ).toBe(height);
    } else expect(plot.width).toBe(width);
    await page.screenshot({
      path: "test-results/board-" + width + ".png",
      fullPage: true,
    });
    if (process.env.TYR_VISUAL_COMPARE === "1")
      await expect(page).toHaveScreenshot("board-" + width + ".png", {
        fullPage: true,
        animations: "disabled",
      });
    await clean(page);
    const zoom = page.getByRole("button", { name: "Follow selected tank" });
    await zoom.click();
    await expect(zoom).toHaveAttribute("aria-pressed", "true");
    await layer(page, "Routes");
    await clean(page);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("button", { name: "Routes" })).toHaveCount(0);
    await slider.focus();
    await page.keyboard.press("Home");
    await expect(
      page.getByRole("button", { name: "Back 10 seconds" }),
    ).toBeDisabled();
    await slider.press("ArrowRight");
    await expect(slider).toHaveValue("1");
    await page.getByRole("button", { name: "Play", exact: true }).click();
    await page.getByRole("button", { name: "Pause" }).click();
  });
}
test("select, deselect, scrub and inspect hits", async ({ page }) => {
  await replay(page);
  const map = page.getByRole("img", { name: "Replay positions in metres" });
  const slider = page.getByRole("slider");
  // Drag from the top of the chart, away from the handle.
  const box = (await slider
    .locator("xpath=ancestor::*[@role='group']")
    .boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.25, box.y + 6);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.5, box.y + 6, { steps: 4 });
  await page.mouse.up();
  expect(Math.abs(Number(await slider.inputValue()) - 117)).toBeLessThan(4);

  const enemy = page.locator('[data-player="p15"]');
  await enemy.hover();
  await expect(map.getByText("Ikarus", { exact: true })).toBeVisible();
  await expect(map.getByText("Leaf", { exact: true })).toBeVisible();
  await enemy.click();
  const row = page.getByRole("button", { name: /^Ikarus · Leaf/ });
  await expect(row).toHaveAttribute("aria-pressed", "true");
  // One hit row jumps to its exact time and names both tanks on the map.
  await slider.fill("160");
  await page
    .getByRole("button", { name: /comes from/ })
    .first()
    .click();
  await expect(slider).toHaveValue("162");
  await expect(map.getByText("Parallax", { exact: true })).toBeVisible();
  await clean(page);
  // The first press on the empty map ends the focus on that hit, the next one
  // returns to the own tank.
  await map.click({ position: { x: 12, y: 200 } });
  await expect(row).toHaveAttribute("aria-pressed", "true");
  await map.click({ position: { x: 12, y: 200 } });
  await expect(row).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByRole("button", { name: / · You · / })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
});
test("the hit list holds everything and follows the playhead", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1024, height: 500 });
  await replay(page);
  // Your own tank is open from the start, with its summary.
  await expect(
    page.getByRole("region", { name: "Match summary" }),
  ).toBeVisible();
  const log = page.getByRole("toolbar", { name: "Fights" }).locator("..");
  const place = () => log.evaluate((box) => box.scrollTop);
  await expect(log).toBeVisible();
  expect(await place()).toBe(0);
  const slider = page.getByRole("slider");
  await slider.press("End");
  await expect(slider).toHaveValue("234");
  const [height, all] = await log.evaluate((box) => [
    box.clientHeight,
    box.scrollHeight,
  ]);
  expect(all).toBeGreaterThan(height);
  await expect.poll(place).toBeGreaterThan(0);
  // A row in view stays where it is when it is chosen.
  await slider.press("Home");
  await expect.poll(place).toBe(0);
  await log.getByRole("button").nth(1).click();
  await expect(slider).not.toHaveValue("0");
  expect(await place()).toBe(0);
  await clean(page);
});
test("good and bad ground is one switch over the replay", async ({ page }) => {
  await replay(page);
  const map = page.getByRole("img", { name: "Replay positions in metres" });
  const colors = map.locator("[data-ground]");
  const tanks = map.locator("[data-player]");
  const before = await tanks.count();
  await expect(colors).toHaveCount(0);
  const button = await layer(page, "Good and bad ground");
  await expect(button).toHaveAttribute("aria-pressed", "true");
  await expect(colors).toBeVisible();
  await expect(page.getByText("We took more")).toBeVisible();
  await expect(tanks).toHaveCount(before);
  await clean(page);
  // How much it rests on.
  await button.hover();
  await expect(page.getByRole("tooltip")).toHaveText("1 match");
  await button.click();
  await expect(colors).toHaveCount(0);
});
const season = () => {
  const other = structuredClone(dated(4, "2026-01-04T10:00:00", "Newport"));
  other.roster!.p1.tank = "Maul";
  return [
    {
      ...dated(1, "2026-01-01T10:00:00", "Newport"),
      outcome: "win",
      teamHealth: example.teamHealth.map((h) => ({ ...h, team: 1 - h.team })),
    },
    dated(2, "2026-01-02T10:00:00", "Oldham"),
    { ...dated(3, "2026-01-03T10:00:00", "Oldham"), outcome: null },
    other,
  ];
};
/** Scrolls to something and waits until the page knows it. A page that scrolls
 * closes an explanation, and on a slow computer it hears of that too late. */
async function still(target: Locator) {
  await target.scrollIntoViewIfNeeded();
  await target.evaluate(
    () => new Promise((done) => requestAnimationFrame(() => setTimeout(done))),
  );
  return target;
}
test("patterns answers five questions and filters by tank and map", async ({
  page,
}) => {
  await load(page, season());
  await page
    .getByRole("navigation", { name: "Menu" })
    .getByRole("link", { name: "Patterns" })
    .click();
  const view = page.getByRole("region", { name: "Patterns" });
  // The stats and five graphs.
  await expect(view.getByRole("heading", { level: 3 })).toHaveCount(6);
  await expect(
    view.getByRole("img", { name: /^1 win · 2 losses · 1 without/ }),
  ).toBeVisible();
  await expect(view.getByText(/^You dealt more than you took/)).toBeVisible();
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height });
    // The stats hear of a new width a moment later.
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
      .toBe(width);
    await clean(page);
    await page.screenshot({
      path: "test-results/patterns-" + width + ".png",
      fullPage: true,
    });
  }
  await page.setViewportSize({ width: 1280, height: 720 });
  const bars = view.getByRole("link", { name: /Dealt/ });
  // The explanation waits behind its icon, for a pointer and for a press.
  const why = page.getByRole("tooltip");
  await (
    await still(view.getByRole("button", { name: "About Range" }))
  ).hover();
  await expect(why).toContainText("Damage by distance");
  await page.keyboard.press("Escape");
  await expect(why).toHaveCount(0);
  await (
    await still(view.getByRole("button", { name: "About Armor" }))
  ).click();
  await expect(why).toContainText("Where shells came from");
  await (await still(bars.first())).hover();
  await expect(why).toContainText("Ranger on Newport");
  await expect(why.getByRole("definition").last()).toHaveText(/\d/);
  await page.mouse.move(0, 0);
  await expect(bars).toHaveCount(4);
  await view.getByRole("button", { name: "Filter", exact: true }).click();
  await view.getByRole("button", { name: "Oldham" }).click();
  await expect(bars).toHaveCount(2);
  await view.getByRole("button", { name: "Maul" }).click();
  await expect(view.getByText(/No matches fit/)).toBeVisible();
  await view.getByRole("button", { name: "Remove filter: Maul" }).click();
  // One bar is one match, and leads to it.
  await bars.first().click();
  await expect(
    page.getByRole("heading", { name: "Ranger on Oldham", level: 2 }),
  ).toBeVisible();
  await expect(page.getByText("Defeat")).toBeVisible();
});
test("the stats show the best tanks first, and all of them on request", async ({
  page,
}) => {
  const tanks =
    "Maul Atlas Helio Fuse Kestrel Ranger Valor Rook Tempest Ikarus";
  const list = tanks.split(" ").flatMap((tank, i) =>
    // The last one has the best matches, but only two of them.
    Array.from({ length: i === 9 ? 2 : 5 }, (_, k) => {
      const day = String(10 + k).padStart(2, "0");
      const m = structuredClone(
        dated(10 * i + k + 1, `2026-01-${day}T1${i}:00:00`, "Newport"),
      );
      m.roster!.p1.tank = tank as never;
      m.players.find((p) => p.id === "p1")!.damage = 3000 - 100 * i;
      if (i === 9) m.players.find((p) => p.id === "p1")!.damage = 4000;
      return m;
    }),
  );
  await load(page, list);
  await page.goto("/#/patterns");
  const table = page.getByRole("table", { name: "Stats" });
  const rows = table.locator("tbody tr");
  await expect(rows).toHaveCount(8);
  await expect(rows.first()).toContainText("Maul");
  await expect(
    page.getByRole("heading", { name: "You deal the most damage in Maul" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Show all 10 tanks" }).click();
  await expect(rows).toHaveCount(10);
  await expect(rows.last()).toContainText("Ikarus");
  await expect(rows.last()).toContainText("4,000");
  await clean(page);
  await page.screenshot({ path: "test-results/stats-many.png" });
  // A chosen tank is always there.
  await page.getByRole("button", { name: "Show fewer tanks" }).click();
  await expect(rows).toHaveCount(8);
  await page.goto("/#/patterns?tank=Ikarus");
  await expect(rows).toHaveCount(9);
  await expect(rows.last()).toContainText("Ikarus");
});
test("back returns to what was left, with its filter, place and time", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await load(page, season());
  const title = page.getByRole("heading", { level: 1 });
  await expect(title).toHaveText("Maul on Newport");
  await page
    .getByRole("navigation", { name: "Menu" })
    .getByRole("link", { name: "Patterns" })
    .click();
  await expect(page).toHaveTitle("Patterns · Tyr Coach");
  // Whoever cannot see the page hears where they are.
  await expect(title).toBeFocused();
  await expect(
    page
      .getByRole("navigation", { name: "Menu" })
      .getByRole("link", { name: "Patterns" }),
  ).toHaveAttribute("aria-current", "page");
  await page.getByRole("button", { name: "Filter", exact: true }).click();
  await page.getByRole("button", { name: "Oldham" }).click();
  await expect(page).toHaveURL(/#\/patterns\?map=Oldham$/);
  await page.evaluate(() => scrollTo(0, 300));
  await page.getByRole("link", { name: /Dealt/ }).last().click();
  await expect(title).toHaveText("Ranger on Oldham");
  expect(await page.evaluate(() => scrollY)).toBe(0);
  await page.getByRole("link", { name: "View full replay" }).first().click();
  const slider = page.getByRole("slider");
  const start = Number(await slider.inputValue());
  await page.getByRole("button", { name: "Forward 10 seconds" }).click();
  await page.getByRole("link", { name: "Report", exact: true }).click();
  await expect(title).toHaveText("Ranger on Oldham");
  await page.goBack();
  await expect(slider).toHaveValue(String(start + 10));
  await page.goBack();
  await page.goBack();
  // The filter was one page, so one step back leaves it.
  await expect(
    page.getByRole("button", { name: "Remove filter: Oldham" }),
  ).toBeVisible();
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(300);
  await page.goBack();
  await expect(title).toHaveText("Maul on Newport");
  await page.goForward();
  await expect(
    page.getByRole("button", { name: "Remove filter: Oldham" }),
  ).toBeVisible();
});
test("an address opens its page, and says when a match is missing", async ({
  page,
}) => {
  await page.goto("/#/patterns?map=Northbank");
  await expect(
    page.getByRole("button", { name: "Remove filter: Northbank" }),
  ).toBeVisible();
  await page.goto("/#/match/" + example.number + "/replay?t=100");
  await expect(page.getByRole("slider")).toHaveValue("100");
  await page.goto("/#/match/987");
  await expect(page.getByText(/That match is not loaded/)).toBeVisible();
  await expect(
    page.getByRole("link", { name: "View full replay" }).first(),
  ).toBeVisible();
  await page.goto("/#/nonsense");
  await expect(
    page.getByRole("link", { name: "View full replay" }).first(),
  ).toBeVisible();
  // The first tab stop skips the menu.
  await page.reload();
  await expect(
    page.getByRole("link", { name: "View full replay" }).first(),
  ).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("button", { name: "Skip to the page" }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
});
/** The page with all matches, and one of them by its map. */
async function recent(page: Page) {
  await page.getByRole("link", { name: "Recent matches" }).first().click();
  const view = page.getByRole("region", { name: "Recent matches" });
  await expect(view).toBeVisible();
  const replays = view.getByRole("listitem");
  const row = (map: string | RegExp) =>
    replays.filter({ has: page.getByText(map) });
  return {
    view,
    rows: replays,
    replay: (map: string | RegExp) => row(map).getByRole("link").first(),
    report: (map: string | RegExp) =>
      row(map).getByRole("link", { name: /^Report/ }),
  };
}
test("the logo leads back to the last match", async ({ page }) => {
  await load(page, [
    dated(1, "2026-01-03T10:00:00", "Newport"),
    dated(2, "2026-01-01T10:00:00", "Oldham"),
  ]);
  await (await recent(page)).report(/Oldham/).click();
  const title = page
    .getByRole("region", { name: "Report", exact: true })
    .getByRole("heading", { level: 2 });
  await expect(title).toHaveText("Ranger on Oldham");
  await page.getByRole("link", { name: "Tyr Coach" }).click();
  await expect(title).toHaveText("Ranger on Newport");
});
test("zoom levels, dragging and following", async ({ page }) => {
  await replay(page);
  const map = page.getByRole("img", { name: "Replay positions in metres" });
  const tank = map.locator('[data-player="p15"]');
  const place = () => tank.getAttribute("transform");
  const start = await place();
  await page.getByRole("button", { name: "Zoom in" }).click();
  const zoomed = await place();
  expect(zoomed).not.toBe(start);
  const box = (await map.boundingBox())!;
  const x = box.x + 40,
    y = box.y + box.height - 40;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 60, y - 60, { steps: 3 });
  await page.mouse.up();
  expect(await place()).not.toBe(zoomed);
  await page.getByRole("button", { name: "Zoom out" }).click();
  expect(await place()).toBe(start);
});
test("errors and recovery", async ({ page }) => {
  await replay(page);
  const input = page.locator("input[type=file]");
  for (const name of ["empty.json", "broken.json", "broken.replay"]) {
    await input.setInputFiles({
      name,
      mimeType: "application/octet-stream",
      buffer: Buffer.from(name === "empty.json" ? "" : "{}"),
    });
    await expect(page.getByRole("status")).toHaveCount(0);
    await expect(page.getByRole("alert")).toHaveText(/Could not read/);
    // What was open stays open.
    await expect(page.getByRole("slider")).toBeVisible();
    await page.reload();
    await replay(page);
  }
  const { roster: _, ...anonymous } = example;
  const long = { ...anonymous, map: "Northbank".repeat(10) };
  await input.setInputFiles({
    name: "review.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify({ version: 1, matches: [long] })),
  });
  await expect(
    page.getByRole("heading", { name: /Northbank/, level: 2 }),
  ).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);
});
test("a summary finding opens its moment", async ({ page }) => {
  await replay(page);
  const summary = page.getByRole("region", { name: "Match summary" });
  await expect(summary).toBeVisible();
  await page
    .getByRole("region", { name: "Your tips" })
    .getByRole("button")
    .first()
    .press("Enter");
  await expect(page.getByRole("slider")).not.toHaveValue("0");
  await clean(page);
});
test("one chosen hit stands out until something else is pressed", async ({
  page,
}) => {
  await replay(page);
  const map = page.getByRole("img", { name: "Replay positions in metres" });
  const log = page.getByRole("toolbar", { name: "Fights" });
  const strong = () =>
    map
      .locator("[data-player]")
      .evaluateAll(
        (all) => all.filter((x) => getComputedStyle(x).opacity === "1").length,
      );
  const everyone = await strong();
  expect(everyone).toBeGreaterThan(10);
  const hit = log.locator("[data-row]").getByRole("button").first();
  // Pointing at a row does nothing while the playhead is elsewhere.
  await hit.hover();
  expect(await strong()).toBe(everyone);
  await hit.click();
  await expect.poll(strong).toBe(2);
  await expect(hit).toHaveAttribute("aria-pressed", "true");
  await clean(page);
  // A second press lets go, although the pointer is still there.
  await hit.click();
  await expect.poll(strong).toBeGreaterThan(2);
  // Now the playhead is there, so pointing is enough.
  await page.mouse.move(600, 300);
  await hit.hover();
  await expect.poll(strong).toBe(2);
  await page.mouse.move(600, 300);
  await expect.poll(strong).toBeGreaterThan(2);
  const undo = [
    () => page.keyboard.press("Escape"),
    () => map.click({ position: { x: 12, y: 200 } }),
    () => layer(page, "Lost tanks"),
    () => page.getByRole("button", { name: "Play", exact: true }).click(),
  ];
  for (const act of undo) {
    await hit.click();
    await expect.poll(strong).toBe(2);
    await act();
    await page.mouse.move(600, 300);
    await expect.poll(strong).toBeGreaterThan(2);
  }
});
const dated = (number: number, played: string, map: string) => ({
  ...example,
  number,
  played,
  map,
});
async function load(page: Page, matches: object[]) {
  await page.goto("/");
  await page.locator("input[type=file]").setInputFiles({
    name: "review.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify({ version: 2, matches })),
  });
  await expect(page.getByText("Demo")).toHaveCount(0);
}
test("matches can be walked through one by one", async ({ page }) => {
  await load(page, [
    dated(1, "2026-01-03T10:00:00", "Newport"),
    dated(2, "2026-01-01T10:00:00", "Oldham"),
    dated(3, "2026-01-02T10:00:00", "Midway"),
  ]);
  const title = page.getByRole("heading", { level: 2 });
  const steps = page.getByRole("navigation", { name: "Other matches" });
  const step = (name: string) => steps.getByRole("link", { name });
  await expect(title).toHaveText("Ranger on Newport");
  // The last match has nothing after it.
  await expect(steps.getByRole("link", { name: /match$/ })).toHaveCount(1);
  const place = await step("Previous match").boundingBox();
  // Both ends line up with what is below them.
  const below = (await page.locator("[class*=result]").first().boundingBox())!;
  expect(place!.x).toBeCloseTo(below.x, 0);
  await step("Previous match").click();
  await expect(title).toHaveText("Ranger on Midway");
  await expect(steps.getByRole("link")).toHaveCount(3);
  // A second press on the same spot goes one further.
  expect(await step("Previous match").boundingBox()).toEqual(place);
  await step("Previous match").click();
  await expect(title).toHaveText("Ranger on Oldham");
  await expect(step("Previous match")).toHaveCount(0);
  await step("Next match").click();
  await expect(title).toHaveText("Ranger on Midway");
  await step("Next match").click();
  await expect(title).toHaveText("Ranger on Newport");
  // This address follows a new match, as the menu's does.
  expect(new URL(page.url()).hash).toBe("#/");
  await page.goBack();
  await page.goBack();
  await expect(title).toHaveText("Ranger on Oldham");
  await step("Latest match").click();
  await expect(title).toHaveText("Ranger on Newport");
});
test("the main page leads with the newest match", async ({ page }) => {
  await load(page, [
    dated(1, "2026-01-03T10:00:00", "Newport"),
    dated(2, "2026-01-01T10:00:00", "Oldham"),
    dated(3, "2026-01-02T10:00:00", "Midway"),
  ]);
  const top = page.getByRole("region", { name: "Report", exact: true });
  const title = top.getByRole("heading", { level: 2 });
  await expect(title).toHaveText("Ranger on Newport");
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
    // A desktop panel holds the whole page without scrolling.
    if (width > height)
      expect(
        await page.evaluate(() => document.documentElement.scrollHeight),
      ).toBe(height);
    await clean(page);
    await page.screenshot({
      path: "test-results/home-" + width + ".png",
      fullPage: true,
    });
  }
  await page.setViewportSize({ width: 1280, height: 720 });
  await (await recent(page)).report(/Oldham/).click();
  await expect(title).toHaveText("Ranger on Oldham");
  // The row itself leads to the replay.
  await (await recent(page)).replay(/Midway/).click();
  await expect(page.getByRole("slider")).toBeVisible();
  await expect(page.getByText("Replay: Ranger on Midway")).toBeVisible();
  // The last match is always the newest one.
  await page.getByRole("link", { name: "Home" }).click();
  await expect(title).toHaveText("Ranger on Newport");
});
test("a tip plays its own moment in a loop", async ({ page }) => {
  // A second player gives this match a tip to try as well as one to keep.
  const m = structuredClone(dated(1, "2026-01-03T10:00:00", "Newport"));
  m.hits = m.hits!.concat(
    [60, 62, 64].map((t) => ({
      ...m.hits![0],
      t,
      victim: "p1",
      shooter: null,
      x: null,
      y: null,
      fired: null,
      source: "shell" as const,
      amount: 200,
      // No opponent was seen that way.
      heading: 135,
    })),
  );
  m.hits.sort((a, b) => a.t - b.t);
  await load(page, [m]);
  const top = page.getByRole("region", { name: "Report", exact: true });
  const time = top.getByText(/^\d:\d\d$/);
  const [first, second] = [
    top.getByRole("button", { name: "Unseen shooters" }),
    top.getByRole("button", { name: "Fired from hiding" }),
  ];
  await expect(first).toHaveAttribute("aria-pressed", "true");
  await expect(time).toHaveText("0:58");
  // Reduced motion waits for the player. Space, the button and the map all play.
  const pause = top.getByRole("button", { name: "Pause" });
  const play = top.getByRole("button", { name: "Play", exact: true });
  await play.click();
  await expect(time).not.toHaveText("0:58");
  await second.focus();
  await page.keyboard.press("Space");
  await expect(play).toBeVisible();
  // Space did not press the focused tip.
  await expect(second).toHaveAttribute("aria-pressed", "false");
  await second.click();
  await expect(second).toHaveAttribute("aria-pressed", "true");
  await expect(time).toHaveText("2:04");
  await top.locator('[data-scene="0"]').click();
  await expect(first).toHaveAttribute("aria-pressed", "true");
  await expect(pause).toBeVisible();
  await top.getByRole("img", { name: "The moment on the map" }).click();
  await expect(play).toBeVisible();
  // Four times as fast, 14 seconds pass in 3.5, then the loop starts over.
  await top.getByRole("button", { name: "Playback speed 2×" }).click();
  await play.click();
  // One second passes too fast for a slow computer to see it.
  await expect(time).toHaveText(/1:(0[5-9]|1\d)/, { timeout: 4000 });
  await expect(time).toHaveText(/0:5\d|1:0[0-3]/, { timeout: 4000 });
  await top.getByRole("button", { name: "Playback speed 4×" }).click();
  await expect(
    top.getByRole("button", { name: "Playback speed 1×" }),
  ).toBeVisible();
});
/** Everybody waits for eight seconds, as in a real match. */
function waiting() {
  const m = structuredClone(dated(1, "2026-01-03T10:00:00", "Newport"));
  for (const p of m.players) {
    const [from] = p.positions;
    const [to] = p.headings ?? [];
    for (const at of p.positions)
      if (at.t <= 8) Object.assign(at, { x: from.x, y: from.y });
    for (const at of p.headings ?? [])
      if (at.t <= 8) Object.assign(at, { hull: to.hull, gun: to.gun });
  }
  return m;
}
test("a replay plays by itself and leaves out the wait before it", async ({
  page,
}) => {
  await load(page, [waiting()]);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/#/match/1/replay?t=2");
  await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();
  const line = page.getByRole("slider");
  await expect(line).toHaveAttribute("min", "8");
  await expect(line).toHaveValue("10");
  await page.getByRole("button", { name: "Pause" }).click();
  // Back to the start is back to the first tank that moves.
  await page.getByRole("button", { name: "Back 10 seconds" }).click();
  await expect(line).toHaveValue("8");
  await expect(
    page.getByRole("button", { name: "Back 10 seconds" }),
  ).toBeDisabled();
});
test("a loop rests when nobody is there, and goes on for whoever is", async ({
  page,
}) => {
  await page.clock.install();
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await load(page, [dated(1, "2026-01-03T10:00:00", "Newport")]);
  const top = page.getByRole("region", { name: "Report", exact: true });
  const time = top.getByText(/^\d+:\d\d$/);
  const moves = async () => {
    const before = await time.textContent();
    await page.clock.runFor(1500);
    await page.waitForTimeout(100);
    return (await time.textContent()) !== before;
  };
  expect(await moves()).toBe(true);
  await page.clock.fastForward(61_000);
  await page.clock.runFor(100);
  expect(await moves()).toBe(false);
  await page.mouse.move(300, 300);
  await page.mouse.move(310, 300);
  expect(await moves()).toBe(true);
});
test("space plays and pauses the replay whatever has the focus", async ({
  page,
}) => {
  await replay(page);
  const routes = await layer(page, "Lost tanks");
  const pause = page.getByRole("button", { name: "Pause" });
  for (const place of [
    routes,
    page.getByRole("slider"),
    page.locator("body"),
  ]) {
    await place.focus();
    await page.keyboard.press("Space");
    await expect(pause).toBeVisible();
    await page.keyboard.press("Space");
    await expect(pause).toHaveCount(0);
  }
  await expect(routes).toHaveAttribute("aria-pressed", "false");
});
test("pointing at a tank says what its looks mean", async ({ page }) => {
  await replay(page);
  const map = page.getByRole("img", { name: "Replay positions in metres" });
  await expect(map.getByText("Unspotted")).toHaveCount(0);
  await map.locator('[data-player="p5"]').hover();
  await expect(map.getByText("Unspotted")).toBeVisible();
  // p13 takes a hit at 0:58 that breaks its track for six seconds.
  const slider = page.getByRole("slider");
  await slider.press("Home");
  for (let i = 0; i < 6; i++)
    await page.getByRole("button", { name: "Forward 10 seconds" }).click();
  // Its left edge, since a neighbour covers the rest.
  await map
    .locator('[data-player="p13"] > g > circle')
    .first()
    .hover({ position: { x: 2, y: 24 } });
  await expect(map.getByText("Tracked")).toBeVisible();
  await clean(page);
});
test("circles show how far a tank sees and from how far it is seen", async ({
  page,
}) => {
  const m = dated(1, "2026-01-01T10:00:00", "Newport");
  m.camo = [
    { t: 0, player: "p1", value: 40 },
    { t: 30, player: "p1", value: 9 },
  ];
  await load(page, [m]);
  await page.goto("/#/match/1/replay");
  await page.mouse.move(0, 0);
  const map = page.getByRole("img", { name: "Replay positions in metres" });
  await expect(map.getByText(/^Sees/)).toHaveCount(0);
  const own = map.locator('[data-player="p1"]');
  await own.hover();
  await expect(map.getByText("Sees 400 m")).toBeVisible();
  await expect(map.getByText("Spotted within 240 m")).toBeVisible();
  const [sees, seen] = await map
    .locator("[class*=sight] circle")
    .evaluateAll((all) => all.map((x) => Number(x.getAttribute("r"))));
  expect(seen / sees).toBeCloseTo(0.6);
  await clean(page);
  await page.screenshot({ path: "test-results/sight.png" });
  await page.mouse.move(0, 0);
  await expect(map.getByText(/^Sees/)).toHaveCount(0);
  // Without the value in the recording it says what is usual.
  await map.locator('[data-player="p2"]').hover();
  await expect(
    map.getByText(/^Usually spotted within|^Sees/).first(),
  ).toBeVisible();
  await expect(map.getByText(/^Spotted within/)).toHaveCount(0);
});
test("the quick look keeps its height, and a tip plays its moment", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  const early = dated(2, "2026-01-02T10:00:00", "Oldham");
  const side = early.players.find((p) => p.id === "p1")!.team;
  const left = (ours: number): Report => ({
    ...early,
    scoreboard: "missing",
    outcome: null,
    players: early.players.map((p) => ({
      ...p,
      damage: null,
      blocked: null,
      assist: null,
    })),
    teamHealth: [
      { t: 90, team: side, hp: ours },
      { t: 90, team: 1 - side, hp: 10_000 - ours },
    ],
  });
  await load(page, [
    { ...left(7000), number: 1, played: "2026-01-04T10:00:00" },
    { ...left(3000), number: 2, played: "2026-01-03T10:00:00", map: "Midway" },
    { ...left(5000), number: 3, played: "2026-01-02T10:00:00", map: "Newport" },
    dated(4, "2026-01-01T10:00:00", "WindValley"),
  ]);
  const { replay, view } = await recent(page);
  const look = page.getByRole("complementary", { name: "Quick look" });
  const heights = new Set<number>();
  for (const [map, text] of [
    ["Oldham", "Likely win"],
    ["Midway", "Likely loss"],
    ["Newport", "Left early"],
    ["Wind Valley", ""],
  ]) {
    await replay(map).hover();
    await expect(look.getByText("Ranger on " + map)).toBeVisible();
    if (text) {
      await expect(look.getByText("Left early")).toBeVisible();
      await expect(look.getByText(text).first()).toBeVisible();
      await expect(replay(map).getByText(text)).toBeVisible();
    }
    const top = look.locator("[class*=result]").first();
    heights.add(Math.round((await top.boundingBox())!.height));
  }
  expect([...heights]).toHaveLength(1);
  await clean(page);
  await page.screenshot({ path: "test-results/matches.png" });
  // The badge sits inside the row, on the picture of the map.
  const box = (await view
    .getByRole("link", { name: /^Report: / })
    .first()
    .boundingBox())!;
  const row = (await replay("Oldham").boundingBox())!;
  expect(box.x + box.width).toBeLessThan(row.x + row.width);
  await replay("Oldham").hover();
  const tip = look.getByRole("link").first();
  const name = await tip.textContent();
  await tip.click();
  await expect(page).toHaveURL(/#\/match\/1\?tip=\w+$/);
  const report = page.getByRole("region", { name: "Report", exact: true });
  // Its moment is the only one, so it plays and there is nothing to press.
  await expect(report.getByRole("heading", { name: name! })).toBeVisible();
  await expect(report.getByRole("button", { name: name! })).toHaveCount(0);
  await expect(report.getByText(/^2:0\d$/)).toBeVisible();
  // Back in the list, the match is where it was.
  await page.goBack();
  await expect(replay("Oldham")).toBeFocused();
});
test("a file can be dropped anywhere", async ({ page }) => {
  await page.goto("/");
  const text = JSON.stringify({
    version: 2,
    matches: [{ ...example, map: "Oldham" }],
  });
  const data = await page.evaluateHandle((text) => {
    const data = new DataTransfer();
    data.items.add(new File([text], "review.json"));
    return data;
  }, text);
  await page.dispatchEvent("body", "dragenter", { dataTransfer: data });
  await expect(page.getByRole("status")).toHaveText(
    "Drop a replay to review it",
  );
  await page.dispatchEvent("body", "drop", { dataTransfer: data });
  await expect(page.getByRole("status")).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "Ranger on Oldham", level: 2 }),
  ).toBeVisible();
});
test("one bad file does not stop the others", async ({ page }) => {
  await page.goto("/");
  const file = (name: string, data: string | Uint8Array) => ({
    name,
    mimeType: "application/octet-stream",
    buffer: Buffer.from(data),
  });
  const input = page.locator("input[type=file]");
  await input.setInputFiles([
    file("Broken.replay", "x"),
    file("Good.replay", match()),
  ]);
  const who = page.getByRole("dialog", { name: "Which player are you?" });
  await expect(who).toBeVisible();
  // Another file joins those that wait for the answer.
  await input.setInputFiles([
    file(
      "Report.json",
      JSON.stringify({
        version: 2,
        matches: [{ ...example, map: "Oldham", played: "2026-01-01T10:00:00" }],
      }),
    ),
  ]);
  await expect(who).toBeVisible();
  await who.getByRole("button", { name: "Bea", exact: true }).click();
  const { rows, replay } = await recent(page);
  await expect(replay(/Oldham/)).toBeVisible();
  await expect(rows).toHaveCount(2);
  await input.setInputFiles([
    file("Broken.replay", "x"),
    file("Good.replay", match()),
  ]);
  await expect(page.getByRole("alert")).toHaveText(
    /Could not read 1 of 2 files/,
  );
});
test("the hit list is one tab stop with arrow keys inside", async ({
  page,
}) => {
  await replay(page);
  const log = page.getByRole("toolbar", { name: "Fights" });
  const rows = log.getByRole("button");
  await rows.first().focus();
  await page.keyboard.press("ArrowDown");
  await expect(rows.nth(1)).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(rows.nth(1)).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Tab");
  expect(
    await log.evaluate((box) => box.contains(document.activeElement)),
  ).toBe(false);
  await page.keyboard.press("Shift+Tab");
  await expect(rows.nth(1)).toBeFocused();
});
test("a replay is read in the browser", async ({ page }) => {
  await page.goto("/");
  await page.locator("input[type=file]").setInputFiles({
    name: "TyrReplay1.replay",
    mimeType: "application/octet-stream",
    buffer: Buffer.from(match()),
  });
  // Nobody is known yet, so it asks once.
  const who = page.getByRole("dialog", { name: "Which player are you?" });
  await expect(who).toBeVisible();
  await clean(page);
  await who.getByRole("button", { name: "Bea", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: / on /, level: 2 }),
  ).toBeVisible();
  await expect(page.getByText(/2 Jan/)).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);
});
test("the menu folds to icons and stays that way", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/");
  const menu = page.getByRole("navigation", { name: "Menu" });
  const label = menu.getByText("Patterns");
  // It follows the window until someone chooses.
  await page.setViewportSize({ width: 1024, height: 600 });
  await expect(label).toHaveCount(0);
  await page.setViewportSize({ width: 1280, height: 720 });
  await expect(label).toBeVisible();
  await menu.getByRole("button", { name: "Show icons only" }).click();
  await expect(label).toHaveCount(0);
  await page.reload();
  await expect(menu.getByRole("link", { name: "Patterns" })).toBeVisible();
  await expect(label).toHaveCount(0);
  await clean(page);
  // Over the map it opens on top and leaves the map its size.
  await page.getByRole("link", { name: "View full replay" }).first().click();
  const map = page.getByRole("img", { name: "Replay positions in metres" });
  const before = await map.boundingBox();
  await menu.getByRole("button", { name: "Show the menu" }).click();
  await expect(label).toBeVisible();
  expect(await map.boundingBox()).toEqual(before);
  await clean(page);
  await map.click({ position: { x: 300, y: 300 } });
  await expect(label).toHaveCount(0);
});
test("a match shows the picture of its map, and does without for a new map", async ({
  page,
}) => {
  await load(page, [
    dated(1, "2026-01-01T10:00:00", "WindValley"),
    dated(2, "2026-01-02T10:00:00", "Brandnew"),
  ]);
  const { replay } = await recent(page);
  const picture = replay(/Wind Valley/).locator("img[src*=banners]");
  await expect(picture).toHaveAttribute("src", /windvalley\.webp$/);
  await expect
    .poll(() => picture.evaluate((i: HTMLImageElement) => i.naturalWidth))
    .toBe(640);
  await expect(replay(/Brandnew/).locator("img[src*=banners]")).toHaveCount(0);
});
test("the report shows its map, and tips lead to their moment", async ({
  page,
}) => {
  await load(page, [dated(1, "2026-01-01T10:00:00", "WindValley")]);
  const top = page.getByRole("region", { name: "Report", exact: true });
  const loaded = (name: string) =>
    expect
      .poll(() =>
        page
          .locator("img[src*=" + name + "]")
          .first()
          .evaluate((i: HTMLImageElement) => i.naturalWidth),
      )
      .toBeGreaterThan(100);
  await loaded("banners");
  await loaded("tanks");
  await expect(top.locator("image[href*='maps/windvalley']")).toHaveCount(1);
  await expect(top.getByText("Action replay")).toBeVisible();
  // One on the map and one below it, both to the same moment.
  const ways = top.getByRole("link", { name: "View full replay" });
  await expect(ways).toHaveCount(2);
  const [above, below] = await ways.evaluateAll((all) =>
    all.map((x) => x.getAttribute("href")),
  );
  expect(below).toBe(above);
  await expect(top.getByText("Fired from hiding")).toHaveCount(2);
  // The only moment plays already, so nothing promises to lead there.
  const tip = top.getByRole("heading", { name: "Fired from hiding" });
  await expect(tip.locator("xpath=ancestor::div[1]/svg")).toHaveCount(0);
});
test("a shell that hits nothing says so where it ended", async ({ page }) => {
  const m = dated(1, "2026-01-01T10:00:00", "WindValley");
  const shell = { t: 20, shooter: "p1", x: 0, y: 0, fired: 19.5 };
  await load(page, [{ ...m, missed: [{ ...shell, endX: 40, endY: 0 }] }]);
  await page.goto("/#/match/1/replay?t=20.2");
  await expect(page.getByText("Miss", { exact: true })).toBeVisible();
  await page.goto("/#/match/1/replay?t=23");
  await expect(page.getByText("Miss", { exact: true })).toHaveCount(0);
});
test("tanks turn on the map, and numbers show who dealt and who took", async ({
  page,
}) => {
  const m = structuredClone(dated(1, "2026-01-01T10:00:00", "WindValley"));
  const [shot] = m.hits!;
  const p1 = m.players[0];
  p1.headings = [{ t: 0, hull: 30, gun: 75 }];
  const hit = (victim: string, shooter: string, amount: number) => ({
    ...shot,
    t: 20,
    fired: 19.5,
    x: 0,
    y: 0,
    victim,
    shooter,
    amount,
  });
  m.hits = [
    hit("p9", "p1", 111),
    hit("p10", "p2", 122),
    hit("p3", "p11", 133),
    hit("p1", "p12", 144),
  ];
  m.modules = [
    {
      t: 20,
      end: 21,
      player: "p1",
      module: "bonus",
      shooter: "p12",
      x: 0,
      y: 0,
    },
  ];
  await load(page, [m]);
  await page.goto("/#/match/1/replay?t=20.2");
  const map = page.getByRole("img", { name: "Replay positions in metres" });
  const parts = map.locator("[data-player=p1] image");
  await expect(parts).toHaveCount(2);
  await expect(parts.first()).toHaveAttribute("transform", "rotate(30)");
  await expect(parts.last()).toHaveAttribute("transform", /rotate\(45 /);
  const number = (n: number) => map.locator("text", { hasText: "−" + n });
  const colors = await Promise.all(
    [111, 122, 133, 144].map((n) =>
      number(n).evaluate((x) => getComputedStyle(x).fill),
    ),
  );
  expect(new Set(colors).size).toBe(4);
  // Only the hit on the crit module has a symbol in front.
  await expect(number(144).locator("xpath=../*")).toHaveCount(2);
  await expect(number(111).locator("xpath=../*")).toHaveCount(1);
});
test("the scoreboard's damage leads, next to what the replay holds", async ({
  page,
}) => {
  const m = dated(1, "2026-01-01T10:00:00", "Newport");
  const me = m.players.find((p) => p.id === m.squadSuggestion.host)!;
  me.damage = 4321;
  // Seen from the start and with less health, so the good tip is the trade.
  m.spotted = [{ t: 0, player: me.id, seen: true }];
  m.health = m.health!.map((x) => ({ ...x, hp: Math.round(0.7 * x.hp) }));
  await load(page, [m]);
  const top = page.getByRole("region", { name: "Report", exact: true });
  // A card of the match may name it too.
  const dealt = top.locator("dl").getByText("4,321", { exact: true });
  await expect(dealt).toBeVisible();
  await expect(top.getByText(/^[\d,]+ in replay$/)).toBeVisible();
  // The tip and the player summary in the replay name the same number.
  const tip = /^Dealt 4,321 damage, more than/;
  await expect(top.getByText(tip)).toBeVisible();
  await page.goto("/#/match/1/replay");
  const summary = page.getByRole("region", { name: "Match summary" });
  const lessons = page.getByRole("region", { name: "Your tips" });
  await lessons.getByRole("button", { name: "Good trade" }).press("Enter");
  // The words of a tip lie on the map while its moment plays.
  await expect(page.getByText(tip)).toBeVisible();
  await expect(summary.getByText("4,321", { exact: true })).toBeVisible();
  // The popup of the bar holds what adds up to the total.
  await summary.getByText("Taken", { exact: true }).hover();
  await summary.getByRole("button", { name: "About Dealt" }).hover();
  const parts = page.getByRole("tooltip");
  await expect(parts.getByText("Not in the replay")).toBeVisible();
  const amounts = (
    await parts.locator("dl").first().locator("dd").all()
  ).concat(parts.getByText("Not in the replay").locator("xpath=../dd"));
  let all = 0;
  for (const x of amounts)
    all += Number((await x.textContent())!.replace(",", ""));
  expect(all).toBe(4321);
  await clean(page, "[role=tooltip]");
  await summary.getByRole("button", { name: "About Taken" }).hover();
  await expect(parts.getByText("Not in the replay")).toHaveCount(0);
  await expect(parts.locator("dd").first()).toBeVisible();
});

test("both teams and the fights stay in view in squarer windows", async ({
  page,
}) => {
  await page.goto("/#/match/1/replay");
  for (const [width, height] of [
    [900, 1000],
    [1000, 1000],
    [1100, 1000],
    [1450, 1000],
    [1000, 760],
    [900, 800],
    [900, 620],
    [1024, 600],
  ]) {
    await page.setViewportSize({ width, height });
    // Every tank of both teams, and at least one line of the fights.
    for (const name of ["Our team", "Opponents"])
      for (const tank of await page
        .getByRole("region", { name })
        .getByRole("button")
        .all())
        await expect(tank).toBeInViewport({ ratio: 1 });
    const {
      x,
      y,
      width: wide,
      height: tall,
    } = (await page
      .getByRole("toolbar", { name: "Fights" })
      .locator("..")
      .boundingBox())!;
    expect(tall).toBeGreaterThan(48);
    expect(y + tall).toBeLessThanOrEqual(height - 80);
    // Nothing is cut off at the side.
    expect(x + wide).toBeLessThanOrEqual(width);
    const map = (await page
      .getByRole("img", { name: "Replay positions in metres" })
      .boundingBox())!;
    expect(map.width).toBeGreaterThan(0.6 * Math.min(width, height));
  }
});
test("the words of a tip show with its moment, clear of the own tank", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1024, height: 600 });
  await replay(page);
  const tips = page
    .getByRole("region", { name: "Your tips" })
    .getByRole("button");
  const map = page.getByRole("img", { name: "Replay positions in metres" });
  const around = map.locator("..");
  expect(await tips.count()).toBeGreaterThan(0);
  for (const tip of await tips.all()) {
    const name = (await tip.getAttribute("aria-label"))!;
    await tip.press("Enter");
    const words = around.getByText(name, { exact: true });
    await expect(words).toBeVisible();
    const box = (await words.locator("../..").boundingBox())!;
    const tank = (await map.locator('[data-player="p1"]').boundingBox())!;
    const middle = tank.y + tank.height / 2;
    expect(middle < box.y || middle > box.y + box.height).toBe(true);
    await page.getByRole("slider").press("End");
    await expect(words).toHaveCount(0);
  }
});
test("arrows show who aims at you, and the timeline where it turned", async ({
  page,
}) => {
  const m = structuredClone(dated(1, "2026-01-03T10:00:00", "Newport"));
  const rivals = m.players.filter((p) => p.team === 1).slice(0, 2);
  const spots = [
    { x: 0, y: 0 },
    { x: 150, y: 0, gun: 180 },
    { x: 0, y: 150, gun: -90 },
  ];
  const all = [m.players.find((p) => p.id === "p1")!, ...rivals];
  for (const [i, p] of all.entries()) {
    const { x, y, gun = 0 } = spots[i];
    p.positions = p.positions.map((at) => ({ ...at, x, y }));
    p.headings = [{ t: 0, hull: 0, gun }];
  }
  m.deaths = [];
  m.modules = [];
  m.spotted = [];
  m.hits = rivals.map((p, i) => ({
    ...m.hits![0],
    t: 40 + 4 * i,
    fired: 39.5 + 4 * i,
    source: "shell" as const,
    victim: "p1",
    shooter: p.id,
    amount: 350,
    x: spots[i + 1].x,
    y: spots[i + 1].y,
  }));
  await load(page, [m]);
  const name = "Two sides had their guns on you";
  const top = page.getByRole("region", { name: "Report", exact: true });
  await expect(top.getByRole("heading", { name })).toBeVisible();
  await expect(top.locator("[data-aims='2'] > g")).toHaveCount(2);
  await clean(page);
  await page.goto("/#/match/1/replay");
  const tips = page.getByRole("region", { name: "Your tips" });
  await tips.getByRole("button", { name }).press("Enter");
  await expect(page.locator("[data-aims='2'] > g")).toHaveCount(2);
  // Only a warning. Later the shells tell the rest.
  await page.getByRole("button", { name: "Forward 10 seconds" }).click();
  await expect(page.locator("[data-aims]")).toHaveCount(0);
  await tips.getByRole("button", { name: "Turning point" }).press("Enter");
  await expect(page.getByText(/The lead moved [\d,]+ health/)).toBeVisible();
  await clean(page);
});
test("a tip on the timeline shows its name on pointing, and does not stop a drag", async ({
  page,
}) => {
  await replay(page);
  const slider = page.getByRole("slider");
  await slider.press("Home");
  const tip = page
    .getByRole("region", { name: "Your tips" })
    .getByRole("button")
    .first();
  const name = (await tip.getAttribute("aria-label"))!;
  // Nothing says it before.
  await expect(page.getByText(name, { exact: true })).toHaveCount(0);
  const { x, y, width, height } = (await tip.boundingBox())!;
  await page.mouse.move(x - 40, y - 40);
  await page.mouse.move(x + width / 2, y + height / 2);
  await expect(page.getByRole("tooltip")).toContainText(name);
  await clean(page, "[role=tooltip]");
  // A press lands where the pointer is, and the words move to the map.
  await page.mouse.down();
  await expect(page.getByRole("tooltip")).toHaveCount(0);
  await expect(page.getByText(name, { exact: true })).toBeVisible();
  const at = Number(await slider.inputValue());
  await page.mouse.move(x + width + 60, y + height / 2);
  await page.mouse.up();
  expect(Number(await slider.inputValue())).toBeGreaterThan(at);
  // The keyboard reaches it as well.
  await slider.press("Home");
  await tip.focus();
  await page.keyboard.press("Enter");
  await expect(slider).not.toHaveValue("0");
});
test("controls next to each other keep a gap", async ({ page }) => {
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height });
    for (const address of [
      "/#/",
      "/#/match/1/replay",
      "/#/patterns",
      "/#/matches",
    ]) {
      await page.goto(address);
      await expect(page.locator("h1")).toBeAttached();
      const tight = await page.evaluate(() => {
        const main = document.querySelector("main")!;
        const list = [...main.querySelectorAll("button, select, a, p > svg")]
          // Every match in a graph is a column that touches the next one.
          .filter((x) => x.checkVisibility() && !x.closest("[class*=columns]"))
          .map((el) => ({ el, r: el.getBoundingClientRect() }));
        return list.flatMap(({ el, r }, i) =>
          list
            .slice(i + 1)
            .filter(({ el: other, r: q }) => {
              const beside =
                Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top) > 6;
              const gap = Math.max(r.left, q.left) - Math.min(r.right, q.right);
              const inside = el.contains(other) || other.contains(el);
              // Rows that scrolled under the bar below them are not beside it.
              return beside && !inside && gap > -4 && gap < 4;
            })
            .map(({ el: other }) => [el, other].map((x) => x.outerHTML)),
        );
      });
      expect(tight, address + " at " + width).toEqual([]);
    }
  }
});
test("a click leaves no focus ring behind when space plays", async ({
  page,
}) => {
  await page.goto("/#/match/1/replay");
  const speed = page.getByRole("button", { name: /Playback speed/ });
  const ringed = () => speed.evaluate((x) => x.matches(":focus-visible"));
  await speed.click();
  await page.keyboard.press("Space");
  expect(await ringed()).toBe(false);
  await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();
  // Whoever moves by keyboard keeps their place.
  await page.keyboard.press("Tab");
  await page.keyboard.press("Shift+Tab");
  const place = await page.evaluate(() => document.activeElement?.tagName);
  await page.keyboard.press("Space");
  expect(await page.evaluate(() => document.activeElement?.tagName)).toBe(
    place,
  );
});

const days = [1, 2, 3].map((n) =>
  dated(
    n,
    "2026-01-0" + n + "T10:00:00",
    ["Newport", "Oldham", "Midway"][n - 1],
  ),
);
/** Waits until the browser keeps this many matches. A match shows before it is
 * saved, so that nobody waits, and a reload in between would lose it. */
const stored = (page: Page, n: number) =>
  expect
    .poll(() =>
      page.evaluate(async () => {
        const done = <T>(ask: IDBRequest<T>) =>
          new Promise<T>((resolve, reject) => {
            ask.onsuccess = () => resolve(ask.result);
            ask.onerror = () => reject(ask.error);
          });
        // Opening one that is not there would make an empty one.
        const all = await indexedDB.databases();
        if (!all.some((x) => x.name === "tyr-coach")) return 0;
        const db = await done(indexedDB.open("tyr-coach"));
        const shelf = db.transaction("matches").objectStore("matches");
        const found = await done(shelf.count());
        db.close();
        return found;
      }),
    )
    .toBe(n);
test("opened matches are still there after a reload, until forgotten", async ({
  page,
}) => {
  await page.goto("/");
  const { rows, view } = await recent(page);
  await expect(rows).toHaveCount(1);
  await expect(view.getByText("Forget all matches")).toHaveCount(0);
  await load(page, days);
  await expect(page).toHaveTitle(/Midway/);
  await stored(page, 3);
  await page.reload();
  await expect(page).toHaveTitle(/Midway/);
  await expect(page.getByText("Demo")).toHaveCount(0);
  await page.goto("/#/match/2");
  await expect(page).toHaveTitle(/Oldham/);
  // Another file joins them.
  await page.locator("input[type=file]").setInputFiles({
    name: "one.json",
    mimeType: "application/json",
    buffer: Buffer.from(
      JSON.stringify({
        version: 2,
        matches: [dated(1, "2026-01-04T10:00:00", "Ravine")],
      }),
    ),
  });
  await expect(page).toHaveTitle(/Ravine/);
  await stored(page, 4);
  await page.reload();
  await recent(page);
  await expect(rows).toHaveCount(4);
  const forget = view.getByRole("button", { name: "Forget all matches" });
  await forget.click();
  await expect(view.getByText(/Remove 4 matches/)).toBeInViewport();
  await expect(view.getByRole("group")).toBeFocused();
  await clean(page);
  await view.getByRole("button", { name: "Keep" }).click();
  await forget.click();
  await view.getByRole("button", { name: "Remove" }).click();
  await expect(page.getByText("Demo")).toBeVisible();
  await page.reload();
  await expect(page.getByText("Demo")).toBeVisible();
});
test("a damaged saved match does not stop the others", async ({ page }) => {
  await load(page, days);
  await expect(page).toHaveTitle(/Midway/);
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const ask = indexedDB.open("tyr-coach", 1);
        await new Promise((r) => (ask.onsuccess = r));
        const step = ask.result.transaction("matches", "readwrite");
        const store = step.objectStore("matches");
        const count = store.count();
        store.put({ id: "2026-01-02T10:00:00", data: new ArrayBuffer(9) });
        await new Promise((r) => (step.oncomplete = r));
        ask.result.close();
        return count.result;
      }),
    )
    .toBe(3);
  await page.reload();
  await expect(page).toHaveTitle(/Midway/);
  await expect(page.getByRole("alert")).toHaveText(/1 saved match does not/);
  await expect((await recent(page)).rows).toHaveCount(2);
});
test("the app works where the browser stores nothing", async ({ page }) => {
  await page.addInitScript(() =>
    Object.defineProperty(window, "indexedDB", {
      get() {
        throw new DOMException("Denied", "SecurityError");
      },
    }),
  );
  await load(page, days);
  await expect(page).toHaveTitle(/Midway/);
  await expect(page.getByRole("alert")).toHaveText(/could not save/);
});
