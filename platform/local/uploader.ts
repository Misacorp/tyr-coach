import { readdir, readFile, stat } from "node:fs/promises";
import { join } from "node:path";
import { replayByteLimit, replayState, sha256 } from "../shared/replay.ts";

type Settings = { server: string; key: string; folder: string };
/** The server does not accept this key. Trying again cannot help. */
export class KeyRefused extends Error {}

/** A safe address, or nothing. Plain HTTP only inside the own network. */
export function serverAddress(text: string) {
  if (!URL.canParse(text)) return;
  const { protocol, hostname, origin, username, password } = new URL(text);
  const own =
    hostname === "localhost" ||
    /^(127|10)(\.\d+){3}$/.test(hostname) ||
    /^192\.168(\.\d+){2}$/.test(hostname) ||
    /^172\.(1[6-9]|2\d|3[01])(\.\d+){2}$/.test(hostname);
  if (username || password) return;
  if (protocol === "https:" || (protocol === "http:" && own)) return origin;
}

export function uploader(
  { server, key, folder }: Settings,
  say: (text: string) => void,
  send: typeof fetch = fetch,
) {
  let before = new Map<string, string>();
  // What was settled, by file as it looked then and by content.
  const settled = new Map<string, string>();
  const there = new Set<string>();

  async function request(method: string, hash: string, body?: BodyInit) {
    const { status } = await send(server + "/replays/" + hash, {
      method,
      body,
      headers: { authorization: "Bearer " + key },
      // The key must never follow a redirect to somewhere else.
      redirect: "error",
      signal: AbortSignal.timeout(body ? 300_000 : 20_000),
    });
    if (status === 401 || status === 403) throw new KeyRefused();
    if (status === 429 || status >= 500) throw Error("Server " + status);
    return status;
  }

  async function settle(name: string, look: string) {
    const path = join(folder, name);
    const bytes = await readFile(path);
    // The game may have moved another match to this name in the meantime.
    if (signature(await stat(path)) !== look) return;
    const state = replayState(bytes);
    if (state === "done" && bytes.length <= replayByteLimit) {
      const hash = await sha256(bytes);
      if (!there.has(hash)) {
        let status = await request("HEAD", hash);
        if (status === 404) status = await request("PUT", hash, bytes);
        if (status === 201) say("Uploaded " + name);
        else if (status === 200) say("Already there: " + name);
        else say("Not accepted (" + status + "): " + name);
        if (status < 300) there.add(hash);
      }
    } else if (state !== "live") say("Not a replay this can upload: " + name);
    settled.set(name, look);
  }

  /** Upload what is new and complete. Throws when the server cannot take it. */
  return async function look() {
    const now = new Map<string, string>();
    const files: { name: string; at: number }[] = [];
    for (const name of await readdir(folder)) {
      if (!/\.replay$/i.test(name)) continue;
      const seen = await stat(join(folder, name)).catch(() => undefined);
      if (!seen?.isFile()) continue;
      now.set(name, signature(seen));
      files.push({ name, at: seen.mtimeMs });
    }
    const steady = files.filter(
      ({ name }) =>
        now.get(name) === before.get(name) &&
        now.get(name) !== settled.get(name),
    );
    before = now;
    // The oldest is the next one the game deletes.
    for (const { name } of steady.sort((a, b) => a.at - b.at))
      try {
        await settle(name, now.get(name)!);
      } catch (error) {
        // Moved or still locked by the game. Look again next time.
        if (!/^(ENOENT|EBUSY|EPERM|EACCES)$/.test(code(error))) throw error;
      }
  };
}
const signature = (s: { size: number; mtimeMs: number }) =>
  s.size + " " + s.mtimeMs;
const code = (error: unknown) =>
  String((error as { code?: unknown } | null)?.code);
