import type { Match, ModuleName } from "./analysis.ts";
import { hitRange } from "./exposure.ts";
import { shotView, sideOfHit, type ShotView, type Side } from "./shots.ts";

type Hit = NonNullable<Match["hits"]>[number];
type Broken = NonNullable<Match["modules"]>[number];
export type Interaction = {
  t: number;
  end: number;
  kind: "taken" | "dealt";
  other: string | null;
  amount: number;
  source: NonNullable<Hit["source"]> | null;
  lethal: boolean;
  range?: number;
  modules: ModuleName[];
  blocked: boolean;
  // Whether the enemy saw the selected tank when it fired this shot.
  view: ShotView | null;
  side: Side | null;
  fired: number | null;
};
const aimed = (
  m: Match,
  kind: Interaction["kind"],
  id: string,
  h: { fired?: number | null; side?: number | null },
) => ({
  view: kind === "dealt" ? shotView(m, id, h.fired) : null,
  side: typeof h.side === "number" ? sideOfHit(h.side) : null,
  fired: h.fired ?? null,
});
export const isAhead = (row: Interaction, time: number) => row.t > time + 0.05;
export const isNow = (row: Interaction, time: number) =>
  !isAhead(row, time) && time < row.end + 1.6;
export const sameRow = (a: Interaction, b: Interaction) =>
  a.t === b.t &&
  a.kind === b.kind &&
  a.other === b.other &&
  a.blocked === b.blocked;

// Everything that cost this tank health and everything it is known to have hit.
export function interactions(m: Match, id: string): Interaction[] {
  const hits = m.hits ?? [];
  const final = new Map<Hit, string | null>();
  for (const d of m.deaths) {
    const last = hits.findLast(
      (h) => h.victim === d.victim && Math.abs(h.t - d.t) < 1.5,
    );
    if (last) final.set(last, d.killer);
  }
  const hitOf = (b: Broken) =>
    hits
      .filter((h) => h.victim === b.player && Math.abs(h.t - b.t) <= 0.15)
      .sort((x, y) => Math.abs(x.t - b.t) - Math.abs(y.t - b.t))[0];
  const team = (key: string | null) =>
    m.players.find((p) => p.id === key)?.team;
  const rows: Interaction[] = [];
  for (const h of hits) {
    // The game names the killer even when the shot itself was not seen.
    const killer = final.get(h);
    const shooter =
      h.shooter ?? (killer && team(killer) !== team(h.victim) ? killer : null);
    const kind =
      h.victim === id ? "taken" : shooter === id ? "dealt" : undefined;
    if (!kind) continue;
    const burn =
      h.source === "fire" &&
      rows.findLast((r) => r.source === "fire" && r.kind === kind);
    if (burn && h.t - burn.end < 1.6) {
      burn.end = h.t;
      burn.amount += h.amount;
      burn.lethal ||= final.has(h);
      continue;
    }
    rows.push({
      t: h.t,
      end: h.t,
      kind,
      other: kind === "taken" ? shooter : h.victim,
      amount: h.amount,
      source: h.source ?? null,
      lethal: final.has(h),
      range: hitRange(m, h),
      modules: (m.modules ?? [])
        .filter((b) => b.player === h.victim && hitOf(b) === h)
        .map((b) => b.module),
      blocked: false,
      ...aimed(m, kind, id, h),
    });
  }
  for (const b of m.blocked ?? []) {
    const kind =
      b.victim === id ? "taken" : b.shooter === id ? "dealt" : undefined;
    if (!kind) continue;
    rows.push({
      t: b.t,
      end: b.t,
      kind,
      other: kind === "taken" ? b.shooter : b.victim,
      amount: 0,
      source: "shell",
      lethal: false,
      range: hitRange(m, b),
      modules: [],
      blocked: true,
      ...aimed(m, kind, id, b),
    });
  }
  // A track can stop a shell without any health loss.
  for (const b of m.modules ?? []) {
    const kind =
      b.player === id ? "taken" : b.shooter === id ? "dealt" : undefined;
    if (!kind || hitOf(b)) continue;
    const same = rows.find(
      (r) =>
        !r.amount &&
        !r.blocked &&
        r.kind === kind &&
        r.t === b.t &&
        (kind === "taken" || r.other === b.player),
    );
    if (same) same.modules.push(b.module);
    else
      rows.push({
        t: b.t,
        end: b.t,
        kind,
        other: kind === "taken" ? b.shooter : b.player,
        amount: 0,
        source: b.shooter ? "shell" : null,
        lethal: false,
        range: hitRange(m, { ...b, victim: b.player }),
        modules: [b.module],
        blocked: false,
        ...aimed(m, kind, id, {}),
      });
  }
  return rows.sort((a, b) => a.t - b.t);
}

// Parts of one tank that do not work at this moment.
export const brokenAt = (m: Match, id: string, time: number) => [
  ...new Set(
    (m.modules ?? [])
      .filter((b) => b.player === id && b.t <= time && time < b.end)
      .map((b) => b.module),
  ),
];

// Tanks trading damage with this one at the playhead.
export function linked(
  m: Match,
  id: string,
  time: number,
  lead: number,
  linger: number,
) {
  return interactions(m, id)
    .filter((r) => time >= r.t - lead && time <= r.end + linger)
    .flatMap((r) => r.other ?? []);
}
