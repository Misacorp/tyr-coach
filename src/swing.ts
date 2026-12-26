import { ourSide } from "./data.ts";
import { leadOf } from "./lead.ts";
import type { Report } from "./report.ts";

export type Swing = {
  start: number;
  end: number;
  // Health that the lead moved. Above zero, it moved to our team.
  by: number;
  // Tanks lost in that time.
  ours: number;
  theirs: number;
  // Whether it went to the winner. Without a result nobody can say.
  decided: boolean;
};
// Swing v1. The twenty seconds in which the lead changed most. In 53 of 61
// matches it went to the winner. Describes a match and judges nobody.
const window = 20;
// Share of a whole team's health. Below it, nothing stood out.
const least = 0.12;

export function swingOf(m: Report): Swing | undefined {
  const steps = leadOf(m);
  if (!steps.length) return;
  const side = ourSide(m);
  let best = { t: 0, by: 0 };
  for (const [i, { t, by }] of steps.entries()) {
    const before = steps.findLast((o, j) => j < i && o.t <= t - window);
    const change = by - (before ?? steps[0]).by;
    if (Math.abs(change) > Math.abs(best.by)) best = { t, by: change };
  }
  const full = Math.max(
    ...m.teamHealth.filter((h) => h.team === side).map((h) => h.hp),
  );
  if (Math.abs(best.by) < least * full) return;
  const start = Math.max(steps[0].t, best.t - window);
  const team = (id: string) => m.players.find((p) => p.id === id)?.team;
  const fell = m.deaths.filter((d) => d.t >= start && d.t <= best.t + 0.5);
  const ours = fell.filter((d) => team(d.victim) === side).length;
  return {
    start,
    end: best.t,
    by: best.by,
    ours,
    theirs: fell.length - ours,
    decided: m.outcome === (best.by > 0 ? "win" : "loss"),
  };
}
