import assert from "node:assert/strict";
import { once } from "node:events";
import {
  mkdtemp,
  readdir,
  readFile,
  rename,
  rm,
  stat,
  utimes,
  writeFile,
} from "node:fs/promises";
import { type AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { intake } from "./intake.ts";
import { folderKey, folderStore, receiver } from "./receiver.ts";
import { replayByteLimit, replayState, sha256 } from "./replay.ts";
import { KeyRefused, serverAddress, uploader } from "./uploader.ts";

// A made-up header in the shape the game writes, with some content after it.
function replay(content: string, live = 0, name = "Match") {
  const wide = Buffer.from(name + "\0", "utf16le");
  const head = Buffer.alloc(12 + 20 + 12 + 4);
  head.writeUInt32LE(0x1ca2e27f, 0);
  head.writeUInt32LE(7, 4);
  head.writeUInt32LE(1, 8);
  head.writeInt32LE(-wide.length / 2, 44);
  const flag = Buffer.alloc(4);
  flag.writeUInt32LE(live);
  return new Uint8Array(
    Buffer.concat([head, wide, flag, Buffer.from(content)]),
  );
}
async function folder(t: TestContext) {
  const path = await mkdtemp(join(tmpdir(), "replays-"));
  t.after(() => rm(path, { recursive: true }));
  return path;
}
async function serve(t: TestContext, path: string, key = "test-key") {
  const server = receiver(key, await folderStore(path));
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  return "http://127.0.0.1:" + (server.address() as AddressInfo).port;
}
async function twice(look: () => Promise<void>) {
  await look();
  await look();
}

test("the header tells complete, live and other files apart", () => {
  assert.equal(replayState(replay("a")), "done");
  assert.equal(replayState(replay("a", 1)), "live");
  assert.equal(replayState(replay("a").subarray(0, 40)), "other");
  assert.equal(replayState(new Uint8Array(200)), "other");
  assert.equal(replayState(new Uint8Array()), "other");
});

test("only safe addresses are accepted", () => {
  assert.equal(serverAddress("https://a.example/x"), "https://a.example");
  assert.equal(
    serverAddress("http://192.168.1.4:8787"),
    "http://192.168.1.4:8787",
  );
  for (const bad of [
    "http://a.example",
    "http://172.32.0.1",
    "http://192.168.1.4.example",
    "https://user:pass@a.example",
    "file:///tmp",
    "a.example",
  ])
    assert.equal(serverAddress(bad), undefined, bad);
});

test("the server checks key, size, content and kind before it saves", async () => {
  const saved = new Map<string, Uint8Array>();
  const store = {
    has: async (hash: string) => saved.has(hash),
    save: async (hash: string, bytes: Uint8Array) =>
      void saved.set(hash, bytes),
  };
  const bytes = replay("a");
  const hash = await sha256(bytes);
  async function call(method: string, path: string, init: RequestInit = {}) {
    const request = new Request("https://a.example" + path, {
      headers: { authorization: "Bearer key" },
      ...init,
      method,
    });
    return (await intake(request, "key", store)).status;
  }
  const at = "/replays/" + hash;
  for (const authorization of ["", "key", "Bearer other"])
    assert.equal(
      await call("PUT", at, { headers: { authorization }, body: bytes }),
      401,
    );
  assert.equal(
    (
      await intake(
        new Request("https://a.example" + at, {
          headers: { authorization: "Bearer " },
        }),
        "",
        store,
      )
    ).status,
    401,
  );
  assert.equal(await call("HEAD", at), 404);
  assert.equal(await call("GET", at), 405);
  assert.equal(await call("PUT", "/replays/../" + hash, { body: bytes }), 404);
  assert.equal(await call("PUT", at, { body: replay("b") }), 400);
  const live = replay("a", 1);
  assert.equal(
    await call("PUT", "/replays/" + (await sha256(live)), { body: live }),
    422,
  );
  // One part repeated past the limit, with no announced length.
  const part = new Uint8Array(8 * 1024 * 1024);
  let left = replayByteLimit / part.length + 1;
  const body = new ReadableStream({
    pull: (c) => (left-- ? c.enqueue(part) : c.close()),
  });
  assert.equal(
    await call("PUT", at, { body, duplex: "half" } as RequestInit),
    413,
  );
  assert.equal(saved.size, 0);
  assert.equal(await call("PUT", at, { body: bytes }), 201);
  assert.equal(await call("PUT", at, { body: bytes }), 200);
  assert.equal(await call("HEAD", at), 200);
  assert.deepEqual([...saved.keys()], [hash]);
});

test("everything is uploaded once, whatever the game calls it", async (t) => {
  const [game, mine] = [await folder(t), await folder(t)];
  // One match was already copied by hand under another name.
  await writeFile(join(mine, "Copied.replay"), replay("one"));
  await writeFile(join(game, "TyrReplay1.replay"), replay("one"));
  await writeFile(join(game, "TyrReplay2.replay"), replay("two"));
  await writeFile(join(game, "TyrReplay3.replay"), replay("three", 1));
  await writeFile(join(game, "Notes.txt"), "no");
  const old = new Date(Date.now() - 1e6);
  await utimes(join(game, "TyrReplay2.replay"), old, old);
  const said: string[] = [];
  const settings = {
    server: await serve(t, mine),
    key: "test-key",
    folder: game,
  };
  const look = uploader(settings, (text) => said.push(text));
  await look();
  assert.equal(said.length, 0, "a file must be steady for one round first");
  await look();
  assert.deepEqual(said, [
    "Uploaded TyrReplay2.replay",
    "Already there: TyrReplay1.replay",
  ]);
  const name = (await sha256(replay("two"))) + "-upload.replay";
  assert.deepEqual(
    (await readdir(mine)).sort(),
    [name, "Copied.replay"].sort(),
  );
  assert.deepEqual(
    new Uint8Array(await readFile(join(mine, name))),
    replay("two"),
  );
  assert.equal((await stat(join(mine, name))).mode & 0o777, 0o600);
  // The game moves its files along and reuses a name for the next match.
  said.length = 0;
  await rename(
    join(game, "TyrReplay2.replay"),
    join(game, "TyrReplay1.replay"),
  );
  await writeFile(join(game, "TyrReplay2.replay"), replay("four"));
  // The live one is complete now.
  await writeFile(join(game, "TyrReplay3.replay"), replay("three"));
  await twice(look);
  await twice(look);
  assert.deepEqual(said.sort(), [
    "Uploaded TyrReplay2.replay",
    "Uploaded TyrReplay3.replay",
  ]);
  assert.equal((await readdir(mine)).length, 4);
  // A new start asks again and sends nothing twice.
  said.length = 0;
  await twice(uploader(settings, (text) => said.push(text)));
  assert.ok(said.length === 3 && said.every((s) => s.startsWith("Already")));
});

test("a failed upload is tried again and a wrong key stops", async (t) => {
  const [game, mine] = [await folder(t), await folder(t)];
  await writeFile(join(game, "TyrReplay1.replay"), replay("one"));
  const settings = {
    server: await serve(t, mine),
    key: "test-key",
    folder: game,
  };
  let down = true;
  const said: string[] = [];
  const look = uploader(
    settings,
    (text) => said.push(text),
    async (...args) =>
      down ? new Response(null, { status: 503 }) : fetch(...args),
  );
  await look();
  await assert.rejects(look(), /503/);
  down = false;
  await look();
  assert.deepEqual(said, ["Uploaded TyrReplay1.replay"]);
  const wrong = uploader({ ...settings, key: "other" }, () => {});
  await wrong();
  await assert.rejects(wrong(), KeyRefused);
});

test("a folder keeps one private key", async (t) => {
  const path = await folder(t);
  const key = await folderKey(path);
  assert.match(key, /^([0-9a-f]{4}-){5}[0-9a-f]{4}$/);
  assert.equal(await folderKey(path), key);
  assert.equal((await stat(join(path, ".uploader-key"))).mode & 0o777, 0o600);
});
