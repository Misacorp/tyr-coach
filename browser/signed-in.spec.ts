import AxeBuilder from "@axe-core/playwright";
import { expect, type Locator, type Page, test } from "@playwright/test";
import { mockNow, mockPort } from "../playwright.config";
import { example } from "../src/example";
// Somebody signed in, with the real server behind the page. See docs/mock.md.
test.use({ baseURL: "http://127.0.0.1:" + mockPort });
async function enter(page: Page, as: string) {
  await page.clock.setFixedTime(mockNow);
  await page.goto("/sign-in?as=" + as);
}
const clean = async (page: Page) =>
  expect(
    (await new AxeBuilder({ page }).analyze()).violations.map((x) => x.id),
  ).toEqual([]);

test("the whole way in, and out again", async ({ page }) => {
  await page.clock.setFixedTime(mockNow);
  await page.goto("/");
  await page.getByRole("link", { name: "Sign in with Discord" }).click();
  await page.getByRole("link", { name: /^Somebody new/ }).click();
  await page.getByRole("searchbox").fill("bea");
  await page.getByRole("button", { name: /^Bea/ }).click();
  await page.getByRole("link", { name: "Recent matches" }).first().click();
  const view = page.getByRole("region", { name: "Recent matches" });
  await expect(view.getByRole("listitem")).toHaveCount(2);
  await page.getByRole("link", { name: "Settings" }).click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(
    page.getByRole("link", { name: "Sign in with Discord" }),
  ).toBeVisible();
  // The server has forgotten this browser too.
  expect((await page.request.get("/mine")).status()).toBe(401);
});
test("older matches, reports and insights come from the server", async ({
  page,
}) => {
  await enter(page, "ada");
  await expect(
    page.getByRole("region", { name: "Report", exact: true }),
  ).toBeVisible();
  await expect(page.getByText("Action replay")).toBeVisible();
  await page.getByRole("button", { name: /this match\?$/ }).click();
  await page.getByRole("textbox").fill("Hold the ridge.");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText(/^Sent/)).toBeVisible();
  await page.keyboard.press("Escape");
  await page.reload();
  await page.getByRole("link", { name: "Settings" }).click();
  await expect(page.getByText("Hold the ridge.")).toBeVisible();
  await page.goto("/#/patterns");
  await expect(page.getByRole("toolbar", { name: "Trade" })).toBeVisible();
  await clean(page);
  // However many matches there are, each mark stays above its place.
  const fall = page.getByRole("toolbar", { name: "Survival" });
  for (const width of [1280, 1024, 390]) {
    await page.setViewportSize({ width, height: 720 });
    // Both at once, because the page is still moving after a new size.
    const [marks, outside] = await fall.getByRole("list").evaluate((list) => {
      const box = list.getBoundingClientRect();
      const all = [...list.querySelectorAll("a")].map((a) =>
        a.getBoundingClientRect(),
      );
      const out = all.filter(
        (r) => r.top < box.top - 1 || r.bottom > box.bottom,
      );
      return [all.length, out.length];
    });
    expect(marks).toBeGreaterThan(40);
    expect(outside).toBe(0);
  }
});

test("every start from one side of a map plays at once", async ({ page }) => {
  // Whoever wants less motion sees the end at once.
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await enter(page, "ada");
  await page.goto("/#/openings?map=Ravine&from=south");
  const view = page.getByRole("region", { name: "Openings", exact: true });
  const runs = view.getByRole("region", { name: /runs$/ });
  const rows = runs.getByRole("listitem");
  await expect(rows.first()).toBeVisible();
  const all = await rows.count();
  expect(all).toBeGreaterThan(3);
  const map = view.getByRole("img", { name: "Every opening on the map" });
  await expect(map.locator("[data-run]")).toHaveCount(all);
  // Nobody knows the winner before the last run is over.
  await expect(runs.getByText(/Best run|Lasted longest/)).toHaveCount(0);
  await view.getByRole("slider").press("End");
  await expect(rows.first()).toContainText(/Best run|Lasted longest/);
  // Pressing a row leaves only its route.
  await rows.nth(1).getByRole("button").click();
  await expect(rows.nth(1).getByRole("button")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await clean(page);

  // The tank is the only filter, so it stands in the open.
  await view.getByRole("button", { name: "All tanks Tank" }).click();
  const tanks = page.getByRole("listbox", { name: "Tank" });
  await clean(page);
  await tanks.getByRole("option").nth(1).click();
  await expect(page).toHaveURL(/tank=/);
  await expect(rows.first()).toBeVisible();
  // One button goes from side to side, and keeps the tank.
  await view.getByRole("button", { name: /^South/ }).click();
  await expect(page).toHaveURL(/tank=.*from=north/);
  await view.getByRole("button", { name: /^North/ }).click();
  await expect(page).toHaveURL(/tank=.*from=south/);
  await expect(view.getByRole("button", { name: /^South/ })).toBeVisible();
  // By keyboard: it starts at the chosen map and side, and Escape keeps them.
  const picker = view.getByRole("button", { name: /^[A-Z].* Map$/ });
  await picker.focus();
  await page.keyboard.press("Enter");
  const maps = page.getByRole("dialog", { name: "Map" });
  await expect(
    maps.getByRole("button", { name: "Ravine, south" }),
  ).toBeFocused();
  await clean(page);
  await page.keyboard.press("Escape");
  await expect(maps).toHaveCount(0);
  await expect(picker).toBeFocused();
  await expect(page).toHaveURL(/map=Ravine&from=south/);
  await page.keyboard.press("Enter");
  await expect(
    maps.getByRole("button", { name: "Ravine, south" }),
  ).toBeFocused();
  // Space chooses, and does not play or pause.
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("Space");
  await expect(maps).toHaveCount(0);
  await expect(page).toHaveURL(/tank=.*map=Ravine&from=north/);
  // One press chooses another map and its side. Its tanks are others.
  await picker.click();
  await maps.getByRole("button", { name: "Scorch, north" }).click();
  await expect(page).toHaveURL(/openings\?map=Scorch&from=north$/);
  await expect(picker).toHaveText("Scorch");
  await expect(picker.locator("img")).toBeVisible();
  // The name alone means the south, also for the map that is open.
  await picker.click();
  await maps.getByRole("button", { name: "Scorch", exact: true }).click();
  await expect(maps).toHaveCount(0);
  await expect(page).toHaveURL(/openings\?map=Scorch&from=south$/);
  await picker.click();
  await maps.getByRole("button", { name: "Ravine", exact: true }).click();
  await expect(page).toHaveURL(/openings\?map=Ravine&from=south$/);
  // No tank touches the edge of its tile, and the icon for all is no bigger.
  await view.getByRole("button", { name: "All tanks Tank" }).click();
  await expect(tanks).toBeVisible();
  const [icon, ...room] = await tanks.getByRole("option").evaluateAll((all) =>
    all.map((tile) => {
      const inside = tile.firstElementChild!;
      const style = getComputedStyle(inside);
      return inside.matches("img")
        ? Math.min(
            parseFloat(style.paddingLeft),
            parseFloat(style.paddingRight),
            parseFloat(style.paddingTop),
          )
        : inside.getBoundingClientRect().height;
    }),
  );
  expect(icon).toBeLessThanOrEqual(24);
  expect(room.length).toBeGreaterThan(1);
  expect(Math.min(...room)).toBeGreaterThanOrEqual(4);
  await page.keyboard.press("Escape");
  for (const [width, height] of [
    [1280, 720],
    [1024, 600],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height });
    // The page still moves right after a new size. A phone may scroll down.
    const past = () =>
      page.evaluate(() => {
        const { scrollHeight, scrollWidth } = document.documentElement;
        const down = innerWidth > 600 ? scrollHeight - innerHeight : 0;
        return [scrollWidth - innerWidth, down];
      });
    await expect.poll(past).toEqual([0, 0]);
  }
  await clean(page);
});
test("the title has one place on every page", async ({ page }) => {
  await enter(page, "ada");
  for (const [width, height] of [
    [1280, 720],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height });
    const places = new Set<string>();
    for (const name of ["matches", "patterns", "openings", "settings"]) {
      await page.goto("/#/" + name);
      const title = page.getByRole("main").getByRole("heading", { level: 2 });
      await expect(title.first()).toHaveText(
        new RegExp(name === "matches" ? "Recent" : name, "i"),
      );
      const place = () =>
        title.first().evaluate((x) => {
          const { x: left, y, height } = x.getBoundingClientRect();
          return [left, Math.round(y + height / 2)].join(" ");
        });
      // Groups move while they appear.
      await expect
        .poll(async () => (await place()) === (await place()))
        .toBe(true);
      places.add(await place());
    }
    expect([...places]).toHaveLength(1);
  }
});
test("chosen filters leave the title of a phone its line", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await enter(page, "ada");
  await page.goto("/#/matches?tank=Maul&since=month");
  const view = page.getByRole("region", { name: "Recent matches" });
  const title = view.getByRole("heading", { level: 2 });
  const chip = view.getByRole("button", { name: "Remove filter: This month" });
  await expect(chip).toBeVisible();
  const [above, below] = [await title.boundingBox(), await chip.boundingBox()];
  expect(below!.y).toBeGreaterThanOrEqual(above!.y + above!.height);
});
test("a phone has title, map, side and tank in one line", async ({ page }) => {
  await enter(page, "ada");
  // The longest name of a map, and a tank that is chosen.
  await page.goto("/#/openings?map=Wind+Valley&from=south&tank=Maul");
  const line = page.getByRole("main").locator("header").first();
  const parts = [
    line.getByRole("heading", { name: "Openings" }),
    line.getByRole("button", { name: /^[A-Z].* Map$/ }),
    line.getByRole("button", { name: /^South/ }),
    line.getByRole("button", { name: "Maul Tank" }),
  ];
  for (const width of [320, 360, 390, 600]) {
    await page.setViewportSize({ width, height: 700 });
    const middles = () =>
      Promise.all(
        parts.map(async (part) => {
          const { y, height } = (await part.boundingBox())!;
          return Math.round(y + height / 2);
        }),
      );
    await expect
      .poll(async () => new Set(await middles()).size, "" + width)
      .toBe(1);
    // A wide font may cut the name of the map, but not to a few letters.
    expect(
      await parts[1]
        .locator("span")
        .first()
        .evaluate((x) => x.clientWidth / x.scrollWidth),
      "" + width,
    ).toBeGreaterThan(0.3);
    // The list fits as well, with every button in it.
    await parts[1].click();
    const box = page.getByRole("dialog", { name: "Map" });
    await expect(box).toBeVisible();
    await expect
      .poll(() => box.evaluate((x) => x.scrollWidth - x.clientWidth))
      .toBe(0);
    await page.keyboard.press("Escape");
    await expect(box).toHaveCount(0);
  }
});
test("the bushes of the other team are a layer over the openings", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const broken: string[] = [];
  page.on("pageerror", (e) => broken.push(e.message));
  await enter(page, "ada");
  await page.goto("/#/openings?map=Ravine&from=south");
  const view = page.getByRole("region", { name: "Openings", exact: true });
  const rings = view.getByRole("button", {
    name: /^Enemies hide here in \d+% of/,
  });
  const runs = view.locator("[data-run]");
  // Both are on the same map from the start.
  await expect(rings.first()).toBeVisible();
  await expect(runs.first()).toBeAttached();
  const layers = view.getByRole("button", { name: "Show on the map" });
  await layers.click();
  await view.getByRole("button", { name: "Your runs" }).click();
  await expect(runs).toHaveCount(0);
  await view.getByRole("button", { name: "Your runs" }).click();
  await view.getByRole("button", { name: "Their bushes" }).click();
  await expect(rings).toHaveCount(0);
  await view.getByRole("button", { name: "Their bushes" }).click();
  await page.keyboard.press("Escape");
  await expect(layers).toBeFocused();

  // A pointer alone opens nothing. A press opens the bush beside the map.
  const side = view.getByRole("region", { name: /^Enemies hide here/ });
  await rings.first().hover();
  await expect(side).toHaveCount(0);
  // The title of both panels looks the same and stands at the same spot.
  const look = () =>
    view.locator("section header h3").evaluate((h) => {
      const { font, color } = getComputedStyle(h);
      const { x, y, height } = h.getBoundingClientRect();
      return [font, color, x, y, height].join();
    });
  const before = await look();
  await rings.first().click();
  await expect(side.getByText(/% chance$/)).toBeVisible();
  expect(await look()).toBe(before);
  // Always all three, because one alone says nothing.
  const key = side.getByRole("list");
  await expect(key.getByRole("listitem")).toHaveText([
    "Light",
    "Medium",
    "Heavy",
  ]);
  await clean(page);
  // Its playhead is the clock of the page.
  const head = side.getByRole("slider", { name: "Time in the opening" });
  await head.press("Home");
  await expect(side.getByText("Nobody so far")).toBeVisible();
  await expect(view.getByText("0:00", { exact: true })).toHaveCount(2);
  await head.press("End");
  await expect(view.getByText("2:30", { exact: true })).toHaveCount(2);

  // The distance is only there for a chosen tank, and the bush stays open.
  await view.getByRole("button", { name: "All tanks Tank" }).click();
  await page.getByRole("option").nth(1).click();
  await expect(key.getByRole("listitem").last()).toHaveText(/^\d+ m$/);
  await expect(key.getByRole("img")).toBeVisible();
  await expect(view.getByText("2:30", { exact: true })).toHaveCount(2);
  // Closing leads back to the runs, and the keyboard to the ring.
  await side.getByRole("button", { name: "Close" }).click();
  await expect(side).toHaveCount(0);
  await expect(rings.first()).toBeFocused();
  await expect(view.getByRole("region", { name: /runs?$/ })).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(side).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(side).toHaveCount(0);
  // A press on another bush opens that one, and one beside them all closes it.
  await rings.first().click();
  await rings.nth(1).click();
  await expect(side).toBeVisible();
  await view
    .getByRole("img", { name: "Every opening on the map" })
    .click({ position: { x: 10, y: 200 } });
  await expect(side).toHaveCount(0);

  // Nobody knows the bushes of a map without a picture.
  await page.goto("/#/openings?map=Dunes");
  await layers.click();
  await expect(view.getByText(/^Nobody knows/)).toBeVisible();
  for (const [width, height] of [
    [1024, 600],
    [390, 844],
    [320, 568],
  ]) {
    await page.setViewportSize({ width, height });
    await page.goto("/#/openings?map=Ravine&from=south");
    await rings.first().click();
    await expect(side).toBeVisible();
    await expect
      .poll(() =>
        page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
      )
      .toBe(0);
    // The map does not cover the graph.
    await expect
      .poll(() =>
        side.getByRole("group").evaluate((x) => {
          const { x: left, y, width, height } = x.getBoundingClientRect();
          return x.contains(
            document.elementFromPoint(left + width / 3, y + height / 2),
          );
        }),
      )
      .toBe(true);
    await page.screenshot({ path: "test-results/bushes-" + width + ".png" });
    await side.getByRole("button", { name: "Close" }).click();
    // Bushes close together do not cover each other.
    for (const ring of await rings.all()) {
      await ring.click();
      await expect(ring).toHaveAttribute("aria-pressed", "true");
    }
  }
  expect(broken).toEqual([]);
});
test("the stats compare the tanks of a player", async ({ page }) => {
  await enter(page, "ada");
  await page.goto("/#/patterns");
  const table = page.getByRole("table", { name: "Stats" });
  const rows = table.locator("tbody tr");
  await expect(rows.first()).toBeVisible();
  const answer = page.getByRole("heading", { name: /^You / }).first();
  await expect(answer).toHaveText(/^You deal the most damage in \w+$/);
  await expect(table.locator("[aria-sort]")).toHaveText("Damage");
  // Each header shows that it sorts.
  const signs = table.locator("thead svg");
  await expect(signs).toHaveCount(6);
  for (const sign of await signs.all()) await expect(sign).toBeVisible();
  // The answer names the tank at the top, whatever sorts them.
  for (const [name, words] of [
    ["Alive", /^You stay alive the longest in/],
    ["Blocked", /^You block the most damage in/],
  ] as const) {
    await table.getByRole("button", { name }).click();
    await expect(answer).toHaveText(words);
    const tank = (await answer.textContent())!.split(" ").at(-1)!;
    await expect(rows.first()).toContainText(tank);
  }
  // A second press turns the order around, and the answer stays.
  const said = await answer.textContent();
  const names = () => rows.locator("th span").allTextContents();
  const down = await names();
  await table.getByRole("button", { name: "Blocked" }).click();
  const sort = table.locator("[aria-sort]");
  await expect(sort).toHaveAttribute("aria-sort", "ascending");
  expect(await names()).toEqual([...down].reverse());
  await expect(answer).toHaveText(said!);
  await table.getByRole("button", { name: "Tank" }).click();
  await expect(sort).toHaveText("Tank");
  expect(await names()).toEqual([...down].sort());
  await table.getByRole("button", { name: "Damage" }).click();
  await expect(sort).toHaveAttribute("aria-sort", "descending");
  await clean(page);
  // The filter for a tank marks its row, and the others stay.
  const all = await rows.count();
  await page.goto("/#/patterns?tank=Maul");
  await expect(rows.nth(1)).toBeVisible();
  expect(await rows.count()).toBeGreaterThanOrEqual(all);
  for (const width of [1280, 1024, 600, 390, 320]) {
    await page.setViewportSize({ width, height: 800 });
    await expect(rows.first().getByRole("cell")).toHaveCount(
      width > 600 ? 5 : 1,
    );
    await expect
      .poll(() =>
        page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
      )
      .toBe(0);
    await page.screenshot({ path: "test-results/stats-" + width + ".png" });
  }
  await page
    .getByRole("toolbar", { name: "Sort by" })
    .getByRole("button", { name: "Wins" })
    .click();
  await page
    .getByRole("button", { name: "Wins, highest first" })
    .press("Enter");
  await expect(
    page.getByRole("button", { name: "Wins, lowest first" }),
  ).toBeFocused();
  await expect(rows.first().getByRole("cell")).toHaveText(/%|—/);
  await clean(page);
});
test("a match leads to the openings from its side", async ({ page }) => {
  await enter(page, "ada");
  await page.getByRole("link", { name: "Recent matches" }).first().click();
  // The newest match is on a map without a picture.
  await page
    .getByRole("link", { name: /^Report: .* on Ravine/ })
    .first()
    .click();
  await page.getByRole("link", { name: /^Compare your openings/ }).click();
  await expect(page).toHaveURL(/openings\?map=Ravine&from=\w+&match=\d+$/);
  const runs = page.getByRole("region", { name: /runs?$/ });
  await expect(runs.getByText("This match")).toHaveCount(1);
  await runs
    .getByRole("link", { name: /^Replay: / })
    .first()
    .click();
  await expect(
    page.getByRole("img", { name: "Replay positions in metres" }),
  ).toBeVisible();
  await page.goBack();
  await expect(runs.getByText("This match")).toHaveCount(1);
});

/** Counts how often the page asks the server for matches. */
function asking(page: Page) {
  const asked: URLSearchParams[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.pathname === "/mine") asked.push(url.searchParams);
  });
  return asked;
}
test("filters wait behind a button, show pictures and ask the server once", async ({
  page,
}) => {
  await enter(page, "ada");
  const asked = asking(page);
  await page.getByRole("link", { name: "Recent matches" }).first().click();
  const view = page.getByRole("region", { name: "Recent matches" });
  const rows = view.getByRole("listitem");
  await expect(rows).toHaveCount(20);
  const filter = view.getByRole("button", { name: "Filter", exact: true });
  const panel = view.getByRole("region", { name: "Filter" });
  await expect(panel).toHaveCount(0);
  await filter.click();
  await expect(filter).toHaveAttribute("aria-expanded", "true");
  // Every tank has a picture, and every map except Dunes.
  const pictures = panel.getByRole("button").locator("img");
  await expect(pictures).toHaveCount(5 + 6);
  for (const picture of await pictures.all())
    expect(
      await picture.evaluate((img: HTMLImageElement) => img.naturalWidth),
    ).toBeGreaterThan(0);
  await panel.getByRole("button", { name: "Tempest" }).click();
  await expect(page).toHaveURL(/#\/matches\?tank=Tempest$/);
  await expect(rows.filter({ hasNotText: "Tempest on" })).toHaveCount(0);
  const many = await rows.count();
  await panel.getByRole("button", { name: "This week" }).click();
  await expect(rows.filter({ hasNotText: "Tempest on" })).toHaveCount(0);
  // The address changes first, and then the list.
  await expect.poll(() => rows.count()).toBeLessThan(many);
  await expect(rows.first()).toBeVisible();
  await clean(page);
  // Each kind is one stop for the keyboard, with arrow keys inside.
  await panel.getByRole("button", { name: "Maul" }).focus();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/tank=Helio/);
  // Shut, only what was chosen stays, and can be taken off.
  await filter.click();
  await expect(panel).toHaveCount(0);
  await view.getByRole("button", { name: "Remove filter: Helio" }).click();
  await view.getByRole("button", { name: "Remove filter: This week" }).click();
  await expect(page).toHaveURL(/#\/matches$/);
  // All of that together was one question.
  expect(asked.filter((query) => query.has("most"))).toHaveLength(1);
});
test("a time asks only for the matches since then", async ({ page }) => {
  await enter(page, "ada");
  const asked = asking(page);
  // The first page reaches back further than this week, so it costs nothing.
  await page.goto("/#/matches?since=week");
  const view = page.getByRole("region", { name: "Recent matches" });
  await expect(view.getByRole("listitem").first()).toBeVisible();
  await expect(view.getByText(/Loading/)).toHaveCount(0);
  expect(asked).toHaveLength(0);
  // Nothing fits, and that is no reason to look further.
  await page.goto("/#/matches?since=today&map=Nowhere");
  await expect(view.getByText(/No matches fit/)).toBeVisible();
  expect(asked).toHaveLength(0);
});
test("a hostile text is shown as text", async ({ page }) => {
  let ran = false;
  page.on("dialog", (dialog) => {
    ran = true;
    return dialog.dismiss();
  });
  // Another subject than the test above, which may run at the same time.
  await enter(page, "ada");
  await page.getByRole("button", { name: /this match\?$/ }).click();
  await page.getByRole("button", { name: "Teammates" }).click();
  const text =
    "<img src=x onerror=alert(1)><script>alert(1)</script>'); DROP TABLE insights; --";
  await page.getByRole("textbox").fill(text);
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText(/^Sent/)).toBeVisible();
  await page.reload();
  await page.getByRole("link", { name: "Settings" }).click();
  await expect(page.getByText(text)).toBeVisible();
  await expect(page.locator("img[src=x]")).toHaveCount(0);
  expect(ran).toBe(false);
});
test("friends see how their session goes", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 600 });
  await enter(page, "ada");
  const report = page.getByRole("region", { name: "Report", exact: true });
  await expect(page.getByText("Action replay")).toBeVisible();
  // It still fits a small panel in Discord.
  expect(
    await page.evaluate(
      () => document.documentElement.scrollHeight - window.innerHeight,
    ),
  ).toBeLessThanOrEqual(0);
  // In this low window the cards are tickets.
  const cards = report
    .getByRole("list", { name: "What friends did in this match" })
    .locator("[data-card]");
  const height = async () => (await cards.first().boundingBox())!.height;
  expect(await height()).toBeLessThan(190);
  await clean(page);
  await page.screenshot({ path: "test-results/home-tickets.png" });
  await page.setViewportSize({ width: 1600, height: 900 });
  await expect.poll(height).toBeGreaterThan(200);
  await page.screenshot({ path: "test-results/home-cards.png" });
  await page.setViewportSize({ width: 1024, height: 600 });
  await expect(report.getByText("4 matches this session")).toBeVisible();
  // Any of them leads to the session, for the keyboard too.
  await cards.last().getByRole("button").focus();
  await page.keyboard.press("Enter");
  const box = page.getByRole("dialog", { name: "This session" });
  const rows = box.getByRole("row");
  // The heads, the player and two friends.
  await expect(rows).toHaveCount(4);
  await expect(
    rows.filter({ hasText: "Kit" }).getByRole("cell").first(),
  ).toHaveText("2");
  // What a column means waits behind its head, for the keyboard too.
  // A pointer that arrives while the drawer still opens can be missed.
  await expect(async () => {
    await rows.last().hover();
    await box.getByRole("button", { name: "Damage" }).hover();
    await expect(page.getByRole("tooltip")).toHaveText(
      "Average damage a match",
      { timeout: 1000 },
    );
  }).toPass({ timeout: 5000 });
  await expect(rows.filter({ hasText: "You" })).toContainText(/\d of 4/);
  // Each friend is known for one thing.
  const known = box.getByRole("list", {
    name: "What each friend is known for",
  });
  expect(await known.getByRole("listitem").count()).toBeGreaterThan(0);
  const top = async (x: Locator) => (await x.boundingBox())!.y;
  expect(await top(known)).toBeLessThan(await top(rows.first()));
  // The best moment plays beside it, all of it in view, and leads to its match.
  await expect(box.getByText(/^[\d,]+ damage in \d+ seconds?/)).toBeVisible();
  await expect(box.getByText("Best moment together")).toBeVisible();
  await expect(
    box.getByRole("button", { name: /^(Pause|Play)$/ }),
  ).toBeInViewport({
    ratio: 1,
  });
  await expect(
    box.getByRole("link", { name: "View full replay" }),
  ).toBeInViewport({ ratio: 1 });
  await clean(page);
  await page.screenshot({ path: "test-results/session.png" });
  // The first press takes away what explains, the next one the drawer.
  await page.keyboard.press("Escape");
  await expect(page.getByRole("tooltip")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(box).toHaveCount(0);
});

test("cards of friends say what they count in every window", async ({
  page,
}) => {
  await enter(page, "ada");
  // The one before the last match has three of them.
  await page.getByRole("link", { name: "Previous match" }).click();
  const cards = page.locator("main [data-card]");
  await expect(cards).toHaveCount(3);
  await expect(page.getByText("Action replay")).toBeVisible();
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [600, 900],
    [768, 1024],
    [844, 390],
    [900, 500],
    [1024, 600],
    [1280, 720],
    [1920, 1080],
  ]) {
    await page.setViewportSize({ width, height });
    const found = await cards.evaluateAll((all) =>
      all.map((card) => {
        const box = card.getBoundingClientRect();
        const cut = [...card.querySelectorAll("b, strong, p")]
          .filter((x) => {
            const own = x.getBoundingClientRect();
            return (
              !own.height ||
              own.top < box.top ||
              own.bottom > box.bottom ||
              // A long name may end in dots, as everywhere.
              (x.tagName !== "B" && x.scrollWidth > x.clientWidth)
            );
          })
          .map((x) => x.textContent);
        return { cut, height: box.height };
      }),
    );
    expect(
      found.flatMap((x) => x.cut),
      width + "x" + height,
    ).toEqual([]);
    // One column scrolls anyway, so nothing there is smaller than a card.
    if (width <= 844)
      expect(Math.min(...found.map((x) => x.height))).toBeGreaterThan(190);
    // The page still moves right after a new size.
    await expect
      .poll(
        () =>
          page.evaluate(
            () => document.documentElement.scrollWidth - innerWidth,
          ),
        width + "x" + height,
      )
      .toBe(0);
    await cards.first().scrollIntoViewIfNeeded();
    await page.screenshot({ path: "test-results/cards-" + width + ".png" });
  }
  // On a phone the third one waits at the side, for the keyboard too.
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(cards.last()).not.toBeInViewport({ ratio: 1 });
  await cards.nth(1).getByRole("button").focus();
  await page.keyboard.press("Tab");
  await expect(cards.last().getByRole("button")).toBeFocused();
  await expect(cards.last()).toBeInViewport({ ratio: 1 });
  await clean(page);
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("dialog", { name: "This session" }),
  ).toBeVisible();
});

test("the cards of friends are dealt once, and lie face up after it", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.setViewportSize({ width: 1024, height: 600 });
  await enter(page, "ada");
  await page
    .getByRole("region", { name: "Report", exact: true })
    .locator("[data-card]")
    .first()
    .click();
  const cards = page
    .getByRole("dialog")
    .getByRole("list", { name: "What each friend is known for" })
    .locator("[data-card]");
  await expect(cards.first()).toBeAttached();
  const turned = () =>
    cards.evaluateAll((all) =>
      all.map((x) => new DOMMatrix(getComputedStyle(x).transform).m11 < 0),
    );
  expect((await turned()).every(Boolean)).toBe(true);
  await expect.poll(turned).not.toContain(true);
  await expect
    .poll(() => cards.evaluateAll((x) => x.flatMap((y) => y.getAnimations())))
    .toHaveLength(0);
  // They have pictures of a map, if there is one, and of a tank. All words fit.
  await expect(cards.first().locator("img")).toHaveCount(2);
  for (const card of await cards.all()) {
    await expect(card.locator("img").last()).toBeVisible();
    expect(
      await card.locator("p, h3").evaluateAll((all) =>
        all.every((x) => {
          const box = x.closest("[data-card]")!.getBoundingClientRect();
          const own = x.getBoundingClientRect();
          return own.top >= box.top && own.bottom <= box.bottom;
        }),
      ),
    ).toBe(true);
  }
  // It leans toward the pointer, and lies down again.
  await cards.first().hover({ position: { x: 5, y: 5 } });
  await expect.poll(() => cards.first().getAttribute("style")).toContain("rot");
  await page.mouse.move(900, 20);
  await expect
    .poll(() => cards.first().evaluate((x) => x.style.transform))
    .toBe("");
  // A press anywhere on a card opens the match that it is about.
  const watch = cards.first().getByRole("link", { name: /^Watch the match: / });
  const address = await watch.getAttribute("href");
  expect(address).toMatch(/^#\/match\/\d+\/replay/);
  await cards.first().click({ position: { x: 60, y: 150 } });
  await expect(page).toHaveURL((url) => url.hash === address);
});

test("only the replay in the open drawer plays", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await enter(page, "ada");
  const times = page.getByText(/^\d+:\d\d$/);
  const home = page.locator("main").locator(times).last();
  await page.locator("main [data-card]").first().click();
  const drawer = page.getByRole("dialog").locator(times).last();
  await expect(drawer).toBeVisible();
  const [under, over] = [await home.textContent(), await drawer.textContent()];
  await expect(drawer).not.toHaveText(over!, { timeout: 4000 });
  await expect(home).toHaveText(under!);
  await page.keyboard.press("Escape");
  await expect(home).not.toHaveText(under!, { timeout: 4000 });
});

// A friend of the owner was stuck here on 31 December 2026: he had to be
// somebody, was not in the list, and his own replays did not change that.
test("somebody whom no recording knows can use the app", async ({ page }) => {
  await enter(page, "new");
  await page.getByRole("button", { name: /^Ada/ }).click();
  const settings = page.getByRole("link", { name: "Settings" });
  await settings.click();
  const change = page.getByRole("button", { name: "Change player" });
  await change.click();
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByText("Ada", { exact: true })).toBeVisible();
  await change.click();
  await page.getByRole("searchbox").fill("sub");
  await expect(page.getByText(/^No player here/)).toBeVisible();
  const away = page.getByRole("button", { name: "My name is not here" });
  await clean(page);
  await page.screenshot({ path: "test-results/not-here.png" });
  await away.click();

  // Nothing of the other player is left.
  const none = page.getByRole("region", { name: "No matches yet" });
  await expect(none).toContainText("when you send your own replays");
  await clean(page);
  await page.screenshot({ path: "test-results/nobody.png" });
  await page.locator("input[type=file]").setInputFiles({
    name: "own.json",
    mimeType: "application/json",
    buffer: Buffer.from(
      JSON.stringify({
        version: 2,
        matches: [{ ...example, played: "2026-12-01T10:00:00" }],
      }),
    ),
  });
  await expect(
    page.getByRole("region", { name: "Report", exact: true }),
  ).toBeVisible();
  await page.reload();
  await page.getByRole("link", { name: "Recent matches" }).first().click();
  const view = page.getByRole("region", { name: "Recent matches" });
  await expect(view.getByRole("listitem")).toHaveCount(1);
  // Pages that ask the server for older matches have nothing to ask for.
  await page.goto("/#/patterns");
  await expect(page.getByRole("heading", { name: "Patterns" })).toHaveCount(2);
  await expect(page.getByRole("alert")).toHaveCount(0);

  await settings.click();
  await expect(page.getByText("Not chosen yet")).toBeVisible();
  await expect(page.getByText(/stays in this browser/)).toBeVisible();
  await expect(away).toHaveCount(0);
  await expect(page.getByText("Your insights")).toHaveCount(0);
  await clean(page);
  await page.screenshot({ path: "test-results/settings-nobody.png" });
  // Too few matches for the first list.
  await page.getByRole("searchbox").fill("bea");
  await page.getByRole("button", { name: /^Bea/ }).click();
  await expect(
    page.getByRole("region", { name: "Report", exact: true }),
  ).toBeVisible();
  await settings.click();
  await expect(page.getByText("Bea", { exact: true })).toBeVisible();
});
test("a new visit asks again who somebody is", async ({ page, context }) => {
  await enter(page, "new");
  const ask = "Which player are you?";
  await page.getByRole("button", { name: "My name is not here" }).click();
  await expect(page.getByRole("link", { name: "Settings" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("link", { name: "Settings" })).toBeVisible();
  const later = await context.newPage();
  await later.goto("/");
  await expect(later.getByRole("heading", { name: ask })).toBeVisible();
  // Nor does the next person in this tab inherit the answer.
  await page.getByRole("link", { name: "Settings" }).click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(
    page.getByRole("link", { name: "Sign in with Discord" }),
  ).toBeVisible();
  await enter(page, "new");
  await expect(page.getByRole("heading", { name: ask })).toBeVisible();
});
