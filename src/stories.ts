import { apart, armored } from "./advice.ts";
import { driven, scored } from "./history.ts";
import { interactions } from "./interactions.ts";
import { shellsAt } from "./received.ts";
import type { Report } from "./report.ts";
import { shotSummary } from "./shots.ts";
import { model, type Tank } from "./tanks.ts";

// Stories v1. Five questions about many matches. Reasons, thresholds and what
// was left out: docs/replays.md#patterns. Every function takes all the matches
// it may use, so nothing here can look at a match that was not given.
const least = { matches: 3, hits: 10 };
// Recordings hold about four fifths of the damage a player deals. A claim that
// a player loses must therefore survive a quarter more damage dealt.
const clearly = 1.5;
const lead = 1.25;
const host = (m: Report) => m.squadSuggestion.host;

/** What each match cost and brought, in the given order. */
export function trades(reports: Report[]) {
  return reports
    .filter((m) => m.hits)
    .map((m) => {
      const { dealt, taken } = shotSummary(m, host(m));
      return { m, dealt, taken, total: scored(m, host(m), dealt) };
    });
}
export function tradeStory(rows: ReturnType<typeof trades>) {
  const behind = rows.filter((r) => (r.total ?? r.dealt) <= r.taken);
  return {
    ahead: rows.length - behind.length,
    of: rows.length,
    // Without the scoreboard, a match that looks lost may not have been.
    open: behind.some((r) => r.total === null),
  };
}

const edges = [0, 50, 100, 150, 200, Infinity];
const near = 100;
/** Damage dealt and taken by distance, and what came from nobody in sight. */
export function ranges(reports: Report[]) {
  const bands = edges.slice(1).map((to, i) => ({
    from: edges[i],
    to,
    dealt: 0,
    taken: 0,
    hits: 0,
    matches: new Set<Report>(),
  }));
  let unseen = 0;
  for (const m of reports)
    for (const row of interactions(m, host(m))) {
      if (!row.amount) continue;
      if (row.kind === "taken" && !row.other && row.source === "shell")
        unseen += row.amount;
      if (row.range === undefined || !row.other) continue;
      const band = bands.find((b) => row.range! < b.to)!;
      band[row.kind] += row.amount;
      band.hits++;
      band.matches.add(m);
    }
  return { bands, unseen };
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
export function rivals(reports: Report[]) {
  const found = new Map<
    Tank,
    { dealt: number; taken: number; hits: number; matches: Set<Report> }
  >();
  for (const m of reports)
    for (const row of interactions(m, host(m))) {
      const tank = row.other && model(m, row.other);
      if (!tank || !row.amount) continue;
      const sum = found.get(tank) ?? {
        dealt: 0,
        taken: 0,
        hits: 0,
        matches: new Set(),
      };
      sum[row.kind] += row.amount;
      sum.hits++;
      sum.matches.add(m);
      found.set(tank, sum);
    }
  return [...found]
    .map(([tank, sum]) => ({ tank, ...sum, matches: sum.matches.size }))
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

/** The place in the order the own team fell. Eighth is last, or alive. */
export function placeOf(m: Report) {
  const team = m.players.find((p) => p.id === host(m))!.team;
  const mates = new Set(
    m.players.filter((p) => p.team === team).map((p) => p.id),
  );
  if (mates.size !== 8) return null;
  const death = m.deaths.find((d) => d.victim === host(m));
  // Without a scoreboard the recording may have stopped before the end.
  if (!death) return m.scoreboard === "present" ? 8 : null;
  return (
    1 + m.deaths.filter((d) => mates.has(d.victim) && d.t < death.t).length
  );
}
export const places = (reports: Report[]) =>
  reports.flatMap((m) => {
    const place = placeOf(m);
    return place === null ? [] : [{ m, place }];
  });
export const firstThree = (rows: { place: number }[]) => ({
  early: rows.filter((r) => r.place <= 3).length,
  of: rows.length,
  chance: (3 * rows.length) / 8,
});

// Nine slices of 40 degrees, so that three of them are exactly the front.
const slices = 9;
/** Shells by the side they came from, for tanks whose armor can stop some. */
export function armor(reports: Report[]) {
  const recorded = reports.filter((m) => m.blocked && m.hits);
  const heavy = recorded.filter((m) => armored.includes(driven(m)!));
  // A light tank is only judged when there is no armored one beside it.
  const used = heavy.length ? heavy : recorded;
  const sides = Array.from({ length: slices }, () => ({ hit: 0, stopped: 0 }));
  const front = { hit: 0, stopped: 0 },
    rest = { hit: 0, stopped: 0 };
  for (const m of used)
    for (const shell of shellsAt(m, host(m))) {
      if (shell.side === null) continue;
      const key = shell.blocked ? "stopped" : "hit";
      const turn = (shell.side + 360) % 360;
      sides[Math.round(turn / (360 / slices)) % slices][key]++;
      (Math.abs(shell.side) <= apart ? front : rest)[key]++;
    }
  const tanks = [...new Set(used.map(driven))].filter((t) => t !== undefined);
  return {
    sides,
    front,
    rest,
    tanks: tanks.sort(),
    partial: used.length < reports.length,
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
