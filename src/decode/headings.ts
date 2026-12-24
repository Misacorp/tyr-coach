// Where hulls and guns point. Mirrors offline/headings.py.
import { mod, roundInt, spend } from "./python.ts";
import type { Heading, Turn } from "./types.ts";

const STEP = 4; // Degrees a hull or gun must turn before it counts.
const wrap = (angle: number) => mod(angle + 180, 360) - 180;

/** Every clear turn of one tank. Without turret updates the gun points ahead. */
export function headings(hulls: Turn[], turrets: Turn[]): Heading[] {
  const events = [
    ...hulls.map(({ t, yaw }) => ({ t, kind: 0, yaw })),
    ...turrets.map(({ t, yaw }) => ({ t, kind: 1, yaw })),
  ].sort((a, b) => a.t - b.t || a.kind - b.kind || a.yaw - b.yaw);
  spend(events.length);
  const result: Heading[] = [];
  let hull: number | undefined;
  let gun = 0;
  for (const { t, kind, yaw } of events) {
    if (kind) gun = yaw;
    else hull = yaw;
    if (hull === undefined) continue;
    const row = {
      t,
      hull: roundInt(wrap(hull)),
      gun: roundInt(wrap(hull + gun)),
    };
    const last = result.at(-1);
    if (
      !last ||
      Math.abs(wrap(row.hull - last.hull)) >= STEP ||
      Math.abs(wrap(row.gun - last.gun)) >= STEP
    )
      result.push(row);
  }
  return result;
}
