import assert from "node:assert/strict";
import { test } from "node:test";
import { collector } from "./collector.ts";
import { type Bucket, type Env, hosted, room } from "./hosted.ts";
import { sha256 } from "./replay.ts";
import { fakeReplay as replay } from "./synthetic.ts";
import { KeyRefused } from "./uploader.ts";
import worker, * as start from "./worker.ts";

// The runtime's own stream that insists on its size.
class Fixed extends TransformStream<Uint8Array, Uint8Array> {
  constructor(size: number) {
    let left = size;
    super({
      transform(part, to) {
        left -= part.length;
        if (left < 0) throw TypeError("Too long");
        to.enqueue(part);
      },
      flush() {
        if (left) throw TypeError("Too short");
      },
    });
  }
}
Object.assign(globalThis, { FixedLengthStream: Fixed });

type Saved = { bytes: Uint8Array<ArrayBuffer>; size: number; uploaded: Date };
function storage() {
  const items = new Map<string, Saved>();
  const item = (key: string) => {
    const found = items.get(key);
    return found ? { key, ...found } : null;
  };
  const bucket: Bucket = {
    head: async (key) => item(key),
    async get(key) {
      const found = item(key);
      return found && { ...found, body: new Blob([found.bytes]).stream() };
    },
    list: async ({ cursor }) => {
      const keys = [...items.keys()].sort();
      const at = Number(cursor ?? 0);
      return {
        objects: keys.slice(at, at + 1000).map((key) => item(key)!),
        truncated: keys.length > at + 1000,
        cursor: String(at + 1000),
      };
    },
    async put(key, body, options) {
      const bytes = new Uint8Array(await new Response(body).arrayBuffer());
      if ((await sha256(bytes)) !== options.sha256) throw Error("Checksum");
      items.set(key, { bytes, size: bytes.length, uploaded: new Date() });
    },
  };
  return { items, bucket };
}
const digest = (key: string) => sha256(new TextEncoder().encode(key));
async function setup() {
  const { items, bucket } = storage();
  const env: Env = {
    REPLAYS: bucket,
    PACE: { limit: async () => ({ success: true }) },
    PEOPLE: JSON.stringify({
      owner: await digest("owner-key"),
      ann: await digest("ann-key-1"),
      bob: await digest("bob-key-1"),
    }),
  };
  const ask = (
    key: string,
    method: string,
    path: string,
    body?: Uint8Array<ArrayBuffer>,
    size = body?.length,
  ) =>
    hosted(
      new Request("https://a.example" + path, {
        method,
        body,
        headers: {
          authorization: "Bearer " + key,
          ...(size === undefined ? {} : { "content-length": String(size) }),
        },
      }),
      env,
    );
  const status = async (...args: Parameters<typeof ask>) =>
    (await ask(...args)).status;
  return { items, env, ask, status };
}

test("a recording is saved once, in the place of its sender", async () => {
  const { items, status } = await setup();
  const bytes = replay("a".repeat(100_000));
  const at = "/replays/" + (await sha256(bytes));
  assert.equal(await status("ann-key-1", "HEAD", at), 404);
  assert.equal(await status("ann-key-1", "PUT", at, bytes), 201);
  assert.equal(await status("ann-key-1", "PUT", at, bytes), 200);
  assert.equal(await status("ann-key-1", "HEAD", at), 200);
  // Bob learns nothing about what Ann sent.
  assert.equal(await status("bob-key-1", "HEAD", at), 404);
  const [[key, saved]] = items;
  assert.equal(key, "ann/" + (await sha256(bytes)));
  assert.deepEqual(saved.bytes, bytes);
});

test("only known keys get in, each with its own rights", async () => {
  const { items, status } = await setup();
  const bytes = replay("a");
  const hash = await sha256(bytes);
  const at = "/replays/" + hash;
  for (const key of ["", "short", "wrong-key", hash, await digest("ann-key-1")])
    assert.equal(await status(key, "PUT", at, bytes), 401, key);
  // The owner reads and never sends. The others send and never read.
  assert.equal(await status("owner-key", "PUT", at, bytes), 405);
  assert.equal(await status("ann-key-1", "PUT", at, bytes), 201);
  for (const path of ["/replays", at, "/replays/ann/" + hash])
    assert.notEqual(await status("ann-key-1", "GET", path), 200, path);
  assert.equal(await status("ann-key-1", "DELETE", at), 405);
  assert.equal(items.size, 1);
});

test("anything but a complete recording of that content is refused", async () => {
  const { items, status } = await setup();
  const bytes = replay("a".repeat(100_000));
  const at = "/replays/" + (await sha256(bytes));
  const other = replay("b".repeat(100_000));
  assert.equal(await status("ann-key-1", "PUT", at, other), 503);
  assert.equal(await status("ann-key-1", "PUT", at, bytes, 99_000), 503);
  assert.equal(await status("ann-key-1", "PUT", at, bytes, 999_000), 503);
  assert.equal(await status("ann-key-1", "PUT", at, bytes, 65 << 20), 413);
  assert.equal(await status("ann-key-1", "PUT", at, bytes, 0), 411);
  for (const bad of [replay("a", 1), new Uint8Array(500)])
    assert.equal(
      await status("ann-key-1", "PUT", "/replays/" + (await sha256(bad)), bad),
      422,
    );
  for (const path of ["/", "/replays/x", "/replays/ann/" + at.slice(9)])
    assert.equal(await status("ann-key-1", "PUT", path, bytes), 404, path);
  assert.equal(items.size, 0);
});

test("limits hold for one person, for a day and for everything", async () => {
  const { items, env, status } = await setup();
  const bytes = replay("a");
  const at = "/replays/" + (await sha256(bytes));
  const fill = (person: string, count: number, size: number, days = 0) => {
    items.clear();
    const uploaded = new Date(Date.now() - days * 86_400_000);
    for (let i = 0; i < count; i++)
      items.set(person + "/" + i, { bytes, size, uploaded });
  };
  const put = () => status("ann-key-1", "PUT", at, bytes);
  fill("ann", 1, room.each);
  assert.equal(await put(), 507);
  fill("ann", room.daily, 1);
  assert.equal(await put(), 507);
  fill("ann", room.daily, 1, 2);
  assert.equal(await put(), 201);
  fill("bob", 4, room.all / 4);
  assert.equal(await put(), 507);
  fill("bob", 1001, 1);
  assert.equal(await put(), 507);
  fill("bob", 4, room.each / 4);
  assert.equal(await put(), 201);
  env.PACE.limit = async ({ key }) => ({ success: key !== "ann" });
  assert.equal(await put(), 429);
  assert.equal(await status("bob-key-1", "HEAD", at), 404);
});

test("the file Cloudflare starts exports only the handler", () => {
  assert.deepEqual(Object.keys(start), ["default"]);
});

test("trouble in storage says only to try again", async () => {
  const { env } = await setup();
  env.REPLAYS.head = () => Promise.reject(Error("private detail"));
  const request = () =>
    new Request("https://a.example/replays/" + "0".repeat(64), {
      method: "HEAD",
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

test("the owner collects each recording once, and checks it", async () => {
  const { items, env, status } = await setup();
  const sent = [];
  for (const [key, text] of [
    ["ann-key-1", "a"],
    ["bob-key-1", "b"],
  ]) {
    const bytes = replay(text);
    sent.push(await sha256(bytes));
    assert.equal(
      await status(key, "PUT", "/replays/" + sent.at(-1), bytes),
      201,
    );
  }
  // A thousand more, so that the list needs a second page.
  const [first] = items.values();
  for (let i = 0; i < 1000; i++) items.set("aaa/" + i, first);
  // Something else under a right name.
  items.set("cat/" + "0".repeat(64), first);
  const mine = new Map<string, Uint8Array>();
  const said: string[] = [];
  const look = (key: string) =>
    collector(
      { server: "https://a.example", key },
      {
        has: async (hash) => mine.has(hash),
        save: async (hash, bytes) => void mine.set(hash, bytes),
      },
      (text) => said.push(text),
      (url, init) => hosted(new Request(url as string, init), env),
    );
  const again = look("owner-key");
  await again();
  await again();
  assert.deepEqual([...mine.keys()].sort(), sent.sort());
  assert.deepEqual(said.sort(), [
    "Collected a new replay.",
    "Collected a new replay.",
    "Skipped a file that is not a complete replay.",
  ]);
  await assert.rejects(look("ann-key-1")(), /404/);
  await assert.rejects(look("wrong-key")(), KeyRefused);
});
