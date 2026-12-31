import type { Bush } from "./hides.ts";
import { type Tank, tanks } from "./tanks.ts";

// Chances v1. How likely somebody is in a bush at each second of the opening.
// See docs/replays.md#bushes.
/** Seconds after the start that a bush has a graph for. Some stay longer than
 * the opening lasts. */
export const span = 150;
export const weights = ["light", "medium", "heavy"] as const;
type Weight = (typeof weights)[number];
const second = (n: number) => Array.from({ length: n }, (_, t) => t);

// A stop is known to the second, but no team arrives at the same one twice.
const blur = 4,
  far = 3 * blur;
const bell = second(2 * far + 1).map((i) =>
  Math.exp(-((i - far) ** 2) / (2 * blur ** 2)),
);
const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);
const whole = sum(bell);
/** The same amounts, each spread over the seconds around it. */
const soft = (row: number[]) =>
  second(span + 1).map(
    (t) => sum(bell.map((part, i) => part * (row[t + i - far] ?? 0))) / whole,
  );

/** For each second, the share of starts in which each tank was there. When a
 * match had two at once, each is half of it, so all tanks together are the
 * chance that anybody is there. A tank that nobody could name has no part. */
export function chancesOf({ visits, starts }: Bush) {
  const rows = new Map<Tank, number[]>();
  for (const t of second(span + 1 + far)) {
    const there = visits.filter((v) => v.tank && v.from <= t && t < v.to);
    for (const match of new Set(there.map((v) => v.match))) {
      const names = new Set(
        there.flatMap((v) => (v.match === match && v.tank) || []),
      );
      for (const name of names) {
        if (!rows.has(name))
          rows.set(
            name,
            second(span + 1 + far).map(() => 0),
          );
        rows.get(name)![t] += 1 / names.size / starts;
      }
    }
  }
  const all = [...rows]
    .map(([tank, row]) => ({ tank, row: soft(row) }))
    .sort((a, b) => sum(b.row) - sum(a.row));
  const add = (some: typeof all) =>
    second(span + 1).map((t) => sum(some.map(({ row }) => row[t])));
  const total = add(all);
  const peak = Math.max(...total);
  // The time around the peak with at least half its chance.
  const busy = [total.indexOf(peak), total.indexOf(peak)];
  while (total[busy[0] - 1] >= peak / 2) busy[0]--;
  while (total[busy[1] + 1] >= peak / 2) busy[1]++;
  return {
    tanks: all,
    total,
    peak,
    busy,
    weights: weights.map((weight) => ({
      weight,
      row: add(all.filter(({ tank }) => tanks[tank][0] === weight)),
    })),
  };
}
export type Chances = ReturnType<typeof chancesOf>;
