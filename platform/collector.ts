import type { Store } from "./intake.ts";
import { replayByteLimit, replayState, sha256 } from "./replay.ts";
import { KeyRefused } from "./uploader.ts";

type Settings = { server: string; key: string };

/** Saves every replay the server has and this computer does not. */
export function collector(
  { server, key }: Settings,
  store: Store,
  say: (text: string) => void,
  send: typeof fetch = fetch,
) {
  const refused = new Set<string>();
  async function get(path: string) {
    const answer = await send(server + "/replays" + path, {
      headers: { authorization: "Bearer " + key },
      // The key must never follow a redirect to somewhere else.
      redirect: "error",
      signal: AbortSignal.timeout(300_000),
    });
    if (answer.status === 401) throw new KeyRefused();
    if (!answer.ok) throw Error("Server " + answer.status);
    return answer;
  }
  return async function look() {
    let cursor: string | undefined;
    do {
      const page = (await (
        await get(cursor ? "?cursor=" + encodeURIComponent(cursor) : "")
      ).json()) as { replays: string[]; cursor?: string };
      for (const name of page.replays) {
        const hash = /^[a-z0-9-]{1,32}\/([0-9a-f]{64})$/.exec(name)?.[1];
        if (!hash || refused.has(hash) || (await store.has(hash))) continue;
        const bytes = new Uint8Array(
          await (await get("/" + name)).arrayBuffer(),
        );
        // The server is not trusted either.
        if (
          bytes.length > replayByteLimit ||
          (await sha256(bytes)) !== hash ||
          replayState(bytes) !== "done"
        ) {
          refused.add(hash);
          say("Skipped a file that is not a complete replay.");
          continue;
        }
        await store.save(hash, bytes);
        say("Collected a new replay.");
      }
      cursor = page.cursor;
    } while (cursor);
  };
}
