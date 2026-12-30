import type { Point, Sample } from "./analysis.ts";
import type { Brief } from "./brief.ts";
import { bushes } from "./bushes.ts";
import { moveOff, ourSide } from "./data.ts";
import { mapKey } from "./maps.ts";
import { median } from "./received.ts";
import type { Report } from "./report.ts";
import type { Spawn } from "./spawn.ts";
import { model, type Tank } from "./tanks.ts";

// Hides v1. Where a team stood in bushes at the start. See
// docs/replays.md#bushes.
/** Seconds after the start in which a stop is still part of the opening. */
export const opening = 120;
// Metres and seconds. A tank that moves less for that long has stopped, and it
// is in a bush when its middle is this close to the edge of one.
const still = 6,
  least = 8,
  reach = 4;
/** One stop in a bush: place, first and last second after the start, tank, and
 * whether the player queued with that tank. */
export type Hide = [
  x: number,
  y: number,
  from: number,
  to: number,
  tank: Tank | null,
  squad: 0 | 1,
];

const read = new Map<string, number[]>();
/** The circles of a map as numbers, or nothing on a map without a picture. */
function circles(map: string) {
  const key = mapKey(map);
  if (!Object.hasOwn(bushes, key)) return;
  if (!read.has(key)) read.set(key, bushes[key].split(" ").map(Number));
  return read.get(key)!;
}
/** Whether a tank there is in a bush. Nothing where nobody knows the bushes. */
export function inBush(map: string, { x, y }: Point) {
  const list = circles(map);
  if (!list) return;
  for (let i = 0; i < list.length; i += 3)
    if (Math.hypot(x - list[i], y - list[i + 1]) <= list[i + 2] + reach)
      return true;
  return false;
}

/** Every stop that began in those seconds, and when the tank drove on. */
export function stops(track: Sample[], since: number, until: number) {
  const found: (Point & { from: number; to: number })[] = [];
  let first = track.findIndex((p) => p.t >= since);
  while (first >= 0 && first < track.length && track[first].t <= until) {
    const start = track[first];
    const away = track.findIndex(
      (p, i) => i > first && Math.hypot(p.x - start.x, p.y - start.y) > still,
    );
    const last = track[away < 0 ? track.length - 1 : away - 1];
    // Nothing is recorded while a tank stands, so it stood until it was away.
    const to = away < 0 ? last.t : track[away].t;
    if (to - start.t < least) first++;
    else {
      const [x, y] = [(start.x + last.x) / 2, (start.y + last.y) / 2];
      found.push({ x, y, from: start.t, to });
      first = away;
    }
  }
  return found;
}

/** Where the whole team of this player stood in bushes at the start. Nothing
 * when nobody knows the bushes. */
export function hidesOf(m: Report): Hide[] | undefined {
  if (!circles(m.map)) return;
  const off = moveOff(m),
    ours = ourSide(m);
  return m.players
    .filter((p) => p.team === ours)
    .flatMap(({ id, positions }) => {
      const end = m.deaths.find((d) => d.victim === id)?.t ?? m.durationS;
      return (
        stops(positions, off, off + opening)
          // Still where the match began.
          .filter((s) => s.from - off >= least && inBush(m.map, s))
          .map(({ x, y, from, to }): Hide => [
            Math.round(x),
            Math.round(y),
            Math.round(from - off),
            Math.round(Math.max(from, Math.min(to, end)) - off),
            model(m, id) ?? null,
            m.squadSuggestion.members.includes(id) ? 1 : 0,
          ])
      );
    });
}

// Metres around one place that count as the same bush, in how many matches
// somebody has to stop there, and how many bushes a map can show.
const near = 15,
  often = 3,
  shown = 6;
export type Bush = Point & {
  // Of all starts from that side.
  share: number;
  matches: number;
  // In how many of these it was somebody of the own squad.
  squad: number;
  // When a tank is usually there, in seconds after the start.
  from: number;
  to: number;
  // The most common first.
  tanks: Tank[];
};
/** The bushes that teams from one side use again and again at the start, the
 * most used first, and from how many matches that comes. */
export function usualBushes(list: Brief[], side: Spawn) {
  const starts = list.filter((b) => b.from === side && b.hides);
  let left = starts.flatMap((b, match) =>
    b.hides!.map(([x, y, from, to, tank, squad]) => ({
      ...{ match, x, y, from, to, tank, squad },
    })),
  );
  const matches = (some: typeof left) => new Set(some.map((h) => h.match)).size;
  const found: Bush[] = [];
  while (found.length < shown) {
    let best: typeof left = [];
    for (const a of left) {
      const around = left.filter(
        (b) => Math.hypot(a.x - b.x, a.y - b.y) <= near,
      );
      if (matches(around) > matches(best)) best = around;
    }
    if (matches(best) < often) break;
    left = left.filter((h) => !best.includes(h));
    const tanks = new Map<Tank, number>();
    for (const tank of new Set(best.map((h) => h.tank)))
      if (tank) tanks.set(tank, matches(best.filter((h) => h.tank === tank)));
    const typical = (key: "x" | "y" | "from" | "to") =>
      median(best.map((h) => h[key]));
    found.push({
      x: typical("x"),
      y: typical("y"),
      share: matches(best) / starts.length,
      matches: matches(best),
      squad: matches(best.filter((h) => h.squad)),
      from: typical("from"),
      to: typical("to"),
      tanks: [...tanks].sort((a, b) => b[1] - a[1]).map(([tank]) => tank),
    });
  }
  return { starts: starts.length, bushes: found };
}
