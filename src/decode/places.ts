// What decides a long match: points on the bases, the clock, and the zones
// that give health, ammunition or energy.
import { round } from "./exact.ts";
import type { State } from "./state.ts";
import type { Base, Zone } from "./types.ts";

const BASE = "BP_CaptureZone_C";
const KINDS = new Map<string, Zone["kind"]>([
  ["BP_HealZone_C", "health"],
  ["BP_AmmunitionZone_C", "ammo"],
  ["BP_AbilityResourceZone_C", "energy"],
]);
const FIELDS = new Set([
  "CapturePoints",
  "NumEnemies",
  "NumAllies",
  "PubTeamID",
  "CooldownEndNetworkTime",
]);
export const isZone = (kind: string) => KINDS.has(kind);
/** Whether the decoder keeps this field of a place on the map. */
export const isPlace = (kind: string, name: string) =>
  (kind === BASE || isZone(kind)) && FIELDS.has(name);

const MOST_POINTS = 1000; // More is damage. The highest one seen is 90.
const MOST_TANKS = 16;
const LONGEST = 600; // Seconds. Every zone seen so far closes for 180.
const MOST_ZONES = 50;
// Metres and seconds. A zone can come back as another actor.
const SAME_PLACE = 5;
const SAME_TIME = 2;

/**
 * Points and tanks on the bases, at every change. A base without rows saw
 * nothing happen. Nothing at all when it is not clear whose base is whose.
 */
export function readBases(state: State): Base[] {
  const bases = [...state.places.values()].filter((p) => p.kind === BASE);
  // The recording leaves a team of zero out.
  const team = (rows: { name: string; value: number }[]) =>
    rows.find((row) => row.name === "PubTeamID")?.value ?? 0;
  const teams = bases.map(({ rows }) => team(rows));
  // A base where nothing happens can be missing, but that of team one always
  // says so.
  if (teams.length > 2 || teams.reduce((a, b) => a + b, 0) !== 1) return [];
  const result: Base[] = [];
  for (const [i, { rows }] of bases.entries()) {
    const now = { points: 0, attackers: 0, defenders: 0 };
    let last: Base | undefined;
    for (const { t, name, value } of rows) {
      if (name === "CapturePoints" && value <= MOST_POINTS) now.points = value;
      else if (name === "NumEnemies" && value <= MOST_TANKS)
        now.attackers = value;
      else if (name === "NumAllies" && value <= MOST_TANKS)
        now.defenders = value;
      else continue;
      // Several values can change in one moment.
      if (last?.t === t) Object.assign(last, now);
      else result.push((last = { t, team: teams[i], ...now }));
    }
  }
  return result.sort((a, b) => a.t - b.t);
}

/** Each zone, and from when to when it was closed after somebody took it. */
export function readZones(state: State): Zone[] {
  const result: Zone[] = [];
  for (const [actor, { kind: name, rows }] of state.places) {
    const kind = KINDS.get(name);
    const place = state.movement.get(actor)?.steps[0];
    if (!kind || !place) continue;
    // Tanks send hundredths of a centimetre, zones whole centimetres. So what
    // is centimetres for a tank is metres here.
    const [x, y] = [round(place.x, 1) + 0, round(place.y, 1) + 0];
    let zone = result.find(
      (z) => z.kind === kind && Math.hypot(z.x - x, z.y - y) < SAME_PLACE,
    );
    if (!zone) {
      if (result.length >= MOST_ZONES) break;
      result.push((zone = { kind, x, y, taken: [] }));
    }
    for (const { t, name, value } of rows) {
      const end = round(value, 1);
      if (name === "CooldownEndNetworkTime" && end > t && end < t + LONGEST)
        zone.taken.push({ t, end });
    }
  }
  for (const zone of result)
    zone.taken = zone.taken
      .sort((a, b) => a.t - b.t)
      .filter((row, i, all) => !i || row.end - all[i - 1].end > SAME_TIME);
  return result;
}
