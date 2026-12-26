import { position, type Match } from "./analysis.ts";

type Hit = NonNullable<Match["hits"]>[number];

// null means the recording does not say. Never treat it as unspotted.
export function spottedAt(m: Match, id: string, t: number) {
  return m.spotted?.findLast((s) => s.player === id && s.t <= t)?.seen ?? null;
}

// Metres between the launch point and the tank that was hit.
export function hitRange(m: Match, hit: Pick<Hit, "t" | "victim" | "x" | "y">) {
  const track = m.players.find((p) => p.id === hit.victim)!.positions;
  const at = position(track, hit.t);
  if (!at || hit.x === null || hit.y === null) return;
  return Math.hypot(at.x - hit.x, at.y - hit.y);
}
