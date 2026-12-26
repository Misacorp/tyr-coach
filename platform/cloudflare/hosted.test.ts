import assert from "node:assert/strict";
import { test } from "node:test";
import { gunzipSync, gzipSync } from "node:zlib";
import type { Report } from "../../src/report.ts";
import { parseReports } from "../../src/report.ts";
import { account, match } from "../../tests/recording.ts";
import { collector } from "../local/collector.ts";
import { fakeDatabase, fakeStorage } from "../shared/fakes.ts";
import { limits } from "../shared/limits.ts";
import { type Env, hosted } from "./hosted.ts";
import { readUpload } from "../aws/reader/reading.ts";
import { sha256 } from "../shared/replay.ts";
import { type Keys, presign } from "../shared/sign.ts";
import { pack } from "../shared/seats.ts";
import { briefOf } from "../../src/brief.ts";
import { example } from "../../src/example.ts";
import { fakeReplay } from "../shared/synthetic.ts";
import { KeyRefused } from "../local/uploader.ts";
import worker, * as start from "./worker.ts";

const server = "https://a.example";
const storage = "https://bucket.example";
const signer: Keys = { id: "signer", secret: "s1", region: "eu-north-1" };
const lambda = { ...signer, id: "lambda", secret: "s2", token: "to/ken+=" };
const digest = (text: string) => sha256(new TextEncoder().encode(text));
/** A made-up match of Bea and another player, marked as complete. */
const recording = () => {
  const bytes = match();
  new DataView(bytes.buffer, bytes.byteOffset).setUint32(30, 0, true);
  return bytes;
};
type Grant = { url: string; headers: Record<string, string> };

async function setup() {
  const { base, DB, scans } = fakeDatabase();
  const s3 = fakeStorage([signer, lambda]);
  const reports = new Map<string, Uint8Array<ArrayBuffer>>();
  const env: Env = {
    DB,
    REPORTS: {
      get: async (key) => {
        const found = reports.get(key);
        return found ? new Blob([found]).stream() : null;
      },
      put: async (key, value) =>
        void reports.set(key, new Uint8Array(value.slice(0))),
      delete: async (key) => void reports.delete(key),
    },
    PACE: { limit: async () => ({ success: true }) },
    BROWSE: { limit: async () => ({ success: true }) },
    PEOPLE: JSON.stringify({
      owner: { key: await digest("owner-key") },
      reader: { key: await digest("reader-key") },
      ann: { key: await digest("ann-key-1"), player: "bea" },
      bob: { key: await digest("bob-key-1"), player: "nobody" },
    }),
    STORAGE: storage,
    STORAGE_REGION: signer.region,
    STORAGE_KEY: signer.id,
    STORAGE_SECRET: signer.secret,
    DISCORD_ID: "1".repeat(18),
    DISCORD_SECRET: "app-secret",
    SESSION: "f".repeat(64),
  };
  /** What a program on the internet reaches. */
  const send = (async (url: string, init: RequestInit = {}) => {
    const headers = new Headers(init.headers);
    const { body } = init;
    // As fetch does before it sends.
    if (body && !headers.has("content-length"))
      headers.set(
        "content-length",
        String(
          typeof body === "string" ? body.length : (body as Buffer).length,
        ),
      );
    const request = new Request(url, { ...init, headers });
    return url.startsWith(storage) ? s3.answer(request) : hosted(request, env);
  }) as typeof fetch;
  const ask = (key: string, method: string, path: string, body?: BodyInit) =>
    send(server + path, {
      method,
      body,
      headers: { authorization: "Bearer " + key },
    });
  const status = async (...args: Parameters<typeof ask>) =>
    (await ask(...args)).status;
  /** What the uploader does. */
  const upload = async (key: string, bytes: Uint8Array<ArrayBuffer>) => {
    const path = "/replays/" + (await sha256(bytes));
    const answer = await ask(key, "POST", path + "?size=" + bytes.length);
    if (answer.status !== 200) return answer.status;
    const { url, headers } = (await answer.json()) as Grant;
    return (await send(url, { method: "PUT", headers, body: bytes })).status;
  };
  const settings = { server, key: "reader-key", storage, keys: lambda };
  /** What S3 and the Lambda do afterwards. */
  const read = async () => {
    const said = [];
    for (const path of [...s3.files.keys()])
      said.push(await readUpload(path, settings, send));
    return said;
  };
  return {
    scans,
    base,
    env,
    reports,
    files: s3.files,
    s3,
    send,
    ask,
    status,
    upload,
    read,
    settings,
  };
}

test("an address is signed exactly as in the example of AWS", async () => {
  // From "Authenticating Requests: Using Query Parameters". Not a real key.
  const url = await presign(
    {
      method: "GET",
      address: "https://examplebucket.s3.amazonaws.com/test.txt",
      seconds: 86400,
      now: new Date("2013-05-24T00:00:00Z"),
    },
    {
      id: "AKIAIOSFODNN7EXAMPLE",
      secret: "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY",
      region: "us-east-1",
    },
  );
  assert.match(
    url,
    /&X-Amz-Signature=aeeed9bbccd4d02ee5c0109b86d86835f995330da4c265957d157751f604d404$/,
  );
});

test("a good key does not help without encryption", async () => {
  const { env } = await setup();
  const headers = { authorization: "Bearer owner-key" };
  const at = async (from: string) =>
    (await hosted(new Request(from + "/reports", { headers }), env)).status;
  assert.equal(await at("http://a.example"), 403);
  assert.equal(await at(server), 200);
});

test("a replay becomes a report and is deleted", async () => {
  const { upload, read, files, reports, status, base, scans } = await setup();
  const bytes = recording();
  const hash = await sha256(bytes);
  assert.equal(await upload("ann-key-1", bytes), 200);
  assert.deepEqual([...files.keys()], ["ann/" + hash + "/1"]);
  assert.deepEqual(await read(), ["read"]);
  assert.equal(files.size, 0);
  const [report] = parseReports(
    gunzipSync(reports.get("ann/" + hash)!).toString(),
  );
  assert.equal(report.roster![report.squadSuggestion.host].name, "Bea");
  // Who was in it, for the pool.
  assert.deepEqual(
    base
      .prepare(
        `SELECT players.name, account, seat, own, game = hash AS lone FROM seats
         JOIN players ON id = player ORDER BY players.name`,
      )
      .all()
      .map((row) => ({ ...row })),
    [
      { name: "Bea", account: account(2), seat: "p2", own: 1, lone: 1 },
      { name: "Straße 1", account: account(1), seat: "p1", own: 0, lone: 1 },
    ],
  );
  // No account number leaves the reader.
  assert.doesNotMatch(JSON.stringify(report), /7656119/);
  assert.equal(await upload("ann-key-1", bytes), 204);
  // Bob learns nothing about what Ann sent.
  assert.equal(await upload("bob-key-1", bytes), 200);
  assert.deepEqual(await read(), ["no-name"]);
  assert.equal(files.size, 1, "Kept for a while, for another name");
  assert.equal(await upload("bob-key-1", bytes), 204);
  // The owner can remove one, and then it may come again.
  assert.equal(
    await status("owner-key", "DELETE", "/reports/ann/" + hash),
    204,
  );
  assert.equal(reports.size, 0);
  assert.equal(base.prepare("SELECT * FROM seats").all().length, 0);
  assert.equal(base.prepare("SELECT used FROM rooms").get()!.used, 0);
  assert.equal(await upload("ann-key-1", bytes), 200);
  assert.equal(base.prepare("SELECT * FROM replays").all().length, 2);
  assert.deepEqual([...scans], [], "Reads a whole table");
});

test("only known keys get in, each with its own rights", async () => {
  const { status, base } = await setup();
  const hash = "a".repeat(64);
  const place = "/reports/ann/" + hash;
  const wish = "/replays/" + hash + "?size=5";
  for (const key of ["", "short", "wrong-key", await digest("ann-key-1")])
    for (const path of [wish, place, "/reports", "/stopped"])
      assert.equal(await status(key, "POST", path), 401, key + path);
  assert.equal(await status("ann-key-1", "POST", wish), 200);
  // People send and never read.
  for (const path of ["/reports", place, "/stopped", "/"])
    for (const method of ["GET", "PUT", "DELETE"])
      assert.equal(await status("ann-key-1", method, path), 404, path);
  // The reader answers only what was asked for, and sees no reports.
  assert.equal(await status("reader-key", "GET", place), 200);
  assert.equal(await status("reader-key", "GET", "/reports/bob/" + hash), 404);
  assert.equal(await status("reader-key", "GET", "/reports/cat/" + hash), 404);
  for (const path of ["/reports", "/stopped", wish])
    assert.equal(await status("reader-key", "GET", path), 404, path);
  assert.equal(await status("reader-key", "DELETE", place), 405);
  // The owner sends no replays and writes no reports.
  assert.equal(await status("owner-key", "POST", wish), 404);
  assert.equal(await status("owner-key", "PUT", place, "x"), 405);
  assert.equal(base.prepare("SELECT * FROM replays").all().length, 1);
  // An uploader from before.
  assert.equal(await status("ann-key-1", "HEAD", "/replays/" + hash), 426);
  assert.equal(await status("ann-key-1", "PUT", "/replays/" + hash, "x"), 426);
});

test("an address fits one file, once, for a short time", async () => {
  const { ask, send, files, s3 } = await setup();
  const bytes = fakeReplay("a".repeat(1000));
  const hash = await sha256(bytes);
  const wish = "/replays/" + hash + "?size=" + bytes.length;
  const grant = async () =>
    (await (await ask("ann-key-1", "POST", wish)).json()) as Grant;
  const { url, headers } = await grant();
  const put = async (to: string, body: Uint8Array<ArrayBuffer>, more = {}) =>
    (await send(to, { method: "PUT", headers: { ...headers, ...more }, body }))
      .status;
  const same = bytes.slice().fill(1);
  assert.equal(await put(url, same), 400, "Other content");
  assert.equal(await put(url, fakeReplay("a")), 403, "Smaller");
  assert.equal(await put(url, new Uint8Array(1e6)), 403, "Larger");
  const other = Buffer.from(await sha256(same), "hex").toString("base64");
  assert.equal(await put(url, same, { "x-amz-checksum-sha256": other }), 403);
  assert.equal(await put(url, bytes, { "if-none-match": "x" }), 403);
  assert.equal(await put(url.replace("/ann/", "/bob/"), bytes), 403);
  assert.equal(
    await put(url.replace("Expires=" + limits.seconds, "Expires=9999"), bytes),
    403,
  );
  assert.equal((await send(url)).status, 403, "Reading");
  assert.equal((await send(url, { method: "DELETE" })).status, 403);
  const late = new Request(url, {
    method: "PUT",
    headers: { ...headers, "content-length": String(bytes.length) },
    body: bytes,
  });
  assert.equal(
    (await s3.answer(late, Date.now() + (limits.seconds + 1) * 1000)).status,
    403,
  );
  assert.equal(files.size, 0);
  assert.equal(await put(url, bytes), 200);
  assert.equal(await put(url, bytes), 412, "Again");
  // A second address for the same replay is for a file of its own.
  assert.equal(await put((await grant()).url, bytes), 200);
  assert.deepEqual(
    [...files.keys()],
    ["ann/" + hash + "/1", "ann/" + hash + "/2"],
  );
});

test("sizes that make no sense get no address", async () => {
  const { status, base } = await setup();
  const at = "/replays/" + "a".repeat(64);
  for (const size of [
    "",
    "?size=",
    "?size=0",
    "?size=-1",
    "?size=1.5",
    "?size=x",
    "?size=1e99",
  ])
    assert.equal(await status("ann-key-1", "POST", at + size), 400, size);
  const most = "?size=" + limits.replay;
  assert.equal(await status("ann-key-1", "POST", at + most + "1"), 413);
  for (const path of [
    "/",
    "/replays/x",
    at + "a",
    "/replays/ann/" + "a".repeat(64),
  ])
    assert.equal(await status("ann-key-1", "POST", path + most), 404, path);
  assert.equal(base.prepare("SELECT * FROM days").all().length, 0);
  assert.equal(await status("ann-key-1", "POST", at + most), 200);
});

test("limits hold for one person, for everybody and for storage", async () => {
  const { env, base, status } = await setup();
  let next = 0;
  const ask = (key = "ann-key-1") =>
    status(
      key,
      "POST",
      "/replays/" + String(next++).padStart(64, "0") + "?size=9",
    );
  // All at once, so that a gap between looking and counting would show.
  const many = await Promise.all(
    Array.from({ length: limits.each + 20 }, () => ask()),
  );
  assert.equal(many.filter((x) => x === 200).length, limits.each);
  assert.equal(many.filter((x) => x === 429).length, 20);
  assert.equal(await ask("bob-key-1"), 200);
  const used = (who: string) =>
    base.prepare("SELECT used FROM days WHERE who = ?").get(who)!.used;
  assert.equal(used("*"), limits.each + 1, "Refused ones do not count");
  base.prepare("UPDATE days SET used = ? WHERE who = '*'").run(limits.all - 1);
  assert.equal(await ask("bob-key-1"), 200);
  assert.equal(await ask("bob-key-1"), 429);
  assert.equal(used("bob"), 2);
  // A new day.
  base.exec("UPDATE days SET day = '2000-01-01'");
  assert.equal(await ask(), 200);

  const fill = (person: string, size: number) =>
    base
      .prepare("INSERT OR REPLACE INTO rooms (person, used) VALUES (?, ?)")
      .run(person, size);
  fill("ann", limits.mine);
  assert.equal(await ask(), 507);
  assert.equal(await ask("bob-key-1"), 200);
  fill("cat", limits.ours - limits.mine);
  assert.equal(await ask("bob-key-1"), 507);
  base.exec("DELETE FROM rooms");

  // The switch of the owner.
  assert.equal(await status("owner-key", "PUT", "/stopped"), 204);
  assert.equal(await ask(), 429);
  assert.equal(await status("owner-key", "DELETE", "/stopped"), 204);
  assert.equal(await ask(), 200);
  env.PACE.limit = async ({ key }) => ({ success: key !== "ann" });
  assert.equal(await ask(), 429);
  assert.equal(await ask("bob-key-1"), 200);
});

test("the reader trusts nothing in a file", async () => {
  const { upload, read, files, base, send, settings, s3 } = await setup();
  const states = () =>
    base
      .prepare("SELECT state FROM replays ORDER BY rowid")
      .all()
      .map((x) => x.state);
  assert.equal(await upload("ann-key-1", new Uint8Array(500)), 200);
  assert.equal(await upload("ann-key-1", fakeReplay("live", 1)), 200);
  assert.deepEqual(await read(), ["no-replay", "no-replay"]);
  assert.equal(files.size, 0);
  // The right start, and then nonsense. Kept, because a new decoder may help.
  const broken = fakeReplay("a".repeat(5000));
  assert.equal(await upload("ann-key-1", broken), 200);
  assert.deepEqual(await read(), ["unreadable"]);
  assert.equal(files.size, 1);
  assert.deepEqual(states(), ["no-replay", "no-replay", "unreadable"]);
  assert.equal(await upload("ann-key-1", broken), 204);
  files.clear();

  // Files that nobody asked for, or that S3 should never have let in.
  const good = recording();
  const hash = await sha256(good);
  files.set("bob/" + hash + "/1", good);
  files.set("../x", good);
  assert.deepEqual(await read(), ["unwanted", "strange"]);
  assert.deepEqual([...files.keys()], ["../x"]);
  files.clear();
  assert.equal(await upload("ann-key-1", good), 200);
  const path = "ann/" + hash + "/1";
  files.set(path, fakeReplay("b"));
  assert.deepEqual(await read(), ["different"]);
  base.exec("UPDATE replays SET state = 'asked'");
  files.set(path, new Uint8Array(limits.replay + 1));
  assert.deepEqual(await read(), ["no-replay"]);
  base.exec("UPDATE replays SET state = 'asked'");
  assert.equal(await readUpload(path, settings, send), "gone");
  // Trouble on the way keeps the file, for another try.
  files.set(path, good);
  const down = (async (url: string, init: RequestInit) =>
    init.method === "PUT"
      ? new Response(null, { status: 503 })
      : send(url, init)) as typeof fetch;
  await assert.rejects(readUpload(path, settings, down), /Server 503/);
  assert.equal(s3.files.size, 1);
  assert.deepEqual(await read(), ["read"]);
});

test("the reader's answers have limits too", async () => {
  const { ask, status, reports, send } = await setup();
  const hash = "a".repeat(64);
  const at = "/reports/ann/" + hash;
  await ask("ann-key-1", "POST", "/replays/" + hash + "?size=9");
  assert.equal(await status("reader-key", "PUT", at), 411);
  assert.equal(await status("reader-key", "PUT", at, "gone wrong"), 400);
  assert.equal(
    await status("reader-key", "PUT", at, "x".repeat(limits.report + 1)),
    413,
  );
  assert.equal(await status("reader-key", "GET", at), 200);
  // A report without a list of players, or with a strange one.
  const played = "2026-01-01T10:00:00";
  const brief = JSON.stringify(briefOf({ ...example, played }));
  const seat = {
    account: account(1),
    name: "a",
    id: "p1",
    own: 1 as const,
    brief,
  };
  for (const seats of [
    undefined,
    "",
    "x",
    pack({ seats: [] }),
    pack({ seats: Array(17).fill(seat) }),
    pack({ seats: [{ ...seat, account: "1" }] }),
    pack({ seats: [{ ...seat, name: "" }] }),
    pack({ seats: [{ ...seat, id: "x" }] }),
    pack({ game: "x", seats: [seat] }),
    pack({ seats: [{ ...seat, brief: "{}" }] }),
    pack({ seats: [{ ...seat, brief: brief + " ".repeat(4000) }] }),
    btoa(JSON.stringify({ seats: [seat] })),
  ]) {
    const headers = new Headers({
      authorization: "Bearer reader-key",
      "content-type": "application/gzip",
    });
    if (seats !== undefined) headers.set("x-seats", await seats);
    const answer = await send(server + at, {
      method: "PUT",
      headers,
      body: "x",
    });
    assert.equal(answer.status, 400, await seats);
  }
  assert.equal(reports.size, 0);
});

test("the file Cloudflare starts exports only the handler", () => {
  assert.deepEqual(Object.keys(start), ["default"]);
});

test("trouble in storage says only to try again", async () => {
  const { env } = await setup();
  env.DB.prepare = () => {
    throw Error("private detail");
  };
  const request = () =>
    new Request(server + "/replays/" + "0".repeat(64) + "?size=5", {
      method: "POST",
      headers: { authorization: "Bearer ann-key-1" },
    });
  const answer = await worker.fetch(request(), env);
  assert.equal(answer.status, 503);
  assert.equal(await answer.text(), "");
  assert.equal(
    (await worker.fetch(request(), { ...env, PEOPLE: "" })).status,
    503,
  );
});

test("the owner collects each report once, and checks it", async () => {
  const { upload, read, send, base, reports } = await setup();
  await upload("ann-key-1", recording());
  await upload("bob-key-1", recording());
  await upload("ann-key-1", fakeReplay("a"));
  await read();
  // More than one page of others, and something that is no report.
  const add = base.prepare(
    "INSERT INTO replays (person, hash, at, state) VALUES (?, ?, ?, 'read')",
  );
  for (let i = 1; i <= 600; i++) add.run("cat", "c" + i, i);
  for (const [i, bad] of [
    gzipSync("{}"),
    Buffer.from("junk"),
    gzipSync(Buffer.alloc(80e6)),
  ].entries()) {
    const hash = String(i).repeat(64);
    add.run("ann", hash, 700 + i);
    reports.set("ann/" + hash, new Uint8Array(bad));
  }
  const mine = new Map<string, Report>();
  const said: string[] = [];
  const shelf = {
    has: (source: string) => mine.has(source),
    add: (match: Report, source: string) => void mine.set(source, match),
  };
  const look = (key: string) =>
    collector(
      { server, key, person: "ann" },
      shelf,
      (text) => said.push(text),
      send,
    );
  const again = look("owner-key");
  assert.equal(await again(), 1);
  assert.equal(await again(), 0);
  assert.equal(await look("owner-key")(), 0, "After a restart");
  assert.equal(mine.size, 1);
  assert.deepEqual(said.slice(0, 4), [
    ...Array(3).fill("Skipped a report that is not valid."),
    "One replay could not be read (unreadable).",
  ]);
  await assert.rejects(look("ann-key-1")(), /404/);
  await assert.rejects(look("wrong-key")(), KeyRefused);
});
