import type { Match } from "./analysis.ts";
import { spottedAt } from "./exposure.ts";

export type ShotView = "hidden" | "revealed" | "spotted";

// Shot view v1. In ten matches 49 of 237 shots from hidden tanks were followed
// by spotted status within a second. Without a shot, 6 of 206 were within two.
const reveal = 1;

/** The status change a shot most likely caused, if any. */
export function revealAt(m: Match, id: string, fired: number) {
  if (spottedAt(m, id, fired) !== false) return;
  const next = m.spotted?.find((s) => s.player === id && s.t > fired);
  return next?.seen && next.t - fired <= reveal ? next.t : undefined;
}
// null means the recording does not say. Never treat it as hidden.
export function shotView(
  m: Match,
  id: string,
  fired: number | null | undefined,
): ShotView | null {
  if (fired === null || fired === undefined) return null;
  const seen = spottedAt(m, id, fired);
  if (seen === null) return null;
  if (seen) return "spotted";
  return revealAt(m, id, fired) === undefined ? "hidden" : "revealed";
}

export type Side = "front" | "right" | "rear" | "left";
export function sideOfHit(angle: number): Side {
  if (Math.abs(angle) <= 45) return "front";
  if (Math.abs(angle) >= 135) return "rear";
  return angle > 0 ? "right" : "left";
}

/** What one tank dealt, how, and how much of it from hiding. */
export function shotSummary(m: Match, id: string) {
  const dealt = (m.hits ?? []).filter((h) => h.shooter === id);
  const sum = (list: { amount: number }[]) =>
    list.reduce((n, h) => n + h.amount, 0);
  const by = (source: string) => dealt.filter((h) => h.source === source);
  // Nobody rams from hiding, so a ram never makes the hidden share unknown.
  const fired = dealt.filter((h) => h.source !== "ram");
  const views = fired.map((h) => shotView(m, id, h.fired));
  return {
    dealt: sum(dealt),
    taken: sum((m.hits ?? []).filter((h) => h.victim === id)),
    ram: sum(by("ram")),
    glom: sum(by("glom")),
    // Unknown status on any shot makes the hidden share unknown.
    hidden: views.includes(null)
      ? null
      : sum(fired.filter((_, i) => views[i] === "hidden")),
  };
}

/** Damage dealt by the scoreboard, which also counts hits that the recording
 * missed. Unknown when the recording stopped before it. */
export function scored(m: Match, id: string, recorded: number) {
  const total = m.players.find((p) => p.id === id)?.damage;
  return m.scoreboard === "present" && typeof total === "number"
    ? Math.max(recorded, total)
    : null;
}

const after = 10;
/** Health lost in the ten seconds after each hit from hiding and while seen. */
export function returnFire(m: Match, id: string) {
  const result = { hidden: [] as number[], seen: [] as number[] };
  const death = m.deaths.find((d) => d.victim === id)?.t ?? Infinity;
  for (const h of m.hits ?? []) {
    if (h.shooter !== id || h.source === "ram") continue;
    const view = shotView(m, id, h.fired);
    // The window must fit in the recording, unless the tank was lost in it.
    if (!view || h.t > death || Math.min(h.t + after, death) > m.durationS)
      continue;
    const lost = m
      .hits!.filter((x) => x.victim === id && x.t > h.t && x.t <= h.t + after)
      .reduce((n, x) => n + x.amount, 0);
    result[view === "hidden" ? "hidden" : "seen"].push(lost);
  }
  return result;
}
