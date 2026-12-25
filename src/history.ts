import type { FindingKind } from "./advice.ts";
import type { Brief } from "./brief.ts";

/** Newest first. Matches without a date follow by number. */
export const newest = <T extends { played?: string; number: number }>(
  list: T[],
) =>
  [...list].sort(
    (a, b) =>
      (b.played ?? "").localeCompare(a.played ?? "") || b.number - a.number,
  );

export const recent = 10;
/** Matches before this one in the same tank, newest first. Never later ones.
 * Different tanks play too differently. */
export function alike(list: Brief[], m: Brief) {
  const all = newest(list);
  return all
    .slice(all.findIndex((b) => b.number === m.number) + 1)
    .filter((b) => m.tank && b.tank === m.tank)
    .slice(0, recent);
}
/** Whether this match and those before it in the same tank hold a finding,
 * oldest first. */
export const habit = (before: Brief[], m: Brief, kind: FindingKind) =>
  [m, ...before]
    .slice(0, recent)
    .reverse()
    .map((b) => b.kinds.includes(kind));

const enough = 3;
/** The middle result of earlier matches in the same tank, once there are enough. */
export function usual(before: Brief[]) {
  const sums = before.flatMap((b) => b.sums ?? []);
  if (sums.length < enough) return;
  const middle = (list: number[]) => {
    const sorted = list.sort((a, b) => a - b);
    const half = sorted.length / 2;
    return (sorted[Math.floor(half)] + sorted[Math.ceil(half) - 1]) / 2;
  };
  return {
    dealt: middle(sums.map((x) => x.dealt)),
    taken: middle(sums.map((x) => x.taken)),
  };
}
