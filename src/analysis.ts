export type Point = { x: number; y: number };
// The height is missing in reports from before 25 December 2026.
export type Sample = Point & { t: number; z?: number };
export const statNames = [
  "damage",
  "assist",
  "taken",
  "blocked",
  "kills",
] as const;
export type StatName = (typeof statNames)[number];
export const zoneNames = ["health", "ammo", "energy"] as const;
export type ZoneName = (typeof zoneNames)[number];
export const moduleNames = [
  "ability",
  "bonus",
  "engine",
  "fire",
  "gun",
  "track",
  "turret",
] as const;
export type ModuleName = (typeof moduleNames)[number];
export interface Match {
  version: 1;
  scoreboard?: "missing" | "partial" | "present";
  build: number;
  map: string;
  durationS: number;
  players: {
    id: string;
    team: number;
    tank: string | null;
    damage: number | null;
    // Scoreboard totals. Missing when the recording stops before the end.
    blocked?: number | null;
    assist?: number | null;
    positions: Sample[];
    // World directions in degrees, clockwise from the right edge of the map.
    // One row for each clear turn. Missing in reports from before version 16.
    headings?: { t: number; hull: number; gun: number }[];
  }[];
  deaths: {
    t: number;
    victim: string;
    killer: string | null;
    x: number | null;
    y: number | null;
  }[];
  teamHealth: { t: number; team: number; hp: number }[];
  health?: { t: number; player: string; hp: number }[];
  hits?: {
    t: number;
    victim: string;
    amount: number;
    shooter: string | null;
    x: number | null;
    y: number | null;
    source?: "shell" | "ram" | "glom" | "fire" | "crash" | null;
    // When the shell was fired and the world direction it flew, in degrees.
    fired?: number | null;
    heading?: number | null;
    // Where it came from as the driver sees it. 0 ahead, 90 right, -90 left.
    side?: number | null;
  }[];
  // Shells that reached a tank without costing health or a module.
  blocked?: {
    t: number;
    victim: string;
    shooter: string | null;
    x: number | null;
    y: number | null;
    fired: number | null;
    heading: number;
    side: number | null;
  }[];
  // Shells that ended in the ground or a wall and did nothing. Fired at x and y.
  // Missing in reports from before 26 December 2026.
  missed?: {
    t: number;
    shooter: string;
    x: number;
    y: number;
    fired: number;
    endX: number;
    endY: number;
  }[];
  // Health that a shell of a Valor gave to a teammate. Missing in reports from
  // before the afternoon of 26 December 2026.
  heals?: { t: number; player: string; healer: string; amount: number }[];
  // Status changes. null means the recording does not say.
  // A null shooter means the recording does not name one.
  modules?: {
    t: number;
    end: number;
    player: string;
    module: ModuleName;
    shooter: string | null;
    x: number | null;
    y: number | null;
  }[];
  spotted?: { t: number; player: string; seen: boolean | null }[];
  // The game's running totals, for everybody. They arrive up to two seconds
  // late. A destroyed tank counts at the full damage of the last shell.
  counts?: { t: number; player: string; stat: StatName; total: number }[];
  // When a gun was loading. Only for tanks in sight, so no row is no proof of
  // a loaded gun.
  reloads?: { t: number; end: number; player: string }[];
  // How well a tank hides from now on, in percent. Also of hidden opponents,
  // so never use it for a tip.
  camo?: { t: number; player: string; value: number }[];
  // Points and tanks on each team's own base, at every change.
  bases?: {
    t: number;
    team: number;
    points: number;
    attackers: number;
    defenders: number;
  }[];
  // Places that give something, and when they were closed after that.
  zones?: {
    kind: ZoneName;
    x: number;
    y: number;
    taken: { t: number; end: number }[];
  }[];
  // The second at which the clock runs out. Most matches end long before.
  clockEnd?: number;
}

/** The last place on a track by then, however old. */
export function lastPlace(track: Sample[], t: number): Sample | undefined {
  // Tracks are time-sorted by the adapter.
  let lo = 0,
    hi = track.length;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (track[mid].t <= t) lo = mid + 1;
    else hi = mid;
  }
  return track[lo - 1];
}

// Only use fresh observations available by the time of the decision.
export function position(track: Sample[], t: number) {
  const p = lastPlace(track, t);
  return p && t - p.t <= 1 ? p : undefined;
}

export function spacing(m: Match, id: string, t: number) {
  const self = m.players.find((p) => p.id === id);
  const alive = (key: string) =>
    !m.deaths.some((d) => d.victim === key && d.t <= t);
  if (!self || !alive(id)) return;
  const p = position(self.positions, t);
  if (!p) return;
  const allies = m.players.filter(
    (a) => a.team === self.team && a.id !== id && alive(a.id),
  );
  if (!allies.length) return;
  let nearest = Infinity;
  for (const a of allies) {
    const q = position(a.positions, t);
    if (!q) return;
    nearest = Math.min(nearest, Math.hypot(q.x - p.x, q.y - p.y));
  }
  return nearest;
}

// Three quarters of 650 attributed hits across four maps landed within 205 m.
// Distance only stands in for support until sight lines can be measured.
export const supportRange = 200;

export function gaps(
  m: Match,
  id: string,
  threshold = supportRange,
  seconds = 8,
) {
  const starts: number[] = [];
  let start: number | undefined;
  for (let t = 0; t <= m.durationS; t++) {
    if ((spacing(m, id, t) ?? 0) <= threshold) start = undefined;
    else {
      start ??= t;
      if (t - start === seconds) starts.push(start);
    }
  }
  return starts;
}

// One result per independent match, even if several gaps occurred.
export function recurrence(history: { match: string; flag: boolean }[]) {
  const unique = new Map(history.map((h) => [h.match, h.flag]));
  const count = [...unique.values()].filter(Boolean).length;
  return {
    count,
    total: unique.size,
    repeat: unique.size >= 5 && count >= 3 && count / unique.size >= 0.5,
  };
}

export function heat(points: (Point & { weight: number })[], size = 40) {
  if (!(size > 0 && Number.isFinite(size))) throw Error("Invalid cell size");
  const cells = new Map<string, Point & { value: number }>();
  for (const p of points) {
    if (![p.x, p.y, p.weight].every(Number.isFinite) || p.weight <= 0) continue;
    const x = (Math.floor(p.x / size) + 0.5) * size,
      y = (Math.floor(p.y / size) + 0.5) * size;
    const key = x + "," + y;
    cells.set(key, { x, y, value: (cells.get(key)?.value ?? 0) + p.weight });
  }
  return [...cells.values()];
}

// One observation per finished match for a fixed cell, side and time window.
// Unknown coverage must never be treated as an empty cell.
export type Observation = {
  key: string;
  ended: number;
  cohort: string;
  occupied: boolean | null;
};
export function priorOccupancy(
  rows: Observation[],
  current: { key: string; started: number; cohort: string },
) {
  const eligible = new Map<string, boolean | null>();
  for (const row of rows) {
    if (
      row.key === current.key ||
      !(row.ended < current.started) ||
      row.cohort !== current.cohort ||
      row.occupied === null
    )
      continue;
    if (eligible.has(row.key) && eligible.get(row.key) !== row.occupied)
      eligible.set(row.key, null);
    else eligible.set(row.key, row.occupied);
  }
  const known = [...eligible.values()].filter((x) => x !== null);
  if (known.length < 20) return;
  return { occupied: known.filter(Boolean).length, observed: known.length };
}
