// Made-up matches of made-up players, so that every screen of somebody who is
// signed in can be tried. The same each time for the same moment.
import { example } from "../../src/example.ts";
import { wall } from "../../src/filter.ts";
import { bushes } from "../../src/bushes.ts";
import { mapFrame, mapKey } from "../../src/maps.ts";
import type { Report } from "../../src/report.ts";
import type { Tank } from "../../src/tanks.ts";

// Dunes has no picture, which a screen must survive.
const maps = [
  "Ravine",
  "Expanse",
  "WindValley",
  "Fields",
  "Divide",
  "Dunes",
  "Scorch",
];
const garage: Tank[] = ["Maul", "Helio", "Kestrel", "Tempest", "Fuse"];
const others: Tank[] = ["Ark", "Atlas", "Seeker", "Rook", "Pyre", "Ikarus"];

/** Numbers from 0 to 1 that only look random. */
function dice(seed: number) {
  return () => {
    seed = (seed * 48271) % 2147483647;
    return seed / 2147483647;
  };
}
/** The example around the middle of a real map. */
function moved(m: Report, map: string): Report {
  const { x, y } = mapFrame(map) ?? { x: 0, y: 0 };
  const shift = <T extends { x: number | null; y: number | null }>(p: T): T =>
    p.x === null || p.y === null ? p : { ...p, x: p.x + x, y: p.y + y };
  return {
    ...m,
    map,
    players: m.players.map((p) => ({
      ...p,
      positions: p.positions.map(shift),
    })),
    hits: m.hits?.map(shift),
    blocked: m.blocked?.map(shift),
    modules: m.modules?.map(shift),
    missed: m.missed?.map((shell) => ({
      ...shift(shell),
      endX: shell.endX + x,
      endY: shell.endY + y,
    })),
  };
}
/** Some tanks of each team drive to a bush at the start and wait there. Each of
 * them has a favorite, the nearest to its usual way. */
function hiding(m: Report, roll: () => number): Report {
  const list = (bushes[mapKey(m.map)] ?? "").split(" ").map(Number);
  // Seconds: leaves its way, arrives, drives on, is back.
  const [away, there, on, back] = [25, 40, 65, 80];
  return {
    ...m,
    players: m.players.map((p, i) => {
      const usual = p.positions.findLast((s) => s.t <= there);
      if (list.length < 3 || i % 3 || !usual || roll() > 0.7) return p;
      const spots = Array.from({ length: list.length / 3 }, (_, k) => ({
        x: list[3 * k],
        y: list[3 * k + 1],
      }));
      const far = (s: { x: number; y: number }) =>
        Math.hypot(s.x - usual.x, s.y - usual.y);
      const spot = spots.reduce((a, b) => (far(b) < far(a) ? b : a));
      const part = (t: number) =>
        Math.max(
          0,
          Math.min(1, (t - away) / (there - away), (back - t) / (back - on)),
        );
      return {
        ...p,
        positions: p.positions.map((s) => ({
          ...s,
          x: s.x + (spot.x - s.x) * part(s.t),
          y: s.y + (spot.y - s.y) * part(s.t),
        })),
      };
    }),
  };
}
/** What a recording holds when its player left after some seconds. */
function cut(m: Report, end: number): Report {
  const early = <T extends { t: number }>(list?: T[]) =>
    list?.filter((row) => row.t <= end);
  return {
    ...m,
    durationS: end,
    scoreboard: "missing",
    outcome: null,
    players: m.players.map((p) => ({
      ...p,
      damage: null,
      blocked: null,
      assist: null,
      positions: early(p.positions)!,
      headings: early(p.headings),
    })),
    deaths: early(m.deaths)!,
    teamHealth: early(m.teamHealth)!,
    health: early(m.health),
    hits: early(m.hits),
    blocked: early(m.blocked),
    missed: early(m.missed),
    heals: early(m.heals),
    modules: early(m.modules),
    spotted: early(m.spotted),
  };
}

/** Matches of one player up to this moment, newest first: some sessions with
 * several, and days without any. */
export function madeUp(name: string, now: Date, most: number): Report[] {
  const next = dice(most * 7919);
  const pick = <T>(list: T[]) =>
    // The first ones more often, as somebody has favorites.
    list[Math.floor(next() ** 2 * list.length)];
  // Rolls of its own, so that the matches stay the same with and without them.
  const roll = dice(most * 104729);
  const sneak = dice(most * 1299709);
  const work = dice(most * 15485863);
  const start = new Date(now);
  start.setMinutes(start.getMinutes() - 20);
  return Array.from({ length: most }, (_, i) => {
    if (i)
      start.setMinutes(
        start.getMinutes() - (i % 5 ? 9 + Math.floor(next() * 5) : 60 * 21),
      );
    // The first team of the example loses and the second one wins.
    const host = "p" + (1 + Math.floor(next() * 16));
    const map = pick(maps);
    // One friend plays the whole session. Another one comes later and leaves early.
    const turn = i % 5;
    const friends = ["Rowan-B", "Kit"].slice(
      0,
      turn === 4 ? 0 : turn === 0 || turn === 3 ? 1 : 2,
    );
    const first = Number(host.slice(1)) > 8 ? 9 : 1;
    const seats = Array.from({ length: 8 }, (_, k) => "p" + (first + k))
      .filter((id) => id !== host)
      .sort(() => roll() - 0.5)
      .slice(0, friends.length);
    const roster = Object.fromEntries(
      Object.entries(example.roster!).map(([id, player]) => [
        id,
        id === host
          ? { name, tank: pick(garage) }
          : { ...player, tank: pick([...others, ...garage]) },
      ]),
    );
    seats.forEach((id, k) => (roster[id].name = friends[k]));
    // The first friend heals the player in every other match.
    const healer = i % 2 ? seats[0] : undefined;
    if (healer) roster[healer].tank = "Valor";
    const heals = [274, 256, 305].map((amount, k) => ({
      ...{ t: 60 + 25 * k, player: host, healer: healer ?? "", amount },
    }));
    const m: Report = {
      ...hiding(moved(example, map), sneak),
      roster,
      number: i + 1,
      played: wall(start),
      game: {
        id: `00000000-0000-4000-8000-${String(most * 1e6 + i).padStart(12, "0")}`,
        ahead: 10,
      },
      heals: healer ? heals : [],
      outcome: Number(host.slice(1)) > 8 ? "win" : "loss",
      squadSuggestion: {
        host,
        members: [host, ...seats],
        source: seats.length ? "party" : "self",
        needsReview: !seats.length,
      },
    };
    // The second friend is the scout. Both shoot less than the player, so that
    // all three have a card where all of them play.
    m.players = m.players.map((p) => ({
      ...p,
      ...{ blocked: 0, assist: p.id === seats[1] ? 1240 : 0 },
      ...(p.id === seats[1] || p.id === healer ? { damage: 430 } : {}),
      ...(p.id === host && healer && seats[1] ? { damage: 1970 } : {}),
      // Too little for a card of the squad.
      ...(p.id === host && {
        blocked: Math.floor(work() * 190),
        assist: Math.floor(work() * 280),
      }),
    }));
    return next() < 0.15 ? cut(m, 120 + Math.floor(next() * 80)) : m;
  });
}
