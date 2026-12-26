import { position, type Match, type Point } from "./analysis.ts";
import { spottedAt } from "./exposure.ts";
import { headingAt } from "./headings.ts";
import { choice } from "./odds.ts";
import { turn } from "./received.ts";

// Pincer v1. Two tanks on different sides of a third: before their shells
// arrive, and as a thing to do together. Evidence: docs/replays.md.
const wide = 60;
const near = 250;
// Degrees between a gun and the tank it points at.
const aim = 25;
// Seconds without a hit before the warning. Later it is no warning any more.
const quiet = 8;
// Seconds until it can have helped, and until it is forgotten.
const early = 3;
const late = 21;

/** The direction from one place to another, as headings have it. */
const toward = (from: Point, to: Point) =>
  (Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI;
const widest = (directions: number[]) =>
  Math.max(0, ...directions.flatMap((a) => directions.map((b) => turn(a, b))));

/** Seen opponents near a tank whose guns point at it, and where they are. */
function aiming(m: Match, id: string, t: number) {
  const self = m.players.find((p) => p.id === id)!;
  const me = position(self.positions, t);
  if (!me) return [];
  return m.players.flatMap((p) => {
    const at = p.team === self.team ? undefined : position(p.positions, t);
    if (!at || Math.hypot(at.x - me.x, at.y - me.y) > near) return [];
    if (m.deaths.some((d) => d.victim === p.id && d.t <= t)) return [];
    if (spottedAt(m, p.id, t) === false) return [];
    const gun = headingAt(m, p.id, t)?.gun;
    if (gun === undefined || turn(gun, toward(at, me)) > aim) return [];
    return [{ id: p.id, from: toward(me, at) }];
  });
}

/** Opponents whose guns stay on a tank for a second, and the widest angle
 * between two of them. */
export function pointed(m: Match, id: string, t: number) {
  const then = aiming(m, id, t);
  const guns = then.length
    ? aiming(m, id, t + 1).filter((g) => then.some((o) => o.id === g.id))
    : [];
  return { guns, angle: widest(guns.map((g) => g.from)) };
}

/** Times at which guns on two sides pointed at a tank for a second, seconds
 * before it paid for that. Only what its team saw then is a warning. */
export function between(m: Match, id: string, least: number) {
  const hits = (m.hits ?? []).filter((h) => h.victim === id);
  const cases = [];
  for (let t = 1; t < m.durationS; t++) {
    const lost = hits.filter((h) => h.t > t + early && h.t <= t + late);
    const amount = lost.reduce((n, h) => n + h.amount, 0);
    // First what is quick to know.
    if (lost.length < 2 || amount < least) continue;
    if (hits.some((h) => h.t <= t + 1 && h.t > t + 1 - quiet)) continue;
    if (!choice(m, id, t)) continue;
    const { guns, angle } = pointed(m, id, t);
    if (angle < wide) continue;
    // Somebody else may have done all of it.
    const theirs = lost.some((h) =>
      guns.some(
        (g) =>
          g.id === h.shooter ||
          (typeof h.heading === "number" &&
            turn(h.heading + 180, g.from) <= 30),
      ),
    );
    if (!theirs) continue;
    cases.push({ t, amount, guns: guns.map((g) => g.id), end: lost.at(-1)!.t });
    t += late;
  }
  return cases;
}

/** Opponents that this tank and a teammate hit from two sides within eight
 * seconds, and whether they fell soon after. */
export function shared(m: Match, id: string) {
  const { team } = m.players.find((p) => p.id === id)!;
  const ours = new Set(
    m.players.filter((p) => p.team === team).map((p) => p.id),
  );
  const shells = (m.hits ?? []).filter(
    (h) =>
      h.source === "shell" &&
      h.x !== null &&
      ours.has(h.shooter ?? "") &&
      !ours.has(h.victim),
  );
  const list: { victim: string; t: number; end: number; amount: number }[] = [];
  for (const h of shells) {
    if (h.shooter !== id) continue;
    const track = m.players.find((p) => p.id === h.victim)!.positions;
    const at = position(track, h.t);
    if (!at) continue;
    const from = (o: typeof h) => toward(at, { x: o.x!, y: o.y! });
    const other = shells.find(
      (o) =>
        o.shooter !== id &&
        o.victim === h.victim &&
        Math.abs(o.t - h.t) <= 8 &&
        turn(from(o), from(h)) >= wide,
    );
    if (!other) continue;
    const last = list.find((x) => x.victim === h.victim && h.t - x.end <= 15);
    if (last) {
      last.end = h.t;
      last.amount += h.amount;
    } else
      list.push({
        victim: h.victim,
        t: Math.min(h.t, other.t),
        end: h.t,
        amount: h.amount,
      });
  }
  return list.map((x) => ({
    ...x,
    fell: m.deaths.some(
      (d) => d.victim === x.victim && d.t >= x.t && d.t <= x.end + 15,
    ),
  }));
}
