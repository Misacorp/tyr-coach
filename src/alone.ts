import { position, spacing, type Match, type Point } from "./analysis.ts";
import { knownTo, metres, toward } from "./known.ts";
import { turn } from "./received.ts";

// Alone v2 and Opening v1. Evidence: docs/replays.md.
const close = 150;
// Being alone only cost something with an opponent this near.
const threat = 200;

// Losses while no living teammate was within reach, but an opponent the team
// knew of was. Spacing is unknown unless every living teammate has a fresh
// position. Four must be left to stand with.
export function alone(m: Match, id: string) {
  const { team, positions } = m.players.find((p) => p.id === id)!;
  return (m.hits ?? []).filter((h) => {
    // Just before, because the last hit leaves no tank to measure from.
    const t = h.t - 0.2;
    if (h.victim !== id || (spacing(m, id, t) ?? 0) <= close) return false;
    const alive = m.players.filter(
      (p) =>
        p.id !== id &&
        p.team === team &&
        !m.deaths.some((d) => d.victim === p.id && d.t <= h.t),
    );
    const me = position(positions, t)!;
    return (
      alive.length >= 4 &&
      knownTo(m, id, t, 5).some((at) => metres(at, me) <= threat)
    );
  });
}

/** The second before a team first saw an opponent or was seen. Nothing when
 * the recording began too late to know. */
export function contact(m: Match, team: number) {
  const ours = (id: string) =>
    m.players.find((p) => p.id === id)!.team === team;
  const first = Math.min(
    ...m.players.flatMap((p) =>
      p.team === team ? [] : (p.positions[0]?.t ?? []),
    ),
    ...(m.spotted ?? []).flatMap((s) => (s.seen && ours(s.player) ? s.t : [])),
  );
  const t = Math.floor(first) - 1;
  return t >= 20 && t <= 75 ? t : undefined;
}

const middle = (list: Point[]): Point => ({
  x: list.reduce((n, p) => n + p.x, 0) / list.length,
  y: list.reduce((n, p) => n + p.y, 0) / list.length,
});

/** How far the nearest teammate was, for a tank that took another way than its
 * team before anybody saw an opponent. */
export function strayed(m: Match, id: string) {
  const { team } = m.players.find((p) => p.id === id)!;
  const t = contact(m, team);
  if (t === undefined) return;
  const ours = m.players.filter((p) => p.team === team);
  const places = ours.map((p) => position(p.positions, t));
  const home = middle(ours.flatMap((p) => p.positions[0] ?? []));
  const me = places[ours.findIndex((p) => p.id === id)];
  // Without all places nobody can say that it was alone.
  if (!me || places.length < 5 || places.some((p) => !p)) return;
  // Whoever still waits at the start has chosen nothing.
  if (metres(me, home) <= 100) return;
  const mates = places.flatMap((p) => (p && p !== me ? [p] : []));
  const gap = Math.min(...mates.map((p) => metres(p, me)));
  const along = mates.filter(
    (p) =>
      metres(p, home) > 60 && turn(toward(home, p), toward(home, me)) <= 35,
  );
  return gap > close && along.length <= 1 ? { t, gap } : undefined;
}

/** What it cost to take another way than the team: losses with nobody near in
 * the minute after the tank was found there. A scout that stays hidden, or
 * deals as much as it takes, did well. */
export function flanked(m: Match, id: string) {
  const way = strayed(m, id);
  if (!way) return;
  const found = m.spotted?.find(
    (s) => s.player === id && s.seen && s.t > way.t && s.t <= way.t + 60,
  )?.t;
  if (found === undefined) return;
  const lost = alone(m, id).filter((h) => h.t > found && h.t <= found + 60);
  const until = lost.at(-1)?.t ?? found;
  const sum = (list: { amount: number }[]) =>
    list.reduce((n, h) => n + h.amount, 0);
  const dealt = m.hits!.filter(
    (h) => h.shooter === id && h.t > way.t && h.t <= until,
  );
  const amount = sum(lost);
  return sum(dealt) < amount
    ? { ...way, amount, shells: lost.length, until }
    : undefined;
}
