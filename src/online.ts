import { briefOf, joinBriefs, readBrief, type Brief } from "./brief.ts";
import { newest } from "./history.ts";
import { type Insight, isEmpty, type Words } from "./insight.ts";
import { join, type Part } from "./merge.ts";
import { parseReports, reportByteLimit, type Report } from "./report.ts";
import { everything, type Page, pageSize, type Row } from "./rows.ts";
import { nobody, tab } from "./tab.ts";

// The matches that the server has for whoever is signed in. This module knows
// its addresses, and nothing else in the app does.
export const doors = { in: "/sign-in", out: "/sign-out" };
export type Player = { id: number; name: string; seen: number };
export type Answer =
  // Nothing of ours answers behind this page, for example while developing.
  | { is: "alone" }
  | { is: "out" }
  // Signed in, but has not said yet which player this is.
  | { is: "new" }
  // The matches known so far, and whether this look changed anything.
  // Also when own replays arrived lately that nobody could read, newest first.
  | { is: "in"; name: string; fresh: boolean; unread: number[] };

/** The minute a match began. The same on every device, so addresses of
 * matches keep working. No player begins two matches in a minute. */
export const minuteOf = (played: string) =>
  Math.floor((Date.parse(played + "Z") - Date.UTC(2020, 0)) / 60_000);
const beganIn = (minute: number) =>
  new Date(Date.UTC(2020, 0) + minute * 60_000).toISOString().slice(0, 19);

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

/** For somebody whose name is not in the list. It asks again in another tab,
 * because they may be in it by then. */
export async function beNobody(send: typeof fetch = fetch) {
  const answer = await send("/player", {
    method: "DELETE",
    signal: patience(),
  });
  if (!answer.ok) throw Error("Server " + answer.status);
  tab.set(nobody, "yes");
}

// Clocks and answers may overtake each other by this much.
const overlap = 60_000;
const few = 6;

export type Pool = ReturnType<typeof online>;
/** The player's matches. Only their briefs, and a report when one is opened. */
export function online(send: typeof fetch = fetch, size = pageSize) {
  // By match and then by recording.
  type Known = Row & { b: Brief };
  const games = new Map<string, Map<string, Known>>();
  const joined = new Map<string, Brief>();
  let last = 0,
    // Everything that began at or after this moment is known.
    down = "9",
    ended = false,
    // Signed in without a player, so the server has no matches for them.
    nameless = false;
  const ask = (path: string, cache: RequestCache) =>
    send("/mine" + path, { cache, signal: patience() });

  /** Whether any of these was not known yet. */
  function learn(rows: Row[], into = games, out = joined) {
    const changed = new Set<string>();
    for (const row of rows) {
      const b = readBrief(row.brief);
      if (!b || into.get(row.game)?.has(row.hash)) continue;
      if (!into.has(row.game)) into.set(row.game, new Map());
      into.get(row.game)!.set(row.hash, { ...row, b });
      changed.add(row.game);
    }
    for (const game of changed) {
      const b = joinBriefs(
        [...into.get(game)!.values()].map((r) => ({ b: r.b, team: !!r.own })),
      );
      if (b) out.set(game, { ...b, number: minuteOf(b.played!) });
    }
    return changed.size > 0;
  }
  async function page(query: Record<string, string>) {
    const answer = await ask("?" + new URLSearchParams(query), "no-store");
    if (!answer.ok) throw Error("Server " + answer.status);
    return (await answer.json()) as Page;
  }

  /** The first look brings the newest page, and later ones what is new. */
  async function look(): Promise<Answer> {
    const answer = await ask(
      "?" + (last ? "after=" + (last - overlap) : "most=" + size),
      "no-store",
    );
    if (answer.status === 401) return { is: "out" };
    const json = /json/.test(answer.headers.get("content-type") ?? "");
    nameless = answer.status === 403 && json;
    if (nameless) return { is: "new" };
    if (answer.status === 404 || (answer.ok && !json)) return { is: "alone" };
    if (!answer.ok) throw Error("Server " + answer.status);
    const { name, now, matches, unread, ...rest } =
      (await answer.json()) as Page & {
        name: string;
        now: number;
        unread?: number[];
      };
    if (!last) {
      down = rest.down;
      ended = !rest.more;
    }
    last = now;
    return { is: "in", name, fresh: learn(matches), unread: unread ?? [] };
  }
  type Want = "page" | "all" | number;
  let running: { want: Want; done: Promise<void> } | undefined;
  /** Another page of older matches, or as many as it takes. One after the
   * other, because each begins where the last one ended. */
  function older(want: Want = "page") {
    if (running?.want === want) return running.done;
    const next = {
      want,
      done: Promise.resolve(running?.done.catch(() => {})).then(() =>
        olderThan(want),
      ),
    };
    running = next;
    const over = () => {
      if (running === next) running = undefined;
    };
    next.done.then(over, over);
    return next.done;
  }
  async function olderThan(want: Want) {
    if (ended || nameless) return;
    const from = typeof want === "number" ? beganIn(want) : "";
    if (from && from >= down) return;
    const most = want === "page" ? size : everything;
    const found = await page({ before: down, from, most: String(most) });
    learn(found.matches);
    down = found.down;
    // With a limit in time, nobody knows what is behind it.
    if (!from) ended = !found.more;
    else if (!found.more) down = from;
  }
  const seen = new Map<string, Promise<Brief[]>>();
  /** Matches before this one in the same tank, newest first. They do not join
   * the others, because the matches between them are missing. */
  function before(b: Brief, most: number) {
    if (nameless || !b.tank || !b.played) return Promise.resolve([]);
    const key = b.played;
    if (!seen.has(key)) {
      const { tank, played } = b;
      const found = page({ before: played, tank, most: String(most) }).then(
        ({ matches }) => {
          const out = new Map<string, Brief>();
          learn(matches, new Map(), out);
          return newest([...out.values()]).filter((x) => x.played! < played);
        },
      );
      found.catch(() => seen.delete(key));
      seen.set(key, found);
    }
    return seen.get(key)!;
  }

  async function one({ hash, at, seat }: Row): Promise<Part | undefined> {
    const answer = await ask("/" + hash + "?at=" + at, "default");
    // Removed a moment ago.
    if (answer.status === 404) return;
    if (!answer.ok) throw Error("Server " + answer.status);
    try {
      const text = await new Response(
        answer.body!.pipeThrough(new DecompressionStream("gzip")),
      ).text();
      if (text.length > reportByteLimit) throw Error("Too large");
      // The same checks as for an opened file.
      const [m] = parseReports(text);
      return m.players.some((p) => p.id === seat) ? { m, seat } : undefined;
    } catch {
      return;
    }
  }
  // The last few, so that going back and forth is instant.
  const whole = new Map<
    string,
    { parts: number; m: Promise<Report | undefined> }
  >();
  async function load(game: string, number: number) {
    const parts = await Promise.all([...games.get(game)!.values()].map(one));
    const m = join(parts.filter((part) => !!part));
    if (!m) return;
    // It may hold more than any of the briefs.
    joined.set(game, {
      ...briefOf({ ...m, number }),
      own: joined.get(game)!.own,
    });
    return { ...m, number };
  }
  /** The match out of all its recordings, or nothing if it is gone. */
  function report(number: number): Promise<Report | undefined> {
    const game = gameOf(number);
    if (!game) return Promise.resolve(undefined);
    const parts = games.get(game)!.size;
    const old = whole.get(game);
    const m = old?.parts === parts ? old.m : load(game, number);
    whole.delete(game);
    whole.set(game, { parts, m });
    m.catch(() => whole.delete(game));
    for (const key of [...whole.keys()].slice(0, -few)) whole.delete(key);
    return m;
  }
  const gameOf = (number: number) =>
    [...joined].find(([, b]) => b.number === number)?.[0];

  let told: Promise<Insight[]> | undefined;
  /** Everything this account wrote, newest first. Asked for once. */
  function insights() {
    told ??= send("/insights", { cache: "no-store", signal: patience() }).then(
      (answer) => {
        if (!answer.ok) throw Error("Server " + answer.status);
        return answer.json() as Promise<Insight[]>;
      },
    );
    told.catch(() => (told = undefined));
    return told;
  }
  /** Keeps what somebody writes about a match, instead of what was there. */
  async function tell(
    where: number | Insight,
    about: string,
    { text, fits, t }: Words,
  ) {
    let place: Pick<Insight, "game" | "played" | "tank" | "map">;
    if (typeof where === "number") {
      const game = gameOf(where);
      const b = game && joined.get(game);
      if (!b) throw Error("Unknown match");
      place = { game, played: b.played!, tank: b.tank, map: b.map };
    } else place = where;
    const { game, played, tank, map } = place;
    const answer = await send("/insights/about/" + about, {
      method: "PUT",
      body: JSON.stringify({ text, fits, t, played }),
      signal: patience(),
    });
    if (!answer.ok) throw Error("Server " + answer.status);
    const others = (await insights()).filter(
      (x) => x.game !== game || x.about !== about,
    );
    const at = Date.now();
    const mine = { game, played, about, tank, map, text, fits, t, at };
    told = Promise.resolve(isEmpty(mine) ? others : [mine, ...others]);
  }
  /** When the newest known match was read. */
  const latest = () =>
    Math.max(
      0,
      ...[...games.values()].flatMap((g) => [...g.values()].map((r) => r.at)),
    );
  return {
    look,
    older,
    insights,
    tell,
    gameOf,
    latest,
    before,
    report,
    matches: () => newest([...joined.values()]),
    more: () => !ended && !nameless,
  };
}
