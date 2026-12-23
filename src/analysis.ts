export type Point = { x: number; y: number };
export type Sample = Point & { t: number };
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
    positions: Sample[];
  }[];
  deaths: {
    t: number;
    victim: string;
    killer: string | null;
    x: number | null;
    y: number | null;
  }[];
  teamHealth: { t: number; team: number; hp: number }[];
}

// Only use fresh observations available by the time of the decision.
export function position(track: Sample[], t: number) {
  // Tracks are time-sorted by the adapter.
  let lo = 0,
    hi = track.length;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (track[mid].t <= t) lo = mid + 1;
    else hi = mid;
  }
  const p = track[lo - 1];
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

export function gaps(m: Match, id: string, threshold = 100, seconds = 8) {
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

// Opening-spacing v1, one sample per second, aligned with the health comparison.
// Do not fill missing observations or count time after losing the tank.
export function openingSpacing(m: Match, id: string) {
  let far = 0,
    known = 0,
    run = 0;
  let first: number | undefined;
  for (let t = 60; t < 90 && t < m.durationS; t++) {
    const distance = spacing(m, id, t);
    if (distance !== undefined) known++;
    if (distance !== undefined && distance > 100) {
      far++;
      if (++run === 9) first ??= t - 8;
    } else run = 0;
  }
  return { far, known, first };
}
