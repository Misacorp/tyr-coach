import { parseReports, reportByteLimit, type Report } from "./report.ts";

// The matches that the server read for whoever is signed in. This module
// knows its addresses, and nothing else in the app does.
export const doors = { in: "/sign-in", out: "/sign-out" };
type Row = { hash: string; at: number };
export type Answer =
  // Nothing of ours answers behind this page, for example while developing.
  | { is: "alone" }
  | { is: "out" }
  // Signed in, but on nobody's list.
  | { is: "stranger"; id: string }
  | { is: "in"; matches: Report[]; more: boolean };

/** The minute a match began. The same on every device, so addresses of
 * matches keep working. No player begins two matches in a minute. */
export const minuteOf = (played: string) =>
  Math.floor((Date.parse(played + "Z") - Date.UTC(2020, 0)) / 60_000);

// Clocks and answers may overtake each other by this much.
const overlap = 60_000;
/** Each look brings matches that did not come before, newest first. */
export function online(send: typeof fetch = fetch, most = 12) {
  const seen = new Set<string>();
  let last = 0;
  const ask = (path: string, cache: RequestCache) =>
    send("/mine" + path, { cache, signal: AbortSignal.timeout(15_000) });
  async function one({ hash, at }: Row) {
    const answer = await ask("/" + hash + "?at=" + at, "default");
    // Removed a moment ago. Any other trouble may pass, so it stops the look.
    if (answer.status === 404) return [];
    if (!answer.ok) throw Error("Server " + answer.status);
    try {
      const text = await new Response(
        answer.body!.pipeThrough(new DecompressionStream("gzip")),
      ).text();
      if (text.length > reportByteLimit) throw Error("Too large");
      // The same checks as for an opened file.
      return parseReports(text)
        .filter((m) => m.played)
        .map((m) => ({ ...m, number: minuteOf(m.played!) }));
    } catch {
      return [];
    }
  }
  return async function look(): Promise<Answer> {
    const answer = await ask(
      "?after=" + Math.max(0, last - overlap),
      "no-store",
    );
    if (answer.status === 401) return { is: "out" };
    const json = /json/.test(answer.headers.get("content-type") ?? "");
    if (answer.status === 403 && json)
      return { is: "stranger", id: String((await answer.json()).id) };
    if (answer.status === 404 || (answer.ok && !json)) return { is: "alone" };
    if (!answer.ok) throw Error("Server " + answer.status);
    const rows = ((await answer.json()) as Row[]).filter(
      (row) => !seen.has(row.hash),
    );
    const now = rows.slice(0, most);
    const matches = (await Promise.all(now.map(one))).flat();
    for (const row of now) seen.add(row.hash);
    const more = rows.length > now.length;
    if (!more) last = Math.max(last, ...rows.map((row) => row.at));
    return { is: "in", matches, more };
  };
}
