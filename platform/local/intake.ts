import { replayByteLimit, replayState, sha256 } from "../shared/replay.ts";

// A recording is known by its content. The game reuses its file names.
export type Store = {
  has(hash: string): Promise<boolean>;
  save(hash: string, bytes: Uint8Array): Promise<void>;
};
const reply = (status: number) => new Response(null, { status });
const digest = (text: string) => sha256(new TextEncoder().encode(text));

// HEAD asks whether a recording is here. PUT brings it. Both are safe to repeat.
// 200 known, 201 saved, 401 key, 404 unknown, 413 size, 422 not a recording.
export async function intake(request: Request, key: string, store: Store) {
  // Compare digests, so the time taken says nothing about the key.
  const given = request.headers.get("authorization") ?? "";
  if (!key || (await digest(given)) !== (await digest("Bearer " + key)))
    return reply(401);
  const path = new URL(request.url).pathname;
  const hash = /^\/replays\/([0-9a-f]{64})$/.exec(path)?.[1];
  if (!hash) return reply(404);
  if (request.method === "HEAD")
    return reply((await store.has(hash)) ? 200 : 404);
  if (request.method !== "PUT") return reply(405);
  if (await store.has(hash)) return reply(200);
  const bytes = await read(request);
  if (!bytes) return reply(413);
  if ((await sha256(bytes)) !== hash) return reply(400);
  if (replayState(bytes) !== "done") return reply(422);
  await store.save(hash, bytes);
  return reply(201);
}

// Count what arrives. The announced length is only a claim.
async function read(request: Request) {
  if (Number(request.headers.get("content-length")) > replayByteLimit) return;
  const parts: Uint8Array[] = [];
  let size = 0;
  for await (const part of request.body ?? []) {
    size += part.length;
    if (size > replayByteLimit) return;
    parts.push(part);
  }
  const bytes = new Uint8Array(size);
  let at = 0;
  for (const part of parts) {
    bytes.set(part, at);
    at += part.length;
  }
  return bytes;
}
