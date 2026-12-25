import { edges, type Brief, type Pair } from "./brief.ts";
import type { Tank } from "./tanks.ts";

// Stories v1. Five questions about many matches. Reasons, thresholds and what
// was left out: docs/replays.md#patterns. Every function takes all the matches
// it may use, so nothing here can look at a match that was not given.
const least = { matches: 3, hits: 10 };
// Recordings hold about four fifths of the damage a player deals. A claim that
// a player loses must therefore survive a quarter more damage dealt.
const clearly = 1.5;
const lead = 1.25;

/** What each match cost and brought, in the given order. */
export const trades = (list: Brief[]) =>
  list.flatMap((b) => (b.sums ? [{ m: b, ...b.sums, total: b.total }] : []));
export function tradeStory(rows: ReturnType<typeof trades>) {
  const behind = rows.filter((r) => (r.total ?? r.dealt) <= r.taken);
  return {
    ahead: rows.length - behind.length,
    of: rows.length,
    // Without the scoreboard, a match that looks lost may not have been.
    open: behind.some((r) => r.total === null),
  };
}

const near = 100;
/** Damage dealt and taken by distance, and what came from nobody in sight. */
export function ranges(list: Brief[]) {
  const bands = edges.slice(1).map((to, i) => {
    const rows = list.map((b) => b.ranges[i]);
    const sum = (key: number) => rows.reduce((n, row) => n + row[key], 0);
    return {
      from: edges[i],
      to,
      dealt: sum(0),
      taken: sum(1),
      hits: sum(2),
      matches: new Set(list.filter((_, n) => rows[n][2])),
    };
  });
  return { bands, unseen: list.reduce((n, b) => n + b.unseen, 0) };
}
export function rangeStory({ bands }: ReturnType<typeof ranges>) {
  const close = bands.filter((b) => b.to <= near);
  const sum = (key: "dealt" | "taken" | "hits") =>
    close.reduce((n, b) => n + b[key], 0);
  const matches = new Set(close.flatMap((b) => [...b.matches])).size;
  const dealt = sum("dealt"),
    taken = sum("taken");
  if (sum("hits") < least.hits || matches < least.matches) return;
  const kind =
    taken >= clearly * dealt
      ? "costly"
      : dealt >= lead * taken
        ? "strong"
        : "even";
  return { kind, dealt, taken } as const;
}

const shown = 8;
/** The opposing tanks with most damage exchanged, the worst trade first. */
export function rivals(list: Brief[]) {
  const found = new Map<
    Tank,
    { dealt: number; taken: number; hits: number; matches: number }
  >();
  for (const b of list)
    for (const [tank, dealt, taken, hits] of b.rivals) {
      const sum = found.get(tank);
      found.set(tank, {
        dealt: dealt + (sum?.dealt ?? 0),
        taken: taken + (sum?.taken ?? 0),
        hits: hits + (sum?.hits ?? 0),
        matches: 1 + (sum?.matches ?? 0),
      });
    }
  return [...found]
    .map(([tank, sum]) => ({ tank, ...sum }))
    .sort((a, b) => b.dealt + b.taken - a.dealt - a.taken)
    .slice(0, shown)
    .sort((a, b) => a.dealt - a.taken - (b.dealt - b.taken));
}
export function rivalStory(rows: ReturnType<typeof rivals>) {
  const known = rows.filter(
    (r) => r.matches >= least.matches && r.hits >= least.hits,
  );
  if (!known.length) return;
  const worst = known.find((r) => r.taken >= clearly * r.dealt);
  return worst
    ? { kind: "costly" as const, ...worst }
    : { kind: "even" as const };
}

export const places = (list: Brief[]) =>
  list.flatMap((b) => (b.place === null ? [] : [{ m: b, place: b.place }]));
export const firstThree = (rows: { place: number }[]) => ({
  early: rows.filter((r) => r.place <= 3).length,
  of: rows.length,
  chance: (3 * rows.length) / 8,
});

/** Shells by the side they came from, for tanks whose armor can stop some. */
export function armor(list: Brief[]) {
  const recorded = list.filter((b) => b.armor);
  const heavy = recorded.filter((b) => b.armor!.heavy);
  // A light tank is only judged when there is no armored one beside it.
  const used = heavy.length ? heavy : recorded;
  const add = (pairs: Pair[]) => ({
    hit: pairs.reduce((n, [hit]) => n + hit, 0),
    stopped: pairs.reduce((n, [, stopped]) => n + stopped, 0),
  });
  const all = used.map((b) => b.armor!);
  const tanks = [...new Set(used.map((b) => b.tank))].filter((t) => t !== null);
  return {
    sides: Array.from({ length: 9 }, (_, i) => add(all.map((a) => a.sides[i]))),
    front: add(all.map((a) => a.front)),
    rest: add(all.map((a) => a.rest)),
    tanks: tanks.sort(),
    partial: used.length < list.length,
  };
}
export function armorStory({ front, rest }: ReturnType<typeof armor>) {
  const all = (x: typeof front) => x.hit + x.stopped;
  const stopped = front.stopped + rest.stopped,
    of = all(front) + all(rest);
  if (of < least.hits) return;
  if (!stopped) return { kind: "none" as const, of };
  if (all(front) < least.hits || all(rest) < least.hits)
    return { kind: "some" as const, stopped, of };
  return {
    kind: "front" as const,
    front: front.stopped / all(front),
    rest: rest.stopped / all(rest),
  };
}
