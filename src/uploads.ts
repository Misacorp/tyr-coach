// Sending one's own replays: the owner's join link, one's own upload link and
// what was sent. The server's part is platform/cloudflare/senders.ts.
export const uploader =
  "https://github.com/Misacorp/tyr-coach-uploader/releases";
/** Whether one's own link works. */
export type Light = {
  /** In the game. Replays are read for this player. */
  name: string;
  state:
    // Nothing used the link yet.
    | "waiting"
    | "works"
    // Nobody in the last replay has that name.
    | "name"
    // The last replay could not be read.
    | "unread"
    // No room, or enough for today. The uploader tries again by itself.
    | "closed"
    // The owner blocked this player.
    | "off";
  /** When the last replay was read, in milliseconds. */
  at?: number;
};
/** Without a link, the player never joined. */
export type Sending = { link?: Light };

const place = "join";
const codeIn = (hash: string) => /^#join=([\w-]{8,64})$/.exec(hash)?.[1];
export const hasCode = (hash: string) => !!codeIn(hash);
/** The code of a join link. It waits in this tab while Discord asks who this
 * is, and leaves the address, so that nobody copies it from there. */
export function takeCode() {
  const code = codeIn(location.hash);
  try {
    if (code) sessionStorage.setItem(place, code);
    return code ?? sessionStorage.getItem(place) ?? undefined;
  } catch {
    // A browser that keeps nothing. Whoever is signed in can still join.
    return code;
  } finally {
    if (code) history.replaceState(null, "", "/");
  }
}
export function dropCode() {
  try {
    sessionStorage.removeItem(place);
  } catch {
    // Then nothing was kept.
  }
}

async function ask(path: string, method: string, body?: string) {
  const signal = AbortSignal.timeout(15_000);
  return fetch("/uploads" + path, { method, body, signal, cache: "no-store" });
}
export async function sending() {
  const answer = await ask("", "GET");
  if (!answer.ok) throw Error("Server " + answer.status);
  return (await answer.json()) as Sending;
}
/** The new link, or why there is none. */
export async function makeLink(name: string, code?: string) {
  const answer = await ask("/link", "POST", JSON.stringify({ name, code }));
  if (answer.status === 403) return { trouble: "refused" as const };
  if (answer.status === 429) return { trouble: "many" as const };
  if (!answer.ok) throw Error("Server " + answer.status);
  return (await answer.json()) as { link: string };
}
