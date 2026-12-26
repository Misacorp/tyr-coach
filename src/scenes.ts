import { outnumbered, type Finding } from "./advice.ts";
import { struckAt } from "./combat.ts";
import type { Report } from "./report.ts";
import type { Burst } from "./squad.ts";

export type Scene = {
  // Nothing stands for the whole match.
  kind: Finding["kind"] | "squad" | null;
  // Whom to follow, if it is not the player.
  id?: string;
  good: boolean;
  start: number;
  end: number;
  // Damage of these is what it is about, and all of it is on the map.
  by?: string[];
};
// The findings point at ten seconds and start two seconds before them.
const usual = 14;
const longest = 30;
// Long enough to see the tank burn, before the loop starts again.
const after = 3;

/** The part of a match to watch for one finding, if it has a moment. */
export function sceneOf(m: Report, id: string, f: Finding): Scene | undefined {
  if (f.t === null) return;
  let end = f.t + usual;
  // This one starts at the warning, so it has to reach the losses.
  if (f.kind === "outnumbered") {
    const last = Math.max(...outnumbered(m, id).map((h) => h.t));
    end = Math.max(end, Math.min(f.t + longest, last + after));
  }
  const death = m.deaths.find((d) => d.victim === id && d.t > f.t!)?.t;
  end = Math.min(end, (death ?? Infinity) + after, m.durationS);
  return { kind: f.kind, good: f.good, start: f.t, end };
}

/** The best moment of a squad, from just before its first hit. */
export function momentOf(m: Report, { t, lasts, by }: Burst): Scene {
  const { members } = m.squadSuggestion;
  return {
    kind: "squad",
    good: true,
    id: members.find((id) => m.roster?.[id]?.name === by),
    by: members,
    start: Math.max(0, t - 2),
    end: Math.min(m.durationS, t + lasts + after),
  };
}

/** The middle and size of the part of the map that shows all of the damage a
 * scene is about. Nothing when it follows one tank. */
export function frameOf(m: Report, { by, start, end }: Scene) {
  if (!by) return;
  const ends = (m.hits ?? []).flatMap((h) => {
    if (h.t < start || h.t > end || !by.includes(h.shooter ?? "")) return [];
    const target = struckAt(m, h.victim, h.t);
    const from = h.x === null || h.y === null ? [] : [{ x: h.x, y: h.y }];
    return target ? [target, ...from] : from;
  });
  if (!ends.length) return;
  const middle = (list: number[]) =>
    (Math.min(...list) + Math.max(...list)) / 2;
  const x = middle(ends.map((p) => p.x)),
    y = middle(ends.map((p) => p.y));
  const far = ends.map((p) => Math.max(Math.abs(p.x - x), Math.abs(p.y - y)));
  return { x, y, reach: Math.max(...far) };
}
