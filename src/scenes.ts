import { outnumbered, type Finding } from "./advice.ts";
import { position, type Point } from "./analysis.ts";
import { struckAt } from "./combat.ts";
import { ourSide } from "./data.ts";
import type { Report } from "./report.ts";
import type { Burst } from "./squad.ts";
import type { Swing } from "./swing.ts";

export type Scene = {
  // Nothing stands for the whole match.
  kind: Finding["kind"] | "squad" | "swing" | null;
  // Whom to follow, if it is not the player.
  id?: string;
  good: boolean;
  start: number;
  end: number;
  // Damage of these is what it is about, and all of it is on the map.
  by?: string[];
  // Opponents whose guns point at the player when it starts.
  guns?: string[];
};
// The findings point at ten seconds and start two seconds before them.
const usual = 14;
const longest = 30;
// From the choice of a way to what came of it.
const opening = 60;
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
  if (f.until !== undefined)
    end = Math.max(
      end,
      Math.min(f.t + (f.kind === "flank" ? opening : longest), f.until + after),
    );
  const death = m.deaths.find((d) => d.victim === id && d.t > f.t!)?.t;
  end = Math.min(end, (death ?? Infinity) + after, m.durationS);
  const { kind, good, t: start, guns } = f;
  return { kind, good, start, end, ...(guns && { guns }) };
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

/** Whose guns to point out at this second. Only at first, as a warning. */
export const gunsAt = ({ guns, start }: Scene, time: number) =>
  time >= start && time <= start + 6 ? guns : undefined;

/** The seconds that changed a match most, with everybody's damage in them. */
export const swingScene = (m: Report, { start, end }: Swing): Scene => ({
  kind: "swing",
  good: true,
  by: m.players.map((p) => p.id),
  start,
  end: Math.min(m.durationS, end + after),
});

/** The middle and size of the part of the map that shows all of the damage a
 * scene is about, or the whole team when it is about another way than theirs.
 * Nothing when it follows one tank. */
export function frameOf(m: Report, scene: Scene) {
  const { by, start, end } = scene;
  if (scene.kind === "flank") {
    const ours = m.players.filter((p) => p.team === ourSide(m));
    return around(ours.flatMap((p) => position(p.positions, start) ?? []));
  }
  if (!by) return;
  const ends = (m.hits ?? []).flatMap((h) => {
    if (h.t < start || h.t > end || !by.includes(h.shooter ?? "")) return [];
    const target = struckAt(m, h.victim, h.t);
    const from = h.x === null || h.y === null ? [] : [{ x: h.x, y: h.y }];
    return target ? [target, ...from] : from;
  });
  return around(ends);
}

function around(ends: Point[]) {
  if (!ends.length) return;
  const middle = (list: number[]) =>
    (Math.min(...list) + Math.max(...list)) / 2;
  const x = middle(ends.map((p) => p.x)),
    y = middle(ends.map((p) => p.y));
  const far = ends.map((p) => Math.max(Math.abs(p.x - x), Math.abs(p.y - y)));
  return { x, y, reach: Math.max(...far) };
}
