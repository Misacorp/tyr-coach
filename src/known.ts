import { lastPlace, position, type Match, type Point } from "./analysis.ts";
import { turn } from "./received.ts";

/** The direction from one place to another, as headings have it. */
export const toward = (from: Point, to: Point) =>
  (Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI;
/** How far one place is from another. */
export const metres = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/** Living opponents that the team of this tank saw in the last seconds, where
 * it saw them last. */
export function knownTo(m: Match, id: string, t: number, seconds: number) {
  const { team } = m.players.find((p) => p.id === id)!;
  return m.players.flatMap((p) => {
    if (p.team === team || m.deaths.some((d) => d.victim === p.id && d.t <= t))
      return [];
    const at = lastPlace(p.positions, t);
    return at && t - at.t <= seconds ? [at] : [];
  });
}

/** Whether a shell came from where the team had seen an opponent shortly
 * before. A player said that such a shooter is no surprise, and he was right
 * for a third of them. See docs/replays.md. */
export function expected(
  m: Match,
  id: string,
  { t, heading }: { t: number; heading: number },
) {
  const me = position(m.players.find((p) => p.id === id)!.positions, t);
  // The shell was on its way for up to a second and a half.
  return (
    !!me &&
    [0.5, 1, 1.5].some((s) =>
      knownTo(m, id, t - s, 20).some(
        (at) => turn(toward(me, at), heading + 180) <= 3,
      ),
    )
  );
}
