import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { mockNow, mockPort } from "../playwright.config";
// Getting an upload link, with the real server behind the page.
test.use({
  baseURL: "http://127.0.0.1:" + mockPort,
  permissions: ["clipboard-read", "clipboard-write"],
});
const clean = async (page: Page) =>
  expect(
    (await new AxeBuilder({ page }).analyze()).violations.map((x) => x.id),
  ).toEqual([]);
const invite = /^https:\/\/127\.0\.0\.1:\d+\/#[0-9a-f-]{39}$/;

test("somebody new comes with the join link and leaves with their own", async ({
  page,
}) => {
  await page.clock.setFixedTime(mockNow);
  await page.goto("/#join=made-up-code");
  // Not left where somebody could copy it.
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByText(/^Sign in first/)).toBeVisible();
  await page.getByRole("link", { name: "Sign in with Discord" }).click();
  await page.getByRole("link", { name: /^Somebody new/ }).click();
  await expect(
    page.getByRole("heading", { name: "Send your replays" }),
  ).toBeVisible();
  const get = page.getByRole("button", { name: "Get my upload link" });
  await expect(get).toBeDisabled();
  await page.getByLabel("Your exact name in the game").fill("Fay");
  await clean(page);
  await page.screenshot({ path: "test-results/join.png" });
  await get.click();
  const link = page.getByLabel("Your upload link");
  await expect(link).toHaveValue(invite);
  // What it is for was said before.
  await expect(page.getByText(/^A small Windows program/)).toHaveCount(0);
  // Steps come first, and all of it is in view without scrolling.
  await expect(page.getByRole("listitem")).toHaveText([
    /^Turn on replays/,
    /^Install the uploader/,
    /^Connect it/,
  ]);
  await expect(
    page.getByRole("button", { name: "Open Tyr Coach" }),
  ).toBeInViewport({ ratio: 1 });
  // It would be lost if this left the page.
  await expect(page.getByRole("link", { name: "Download it" })).toHaveAttribute(
    "target",
    "_blank",
  );
  await page.getByRole("button", { name: "Copy" }).click();
  await expect(page.getByRole("button", { name: "Copied" })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    await link.inputValue(),
  );
  await clean(page);
  await page.screenshot({ path: "test-results/join-link.png" });
  const copy = page.getByRole("button", { name: "Copied" });
  const beside = async () =>
    (await copy.boundingBox())!.x > (await link.boundingBox())!.x + 100;
  expect(await beside()).toBe(true);
  // An uploader uses the link, and the light turns green by itself.
  const light = page.getByRole("status");
  await expect(light).toHaveText(/^Setup pending/);
  const key = (await link.inputValue()).split("#")[1];
  const answer = await page.request.post(
    "/replays/" + "c".repeat(64) + "?size=9",
    { headers: { authorization: "Bearer " + key } },
  );
  expect(answer.status()).toBe(200);
  await page.evaluate(() =>
    document.dispatchEvent(new Event("visibilitychange")),
  );
  await expect(light).toHaveText(/^It works/);
  // It lines up with the steps, and the way on is beside it.
  const left = async (what: typeof light) => (await what.boundingBox())!.x;
  const open = page.getByRole("button", { name: "Open Tyr Coach" });
  expect(await left(light)).toBe(
    await left(page.getByRole("listitem").first()),
  );
  expect(await left(open)).toBeGreaterThan((await left(light)) + 100);
  await clean(page);
  await page.screenshot({ path: "test-results/join-works.png" });
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 720 });
    expect(await beside()).toBe(false);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      ),
    ).toBeLessThanOrEqual(0);
  }
  await page.screenshot({
    path: "test-results/join-phone.png",
    fullPage: true,
  });
  await page.getByRole("button", { name: "Open Tyr Coach" }).click();
  // The first replay will say who this is, so nobody asks.
  await expect(page.getByText(/^Your first match appears here/)).toBeVisible();
  await expect(light).toHaveText(/^It works/);
  await clean(page);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.screenshot({ path: "test-results/first-soon.png" });
  // Then the app goes on by itself.
  const status = await page.evaluate(async () => {
    const [ada] = await (await fetch("/players?name=ada")).json();
    return (await fetch("/player/" + ada.id, { method: "PUT" })).status;
  });
  expect(status).toBe(204);
  await page.evaluate(() =>
    document.dispatchEvent(new Event("visibilitychange")),
  );
  await expect(
    page.getByRole("region", { name: "Report", exact: true }),
  ).toBeVisible();
});

test("a join link that was replaced says so", async ({ page }) => {
  await page.clock.setFixedTime(mockNow);
  await page.goto("/sign-in?as=bea");
  await expect(page.getByRole("link", { name: "Settings" })).toBeVisible();
  // In the same tab, where the app is open already.
  await page.goto("/#join=an-older-code");
  await expect(page.getByLabel("Your exact name in the game")).toHaveValue(
    "Bea",
  );
  await page.getByRole("button", { name: "Get my upload link" }).click();
  await expect(page.getByRole("alert")).toHaveText(/does not work any more/);
  await page.getByRole("button", { name: "Not now" }).click();
  await expect(page.getByRole("link", { name: "Settings" })).toBeVisible();
});

test("the settings say whether the link works, and replace it", async ({
  page,
}) => {
  await page.clock.setFixedTime(mockNow);
  await page.goto("/sign-in?as=ada");
  const asked = page.waitForResponse("**/uploads");
  await page.getByRole("link", { name: "Settings" }).click();
  await (await asked).finished();
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
  await expect(page.getByText("Your uploads")).toHaveCount(0);
  await page.goto("/#join=made-up-code");
  await page.getByRole("button", { name: "Get my upload link" }).click();
  const link = page.getByLabel("Your upload link");
  const first = await link.inputValue();
  await page.getByRole("button", { name: "Open Tyr Coach" }).click();
  await page.getByRole("link", { name: "Settings" }).click();
  const light = page.getByRole("status");
  await expect(light).toHaveText(/^Setup pending/);
  await page.screenshot({ path: "test-results/uploads.png" });
  await page.getByRole("button", { name: "Replace the link" }).click();
  await page.getByRole("button", { name: "Make a new link" }).click();
  await expect(link).toHaveValue(invite);
  expect(await link.inputValue()).not.toBe(first);
  await expect(page.getByText(/Connect with copied invite/)).toBeVisible();
  await expect(page.getByText(/Enable Replays/)).toHaveCount(0);
  await clean(page);
  await page.screenshot({ path: "test-results/uploads-link.png" });

  // What only a real replay would bring about.
  const at = Date.parse(mockNow);
  for (const [state, says] of [
    ["works", "It worksLast replay: 21:00"],
    ["name", /^There is a problemNobody in your last replay is called Ada\./],
    ["unread", /could not be read/],
    ["closed", /tries again by itself/],
    ["off", /turned your uploads off/],
  ] as const) {
    await page.route("**/uploads", (route) =>
      route.fulfill({ json: { link: { name: "Ada", state, at } } }),
    );
    await page.reload();
    await expect(light).toHaveText(says);
    await clean(page);
    await page.screenshot({ path: `test-results/light-${state}.png` });
  }
  // A new link would not help.
  await expect(
    page.getByRole("button", { name: "Replace the link" }),
  ).toHaveCount(0);
});
