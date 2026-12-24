// Which side of a tank a shell hit, and which shells its armor stopped.
import { nearest, shooter, teamsOf, tracksOf } from "./combat.ts";
import { after, least, mod, pushTo, roundInt, spend } from "./python.ts";
import { degrees } from "./sources.ts";
import type {
  Blocked,
  Broken,
  Hit,
  Impact,
  Loss,
  Player,
  Reading,
  Shot,
  Turn,
} from "./types.ts";

// Health follows an impact by up to half a second, usually by LAG.
const BEFORE = 0.15;
const AFTER = 0.55;
const LAG = 0.15;
const HEAL = 50; // A healing shell, not slow regeneration.
const SAME = 0.05; // Several impacts of one shell.
const TURN = 8; // Degrees between the shell and a shooter's flight path.

/** The same direction from -180 up to 180 degrees. */
const wrap = (angle: number) => mod(angle + 180, 360) - 180;

/** Hull direction at a moment, or nothing without a fresh sample. */
export function facing(samples: Turn[], t: number): number | undefined {
  const index = after(samples, t, (row) => row.t);
  const [a, b] = samples
    .slice(Math.max(0, index - 1), index + 1)
    .filter((row) => Math.abs(row.t - t) < 1);
  if (!a || !b || a.t === b.t) return a?.yaw;
  return a.yaw + (wrap(b.yaw - a.yaw) * (t - a.t)) / (b.t - a.t);
}

/** Where a shell came from, seen from the driver: 0 ahead, 90 right, -90 left. */
export function side(
  samples: Turn[] | undefined,
  t: number,
  heading: number | undefined,
): number | null {
  if (heading === undefined || !samples) return null;
  const yaw = facing(samples, t);
  return yaw === undefined ? null : roundInt(wrap(heading + 180 - yaw));
}

/** Add shell direction and hit side to every loss caused by a shell. */
export function aim(
  hits: Hit[],
  impacts: Map<string, Impact[]>,
  turns: Map<string, Turn[]>,
  players: Player[],
): Hit[] {
  const tracks = tracksOf(players);
  for (const hit of hits) {
    const { t, victim } = hit;
    let heading: number | undefined;
    if (hit.source === "shell") {
      const rows = impacts.get(victim) ?? [];
      spend(rows.length);
      heading = least(
        rows.filter((i) => -AFTER <= i.t - t && i.t - t <= BEFORE),
        (i) => Math.abs(t - LAG - i.t),
      )?.heading;
      if (heading === undefined && hit.shooter) {
        const target = nearest(tracks.get(victim)!, t);
        if (target) heading = degrees(target.y - hit.y!, target.x - hit.x!);
      }
    }
    hit.heading = heading === undefined ? null : roundInt(wrap(heading));
    hit.side = side(turns.get(victim), t, heading);
  }
  return hits;
}

/** Shells that reached an enemy tank without costing health or a module. */
export function findBlocked(
  impacts: Map<string, Impact[]>,
  turns: Map<string, Turn[]>,
  hits: Hit[],
  modules: Broken[],
  readings: Reading[],
  deaths: Loss[],
  players: Player[],
  shots: Shot[],
): Blocked[] {
  const teams = teamsOf(players);
  const tracks = tracksOf(players);
  const died = new Map(deaths.map((d) => [d.victim, d.t]));
  // Losses, broken parts and heals all explain an impact.
  const changes = new Map<string, number[]>();
  for (const row of hits) pushTo(changes, row.victim, row.t);
  for (const row of modules) pushTo(changes, row.player, row.t);
  const last = new Map<string, number>();
  for (const { t, player, hp } of readings) {
    if (hp - (last.get(player) ?? hp) >= HEAL) pushTo(changes, player, t);
    last.set(player, hp);
  }
  const result: Blocked[] = [];
  for (const [victim, rows] of impacts) {
    const explained = changes.get(victim) ?? [];
    const until = (died.get(victim) ?? Infinity) - BEFORE;
    let previous = -Infinity;
    for (const { t, heading } of rows) {
      if (t - previous < SAME) continue;
      previous = t;
      spend(explained.length + shots.length);
      if (
        t > until ||
        explained.some((c) => -BEFORE <= c - t && c - t <= AFTER)
      )
        continue;
      const target = nearest(tracks.get(victim)!, t);
      const along = shots.filter(
        (s) =>
          s.player !== victim &&
          -0.3 < t - s.t &&
          t - s.t < 2 &&
          Math.abs(wrap(degrees(s.dy, s.dx) - heading)) < TURN,
      );
      // The flight path test expects the later health change, not the impact.
      const from = (own: boolean) =>
        target &&
        shooter(
          along.filter(
            (s) => (teams.get(s.player) === teams.get(victim)) === own,
          ),
          target,
          t + LAG,
        );
      const shot = from(false);
      if (!shot && from(true)) continue; // Friendly fire does nothing.
      result.push({
        t,
        victim,
        shooter: shot?.player ?? null,
        x: shot?.x ?? null,
        y: shot?.y ?? null,
        fired: shot?.t ?? null,
        heading: roundInt(wrap(heading)),
        side: side(turns.get(victim), t, heading),
      });
    }
  }
  return result.sort((a, b) => a.t - b.t);
}
