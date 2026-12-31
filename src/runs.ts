import type { Point, Sample } from "./analysis.ts";
import type { Brief } from "./brief.ts";
import { magnify, steer } from "./camera.ts";
import { moveOff, projection } from "./data.ts";
import type { Turn } from "./headings.ts";
import type { Report } from "./report.ts";

/** More at once is only a tangle, and each one is 0.3 megabytes to load. */
export const most = 20;

type Timed = { t: number };
/** One match of a player, only with what a race against others needs. All
 * times count from the moment when tanks could drive. */
export type Run = {
  b: Brief;
  track: Sample[];
  headings: (Turn & Timed)[];
  health: ({ hp: number } & Timed)[];
  // When it lost health.
  hits: number[];
  end: number;
  // Left is alive when the recording stopped, before the match did.
  how: "survived" | "fell" | "left";
};
export function runOf(m: Report, b: Brief): Run | undefined {
  const id = m.squadSuggestion.host;
  const me = m.players.find((p) => p.id === id)!;
  if (!me.positions.length) return;
  const off = moveOff(m);
  const loss = m.deaths.find((d) => d.victim === id);
  const last = loss?.t ?? m.durationS;
  const since = <T extends Timed>(rows: T[] = []) =>
    rows.filter((x) => x.t <= last).map((x) => ({ ...x, t: x.t - off }));
  return {
    b,
    track: since(me.positions),
    headings: since(me.headings),
    health: since(m.health?.filter((h) => h.player === id)),
    hits: since(m.hits?.filter((h) => h.victim === id)).map((h) => h.t),
    end: last - off,
    how: loss ? "fell" : m.outcome ? "survived" : "left",
  };
}

/** The best one first: whoever survived, and of those a win, then the most
 * damage. Of the others, whoever lasted longest. */
export function ranked(runs: Run[]) {
  const alive = (r: Run) => Number(r.how === "survived");
  const won = (r: Run) => Number(r.b.outcome === "win");
  const dealt = ({ b }: Run) => b.total ?? b.sums?.dealt ?? 0;
  return [...runs].sort(
    (a, b) =>
      alive(b) - alive(a) ||
      (alive(a) ? won(b) - won(a) || dealt(b) - dealt(a) : b.end - a.end),
  );
}

// Around all routes, in units of the 800 by 800 map.
const margin = 60,
  // Closer, and a map is hard to recognise.
  closest = 2.5;
/** The part of the map that all of these runs need, and other places on it,
 * each with so many metres around it. */
export function viewOf(
  map: string,
  runs: Run[],
  others: Point[] = [],
  around = 0,
) {
  const full = projection({ map, players: [] });
  const places = [
    ...runs.flatMap((r) => r.track),
    ...others.flatMap(({ x, y }) => [
      { x: x - around, y: y - around },
      { x: x + around, y: y + around },
    ]),
  ];
  if (!places.length) return full;
  const span = (list: number[]) => {
    const low = list.reduce((a, b) => Math.min(a, b), Infinity),
      high = list.reduce((a, b) => Math.max(a, b), -Infinity);
    return { middle: (low + high) / 2, size: high - low + 2 * margin };
  };
  const x = span(places.map((p) => full.x(p.x))),
    y = span(places.map((p) => full.y(p.y)));
  const zoom = Math.max(1, Math.min(closest, 800 / Math.max(x.size, y.size)));
  return magnify(full, zoom, steer({ x: x.middle, y: y.middle }, zoom));
}
