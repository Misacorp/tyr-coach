import assert from "node:assert/strict";
import { test } from "node:test";
import { gzipSync } from "node:zlib";
import { example } from "../../src/example.ts";
import {
  enter as enterFrame,
  greet,
  inDiscord,
  type Sdk,
} from "../../src/activity.ts";
import { briefOf } from "../../src/brief.ts";
import { seenBy } from "../../src/merge.ts";
import {
  bePlayer,
  findPlayers,
  minuteOf,
  online,
  type Pool,
} from "../../src/online.ts";
import { fakeDatabase } from "../shared/fakes.ts";
import { sha256 } from "../shared/replay.ts";
import { type Env, hosted } from "./hosted.ts";
import type { Report } from "../../src/report.ts";
import { account } from "../../tests/recording.ts";
import { find, forget, remember } from "./pool.ts";
import { refill } from "./refill.ts";
import { base64, seal, unseal } from "./session.ts";

const server = "https://a.example";
const ann = "111111111111111111",
  bob = "222222222222222222",
  stranger = "333333333333333333",
  eve = "444444444444444444";
const names4 = ["Ann", "x2", "x3", "x4"];
const digest = (text: string) => sha256(new TextEncoder().encode(text));
const day = (n: number) =>
  "2026-12-" + String(n).padStart(2, "0") + "T10:00:00";

async function setup() {
  const { base, DB, scans, histories } = fakeDatabase();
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
      ann: { key: await digest("ann-key-1"), player: "a" },
      bob: { key: await digest("bob-key-1"), player: "b" },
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
  const codes = new Map<
    string,
    { id: unknown; challenge: string; inside?: boolean }
  >();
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
        form.get("redirect_uri") ===
          (found.inside ? null : server + "/signed-in") &&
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
          /^__Host-\w+=[^;]*; Path=\/; Max-Age=\d+; Secure; HttpOnly; SameSite=(Lax|Strict|None; Partitioned)$/,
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
  /** A replay that was read. Seat p1 is Ann's, p5 is Bob's on the same team,
   * and p9 is Eve's on the other one. Then the strangers. */
  const names = ["Ann", "x2", "x3", "x4", "Ｂob", "x6", "x7", "x8", "Eve"];
  const add = async (
    person: string,
    name: string,
    at: number,
    { game = "", change = {} as Partial<Report>, all = names } = {},
  ) => {
    const hash = name.repeat(64).slice(0, 64);
    const match = { ...example, played: day(at % 28 || 28), ...change };
    reports.set(
      person + "/" + hash,
      new Uint8Array(
        gzipSync(JSON.stringify({ version: 2, matches: [match] })),
      ),
    );
    base
      .prepare("INSERT INTO replays (person, hash, at) VALUES (?, ?, 0)")
      .run(person, hash);
    const host = Number(match.squadSuggestion.host.slice(1));
    const roster = Object.fromEntries(
      match.players.map((p) => [p.id, { name: p.id, tank: null }]),
    );
    const seats = all.map((name, i) => ({
      account: account(names.indexOf(name) + 1),
      name,
      id: "p" + (i + 1),
      own: i < 8 === host <= 8 ? (1 as const) : (0 as const),
      brief: JSON.stringify({
        ...briefOf(seenBy({ roster, ...match }, "p" + (i + 1))),
        own: i + 1 === host,
      }),
    }));
    const more = { person, hash, at, size: 1 };
    await remember(DB, { game: game || undefined, seats }, more);
    return hash;
  };
  /** Sign in and say who it is. */
  async function enter(
    page: ReturnType<typeof browser>,
    id: string,
    name: string,
  ) {
    await page.signIn(id);
    const send = sender(page);
    await bePlayer((await findPlayers(name, send))[0].id, send);
    return send;
  }
  return {
    env,
    base,
    reports,
    browser,
    add,
    enter,
    calls,
    DB,
    scans,
    histories,
    codes,
    find: (name: string) => find(DB, name),
  };
}
/** As the page itself asks: a browser adds where a change comes from. */
const sender = (page: {
  open: (path: string, init?: RequestInit) => unknown;
}) =>
  ((path: string, init: RequestInit = {}) =>
    page.open(path, {
      ...init,
      headers: init.method ? { origin: server } : {},
    })) as typeof fetch;
const discordPage = "https://discord.com/oauth2/authorize";

test("a player sees the matches recorded on their own team", async () => {
  const { browser, add, enter } = await setup();
  const game = "01234567-89ab-cdef-0123-456789abcdef";
  const hash = await add("ann", "a", 1, { game });
  const page = browser();
  const { open } = page;
  assert.equal((await open("/mine")).status, 401);
  assert.equal((await open("/mine/" + hash + "?at=1")).status, 401);
  assert.equal((await open("/players")).status, 401);
  assert.equal(await page.signIn(bob), "/");
  assert.deepEqual([...page.cookies.keys()], ["__Host-session"]);
  // Not known yet.
  assert.equal((await open("/mine")).status, 403);
  assert.equal((await open("/mine/" + hash + "?at=1")).status, 403);
  await enter(page, bob, "bob");
  const list = await open("/mine");
  assert.equal(list.headers.get("cache-control"), "no-store");
  const { name, now, matches } = await list.json();
  assert.equal(name, "Ｂob");
  assert.ok(Math.abs(now - Date.now()) < 5000);
  assert.equal(matches.length, 1);
  const [{ brief, ...row }] = matches;
  assert.deepEqual(row, {
    game,
    hash,
    seat: "p5",
    at: 1,
    own: 1,
    played: day(1),
  });
  assert.equal(JSON.parse(brief).played, day(1));
  const report = await open("/mine/" + hash + "?at=1");
  assert.equal(report.status, 200);
  assert.match(report.headers.get("cache-control")!, /^private/);
  assert.equal((await open("/mine/" + hash)).status, 404);
  assert.equal((await open("/mine/" + "b".repeat(64) + "?at=1")).status, 404);
  // A browser never gets the rights of the owner or of an uploader.
  for (const path of ["/reports", "/reports/ann/" + hash, "/stopped"])
    assert.equal((await open(path)).status, 401, path);
  for (const method of ["POST", "PUT", "DELETE"])
    assert.equal((await open("/mine/" + hash, { method })).status, 405);

  // Only the other team recorded this one.
  const rival = browser();
  await enter(rival, eve, "eve");
  const theirs = await (await rival.open("/mine")).json();
  assert.deepEqual([theirs.name, theirs.matches], ["Eve", []]);
});

test("somebody says once who they are, and can change it", async () => {
  const { browser, add, enter, base } = await setup();
  await add("ann", "a", 1);
  await add("ann", "b", 2, { all: names4 });
  const page = browser();
  const send = await enter(page, bob, "ann");
  const look = async () => {
    const pool = online(send);
    const answer = await pool.look();
    return answer.is === "in" && [answer.name, pool.matches().length];
  };
  assert.deepEqual(await look(), ["Ann", 2]);
  // Also in another browser. And two accounts may be the same player.
  const other = browser();
  await other.signIn(bob);
  assert.equal((await other.open("/mine")).status, 200);
  await enter(browser(), ann, "ann");
  await bePlayer((await findPlayers("ＢOB", send))[0].id, send);
  assert.deepEqual(await look(), ["Ｂob", 1]);
  assert.equal(base.prepare("SELECT * FROM links").all().length, 2);

  // The first list holds whoever played most, without their accounts.
  const first = await findPlayers("", send);
  assert.equal(first.length, 8);
  assert.deepEqual(
    first.slice(0, 2).map(({ name, seen }) => [name, seen]),
    [
      ["Ann", 2],
      ["x2", 2],
    ],
  );
  assert.doesNotMatch(JSON.stringify(first), /7656119/);
  assert.deepEqual(await findPlayers("nn", send), []);
  assert.deepEqual(await findPlayers("%", send), []);
  assert.deepEqual(await findPlayers("' OR 1=1 --", send), []);
  await assert.rejects(bePlayer(999, send), /404/);
  // Another site cannot choose for somebody.
  for (const init of [
    { method: "PUT" },
    { method: "PUT", headers: { origin: "https://evil.example" } },
    { method: "POST", headers: { origin: server } },
  ])
    assert.equal((await page.open("/player/1", init)).status, 405);
  assert.equal((await browser().open("/player/1")).status, 405);
});

test("a new name replaces the old one, for the same account", async () => {
  const { DB, find } = await setup();
  const brief = JSON.stringify(briefOf({ ...example, played: day(1) }));
  const seat = { account: account(1), id: "p1", own: 1 as const, brief };
  const at = (at: number, name: string) =>
    remember(
      DB,
      { seats: [{ ...seat, name }] },
      { person: "ann", hash: String(at), at, size: 1 },
    );
  await at(1, "Old");
  await at(2, "New");
  assert.deepEqual(await find("old"), []);
  const [found] = await find("new");
  assert.deepEqual({ ...(found as object) }, { id: 1, name: "New", seen: 2 });
  // Letters in a fancy style are found with plain ones.
  await at(3, "𝑽𝒆𝒓𝒖𝒎");
  assert.equal((await find("verum")).length, 1);
  // The owner removes a recording that was made up. Its name goes too.
  await forget(DB, "ann", "3");
  assert.deepEqual(await find("verum"), []);
  assert.deepEqual({ ...((await find("new"))[0] as object) }, { ...found! });
  for (const hash of ["1", "2", "2"]) await forget(DB, "ann", hash);
  // The row stays, because an account may be linked to it.
  assert.deepEqual(
    { ...((await find("new"))[0] as object) },
    { id: 1, name: "New", seen: 0 },
  );
});

test("no request reads a whole table", async () => {
  const { add, browser, enter, scans, histories, base } = await setup();
  const hash = await add("ann", "a", 1);
  const page = browser();
  await enter(page, ann, "Ann");
  const told = {
    method: "PUT",
    headers: { origin: server, "content-length": "99" },
    body: JSON.stringify({ text: "x", fits: null, t: null, played: day(1) }),
  };
  for (const [path, init] of [
    ["/mine"],
    ["/mine?after=1"],
    ["/mine?tank=Maul"],
    ["/mine?before=2026-12-09&from=2026-12-01&most=5"],
    ["/mine/" + hash + "?at=1"],
    ["/insights"],
    ["/insights/about/map", told],
  ] as [string, RequestInit?][])
    assert.ok((await page.open(path, init)).ok, path);
  assert.deepEqual([...scans], []);
  // Nor everything about one player, which grows with each match.
  assert.deepEqual([...histories], []);
  const plan = base
    .prepare("EXPLAIN QUERY PLAN " + refill(example, "ann", hash))
    .all();
  assert.ok(!plan.some((row) => /SCAN (seats|briefs)/.test(`${row.detail}`)));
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

test("briefs can be made again from the reports", async () => {
  const { base, add } = await setup();
  const name = "O'Brien; DROP TABLE briefs";
  const roster = Object.fromEntries(
    example.players.map((p) => [p.id, { name, tank: null }]),
  );
  const change = { roster, played: day(1) };
  await add("ann", "a", 1, { change });
  await add("ann", "b", 2, { change: { played: day(2) } });
  const rows = () =>
    base
      .prepare("SELECT * FROM briefs ORDER BY player, played")
      .all()
      .map((row) => ({ ...row }));
  const before = rows();
  assert.equal(before.length, 18);
  base.exec("DELETE FROM briefs WHERE hash LIKE 'a%'");
  const sql = refill({ ...example, ...change }, "ann", "a".repeat(64));
  // The names of the squad only, and what they hold stays a text.
  assert.equal(sql.match(/\\"name\\":\\"O''Brien; DROP/g)?.length, 4);
  base.exec(sql);
  assert.deepEqual(rows(), before);
  // Again changes nothing, and unknown reports add nothing.
  base.exec(sql + refill({ ...example, ...change }, "ann", "c".repeat(64)));
  assert.deepEqual(rows(), before);
});
/** Two letters that make up the hash of a replay. */
const key = (i: number) => String(i).padStart(2, "0");
/** The days of the matches that the app knows. */
const days = (pool: Pool) =>
  pool.matches().map((b) => Number(b.played!.slice(8, 10)));
test("matches come in pages, and a new one by itself", async () => {
  const { browser, add, env, enter, base } = await setup();
  const page = browser();
  const pool = online(sender(page), 20);
  assert.deepEqual(await pool.look(), { is: "out" });
  await page.signIn(ann);
  assert.deepEqual(await pool.look(), { is: "new" });
  const long = Date.now() - 1e7;
  const late = (from: number, to: number) =>
    Array.from({ length: from - to + 1 }, (_, i) => from - i);
  for (let i = 1; i <= 25; i++)
    await add("ann", key(i), long + i, {
      change: { played: day(i) },
    });
  await enter(page, ann, "ann");
  const look = async () => {
    const answer = await pool.look();
    assert.ok(answer.is === "in");
    return answer.fresh;
  };
  assert.equal(await look(), true);
  assert.deepEqual(days(pool), late(25, 6));
  assert.equal(pool.more(), true);
  assert.equal(await look(), false);
  // A page of a match that just came does not disturb the next one.
  await add("ann", "e1", Date.now(), { change: { played: day(27) } });
  assert.equal(await look(), true);
  await pool.older();
  assert.deepEqual(days(pool), [27, ...late(25, 1)]);
  assert.equal(pool.more(), false);
  await pool.older();
  assert.equal(await look(), false);
  // Read late, but played long ago.
  await add("ann", "e2", Date.now(), {
    change: { played: "2026-11-30T10:00:00" },
  });
  assert.equal(await look(), true);
  assert.equal(days(pool).at(-1), 30);
  // Trouble loses nothing.
  await add("ann", "e3", Date.now(), { change: { played: day(28) } });
  env.BROWSE.limit = async () => ({ success: false });
  await assert.rejects(pool.look(), /429/);
  env.BROWSE.limit = async () => ({ success: true });
  assert.equal(await look(), true);
  assert.equal(days(pool)[0], 28);
  // A summary that this version cannot read is no match at all.
  base.prepare("UPDATE briefs SET brief = '{}' WHERE played = ?").run(day(28));
  const again = online(sender(page));
  await again.look();
  assert.equal(days(again)[0], 27);
});
test("clocks in two parts of the world lose no match between pages", async () => {
  const { browser, add, enter } = await setup();
  const page = browser();
  const at = (hour: number) => ({
    change: { played: `2026-12-05T${key(hour)}:00:00` },
  });
  // Ann's own clock says 12 to 16. A friend recorded the last one at 9.
  for (let i = 12; i <= 16; i++)
    await add("ann", key(i), i, { game: "g" + i, ...at(i) });
  await add("bob", "b", 20, { game: "g16", ...at(9) });
  const pool = online(await enter(page, ann, "ann"), 2);
  await pool.look();
  const hours = () =>
    pool.matches().map((b) => Number(b.played!.slice(11, 13)));
  assert.equal(hours().length, 2);
  while (pool.more()) await pool.older();
  assert.equal(hours().length, 5);
});
test("a replay sent long after its match still appears by itself", async () => {
  const { browser, add, enter } = await setup();
  const page = browser();
  await add("ann", "a", Date.now() - 1e6, { change: { played: day(9) } });
  const pool = online(await enter(page, ann, "ann"));
  await pool.look();
  await add("ann", "b", Date.now(), {
    change: { played: "2025-01-05T10:00:00" },
  });
  await pool.look();
  assert.equal(pool.matches().at(-1)!.played, "2025-01-05T10:00:00");
});
test("an address of an old match brings all that came after it", async () => {
  const { browser, add, enter } = await setup();
  const page = browser();
  for (let i = 1; i <= 25; i++)
    await add("ann", key(i), i, {
      change: { played: day(i) },
    });
  let asked = 0;
  const send = await enter(page, ann, "ann");
  const pool = online(
    ((path: string, init: RequestInit) => (
      asked++,
      send(path, init)
    )) as typeof fetch,
    20,
  );
  await pool.look();
  await pool.older(minuteOf(day(3)));
  assert.deepEqual([days(pool).length, days(pool).at(-1)], [23, 3]);
  assert.equal(pool.more(), true);
  // Two parts of a page may want the same at the same moment.
  asked = 0;
  await Promise.all([pool.older(), pool.older(), pool.older("all")]);
  assert.equal(asked, 1);
  assert.equal(days(pool).length, 25);
  assert.equal(pool.more(), false);
});
test("a report loads when it is opened, and only the last few stay", async () => {
  const { browser, add, reports, enter } = await setup();
  const page = browser();
  const send = await nineOfAnn(page, enter, add);
  let asked = 0;
  const pool = online((async (path: string, init: RequestInit) => {
    if (/^\/mine\//.test(path)) asked++;
    return send(path, init);
  }) as typeof fetch);
  await pool.look();
  assert.equal(asked, 0);
  const number = (i: number) => minuteOf(day(i));
  const first = await pool.report(number(1));
  assert.deepEqual(
    [first!.played, first!.number, first!.squadSuggestion.host],
    [day(1), number(1), "p1"],
  );
  assert.equal(await pool.report(number(1)), first);
  assert.equal(asked, 1);
  for (let i = 2; i <= 7; i++) await pool.report(number(i));
  assert.equal(asked, 7);
  await pool.report(number(1));
  assert.equal(asked, 8);
  // Unknown, removed and damaged.
  assert.equal(await pool.report(5), undefined);
  reports.delete("ann/" + key(8).repeat(32));
  reports.set("ann/" + key(9).repeat(32), new Uint8Array([1, 2, 3]));
  assert.equal(await pool.report(number(8)), undefined);
  assert.equal(await pool.report(number(9)), undefined);
});
/** Nine matches of Ann. */
async function nineOfAnn(
  page: ReturnType<Awaited<ReturnType<typeof setup>>["browser"]>,
  enter: Awaited<ReturnType<typeof setup>>["enter"],
  add: Awaited<ReturnType<typeof setup>>["add"],
) {
  for (let i = 1; i <= 9; i++)
    await add("ann", key(i), i, {
      change: { played: day(i) },
    });
  return enter(page, ann, "ann");
}
test("earlier matches in the same tank come without the ones between", async () => {
  const { browser, add, enter } = await setup();
  const page = browser();
  const seated = (tank: "Maul" | "Helio") => ({
    ...example.roster!,
    p1: { ...example.roster!.p1, tank },
  });
  for (let i = 1; i <= 9; i++)
    await add("ann", key(i), i, {
      change: { played: day(i), roster: seated(i % 3 ? "Helio" : "Maul") },
    });
  const pool = online(await enter(page, ann, "ann"));
  await pool.look();
  const at = (i: number) => pool.matches().find((b) => b.played === day(i))!;
  const before = async (i: number, most: number) =>
    (await pool.before(at(i), most)).map((b) => Number(b.played!.slice(8, 10)));
  assert.deepEqual(await before(9, 5), [6, 3]);
  // Hindsight: later matches never count.
  assert.deepEqual(await before(5, 2), [4, 2]);
  assert.equal(pool.matches().length, 9);
  assert.deepEqual(await pool.before({ ...at(9), tank: null }, 5), []);
});
test("strange questions for a page get no answer from the database", async () => {
  const { browser, add, enter } = await setup();
  const page = browser();
  await add("ann", "a", 1);
  await enter(page, ann, "ann");
  const count = async (query: string) => {
    const answer = await page.open("/mine?" + query);
    return answer.ok ? (await answer.json()).matches.length : answer.status;
  };
  assert.equal(await count("before=9&from=&most=5"), 1);
  assert.equal(await count("before=9&from=&most=99999999"), 1);
  assert.equal(await count("before=9&from=&most=5&tank=' OR 1=1 --"), 0);
  assert.equal(await count("before=9&from=&most=-1"), 1);
  assert.equal(await count("before=9&from=&most=x"), 1);
});

test("recordings of one match become one, also when one comes late", async () => {
  const { browser, add, enter } = await setup();
  const id = "01234567-89ab-cdef-0123-456789abcdef";
  const game = { id, ahead: 10 };
  const roster = Object.fromEntries(
    example.players.map((p) => [p.id, { name: "N" + p.id, tank: null }]),
  );
  const early = (t: number) => (row: { t: number }) => row.t <= t;
  const short: Partial<Report> = {
    game,
    roster,
    durationS: 40,
    scoreboard: "missing",
    outcome: null,
    players: example.players.map((p) => ({
      ...p,
      damage: null,
      blocked: null,
      assist: null,
      positions: p.positions.filter(early(40)),
      headings: p.headings?.filter(early(40)),
    })),
    deaths: [],
    teamHealth: example.teamHealth.filter(early(40)),
    health: example.health!.filter(early(40)),
    hits: example.hits!.filter(early(40)),
    spotted: example.spotted!.filter(early(40)),
    modules: [],
    blocked: [],
    missed: [],
  };
  const page = browser();
  await add("ann", "a", 28e6, { game: id, change: short });
  const pool = online(await enter(page, bob, "bob"));
  const next = async () => {
    await pool.look();
    const [b, ...more] = pool.matches();
    assert.deepEqual(more, []);
    const m = await pool.report(b.number);
    return [[m!.durationS, m!.squadSuggestion.host]];
  };
  assert.deepEqual(await next(), [[40, "p5"]]);
  // The other team first, whose recording alone would show Bob nothing.
  const squadSuggestion = {
    ...example.squadSuggestion,
    host: "p9",
    members: ["p9"],
  };
  await add("eve", "b", Date.now(), {
    game: id,
    change: { played: day(28), game, roster, squadSuggestion },
  });
  assert.deepEqual(await next(), [[40, "p5"]]);
  await add("ann", "c", Date.now(), {
    game: id,
    change: { played: day(28), game, roster },
  });
  assert.deepEqual(await next(), [[example.durationS, "p5"]]);
});

test("without a server of ours the app works alone", async () => {
  const at = (status: number, type: string) =>
    online(
      (async () =>
        new Response("<p>", {
          status,
          headers: { "content-type": type },
        })) as typeof fetch,
    ).look();
  assert.deepEqual(await at(200, "text/html"), { is: "alone" });
  assert.deepEqual(await at(404, "text/plain"), { is: "alone" });
  await assert.rejects(at(503, "text/html"), /503/);
});

test("a match has the same number on every device", () => {
  assert.equal(minuteOf("2020-01-01T00:01:59"), 1);
  // Room in an address until the year 3900.
  assert.ok(minuteOf("2100-01-01T00:00:00") < 1e9);
});

test("inside Discord there is nothing until it is switched on", async () => {
  const { browser, env, codes } = await setup();
  const frame = `https://${env.DISCORD_ID}.discordsays.com`;
  const page = browser();
  /** The part of Discord around the frame. */
  const sdk: Sdk = {
    ready: async () => {},
    commands: {
      authorize: async ({ client_id, scope, code_challenge }) => {
        assert.deepEqual([client_id, scope], [env.DISCORD_ID, ["identify"]]);
        codes.set("in", { id: ann, challenge: code_challenge, inside: true });
        return { code: "in" };
      },
    },
  };
  const from =
    (origin: string): typeof fetch =>
    (path, init = {}) => {
      const length = String(String(init.body ?? "").length);
      const headers = { origin, "content-length": length };
      return page.open(path as string, { ...init, headers });
    };
  const client = env.DISCORD_ID;
  await assert.rejects(enterFrame(sdk, client, from(frame)), /401/);
  env.ACTIVITY = "on";
  // Only from the frame of this very application.
  for (const other of [
    server,
    "https://1.discordsays.com",
    "https://b.example",
  ])
    await assert.rejects(enterFrame(sdk, client, from(other)), /405/);
  await enterFrame(sdk, client, from(frame));
  assert.deepEqual([...page.cookies.keys()], ["__Host-activity"]);
  // It works like the web page from here on, also for changes.
  assert.equal((await page.open("/players")).status, 200);
  const change = (origin: string) =>
    page.open("/player/99", { method: "PUT", headers: { origin } });
  assert.equal((await change(frame)).status, 404);
  assert.equal((await change("https://b.example")).status, 405);
  // A code works once, and nonsense never.
  const again = (body: string) =>
    from(frame)("/activity", { method: "POST", body });
  const used = JSON.stringify({ code: "in", verifier: "v".repeat(43) });
  for (const [body, status] of [
    [used, 401],
    ["{}", 400],
    ["x", 400],
    [JSON.stringify({ code: "in", verifier: "short" }), 400],
    ["x".repeat(1001), 400],
  ] as const)
    assert.equal((await again(body)).status, status, body.slice(0, 40));
  const silent = { method: "POST", body: used, headers: { origin: frame } };
  assert.equal((await page.open("/activity", silent)).status, 400);
  assert.equal(
    (await from(frame)("/sign-out", { method: "POST" })).status,
    204,
  );
  assert.equal(page.cookies.has("__Host-activity"), false);
  // Off again, an old cookie opens nothing.
  await enterFrame(sdk, client, from(frame));
  page.cookies.delete("__Host-session");
  assert.equal((await page.open("/players")).status, 200);
  delete env.ACTIVITY;
  assert.equal((await page.open("/players")).status, 401);
});
test("the app knows when it runs inside Discord", () => {
  assert.equal(inDiscord("?frame_id=1&instance_id=2"), true);
  assert.equal(inDiscord("?failed"), false);
});
/** The window of the frame, with Discord around it. */
function framed(query: string) {
  const said: [number, Record<string, unknown>][] = [];
  let hear: (event: object) => void;
  const view = {
    location: { hostname: "1.discordsays.com", search: query },
    parent: { postMessage: (data: (typeof said)[0]) => said.push(data) },
    addEventListener: (_: string, to: typeof hear) => (hear = to),
  } as unknown as Window;
  const tell = (data: unknown, origin = "https://discord.com") =>
    hear({ data, origin });
  return { view, said, tell };
}
const question = {
  client_id: "1",
  response_type: "code",
  state: "s",
  prompt: "none",
  scope: ["identify"],
  code_challenge: "c",
  code_challenge_method: "S256",
} as const;
test("only Discord can answer the frame", async () => {
  const { view, said, tell } = framed("?frame_id=3&platform=desktop");
  const discord = greet(view);
  assert.equal(said[0][1].sdk_version, "2.5.0");
  let ready = false;
  const waits = discord.ready().then(() => (ready = true));
  const hello = [1, { cmd: "DISPATCH", evt: "READY", nonce: null }];
  tell(hello, "https://b.example");
  tell(hello, "https://discord.com.b.example");
  for (const odd of [null, "x", [], [1], [1, null], [9, {}], {}]) tell(odd);
  await new Promise((done) => setTimeout(done));
  assert.equal(ready, false);
  tell(hello);
  await waits;
  const asked = discord.commands.authorize(question);
  const { nonce } = said[1][1];
  tell([1, { nonce, data: { code: "wrong" } }], "https://b.example");
  tell([1, { nonce: "other", data: { code: "wrong" } }]);
  tell([1, { nonce, evt: null, data: { code: "right" } }]);
  assert.deepEqual(await asked, { code: "right" });
});
test("a frame does not wait for ever, and hears a no", async () => {
  await assert.rejects(greet(framed("").view, 1).ready(), /silent/);
  const { view, said, tell } = framed("?frame_id=3&platform=mobile");
  const discord = greet(view, 1);
  assert.equal("sdk_version" in said[0][1], false);
  const no = discord.commands.authorize(question);
  tell([1, { nonce: said[1][1].nonce, evt: "ERROR", data: { code: 4002 } }]);
  await assert.rejects(no, /said no/);
  const cut = discord.commands.authorize(question);
  tell([2, { code: 1000 }]);
  await assert.rejects(cut, /ended/);
});
