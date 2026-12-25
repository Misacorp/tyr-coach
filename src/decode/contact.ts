// Damage without a shell of its own: rams and Glom, the sticky charge of Fuse.
import { distance, nearest, teamsOf, tracksOf } from "./combat.ts";
import { spend } from "./exact.ts";
import { type State } from "./state.ts";
import type { Hit, Loss, Player, Position } from "./types.ts";

export const FUSE = "Vanguard";
const LAUNCHED = "Default__BP_AttachMissile_C";
const STUCK = "Default__BP_MissileAttached_C";
const CHARGE = 150; // Damage of one Glom charge.
// Seconds from the end of a charge to the health change.
const BEFORE = 0.1;
const AFTER = 0.55;
const LAUNCH = 12; // Metres between a launch and the tank that made it.
const TOUCH = 10.5; // Metres between the centres of two tanks in contact.
const CLOSING = 7; // Metres a second, about 25 km/h, right before the contact.

/** When a charge ended, and its launch if that was seen. */
export type Charge = { t: number } & (
  { fired: number; x: number; y: number } | { fired: null; x: null; y: null }
);

export function readCharges(state: State): Charge[] {
  const flights = state.opened.flatMap((row) => {
    const end = state.closed.get(row.actor);
    if (row.archetype !== LAUNCHED || !row.location || end === undefined)
      return [];
    const [x, y, z] = row.location;
    const charge = { t: end, fired: row.t, x: x / 100, y: y / 100 };
    return [{ charge, key: [end, row.t, x, y, z].join() }];
  });
  const landed = new Set<string>();
  const result: Charge[] = [];
  for (const row of state.opened) {
    const end = state.closed.get(row.actor);
    if (row.archetype !== STUCK || end === undefined) continue;
    spend(flights.length);
    const launch = flights.filter((f) => Math.abs(f.charge.t - row.t) < 0.1);
    for (const { key } of launch) landed.add(key);
    result.push(
      launch.length === 1
        ? { ...launch[0].charge, t: end }
        : { t: end, fired: null, x: null, y: null },
    );
  }
  // Some charges end in flight or on impact, without a separate stuck object.
  for (const { charge, key } of flights)
    if (!landed.has(key)) result.push(charge);
  return result.sort((a, b) => a.t - b.t);
}

type Tracks = Map<string, Position[]>;

const gap = (a?: Position, b?: Position) =>
  a && b ? distance(a, b) : Infinity;

/** The Fuse at the launch point, or the only one this charge can belong to. */
function owner(charge: Charge, fuses: string[], tracks: Tracks) {
  if (charge.fired !== null) {
    const seen = fuses.map((id) => ({
      id,
      at: nearest(tracks.get(id)!, charge.fired),
    }));
    const close = seen.filter(({ at }) => gap(charge, at) <= LAUNCH);
    if (close.length) return close.length === 1 ? close[0].id : undefined;
    fuses = seen.filter(({ at }) => !at).map(({ id }) => id);
  }
  return fuses.length === 1 ? fuses[0] : undefined;
}

/** The one opponent that touched this tank at speed just before the loss. */
function rammer(hit: Hit, rivals: string[], tracks: Tracks) {
  const track = tracks.get(hit.victim)!;
  spend(rivals.length * 100);
  const found = rivals.flatMap((rival) => {
    const apart = (delay: number) =>
      gap(
        nearest(tracks.get(rival)!, hit.t - delay),
        nearest(track, hit.t - delay),
      );
    if (Math.min(...[0, 0.15, 0.3, 0.45, 0.6].map(apart)) > TOUCH) return [];
    const early = apart(1.2);
    const fast =
      Number.isFinite(early) && (early - apart(0.3)) / 0.9 >= CLOSING;
    return [{ rival, fast }];
  });
  return found.length === 1 && found[0].fast ? found[0].rival : undefined;
}

/** Name rams and Glom charges, for losses that fit exactly one of them. */
export function findContacts(
  hits: Hit[],
  players: Player[],
  charges: Charge[],
  fuses: Set<string>,
  deaths: Loss[],
): Hit[] {
  const teams = teamsOf(players);
  const tracks = tracksOf(players);
  const died = new Map(deaths.map((d) => [d.victim, d.t]));
  for (const hit of hits) {
    const { t, victim } = hit;
    const others = [...teams.keys()].filter(
      (id) => teams.get(id) !== teams.get(victim),
    );
    spend(charges.length + others.length);
    const own = charges
      .filter((c) => -BEFORE <= t - c.t && t - c.t <= AFTER)
      .flatMap((charge) => {
        const rivals = others.filter((id) => fuses.has(id));
        const id = owner(charge, rivals, tracks);
        return id ? [{ charge, id }] : [];
      });
    // A charge also ends when its tank is destroyed, so only full damage counts.
    const count = hit.amount / CHARGE;
    const exact = Number.isInteger(count) && count >= 1 && count <= own.length;
    if (
      hit.source !== "fire" &&
      exact &&
      new Set(own.map((row) => row.id)).size === 1
    ) {
      // Without a launch there is no place to name, so the loss stays unclear.
      const seen = own.findLast(({ charge }) => charge.fired !== null);
      hit.source = seen ? "glom" : null;
      hit.shooter = seen?.id ?? null;
      hit.fired = seen?.charge.fired ?? null;
      hit.x = seen?.charge.x ?? null;
      hit.y = seen?.charge.y ?? null;
    } else if (
      !hit.shooter &&
      (hit.source === null || hit.source === "crash")
    ) {
      const alive = others.filter((id) => (died.get(id) ?? Infinity) > t - 1);
      const rival = rammer(hit, alive, tracks);
      const at = rival && nearest(tracks.get(rival)!, t);
      if (!rival || !at) continue;
      hit.source = "ram";
      hit.shooter = rival;
      hit.fired = null;
      hit.x = at.x;
      hit.y = at.y;
    }
  }
  return hits;
}
