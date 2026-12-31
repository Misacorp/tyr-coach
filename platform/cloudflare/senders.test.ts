import assert from "node:assert/strict";
import { test } from "node:test";
import { briefOf } from "../../src/brief.ts";
import { example } from "../../src/example.ts";
import { account } from "../../tests/recording.ts";
import { fakeDatabase } from "../shared/fakes.ts";
import { hashOf } from "../shared/key.ts";
import { limits } from "../shared/limits.ts";
import { header, pack } from "../shared/seats.ts";
import { type Env, hosted } from "./hosted.ts";
import { link as choose, remember, unreadOf } from "./pool.ts";
import { seal } from "./session.ts";

const server = "https://a.example";
const cat = "111111111111111111",
  dan = "222222222222222222";
const code = "code-of-the-owner";
const hash = "a".repeat(64);

async function setup() {
  const { base, DB, scans } = fakeDatabase();
  const pace = { limit: async () => ({ success: true }) };
  const gone: string[] = [];
  const env = {
    DB,
    REPORTS: {
      put: async () => {},
      delete: async (key: string) => void gone.push(key),
    },
    PACE: pace,
    BROWSE: pace,
    PEOPLE: JSON.stringify({
      owner: { key: await hashOf("owner-key") },
      reader: { key: await hashOf("reader-key") },
      ann: { key: await hashOf("ann-key-1"), player: "Ann" },
    }),
    STORAGE: "https://bucket.example",
    STORAGE_REGION: "x",
    STORAGE_KEY: "x",
    STORAGE_SECRET: "x",
    SESSION: "f".repeat(64),
  } as unknown as Env;
  /** A program with a key. */
  const ask = async (
    key: string,
    method: string,
    path: string,
    body?: string,
  ) =>
    hosted(
      new Request(server + path, {
        method,
        body,
        headers: {
          authorization: "Bearer " + key,
          "content-length": String(body?.length ?? 0),
        },
      }),
      env,
    );
  /** A page that is signed in. */
  const page = async (
    discord: string,
    method: string,
    path: string,
    body?: string,
    origin = server,
  ) => {
    const sealed = await seal(env.SESSION, discord, Date.now() + 1e6);
    const headers = new Headers({ cookie: "__Host-session=" + sealed });
    if (method !== "GET") headers.set("origin", origin);
    if (body) headers.set("content-length", String(Buffer.byteLength(body)));
    return hosted(new Request(server + path, { method, body, headers }), env);
  };
  const make = (discord: string, name: string, code?: string) =>
    page(discord, "POST", "/uploads/link", JSON.stringify({ name, code }));
  /** The key in a new link. */
  const keyOf = async (answer: Response) => {
    assert.equal(answer.status, 200);
    const { link } = (await answer.json()) as { link: string };
    assert.match(link, /^https:\/\/a\.example\/#([0-9a-f]{4}-){7}[0-9a-f]{4}$/);
    return link.split("#")[1];
  };
  const send = async (key: string, of = hash) =>
    (await ask(key, "POST", "/replays/" + of + "?size=9")).status;
  const open = async (secret = code) =>
    (await ask("owner-key", "PUT", "/joining", await hashOf(secret))).status;
  /** What the reader does with a replay of Cat and Dan. */
  const read = (person: string, of = hash) => {
    const brief = JSON.stringify(
      briefOf({ ...example, played: "2026-12-01T10:00:00" }),
    );
    const seats = ["Cat", "Dan"].map((name, i) => ({
      account: account(i + 1),
      name,
      id: "p" + (i + 1),
      own: 1 as const,
      brief,
    }));
    return remember(DB, { seats }, { person, hash: of, at: 5, size: 7 });
  };
  const sent = async (discord: string) =>
    (await page(discord, "GET", "/uploads")).json();
  return {
    base,
    env,
    gone,
    scans,
    ask,
    page,
    make,
    keyOf,
    send,
    open,
    read,
    sent,
  };
}

test("one join link gives each player a link of their own", async () => {
  const { make, keyOf, send, open, ask, base, sent } = await setup();
  assert.equal((await make(cat, "Cat", code)).status, 403, "Not open yet");
  assert.equal(await open(), 204);
  for (const wrong of [undefined, "", "wrong", await hashOf(code)])
    assert.equal((await make(cat, "Cat", wrong)).status, 403, wrong);
  assert.deepEqual(await sent(cat), {});
  const first = await keyOf(await make(cat, " Cat\u202e ", code));
  const other = await keyOf(await make(dan, "Dan", code));
  assert.notEqual(first, other);
  assert.equal(await send(first), 200);
  assert.equal(await send(other), 200);
  // Each replay is read for whoever sent it.
  const player = async (person: string) =>
    (await ask("reader-key", "GET", "/reports/" + person + "/" + hash)).json();
  assert.deepEqual(await player("d-" + cat), { player: "Cat" });
  assert.deepEqual(await player("d-" + dan), { player: "Dan" });
  // Neither key is kept anywhere.
  const all = JSON.stringify(base.prepare("SELECT * FROM senders").all());
  assert.ok(!all.includes(first) && !all.includes(other));
  assert.equal(await send("ann-key-1"), 200, "Links from before still work");
});

test("a new link replaces the old one and needs no code", async () => {
  const { make, keyOf, send, open, ask, base } = await setup();
  await open();
  const old = await keyOf(await make(cat, "Cat", code));
  assert.equal(await open("another-code"), 204);
  assert.equal(base.prepare("SELECT * FROM joining").all().length, 1);
  assert.equal((await make(dan, "Dan", code)).status, 403, "The old code");
  const next = await keyOf(await make(cat, "Kitty"));
  assert.equal(await send(old), 401);
  assert.equal(await send(next), 200);
  assert.equal((await ask("owner-key", "DELETE", "/joining")).status, 204);
  assert.equal((await make(dan, "Dan", "another-code")).status, 403);
  assert.equal(await send(next), 200, "Whoever joined stays");
});

test("only a signed-in page of ours makes or removes anything", async () => {
  const { page, open, env, keyOf, make, ask } = await setup();
  await open();
  const body = JSON.stringify({ name: "Cat", code });
  const evil = "https://evil.example";
  assert.equal(
    (await page(cat, "POST", "/uploads/link", body, evil)).status,
    405,
  );
  assert.equal(
    (await page(cat, "DELETE", "/uploads/" + hash, undefined, evil)).status,
    405,
  );
  for (const [method, path] of [
    ["GET", "/uploads/link"],
    ["PUT", "/uploads/link"],
    ["POST", "/uploads"],
    ["GET", "/uploads/" + hash],
  ])
    assert.equal((await page(cat, method, path)).status, 405, method + path);
  const nobody = new Request(server + "/uploads/link", {
    method: "POST",
    body,
    headers: { origin: server },
  });
  assert.equal((await hosted(nobody, env)).status, 401);
  // A key gets nothing of a browser's rights, and only the owner manages.
  const key = await keyOf(await make(cat, "Cat", code));
  for (const [method, path] of [
    ["GET", "/senders"],
    ["PUT", "/joining"],
    ["DELETE", "/joining"],
    ["PUT", "/senders/d-" + cat + "/blocked"],
    ["GET", "/reports"],
  ])
    for (const who of [key, "ann-key-1", "reader-key"])
      assert.equal((await ask(who, method, path)).status, 404, who + path);
});

test("names and bodies that make no sense give no link", async () => {
  const { page, make, open, base } = await setup();
  await open();
  for (const name of ["", "  ", "\u200b", "a\nb", "x".repeat(65)])
    assert.equal((await make(cat, name, code)).status, 400, name);
  for (const body of ["", "x", "[]", "null", '{"name":5}'])
    assert.equal(
      (await page(cat, "POST", "/uploads/link", body)).status,
      400,
      body,
    );
  assert.equal((await make(cat, "Cat", "x".repeat(2000))).status, 400);
  assert.equal(base.prepare("SELECT * FROM senders").all().length, 0);
});

test("links a day are limited for one account and for everybody", async () => {
  const { make, open, base } = await setup();
  await open();
  const many = await Promise.all(
    Array.from({ length: limits.links + 3 }, () => make(cat, "Cat", code)),
  );
  assert.equal(many.filter((x) => x.status === 200).length, limits.links);
  assert.equal((await make(dan, "Dan", code)).status, 200);
  base.exec(`UPDATE days SET used = ${limits.allLinks} WHERE who = 'links'`);
  assert.equal((await make(dan, "Dan")).status, 429);
});

test("the owner sees who joined, and can block them", async () => {
  const { make, keyOf, open, ask, send, sent } = await setup();
  await open();
  const key = await keyOf(await make(cat, "Cat", code));
  assert.equal(await send(key), 200);
  const block = async (method: string, person = "d-" + cat) =>
    (await ask("owner-key", method, "/senders/" + person + "/blocked")).status;
  assert.equal(await block("PUT", "d-9"), 404);
  assert.equal(await block("PUT"), 204);
  assert.equal(await send(key), 401);
  assert.equal((await make(cat, "Cat", code)).status, 403);
  // Also what was on its way.
  const path = "/reports/d-" + cat + "/" + hash;
  assert.equal((await ask("reader-key", "GET", path)).status, 404);
  const [row] = (await (await ask("owner-key", "GET", "/senders")).json()) as {
    made: number;
  }[];
  assert.ok(Math.abs(Date.now() - row.made) < 60_000);
  assert.deepEqual(row, {
    person: "d-" + cat,
    name: "Cat",
    made: row.made,
    blocked: 1,
    used: 0,
  });
  assert.deepEqual(await sent(cat), { link: { name: "Cat", state: "off" } });
  assert.equal(await block("DELETE"), 204);
  assert.equal(await send(key), 200);
});

test("a player takes back only what they sent, and it stays away", async () => {
  const { make, keyOf, open, send, read, page, ...rest } = await setup();
  const { base, gone, ask, env, scans } = rest;
  await open();
  const key = await keyOf(await make(cat, "Cat", code));
  const back = async (discord: string, of = hash) =>
    (await page(discord, "DELETE", "/uploads/" + of)).status;
  assert.equal(await send(key), 200);
  assert.equal(await back(cat), 404, "Not read yet");
  await read("d-" + cat);
  await make(dan, "Dan", code);
  assert.equal(await back(dan), 404, "Of somebody else");
  const { id } = base
    .prepare("SELECT id FROM players WHERE name = 'Dan'")
    .get()!;
  await choose(env.DB, dan, Number(id));
  const seen = async () =>
    (
      (await (await page(dan, "GET", "/mine")).json()) as {
        matches: object[];
      }
    ).matches.length;
  assert.equal(await seen(), 1);

  assert.equal(await back(cat), 204);
  assert.deepEqual(gone, ["d-" + cat + "/" + hash]);
  assert.equal(await seen(), 0, "For everybody");
  for (const table of ["seats", "briefs"])
    assert.equal(base.prepare("SELECT * FROM " + table).all().length, 0);
  assert.equal(base.prepare("SELECT used FROM rooms").get()!.used, 0);
  assert.equal(await back(cat), 404);
  // The uploader still has the file and asks again after its next start.
  assert.equal(await send(key), 204);
  // Nor does a second copy bring it back that was on its way.
  const path = "/reports/d-" + cat + "/" + hash;
  assert.equal((await ask("reader-key", "GET", path)).status, 404);
  assert.deepEqual(
    await (await ask("owner-key", "GET", "/reports")).json(),
    [],
  );
  base.exec("UPDATE replays SET at = " + Date.now());
  assert.deepEqual(await unreadOf(env.DB, ["d-" + cat], Date.now()), []);
  assert.deepEqual([...scans], [], "Reads a whole table");
});

test("a player hears of an own replay that could not be read", async () => {
  const { make, keyOf, open, send, ask, page, env, read } = await setup();
  await open();
  const key = await keyOf(await make(cat, "Nobody", code));
  await send(key);
  await ask("reader-key", "PUT", "/reports/d-" + cat + "/" + hash, "no-name");
  await read("ann", "b".repeat(64));
  await choose(env.DB, cat, 1);
  const mine = (await (await page(cat, "GET", "/mine")).json()) as {
    unread: number[];
  };
  assert.equal(mine.unread.length, 1);
});

test("the light says whether the link of a player works", async () => {
  const { make, keyOf, open, send, ask, sent, base, scans } = await setup();
  await open();
  const light = async (state: string, name = "Cat") => {
    const { link } = (await sent(cat)) as {
      link: { state: string; name: string; at?: number };
    };
    assert.equal(link.state, state);
    assert.equal(link.name, name);
    return link.at;
  };
  const old = await keyOf(await make(cat, "Cat", code));
  await light("waiting");
  // An uploader asked for the first time, and nothing is read yet.
  await send(old);
  await light("works");
  const say = (state: string) =>
    ask("reader-key", "PUT", "/reports/d-" + cat + "/" + hash, state);
  await say("no-name");
  assert.ok(await light("name"));
  await say("unreadable");
  assert.ok(await light("unread"));
  // A new link begins again, whatever came through the old one.
  base.exec("UPDATE replays SET at = 5");
  const next = await keyOf(await make(cat, "Kitty"));
  await light("waiting", "Kitty");
  assert.equal(await send(old), 401);
  await light("waiting", "Kitty");
  // The server knows that replay already, but the uploader is connected.
  assert.equal(await send(next), 204);
  await light("works", "Kitty");
  // Only the newest one counts.
  const put = base.prepare(
    "INSERT INTO replays (person, hash, state, at) VALUES (?, ?, ?, ?)",
  );
  const soon = Date.now() + 1000;
  put.run("d-" + cat, "x", "unreadable", soon);
  await light("unread", "Kitty");
  put.run("d-" + cat, "y", "read", soon + 1);
  assert.equal(await light("works", "Kitty"), soon + 1);
  // The server takes nothing.
  for (const [shut, again] of [
    ["INSERT INTO stopped (at) VALUES (1)", "DELETE FROM stopped"],
    [
      `UPDATE days SET used = ${limits.each} WHERE who = 'd-${cat}'`,
      "DELETE FROM days",
    ],
    [
      `INSERT INTO rooms (person, used) VALUES ('ann', ${limits.ours})`,
      "DELETE FROM rooms",
    ],
  ]) {
    base.exec(shut);
    await light("closed", "Kitty");
    base.exec(again);
    await light("works", "Kitty");
  }
  assert.deepEqual([...scans], [], "Reads a whole table");
});

test("nobody who sends replays has to say who they are", async () => {
  const { env, make, keyOf, open, send, page, read, scans } = await setup();
  await open();
  const who = async (discord: string) => {
    const answer = await page(discord, "GET", "/mine");
    if (answer.status === 403) return;
    return ((await answer.json()) as { name: string }).name;
  };
  /** The reader is done with a replay in which these two played. */
  const report = async (discord: string, own: string, of = hash) => {
    const m = { ...example, played: "2026-12-01T10:00:00" };
    const seats = ["Cat", "Dan"].map((name, i) => ({
      account: account(i + 1),
      name,
      id: "p" + (i + 1),
      own: 1 as const,
      brief: JSON.stringify({ ...briefOf(m), own: name === own }),
    }));
    const answer = await hosted(
      new Request(server + "/reports/d-" + discord + "/" + of, {
        method: "PUT",
        body: "x",
        headers: {
          authorization: "Bearer reader-key",
          "content-type": "application/gzip",
          "content-length": "1",
          [header]: await pack({ seats }),
        },
      }),
      env,
    );
    assert.equal(answer.status, 201);
  };
  const key = await keyOf(await make(cat, "Cat", code));
  assert.equal(await who(cat), undefined);
  await send(key);
  await report(cat, "Cat");
  assert.equal(await who(cat), "Cat");
  // Dan was in that match, so the name is enough, however it is written.
  assert.equal(await who(dan), undefined);
  const other = await keyOf(await make(dan, "dan", code));
  assert.equal(await who(dan), "Dan");

  // What a player chose stays, whatever they send.
  assert.equal((await page(dan, "PUT", "/player/1")).status, 204);
  await send(other, "b".repeat(64));
  await report(dan, "Dan", "b".repeat(64));
  await make(dan, "Dan");
  assert.equal(await who(dan), "Cat");

  // Nobody has to be a player, and another site cannot decide that.
  const foreign = "https://b.example";
  const away = (origin?: string) =>
    page(dan, "DELETE", "/player", undefined, origin);
  assert.equal((await away(foreign)).status, 405);
  assert.equal((await page(dan, "GET", "/player")).status, 405);
  assert.equal(await who(dan), "Cat");
  assert.equal((await away()).status, 204);
  assert.equal((await away()).status, 204);
  assert.equal(await who(dan), undefined);
  assert.equal(await who(cat), "Cat");

  // With two of that name, the app has to ask.
  await env.DB.prepare(
    "INSERT INTO players (account, name, fold, seen) VALUES ('x', 'DAN', 'dan', 0)",
  )
    .bind()
    .all();
  await make(dan, "Dan");
  assert.equal(await who(dan), undefined);
  // Replays from a key of the owner say nothing about an account.
  await read("ann", "c".repeat(64));
  assert.equal(await who(dan), undefined);
  assert.deepEqual([...scans], [], "Reads a whole table");
});
