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
  await expect(link).toBeFocused();
  // What it is for was said before.
  await expect(page.getByText(/^A small Windows program/)).toHaveCount(0);
  // The way on is in view without scrolling.
  await expect(
    page.getByRole("button", { name: "Open Tyr Coach" }),
  ).toBeInViewport({ ratio: 1 });
  // It would be lost if this left the page.
  await expect(
    page.getByRole("link", { name: "the uploader" }),
  ).toHaveAttribute("target", "_blank");
  await page.getByRole("button", { name: "Copy" }).click();
  await expect(page.getByRole("button", { name: "Copied" })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    await link.inputValue(),
  );
  await clean(page);
  await page.screenshot({ path: "test-results/join-link.png" });
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 720 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      ),
    ).toBeLessThanOrEqual(0);
  }
  await page.screenshot({ path: "test-results/join-phone.png" });
  await page.getByRole("button", { name: "Open Tyr Coach" }).click();
  await expect(page.getByText("Which player are you?")).toBeVisible();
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

test("the settings replace the link and take an upload back", async ({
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
  await expect(page.getByText(/sends replays of Ada\.$/)).toBeVisible();
  const more = page.getByRole("button", { name: "Show what you sent" });
  await expect(more).toHaveCount(0);
  await page.getByRole("button", { name: "Replace the link" }).click();
  await page.getByRole("button", { name: "Make a new link" }).click();
  await expect(link).toHaveValue(invite);
  expect(await link.inputValue()).not.toBe(first);
  await expect(page.getByText(/Connect with copied invite/)).toBeVisible();
  await expect(page.getByText(/Enable Replays/)).toHaveCount(0);

  // What the uploader sends is not part of the mock, so play the list.
  const { matches } = await (await page.request.get("/mine")).json();
  const at = Date.parse(mockNow);
  let sent = [
    { hash: matches[0].hash, at, read: true },
    { hash: "b".repeat(64), at, read: false },
  ];
  await page.route("**/uploads", (route) =>
    route.fulfill({
      json: { link: { name: "Ada", made: 0, blocked: false }, sent },
    }),
  );
  await page.route("**/uploads/" + matches[0].hash, (route) => {
    expect(route.request().method()).toBe("DELETE");
    sent = sent.slice(1);
    return route.fulfill({ status: 204 });
  });
  await page.reload();
  const list = page
    .getByRole("region", { name: "Settings" })
    .getByRole("listitem");
  await expect(list).toHaveText([/^Could not be read · Sent/]);
  await page.screenshot({ path: "test-results/uploads-few.png" });
  await more.click();
  await expect(list).toHaveText([/^\w+ on \w+/, /^Could not be read · Sent/]);
  const remove = list
    .first()
    .getByRole("button", { name: "Delete this upload" });
  await remove.click();
  await clean(page);
  await page.screenshot({
    path: "test-results/uploads.png",
    fullPage: true,
  });
  await page.getByRole("button", { name: "Keep" }).click();
  await remove.click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(list).toHaveText([/^Could not be read/]);
  await expect(more).toHaveCount(0);
});
