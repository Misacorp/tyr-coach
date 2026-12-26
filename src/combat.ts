import { position, type Match } from "./analysis.ts";
import { nearest } from "./decode/combat.ts";

export function healthAt(m: Match, id: string, t: number) {
  const rows = m.health?.filter((h) => h.player === id) ?? [];
  const now = rows.findLast((h) => h.t <= t) ?? rows[0];
  if (!now) return;
  return { hp: now.hp, max: Math.max(1, ...rows.map((h) => h.hp)) };
}

/** Where a tank was when it was hit. Only for drawing, so this may also be the
 * place where it came into sight a moment later. */
export function struckAt(m: Match, victim: string, t: number) {
  const track = m.players.find((p) => p.id === victim)!.positions;
  return position(track, t) ?? nearest(track, t);
}

const unseenLine = 60;

// Hits to draw at one moment. Skip a target the recording does not place.
// An unseen shooter gets a short line that only shows the direction.
export function recentHits(m: Match, t: number, lead: number, linger: number) {
  const hits = m.hits ?? [];
  const stopped = (m.blocked ?? []).map((b) => ({ ...b, amount: 0 }));
  // A track can stop a shell without any health loss.
  const tracks = (m.modules ?? [])
    .filter(
      (b) =>
        b.shooter &&
        !hits.some((h) => h.victim === b.player && Math.abs(h.t - b.t) <= 0.15),
    )
    .map((b) => ({ ...b, victim: b.player, amount: 0, heading: null }));
  const missed = (m.missed ?? []).map((shell) => ({
    ...shell,
    victim: null,
    amount: 0,
    heading: null,
  }));
  return [...hits, ...stopped, ...tracks, ...missed].flatMap((hit, index) => {
    const age = t - hit.t;
    if (age < -lead || age > linger) return [];
    const at =
      "endX" in hit
        ? { x: hit.endX, y: hit.endY }
        : struckAt(m, hit.victim, hit.t);
    if (!at) return [];
    let from =
      hit.x !== null && hit.y !== null ? { x: hit.x, y: hit.y } : undefined;
    const unseen = !from && typeof hit.heading === "number";
    if (unseen) {
      const angle = (hit.heading! * Math.PI) / 180;
      from = {
        x: at.x - unseenLine * Math.cos(angle),
        y: at.y - unseenLine * Math.sin(angle),
      };
    }
    return [
      {
        ...hit,
        index,
        age,
        at,
        from,
        unseen,
        broke: "module" in hit ? hit.module : undefined,
        crit:
          hit.amount > 0 &&
          (m.modules ?? []).some(
            (b) =>
              b.module === "bonus" &&
              b.player === hit.victim &&
              Math.abs(b.t - hit.t) <= 0.15,
          ),
      },
    ];
  });
}
