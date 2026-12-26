import { position, type Match } from "./analysis.ts";

// Local odds v1. In ten matches a tank with two or more extra opponents near
// lost 32% of its health in the next 20 seconds, against 14% at even numbers.
const enemies = 250;
const mates = 150;
export const extra = 2;

/** Seen opponents and own tanks near one tank. Unknown if a teammate's place is. */
export function localOdds(m: Match, id: string, t: number) {
  const self = m.players.find((p) => p.id === id);
  const me = self && position(self.positions, t);
  if (!me) return;
  let ours = 1,
    theirs = 0;
  for (const p of m.players) {
    if (p.id === id || m.deaths.some((d) => d.victim === p.id && d.t <= t))
      continue;
    const at = position(p.positions, t);
    const own = p.team === self.team;
    // Opponents nobody has spotted are missing here, so this is a floor.
    if (!at) {
      if (own) return;
      continue;
    }
    const far = Math.hypot(at.x - me.x, at.y - me.y);
    if (own && far <= mates) ours++;
    if (!own && far <= enemies) theirs++;
  }
  return { ours, theirs };
}

/** Whether a tank can still choose its fights. The last ones of a losing team
 * cannot. */
export function choice(m: Match, id: string, t: number) {
  const { ours, theirs } = standing(m, id, t);
  return ours >= 4 && theirs - ours < 2;
}

/** Tanks left on both sides, the chosen one included. */
export function standing(m: Match, id: string, t: number) {
  const team = m.players.find((p) => p.id === id)!.team;
  const left = m.players.filter(
    (p) => !m.deaths.some((d) => d.victim === p.id && d.t < t),
  );
  const ours = left.filter((p) => p.team === team).length;
  return { ours, theirs: left.length - ours };
}
