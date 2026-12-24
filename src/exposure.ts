import { position, type Match } from "./analysis.ts";

type Hit = NonNullable<Match["hits"]>[number];
export type Exposure = {
  start: number;
  end: number;
  taken: number;
  dealt: number;
  kills: number;
  hits: Hit[];
};

// null means the recording does not say. Never treat it as unspotted.
export function spottedAt(m: Match, id: string, t: number) {
  return m.spotted?.findLast((s) => s.player === id && s.t <= t)?.seen ?? null;
}

// Exposure v1. One row per stretch of being spotted, with what it cost and
// what the player did in it. Damage dealt is a minimum: unnamed shots are out.
export function exposures(m: Match, id: string) {
  const changes = m.spotted?.filter((s) => s.player === id) ?? [];
  const loss = m.deaths.find((d) => d.victim === id);
  const last = loss?.t ?? m.durationS;
  const taken = m.hits?.filter((h) => h.victim === id) ?? [];
  const used = new Set<Hit>();
  const rows: Exposure[] = changes.flatMap((change, i) => {
    if (!change.seen || change.t >= last) return [];
    const start = change.t;
    const end = Math.min(last, changes[i + 1]?.t ?? last);
    // Status and health arrive in separate updates. Allow a short offset.
    const inside = (t: number) => t >= start - 0.3 && t <= end + 0.5;
    const hits = taken.filter((h) => !used.has(h) && inside(h.t));
    hits.forEach((h) => used.add(h));
    const sum = (list: Hit[]) => list.reduce((n, h) => n + h.amount, 0);
    return {
      start,
      end,
      taken: sum(hits),
      dealt: sum(
        (m.hits ?? []).filter(
          (h) => h.shooter === id && h.t >= start && h.t < end,
        ),
      ),
      kills: m.deaths.filter(
        (d) => d.killer === id && d.t >= start && d.t < end,
      ).length,
      hits,
    };
  });
  return { rows, rest: taken.filter((h) => !used.has(h)) };
}

// Metres between the launch point and the tank that was hit.
export function hitRange(m: Match, hit: Pick<Hit, "t" | "victim" | "x" | "y">) {
  const track = m.players.find((p) => p.id === hit.victim)!.positions;
  const at = position(track, hit.t);
  if (!at || hit.x === null || hit.y === null) return;
  return Math.hypot(at.x - hit.x, at.y - hit.y);
}
