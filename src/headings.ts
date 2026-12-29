import type { Match } from "./analysis.ts";

export type Turn = { hull: number; gun: number };
/** An angle between -180 and 180 degrees. */
export const wrap = (angle: number) =>
  ((((angle + 180) % 360) + 360) % 360) - 180;

/**
 * Where hull and gun pointed at one moment. Rows mark clear turns, so the last
 * one counts until the next. Rows close together become one smooth turn.
 */
export function headingAt(m: Match, id: string, t: number): Turn | undefined {
  return turnIn(m.players.find((p) => p.id === id)?.headings, t);
}
/** The same out of the rows of one tank. */
export function turnIn(
  rows: (Turn & { t: number })[] | undefined,
  t: number,
): Turn | undefined {
  if (!rows?.length) return;
  const next = rows.findIndex((row) => row.t > t);
  const from = rows.at(next < 0 ? -1 : Math.max(0, next - 1))!;
  const to = rows[next];
  if (!to || from.t > t || to.t - from.t > 1) return from;
  const part = (t - from.t) / (to.t - from.t);
  const between = (a: number, b: number) => a + wrap(b - a) * part;
  return {
    hull: between(from.hull, to.hull),
    gun: between(from.gun, to.gun),
  };
}
