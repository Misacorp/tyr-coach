import { expect, type Page, test } from "@playwright/test";
import { mockNow, mockPort } from "../playwright.config";
// The app in a frame of Discord, at Discord's own addresses. Discord is played
// here, and the server behind the frame is the real one. See docs/mock.md.
const frameAt = "https://1.discordsays.com";
// The app may still be loading something when a test has seen enough.
test.afterEach(({ page }) => page.unrouteAll({ behavior: "ignoreErrors" }));
/** Opens Discord's page, which answers each question of the frame with `says`. */
async function start(page: Page, says: object | undefined) {
  await page.clock.setFixedTime(mockNow);
  // Discord's proxy, which leads to our server.
  await page.route(frameAt + "/**", async (route) => {
    const { pathname, search } = new URL(route.request().url());
    const answer = await route.fetch({
      url: "http://127.0.0.1:" + mockPort + pathname + search,
      headers: {
        ...(await route.request().allHeaders()),
        "x-played-host": "1.discordsays.com",
      },
    });
    const headers = answer.headers();
    // As seen on 26 December 2026: it puts its own policy in place of ours.
    delete headers["content-security-policy"];
    await route.fulfill({ response: answer, headers });
  });
  await page.route("https://discord.com/**", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: `<!doctype html><title>Discord</title><script>
        window.heard = [];
        addEventListener("message", ({ data, source, origin }) => {
          if (origin !== "${frameAt}") return;
          heard.push(data);
          const says = ${JSON.stringify(says) ?? "undefined"};
          const back = (body) => says && source.postMessage([1, body], origin);
          if (data[0] === 0) back({ cmd: "DISPATCH", evt: "READY", nonce: null, data: { v: 1 } });
          else back({ cmd: data[1].cmd, nonce: data[1].nonce, ...says });
        });
      </script><iframe width="1000" height="600"
        src="${frameAt}/?instance_id=2&platform=desktop&frame_id=3"></iframe>`,
    }),
  );
  await page.goto("https://discord.com/channels/1/2");
  return page.frameLocator("iframe");
}
test("inside Discord nobody has to press anything to sign in", async ({
  page,
}) => {
  const app = await start(page, { evt: null, data: { code: "ada" } });
  await app.getByRole("link", { name: "Recent matches" }).first().click();
  const view = app.getByRole("region", { name: "Recent matches" });
  await expect(view.getByRole("listitem")).toHaveCount(20);
  const heard = await page.evaluate("heard");
  // Exactly what the package of Discord sends.
  expect(heard).toEqual([
    [
      0,
      {
        v: 1,
        encoding: "json",
        client_id: "1",
        frame_id: "3",
        sdk_version: "2.5.0",
      },
    ],
    [
      1,
      {
        cmd: "AUTHORIZE",
        nonce: expect.any(String),
        args: {
          client_id: "1",
          response_type: "code",
          state: expect.any(String),
          prompt: "none",
          scope: ["identify"],
          code_challenge: expect.stringMatching(/^[\w-]{43}$/),
          code_challenge_method: "S256",
        },
      },
    ],
  ]);
  // Signing out would only sign the same person in again.
  await app.getByRole("link", { name: "Settings" }).click();
  await expect(
    app.getByRole("button", { name: /player/i }).first(),
  ).toBeVisible();
  await expect(app.getByRole("button", { name: "Sign out" })).toHaveCount(0);
  // The next time, the cookie of the frame is enough.
  await page.reload();
  await expect(
    app.getByRole("link", { name: "Recent matches" }).first(),
  ).toBeVisible();
  expect(await page.evaluate("heard.length")).toBe(1);
});
test("when Discord says no, the app says so and can try again", async ({
  page,
}) => {
  const no = { evt: "ERROR", data: { code: 4002, message: "No" } };
  const app = await start(page, no);
  await expect(app.getByRole("alert")).toHaveText(/did not confirm/);
  await app.getByRole("button", { name: "Sign in with Discord" }).click();
  // The old message stays until the frame has loaded again, so this is first.
  await expect.poll(() => page.evaluate("heard.length")).toBe(4);
  await expect(app.getByRole("alert")).toHaveText(/did not confirm/);
});
