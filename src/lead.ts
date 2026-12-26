import { ourSide } from "./data.ts";
import type { Report } from "./report.ts";

export type Lead = { t: number; by: number }[];
/** How much more health our team has than the other, at every change. Starts at
 * the first loss: before it, tanks appear one by one and the sums still grow. */
export function leadOf(m: Report): Lead {
  const side = ourSide(m);
  const now: (number | undefined)[] = [];
  const steps: Lead = [];
  for (const { t, team, hp } of m.teamHealth) {
    const fell = hp < (now[team] ?? 0);
    const before = [...now];
    now[team] = hp;
    if (now[0] === undefined || now[1] === undefined) continue;
    const by = (x: (number | undefined)[]) => x[side]! - x[1 - side]!;
    if (!steps.length && fell) steps.push({ t, by: by(before) });
    if (steps.length) steps.push({ t, by: by(now) });
  }
  return steps;
}
