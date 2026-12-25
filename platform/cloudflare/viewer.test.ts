import assert from "node:assert/strict";
import { test } from "node:test";
import { gzipSync } from "node:zlib";
import { example } from "../../src/example.ts";
import { minuteOf, online } from "../../src/online.ts";
import { fakeDatabase } from "../shared/fakes.ts";
import { sha256 } from "../shared/replay.ts";
import { type Env, hosted } from "./hosted.ts";
import { base64, seal, unseal } from "./session.ts";

const server = "https://a.example";
const ann = "111111111111111111",
  bob = "222222222222222222",
  stranger = "333333333333333333";
const digest = (text: string) => sha256(new TextEncoder().encode(text));
const day = (n: number) =>
  "2026-12-" + String(n).padStart(2, "0") + "T10:00:00";

async function setup() {
  const { base, DB } = fakeDatabase();
  const reports = new Map<string, Uint8Array<ArrayBuffer>>();
  const env: Env = {
    DB,
    REPORTS: {
      get: async (key) => {
        const found = reports.get(key);
        return found ? new Blob([found]).stream() : null;
      },
      put: async () => {},
      delete: async () => {},
    },
    PACE: { limit: async () => ({ success: true }) },
    BROWSE: { limit: async () => ({ success: true }) },
    PEOPLE: JSON.stringify({
      owner: { key: await digest("owner-key") },
      ann: { key: await digest("ann-key-1"), player: "a", discord: ann },
      bob: { key: await digest("bob-key-1"), player: "b", discord: bob },
      cat: { key: await digest("cat-key-1"), player: "c" },
    }),
    STORAGE: "https://bucket.example",
    STORAGE_REGION: "eu-north-1",
    STORAGE_KEY: "x",
    STORAGE_SECRET: "x",
    DISCORD_ID: "444444444444444444",
    DISCORD_SECRET: "app-secret",
    SESSION: "f".repeat(64),
  };
  /** Discord, which knows one code for each account and uses it up. */
  const codes = new Map<string, { id: unknown; challenge: string }>();
  const calls: string[] = [];
  const discord = (async (url: string, init: RequestInit = {}) => {
    calls.push(url);
    const headers = new Headers(init.headers);
    assert.match(headers.get("user-agent")!, /^DiscordBot \(https:.*, 1\)$/);
    if (url === "https://discord.com/api/v10/oauth2/token") {
      const form = init.body as URLSearchParams;
      const code = form.get("code")!;
      const found = codes.get(code);
      codes.delete(code);
      const right =
        found &&
        headers.get("authorization") ===
          "Basic " + btoa(env.DISCORD_ID + ":app-secret") &&
        form.get("grant_type") === "authorization_code" &&
        form.get("redirect_uri") === server + "/signed-in" &&
        base64(
          await crypto.subtle.digest(
            "SHA-256",
            new TextEncoder().encode(form.get("code_verifier")!),
          ),
        ) === found.challenge;
      return right
        ? Response.json({ access_token: "token " + found.id })
        : Response.json({ error: "invalid_grant" }, { status: 400 });
    }
    assert.equal(url, "https://discord.com/api/v10/users/@me");
    const id = headers.get("authorization")!.replace("Bearer token ", "");
    return Response.json({ id, username: "x" });
  }) as typeof fetch;

  /** A browser with cookies. */
  function browser() {
    const cookies = new Map<string, string>();
    const open = async (path: string, init: RequestInit = {}) => {
      const headers = new Headers(init.headers);
      headers.set(
        "cookie",
        [...cookies].map(([name, value]) => name + "=" + value).join("; "),
      );
      const request = new Request(new URL(path, server), { ...init, headers });
      const answer = await hosted(request, env, discord);
      for (const line of answer.headers.getSetCookie()) {
        // Without all of these, a cookie could leak or be planted.
        assert.match(
          line,
          /^__Host-\w+=[^;]*; Path=\/; Max-Age=\d+; Secure; HttpOnly; SameSite=(Lax|Strict)$/,
        );
        const [, name, value, age] = /^(.*?)=(.*?);.*Max-Age=(\d+)/.exec(line)!;
        if (age === "0") cookies.delete(name);
        else cookies.set(name, value);
      }
      return answer;
    };
    /** Press the button, and agree at Discord as this account. */
    const signIn = async (id: unknown, change = (query: string) => query) => {
      const away = new URL(
        (await open("/sign-in")).headers.get("location") ?? "",
      );
      assert.equal(away.origin + away.pathname, discordPage);
      const asked = away.searchParams;
      assert.equal(asked.get("scope"), "identify");
      assert.equal(asked.get("code_challenge_method"), "S256");
      codes.set("code", { id, challenge: asked.get("code_challenge")! });
      const back = await open(
        "/signed-in?" + change("code=code&state=" + asked.get("state")),
      );
      assert.equal(back.status, 302);
      return back.headers.get("location");
    };
    return { open, signIn, cookies };
  }
  const add = (person: string, name: string, at: number, played: string) => {
    const hash = name.repeat(64);
    base
      .prepare(
        "INSERT INTO replays (person, hash, at, state) VALUES (?, ?, ?, 'read')",
      )
      .run(person, hash, at);
    const match = { ...example, played, number: 1 };
    reports.set(
      person + "/" + hash,
      new Uint8Array(
        gzipSync(JSON.stringify({ version: 2, matches: [match] })),
      ),
    );
    return hash;
  };
  return { env, base, reports, browser, add, calls };
}
const discordPage = "https://discord.com/oauth2/authorize";

test("a player signs in and sees only their own matches", async () => {
  const { browser, add } = await setup();
  const mine = add("ann", "a", 1, day(1));
  const other = add("bob", "b", 2, day(2));
  const { open, signIn, cookies } = browser();
  assert.equal((await open("/mine")).status, 401);
  assert.equal((await open("/mine/" + mine)).status, 401);
  assert.equal(await signIn(ann), "/");
  assert.deepEqual([...cookies.keys()], ["__Host-session"]);
  const list = await open("/mine");
  assert.equal(list.headers.get("cache-control"), "no-store");
  assert.deepEqual(await list.json(), [{ hash: mine, at: 1 }]);
  const report = await open("/mine/" + mine);
  assert.equal(report.status, 200);
  assert.match(report.headers.get("cache-control")!, /^private/);
  assert.equal((await open("/mine/" + other)).status, 404);
  for (const path of ["/mine/../bob/" + other, "/mine/" + mine + "/x"])
    assert.equal((await open(path)).status, 401, path);
  // A browser never gets the rights of the owner or of an uploader.
  for (const path of ["/reports", "/reports/ann/" + mine, "/stopped"])
    assert.equal((await open(path)).status, 401, path);
  for (const method of ["POST", "PUT", "DELETE"])
    assert.equal((await open("/mine/" + mine, { method })).status, 405);
});

test("whoever is not on the list learns only their own number", async () => {
  const { browser, add, env } = await setup();
  const hash = add("ann", "a", 1, day(1));
  const { open, signIn } = browser();
  assert.equal(await signIn(stranger), "/");
  const answer = await open("/mine");
  assert.equal(answer.status, 403);
  assert.deepEqual(await answer.json(), { id: stranger });
  assert.equal((await open("/mine/" + hash)).status, 403);
  // On the list now, without signing in again. And off it again.
  const before = env.PEOPLE;
  env.PEOPLE = before.replace(ann, stranger);
  assert.equal((await open("/mine/" + hash)).status, 200);
  env.PEOPLE = before;
  assert.equal((await open("/mine/" + hash)).status, 403);
});

test("nobody can finish a sign-in that somebody else began", async () => {
  const { browser, calls } = await setup();
  const victim = browser();
  // An address with a code of the attacker, opened by the victim.
  const thief = browser();
  let link = "";
  await thief.signIn(stranger, (query) => ((link = query), "state=x"));
  const before = calls.length;
  assert.equal(
    (await victim.open("/signed-in?" + link)).headers.get("location"),
    "/?failed",
  );
  assert.equal(
    await victim.signIn(ann, () => link),
    "/?failed",
    "Also while the victim signs in",
  );
  assert.equal(calls.length, before, "Discord is not even asked");
  assert.equal(victim.cookies.size, 0);
  // Without a state, and with an empty cookie.
  victim.cookies.set("__Host-attempt", ".");
  assert.equal(
    (await victim.open("/signed-in?code=code&state=")).headers.get("location"),
    "/?failed",
  );
});

test("trouble at Discord leads back to the sign-in page", async () => {
  const { browser, env } = await setup();
  const { signIn, cookies } = browser();
  const cancel = (query: string) => query.replace("code=code", "error=denied");
  assert.equal(await signIn(ann, cancel), "/");
  for (const id of ["", "x", "1; Path=/", "9".repeat(30)])
    assert.equal(await signIn(id), "/?failed", id);
  env.DISCORD_SECRET = "old";
  assert.equal(await signIn(ann), "/?failed");
  assert.equal(cookies.size, 0);
  env.PACE.limit = async ({ key }) => ({ success: !key.startsWith("from ") });
  assert.equal((await browser().open("/sign-in")).status, 429);
  assert.equal((await browser().open("/signed-in?code=x")).status, 429);
});

test("a session cannot be made up, changed or kept for ever", async () => {
  const secret = "f".repeat(64);
  const now = Date.now();
  const good = await seal(secret, ann, now + 1000);
  assert.equal(await unseal(secret, good, now), ann);
  assert.equal(await unseal(secret, good, now + 1000), undefined);
  assert.equal(await unseal("e".repeat(64), good, now), undefined);
  const [id, until, mark] = good.split(".");
  for (const bad of [
    undefined,
    "",
    [bob, until, mark].join("."),
    [id, Number(until) + 1, mark].join("."),
    [id, until, ""].join("."),
    [id, until, "A".repeat(43)].join("."),
    good + ".x",
  ])
    assert.equal(await unseal(secret, bad, now), undefined, bad);
});

test("signing out works, and only from this page", async () => {
  const { browser } = await setup();
  const { open, signIn, cookies } = browser();
  await signIn(ann);
  for (const init of [
    {},
    { method: "POST" },
    { method: "POST", headers: { origin: "https://evil.example" } },
  ])
    assert.equal((await open("/sign-out", init)).status, 405);
  assert.equal(cookies.size, 1);
  const headers = { origin: server };
  const answer = await open("/sign-out", { method: "POST", headers });
  assert.equal(answer.status, 204);
  assert.equal(answer.headers.get("clear-site-data"), '"cache"');
  assert.equal(cookies.size, 0);
  assert.equal((await open("/mine")).status, 401);
});

test("the app gets every match once, the newest first", async () => {
  const { browser, add, reports, env } = await setup();
  const { open, signIn } = browser();
  const send = ((path: string) => open(path)) as typeof fetch;
  const look = online(send, 2);
  assert.deepEqual(await look(), { is: "out" });
  await signIn(stranger);
  assert.deepEqual(await look(), { is: "stranger", id: stranger });
  await signIn(ann);
  for (let i = 1; i <= 5; i++) add("ann", "" + i, i * 1e6, day(i));
  // No report, and one that was removed in between.
  reports.set("ann/" + "3".repeat(64), new Uint8Array([1, 2, 3]));
  reports.delete("ann/" + "1".repeat(64));
  const next = async () => {
    const answer = await look();
    assert.equal(answer.is, "in");
    if (answer.is !== "in") throw Error();
    return [answer.matches.map((m) => m.played!.slice(8, 10)), answer.more];
  };
  assert.deepEqual(await next(), [["05", "04"], true]);
  assert.deepEqual(await next(), [["02"], true]);
  assert.deepEqual(await next(), [[], false]);
  assert.deepEqual(await next(), [[], false]);
  // One that was ready a little earlier but is seen later.
  add("ann", "6", 5e6 - 10, day(6));
  assert.deepEqual(await next(), [["06"], false]);
  // Trouble loses nothing.
  add("ann", "7", 6e6, day(7));
  env.BROWSE.limit = async () => ({ success: false });
  await assert.rejects(look(), /429/);
  env.BROWSE.limit = async () => ({ success: true });
  assert.deepEqual(await next(), [["07"], false]);
});

test("without a server of ours the app works alone", async () => {
  const at = (status: number, type: string) =>
    online(
      (async () =>
        new Response("<p>", {
          status,
          headers: { "content-type": type },
        })) as typeof fetch,
    )();
  assert.deepEqual(await at(200, "text/html"), { is: "alone" });
  assert.deepEqual(await at(404, "text/plain"), { is: "alone" });
  await assert.rejects(at(503, "text/html"), /503/);
});

test("a match has the same number on every device", () => {
  assert.equal(minuteOf("2020-01-01T00:01:59"), 1);
  // Room in an address until the year 3900.
  assert.ok(minuteOf("2100-01-01T00:00:00") < 1e9);
});
