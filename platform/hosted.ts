// The receiver on Cloudflare. The free plan gives a request 10 ms of work and
// 128 MB of memory, so a recording streams into storage, which checks its hash.
import { replayByteLimit, replayState, sha256 } from "./replay.ts";

// Only what is used here of the runtime's own types.
type Item = { key: string; size: number; uploaded: Date };
export type Bucket = {
  head(key: string): Promise<Item | null>;
  get(key: string): Promise<(Item & { body: ReadableStream }) | null>;
  list(options: {
    prefix?: string;
    cursor?: string;
  }): Promise<{ objects: Item[]; truncated: boolean; cursor?: string }>;
  put(
    key: string,
    body: ReadableStream,
    options: { sha256: string },
  ): Promise<unknown>;
};
export type Env = {
  REPLAYS: Bucket;
  PACE: { limit(options: { key: string }): Promise<{ success: boolean }> };
  // Name to SHA-256 of a key, as JSON. See people.ts.
  PEOPLE: string;
};
declare const FixedLengthStream: new (
  size: number,
) => TransformStream<Uint8Array, Uint8Array>;

/** May read everything and send nothing. All others send and read nothing. */
export const owner = "owner";
const gigabyte = 1e9;
// Storage is free up to 10 GB. Stay below it whatever happens.
export const room = { all: 8 * gigabyte, each: 2 * gigabyte, daily: 100 };
// The header holds up to 1000 versions and 4096 letters.
const header = 32 * 1024;

const reply = (status: number) =>
  new Response(null, { status, headers: { "cache-control": "no-store" } });

/** Whose key this is. The key itself is stored nowhere. */
export async function personOf(request: Request, people: string) {
  const key = /^Bearer (\S{8,200})$/.exec(
    request.headers.get("authorization") ?? "",
  )?.[1];
  if (!key) return;
  // Hashes of long random keys. How long the search takes tells nothing useful.
  const hash = await sha256(new TextEncoder().encode(key));
  return Object.entries(JSON.parse(people) as Record<string, string>).find(
    ([, known]) => known === hash,
  )?.[0];
}

/** Whether one more recording of this size fits, for all and for one person. */
async function fits(bucket: Bucket, person: string, size: number, now: number) {
  const { objects, truncated } = await bucket.list({});
  if (truncated) return false;
  const sum = (list: Item[]) => list.reduce((n, x) => n + x.size, size);
  const mine = objects.filter((x) => x.key.startsWith(person + "/"));
  const today = mine.filter((x) => now - x.uploaded.getTime() < 86_400_000);
  return (
    sum(objects) <= room.all &&
    sum(mine) <= room.each &&
    today.length < room.daily
  );
}

/** The start of a body, long enough to hold the header of a recording. */
async function beginning(reader: ReadableStreamDefaultReader<Uint8Array>) {
  const parts: Uint8Array[] = [];
  let size = 0;
  while (size < header) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    size += value.length;
  }
  const bytes = new Uint8Array(size);
  let at = 0;
  for (const part of parts) {
    bytes.set(part, at);
    at += part.length;
  }
  return bytes;
}

async function receive(request: Request, bucket: Bucket, key: string) {
  const size = Number(request.headers.get("content-length"));
  if (!request.body || !Number.isSafeInteger(size) || size <= 0)
    return reply(411);
  if (size > replayByteLimit) return reply(413);
  const [person, hash] = key.split("/");
  // Not the fault of the file, so the uploader keeps it and asks again.
  if (!(await fits(bucket, person, size, Date.now()))) return reply(507);
  const reader = request.body.getReader();
  const first = await beginning(reader);
  if (replayState(first) !== "done") {
    await reader.cancel();
    return reply(422);
  }
  reader.releaseLock();
  const { readable, writable } = new FixedLengthStream(size);
  const send = async () => {
    const writer = writable.getWriter();
    await writer.write(first);
    writer.releaseLock();
    await request.body!.pipeTo(writable);
  };
  // Storage keeps nothing when the size or the hash turns out different.
  const [saved, sent] = await Promise.allSettled([
    bucket.put(key, readable, { sha256: hash }),
    send(),
  ]);
  return reply(
    saved.status === "fulfilled" && sent.status === "fulfilled" ? 201 : 503,
  );
}

/** For the owner: a list of all recordings, or one of them. */
async function read(url: URL, bucket: Bucket) {
  if (url.pathname === "/replays") {
    const cursor = url.searchParams.get("cursor") ?? undefined;
    const page = await bucket.list({ cursor });
    return Response.json(
      {
        replays: page.objects.map((x) => x.key),
        cursor: page.truncated ? page.cursor : undefined,
      },
      { headers: { "cache-control": "no-store" } },
    );
  }
  const key = /^\/replays\/([a-z0-9-]{1,32}\/[0-9a-f]{64})$/.exec(
    url.pathname,
  )?.[1];
  const item = key && (await bucket.get(key));
  if (!item) return reply(404);
  return new Response(item.body, {
    headers: {
      "cache-control": "no-store",
      "content-type": "application/octet-stream",
      "x-content-type-options": "nosniff",
    },
  });
}

export async function hosted(request: Request, env: Env) {
  const person = await personOf(request, env.PEOPLE);
  if (!person) return reply(401);
  const url = new URL(request.url);
  if (person === owner)
    return request.method === "GET" ? read(url, env.REPLAYS) : reply(405);
  if (!(await env.PACE.limit({ key: person })).success) return reply(429);
  const hash = /^\/replays\/([0-9a-f]{64})$/.exec(url.pathname)?.[1];
  if (!hash) return reply(404);
  if (request.method !== "HEAD" && request.method !== "PUT") return reply(405);
  // Everyone has a place of their own, so nobody learns what others sent.
  const key = person + "/" + hash;
  const known = await env.REPLAYS.head(key);
  if (known) return reply(200);
  return request.method === "HEAD"
    ? reply(404)
    : receive(request, env.REPLAYS, key);
}

export default {
  async fetch(request: Request, env: Env) {
    try {
      return await hosted(request, env);
    } catch {
      // Nothing about the request goes into an answer or a log.
      return reply(503);
    }
  },
};
