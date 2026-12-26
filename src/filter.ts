import type { Brief } from "./brief.ts";
import { mapName } from "./messages.ts";

export const spans = ["today", "week", "month"] as const;
export type Span = (typeof spans)[number];
/** Which matches a list or a graph is about. Without any of these, all. */
export type Filter = { tank?: string; map?: string; since?: Span };
export const isSpan = (text: unknown): text is Span =>
  spans.some((span) => span === text);

const two = (n: number) => String(n).padStart(2, "0");
/** What a clock on the wall says. Matches have their time in this form. */
export const wall = (d: Date) =>
  [d.getFullYear(), two(d.getMonth() + 1), two(d.getDate())].join("-") +
  "T" +
  [d.getHours(), d.getMinutes(), d.getSeconds()].map(two).join(":");

/** The first moment of today, of this week or of this month. */
export function startOf(since: Span, now = new Date()) {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  // A week begins on Monday, and getDay counts from Sunday.
  if (since === "week")
    start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  if (since === "month") start.setDate(1);
  return wall(start);
}

export function filtered(
  list: Brief[],
  { tank, map, since }: Filter,
  now?: Date,
) {
  const from = since && startOf(since, now);
  return list.filter(
    (b) =>
      (!tank || b.tank === tank) &&
      (!map || mapName(b.map) === map) &&
      // Nobody knows when a match without a date was.
      (!from || (b.played ?? "") >= from),
  );
}

/** Everything that a filter can choose, the most played first. A name from an
 * address stays a choice, even without matches. */
export function choices(list: (string | null)[], chosen?: string) {
  const times = new Map<string, number>(chosen ? [[chosen, 0]] : []);
  for (const name of list)
    if (name) times.set(name, (times.get(name) ?? 0) + 1);
  return [...times]
    .sort(([a, n], [b, m]) => m - n || a.localeCompare(b))
    .map(([name]) => name);
}
