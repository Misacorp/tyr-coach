import assert from "node:assert/strict";
import { test } from "node:test";
import { briefOf } from "../../src/brief.ts";
import { example } from "../../src/example.ts";
import { longest, type Words } from "../../src/insight.ts";
import { online } from "../../src/online.ts";
import { account } from "../../tests/recording.ts";
import { fakeDatabase } from "../shared/fakes.ts";
import { limits } from "../shared/limits.ts";
import { sha256 } from "../shared/replay.ts";
import { type Env, hosted } from "./hosted.ts";
import { link, remember } from "./pool.ts";
import { seal } from "./session.ts";

const server = "https://a.example";
const played = "2026-12-01T10:00:00";
const words: Words = { text: "Too slow to flank.", fits: null, t: null };
const digest = (text: string) => sha256(new TextEncoder().encode(text));

/** Ann and Bob in one match, and Ann also sends replays. */
async function setup() {
  const { base, DB } = fakeDatabase();
  const pace = { limit: async () => ({ success: true }) };
  const env = {
    DB,
    PACE: pace,
    BROWSE: pace,
    PEOPLE: JSON.stringify({
      owner: { key: await digest("owner-key") },
      ann: { key: await digest("ann-key-1"), player: "ann" },
    }),
    SESSION: "f".repeat(64),
  } as unknown as Env;
  const brief = JSON.stringify(briefOf({ ...example, played }));
  const seats = ["Ann", "Bob"].map((name, i) => ({
    account: account(i + 1),
    name,
    id: "p" + (i + 1),
    own: 1 as const,
    brief,
  }));
  await remember(DB, { seats }, { person: "ann", hash: "h", at: 1, size: 1 });
  /** The page of whoever has this Discord account. */
  async function page(discord: string, player: number) {
    await link(DB, discord, player);
    const sealed = await seal(env.SESSION, discord, Date.now() + 1e6);
    const open = (path: string, init: RequestInit = {}, origin = server) => {
      const headers = new Headers(init.headers);
      headers.set("cookie", "__Host-session=" + sealed);
      if (init.method) headers.set("origin", origin);
      if (typeof init.body === "string")
        headers.set("content-length", String(Buffer.byteLength(init.body)));
      return hosted(new Request(server + path, { ...init, headers }), env);
    };
    const pool = online(open as typeof fetch);
    await pool.look();
    const [{ number }] = pool.matches();
    const tell = (about: string, change: Partial<Words> = {}) =>
      pool.tell(number, about, { ...words, ...change });
    return { open, pool, tell };
  }
  const owner = (path: string) =>
    hosted(
      new Request(server + path, {
        headers: { authorization: "Bearer owner-key" },
      }),
      env,
    );
  return { base, env, page, owner };
}

test("what somebody writes is kept once for each subject", async () => {
  const { page, owner } = await setup();
  const ann = await page("1", 1);
  await ann.tell("tank");
  await ann.tell("side", { text: "", fits: false, t: 95 });
  await ann.tell("tank", { text: "  Strong at corners. " });
  const list = await online(ann.open as typeof fetch).insights();
  assert.deepEqual(list.map((x) => [x.about, x.text, x.fits, x.t]).sort(), [
    ["side", "", false, 95],
    ["tank", "Strong at corners.", null, null],
  ]);
  const { map } = example;
  assert.ok(list.every((x) => x.map === map && x.played === played));
  // The app shows the same without asking again.
  assert.deepEqual((await ann.pool.insights()).map((x) => x.about).sort(), [
    "side",
    "tank",
  ]);
  // Only the writer and the owner see it.
  const bob = await page("2", 2);
  assert.deepEqual(await bob.pool.insights(), []);
  const all = await (await owner("/insights/all")).json();
  assert.deepEqual(
    all.map((x: { name: string }) => x.name),
    ["Ann", "Ann"],
  );
  assert.ok(!JSON.stringify(all).includes("discord"));
  assert.deepEqual(
    await (await owner("/insights/all?after=" + Date.now() * 2)).json(),
    [],
  );
  // Nothing in it takes it back.
  await ann.tell("side", { text: " ", fits: null });
  assert.equal((await ann.pool.insights()).length, 2);
  await ann.tell("side", { text: "", fits: null });
  assert.deepEqual(
    (await ann.pool.insights()).map((x) => x.about),
    ["tank"],
  );
  assert.equal((await (await owner("/insights/all")).json()).length, 1);
});

test("strangers, other sites and nonsense write nothing", async () => {
  const { page, base, env } = await setup();
  const { open } = await page("1", 1);
  const path = "/insights/about/tank";
  const good = JSON.stringify({ ...words, played });
  const put = (body: string, at = path, origin?: string) =>
    open(at, { method: "PUT", body }, origin).then((r) => r.status);
  assert.equal(await put(good, path, "https://evil.example"), 405);
  assert.equal((await open(path)).status, 405);
  assert.equal((await open(path, { method: "POST", body: good })).status, 405);
  assert.equal((await open("/insights/all")).status, 401);
  for (const cookie of ["", "__Host-session=x"])
    assert.equal(
      (
        await hosted(
          new Request(server + path, {
            method: "PUT",
            body: good,
            headers: { origin: server, cookie },
          }),
          env,
        )
      ).status,
      401,
    );
  const bad = [
    "",
    "[]",
    "null",
    "{",
    JSON.stringify({ ...words }),
    JSON.stringify({ ...words, played, text: "x".repeat(longest + 1) }),
    JSON.stringify({ ...words, played, text: 5 }),
    JSON.stringify({ ...words, played, fits: 1 }),
    JSON.stringify({ ...words, played, t: -1 }),
    JSON.stringify({ ...words, played, t: 1.5 }),
    JSON.stringify({ ...words, played: "2026" }),
  ];
  for (const body of bad) assert.ok([400, 411].includes(await put(body)), body);
  assert.equal(await put("x".repeat(9000)), 413);
  assert.equal(await put(good, "/insights/about/Tank"), 401);
  for (const about of ["constructor", "nonsense"])
    assert.equal(await put(good, "/insights/about/" + about), 404);
  const other = JSON.stringify({ ...words, played: "2026-12-02T10:00:00" });
  assert.equal(await put(other), 404);
  assert.equal(base.prepare("SELECT * FROM insights").all().length, 0);
  assert.equal(base.prepare("SELECT * FROM days").all().length, 0);
  // Letters of any kind fit, as long as there are not too many.
  assert.equal(
    await put(JSON.stringify({ ...words, played, text: "ä".repeat(longest) })),
    204,
  );
});

test("a hostile text is kept as words, and changes nothing else", async () => {
  const { page, base, owner } = await setup();
  const ann = await page("1", 1);
  const later = () => online(ann.open as typeof fetch).insights();
  // Commands for a database or a page are only letters here.
  const plain = [
    "'); DROP TABLE insights; --",
    "' OR 1=1 UNION SELECT discord FROM players --",
    "<script>alert(1)</script><img src=x onerror=alert(1)>",
    "${7*7} {{7*7}} =cmd|' /C calc'!A0 %00 \\u0000",
    '{"fits": true, "__proto__": {"admin": true}}',
    "Hyvä! 👩‍🚀 日本語\n\tsecond line",
  ];
  for (const text of plain) {
    await ann.tell("team", { text });
    const [kept, ...more] = await later();
    assert.deepEqual([kept.text, more.length, kept.fits], [text, 0, null]);
  }
  assert.equal(base.prepare("SELECT * FROM players").all().length > 0, true);
  // What nobody can see goes: a terminal's codes, turned text, hidden tags.
  await ann.tell("team", {
    text: "\0\x1b[2Jred\x07 \u202eback\u2066 \u{e0041}\ufeffhid\u200bden\r\nx\ud800",
  });
  const [{ text }] = await later();
  assert.equal(text, "[2Jred back hidden\nx");
  const [seen] = await (await owner("/insights/all")).json();
  assert.equal(seen.text, text);
  // Nothing but such codes is nothing.
  await ann.tell("team", { text: "\0\u200b\u202e" });
  assert.deepEqual(await later(), []);
});
test("there is a limit for a day, and the switch stops writing", async () => {
  const { page, base } = await setup();
  const ann = await page("1", 1);
  for (let i = 0; i < limits.insights; i++) await ann.tell("tank");
  await assert.rejects(ann.tell("tank"), /429/);
  await (await page("2", 2)).tell("map");
  base.exec("UPDATE days SET used = 500 WHERE who = 'insights'");
  await assert.rejects((await page("3", 2)).tell("map"), /429/);
  base.exec("DELETE FROM days");
  await ann.tell("tank");
  base.exec("INSERT INTO stopped (at) VALUES (1)");
  await assert.rejects(ann.tell("tank"), /429/);
});

test("whoever sends replays hears about those that nobody could read", async () => {
  const { page, base } = await setup();
  const now = Date.now();
  const day = 24 * 3600 * 1000;
  const add = base.prepare(
    "INSERT INTO replays (person, hash, state, at) VALUES (?, ?, ?, ?)",
  );
  add.run("ann", "1", "unreadable", now - day);
  add.run("ann", "2", "no-replay", now);
  add.run("ann", "3", "unreadable", now - 8 * day);
  add.run("ann", "4", "read", now);
  add.run("ann", "5", "asked", now);
  add.run("bob", "6", "unreadable", now);
  const unread = async (discord: string, player: number) => {
    const { pool } = await page(discord, player);
    const answer = await pool.look();
    return answer.is === "in" && answer.unread;
  };
  assert.deepEqual(await unread("1", 1), [now, now - day]);
  assert.deepEqual(await unread("2", 2), []);
});
