import { join, type Part } from "./merge.ts";
import { parseReports, reportByteLimit, type Report } from "./report.ts";

// The matches that the server has for whoever is signed in. This module knows
// its addresses, and nothing else in the app does.
export const doors = { in: "/sign-in", out: "/sign-out" };
// One recording of a match, and which player in it is the one who looks.
type Row = { game: string; hash: string; seat: string; at: number };
export type Player = { id: number; name: string; seen: number };
export type Answer =
  // Nothing of ours answers behind this page, for example while developing.
  | { is: "alone" }
  | { is: "out" }
  // Signed in, but has not said yet which player this is.
  | { is: "new" }
  // All matches so far, and whether this look changed anything.
  | {
      is: "in";
      name: string;
      matches: Report[];
      fresh: boolean;
      more: boolean;
    };

/** The minute a match began. The same on every device, so addresses of
 * matches keep working. No player begins two matches in a minute. */
export const minuteOf = (played: string) =>
  Math.floor((Date.parse(played + "Z") - Date.UTC(2020, 0)) / 60_000);

const patience = () => AbortSignal.timeout(15_000);
/** Players whose name begins like this, or those with the most matches. */
export async function findPlayers(name: string, send: typeof fetch = fetch) {
  const answer = await send("/players?" + new URLSearchParams({ name }), {
    cache: "no-store",
    signal: patience(),
  });
  if (!answer.ok) throw Error("Server " + answer.status);
  return (await answer.json()) as Player[];
}
/** From now on the matches of this player are one's own. */
export async function bePlayer(id: number, send: typeof fetch = fetch) {
  const answer = await send("/player/" + id, {
    method: "PUT",
    signal: patience(),
  });
  if (!answer.ok) throw Error("Server " + answer.status);
}

// Clocks and answers may overtake each other by this much.
const overlap = 60_000;
/** Each look brings the newest matches that are still missing. */
export function online(send: typeof fetch = fetch, most = 12) {
  // By match and then by recording. Nothing for a report that is no use.
  const games = new Map<string, Map<string, Part | undefined>>();
  const joined = new Map<string, Report>();
  let last = 0;
  const ask = (path: string, cache: RequestCache) =>
    send("/mine" + path, { cache, signal: patience() });
  async function one({ hash, at, seat }: Row): Promise<Part | undefined> {
    const answer = await ask("/" + hash + "?at=" + at, "default");
    // Removed a moment ago. Any other trouble may pass, so it stops the look.
    if (answer.status === 404) return;
    if (!answer.ok) throw Error("Server " + answer.status);
    try {
      const text = await new Response(
        answer.body!.pipeThrough(new DecompressionStream("gzip")),
      ).text();
      if (text.length > reportByteLimit) throw Error("Too large");
      // The same checks as for an opened file.
      const [m] = parseReports(text);
      return m.played && m.players.some((p) => p.id === seat)
        ? { m, seat }
        : undefined;
    } catch {
      return;
    }
  }
  return async function look(): Promise<Answer> {
    const answer = await ask(
      "?after=" + Math.max(0, last - overlap),
      "no-store",
    );
    if (answer.status === 401) return { is: "out" };
    const json = /json/.test(answer.headers.get("content-type") ?? "");
    if (answer.status === 403 && json) return { is: "new" };
    if (answer.status === 404 || (answer.ok && !json)) return { is: "alone" };
    if (!answer.ok) throw Error("Server " + answer.status);
    const { name, matches: rows } = (await answer.json()) as {
      name: string;
      matches: Row[];
    };
    const missing = rows.filter(
      ({ game, hash }) => !games.get(game)?.has(hash),
    );
    const names = [...new Set(missing.map((row) => row.game))];
    const now = new Set(names.slice(0, most));
    const wanted = missing.filter((row) => now.has(row.game));
    const parts = await Promise.all(wanted.map(one));
    wanted.forEach(({ game, hash }, i) => {
      if (!games.has(game)) games.set(game, new Map());
      games.get(game)!.set(hash, parts[i]);
    });
    for (const game of now) {
      const m = join([...games.get(game)!.values()].filter((part) => !!part));
      if (m) joined.set(game, { ...m, number: minuteOf(m.played!) });
    }
    const more = names.length > now.size;
    if (!more) last = Math.max(last, ...rows.map((row) => row.at));
    return {
      is: "in",
      name,
      matches: [...joined.values()],
      fresh: now.size > 0,
      more,
    };
  };
}
