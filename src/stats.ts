import type { Brief } from "./brief.ts";
import { moveOff } from "./data.ts";
import type { Report } from "./report.ts";
import type { Tank } from "./tanks.ts";

// Stats v1. What a player reaches in each tank. See docs/replays.md#stats.
/** One match of one player. Nothing instead of a number is not known. */
export type Work = {
  dealt: number | null;
  assist: number | null;
  blocked: number | null;
  // Seconds from the moment tanks could drive.
  lived: number | null;
};

// The game's running totals arrive up to 2.1 seconds late.
const late = 3;
/** What the scoreboard says. Without one, the running totals of a player who
 * fell are final as well, when the recording went on for long enough. */
export function workOf(m: Report, id: string): Work {
  const player = m.players.find((p) => p.id === id)!;
  const fell = m.deaths.find((d) => d.victim === id)?.t;
  const over = m.scoreboard === "present";
  const done =
    fell !== undefined && !!m.counts?.length && m.durationS >= fell + late;
  const known = (official: number | null | undefined, stat: string) =>
    over
      ? (official ?? null)
      : done
        ? (m.counts!.findLast((c) => c.player === id && c.stat === stat)
            ?.total ?? 0)
        : null;
  const end = fell ?? (over ? m.durationS : undefined);
  return {
    dealt: known(player.damage, "damage"),
    assist: known(player.assist, "assist"),
    blocked: known(player.blocked, "blocked"),
    lived: end === undefined ? null : Math.max(0, Math.round(end - moveOff(m))),
  };
}

export const measures = [
  "dealt",
  "assist",
  "blocked",
  "lived",
  "wins",
] as const;
export type Measure = (typeof measures)[number];
/** Matches with a known number that an average needs. In fewer, a single good
 * match decides it. */
export const enough = 5;
/** One row for each tank: the average of every number, over the matches where
 * it is known. The best one of a column has enough of them. */
export function statsOf(list: Brief[]) {
  const tanks = new Map<Tank, Brief[]>();
  for (const b of list)
    if (b.tank) tanks.set(b.tank, [...(tanks.get(b.tank) ?? []), b]);
  const value = (b: Brief, of: Measure) => {
    if (of === "wins") return b.outcome && Number(b.outcome === "win");
    // The same damage as everywhere else in the app.
    if (of === "dealt" && b.total !== null) return b.total;
    return b.work?.[of];
  };
  const rows = [...tanks].map(([tank, matches]) => {
    const averages = measures.map((of) => {
      const known = matches.flatMap((b) => value(b, of) ?? []);
      return {
        n: known.length,
        mean: known.length
          ? known.reduce((sum, x) => sum + x, 0) / known.length
          : null,
      };
    });
    return {
      tank,
      matches: matches.length,
      ...(Object.fromEntries(
        measures.map((of, i) => [of, averages[i]]),
      ) as Record<Measure, (typeof averages)[number]>),
    };
  });
  const best = (of: Measure) =>
    Math.max(0, ...rows.map((r) => (r[of].n >= enough ? r[of].mean! : 0)));
  return {
    rows,
    best: Object.fromEntries(measures.map((of) => [of, best(of)])) as Record<
      Measure,
      number
    >,
  };
}
export type TankStats = ReturnType<typeof statsOf>["rows"][number];
export type Order = { by: Measure | "tank"; reverse: boolean };
/** The highest average first, or the names from A to Z, and the other way when
 * reversed. Tanks with too few matches come after all others both ways, and
 * those without any number last. */
export const sorted = (rows: TankStats[], { by, reverse }: Order) => {
  const way = reverse ? -1 : 1;
  if (by === "tank")
    return [...rows].sort((a, b) => way * a.tank.localeCompare(b.tank));
  const rank = ({ [by]: x }: TankStats) =>
    x.n >= enough ? 0 : x.mean === null ? 2 : 1;
  return [...rows].sort(
    (a, b) =>
      rank(a) - rank(b) ||
      way * ((b[by].mean ?? 0) - (a[by].mean ?? 0)) ||
      b.matches - a.matches,
  );
};
