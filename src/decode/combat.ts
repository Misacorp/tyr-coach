// Per-player health and shots. Names a shooter only when one flight path fits.
import { after, least, pushTo, roundInt, spend } from "./exact.ts";
import { type BitReader, recover } from "./reader.ts";
import { playerStates, type State } from "./state.ts";
import type { Hit, Loss, Player, Position, Reading, Shot } from "./types.ts";

const MISS = 6; // Metres between the flight path and the tank.
// Seconds between the expected arrival and the health change.
const EARLY = 0.12;
const LATE = 0.45;
const FRESH = 1.2;

/** Parameters of a remote call by position. */
export function callFields(payload: BitReader): Map<number, BitReader> {
  const bits = payload.copy();
  bits.skip(1);
  const result = new Map<number, BitReader>();
  while (!bits.done) {
    const handle = bits.packed();
    if (!handle) break;
    result.set(handle - 1, bits.take(bits.packed()));
  }
  return result;
}

/** Launch point and velocity of every shot the recording contains. */
export function readShots(state: State, pawns: Map<number, string>): Shot[] {
  const shots: Shot[] = [];
  for (const { t, actor, payload } of state.calls.get(
    "MulticastStartVisualTrail",
  ) ?? []) {
    const player = pawns.get(actor);
    if (!player) continue;
    try {
      const fields = callFields(payload);
      const from = fields.get(0)?.vector(1);
      const velocity = fields.get(1)?.vector(1);
      if (!from || !velocity) continue;
      // The origin is in centimetres. Velocity has one more decimal digit.
      const [vx, vy] = velocity;
      const speed = Math.sqrt(vx * vx + vy * vy) / 1000;
      if (speed > 1)
        shots.push({
          t,
          player,
          x: from[0] / 100,
          y: from[1] / 100,
          dx: vx / 1000 / speed,
          dy: vy / 1000 / speed,
          speed,
        });
    } catch (error) {
      recover(error);
    }
  }
  return shots;
}

/** Health belongs to the player state, so it covers unseen players too. */
export function readHealth(state: State, ids: Map<string, string>): Reading[] {
  const owners = playerStates(state);
  const channels = new Map<number, { t: number; actor: number }[]>();
  for (const row of state.opened) pushTo(channels, row.channel, row);
  const result: Reading[] = [];
  for (const { t, channel, value } of state.health) {
    // Channel numbers are reused. Take the actor that held it at this time.
    const lives = channels.get(channel) ?? [];
    const life = lives[after(lives, t, (row) => row.t) - 1];
    const player = life && ids.get(owners.get(life.actor) ?? "");
    if (player && Number.isFinite(value) && value >= 0)
      result.push({ t, player, hp: roundInt(value) });
  }
  return result.sort((a, b) => a.t - b.t);
}

/** Position of a tank around a moment, or nothing without a fresh sample. */
export function nearest(track: Position[], t: number): Position | undefined {
  const index = after(track, t, (row) => row.t);
  const near = least(track.slice(Math.max(0, index - 1), index + 1), (row) =>
    Math.abs(row.t - t),
  );
  return near && Math.abs(near.t - t) < FRESH ? near : undefined;
}

export const distance = (a: Position, b: Position) =>
  Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2);

/** The shot that reached the target at this moment, if only one player fits. */
export function shooter(
  shots: Shot[],
  target: Position,
  t: number,
): Shot | undefined {
  const fits = new Map<string, { score: number; shot: Shot }>();
  for (const shot of shots) {
    const x = target.x - shot.x;
    const y = target.y - shot.y;
    const along = x * shot.dx + y * shot.dy;
    const miss = Math.abs(x * shot.dy - y * shot.dx);
    const delay = t - (shot.t + along / shot.speed);
    if (!(along >= 0 && miss < MISS && -EARLY < delay && delay < LATE))
      continue;
    const score = miss / MISS + Math.abs(delay);
    const best = fits.get(shot.player);
    if (!best || score < best.score) fits.set(shot.player, { score, shot });
  }
  return fits.size === 1 ? [...fits.values()][0].shot : undefined;
}

/** Whether something at this moment can be from this shot. */
export const due = (s: Shot, t: number) => -0.3 < t - s.t && t - s.t < 2;

/** Shots of the other team that can explain something at this moment. */
export function rivalShots(
  shots: Shot[],
  teams: Map<string, number>,
  victim: string,
  t: number,
): Shot[] {
  spend(shots.length);
  return shots.filter(
    (s) => teams.get(s.player) !== teams.get(victim) && due(s, t),
  );
}

/** Whether an opponent lost health at this moment and nobody knows to whom. */
export function rivalLoss(
  hits: Hit[],
  players: Player[],
  shooter: string,
  t: number,
): boolean {
  const teams = teamsOf(players);
  return hits.some(
    (h) =>
      !h.shooter &&
      h.source !== "fire" &&
      teams.get(h.victim) !== teams.get(shooter) &&
      h.t - t > -0.3 &&
      h.t - t < 0.6,
  );
}

export const teamsOf = (players: Player[]) =>
  new Map(players.map((p) => [p.id, p.team]));
export const tracksOf = (players: Player[]) =>
  new Map(players.map((p) => [p.id, p.positions]));
/** Who is on which team, where everybody was, and when they were lost. */
export const sidesOf = (players: Player[], deaths: Loss[]) => ({
  teams: teamsOf(players),
  tracks: tracksOf(players),
  died: new Map(deaths.map((d) => [d.victim, d.t])),
});

/** One row per health loss. The shooter stays unknown when it is unclear. */
export function findHits(
  players: Player[],
  readings: Reading[],
  shots: Shot[],
): Hit[] {
  const teams = teamsOf(players);
  const tracks = tracksOf(players);
  const last = new Map<string, number>();
  const result: Hit[] = [];
  for (const { t, player: victim, hp } of readings) {
    const amount = (last.get(victim) ?? hp) - hp;
    last.set(victim, hp);
    if (amount <= 0) continue;
    const target = nearest(tracks.get(victim)!, t);
    const shot =
      target && shooter(rivalShots(shots, teams, victim, t), target, t);
    result.push({
      t,
      victim,
      amount,
      shooter: shot?.player ?? null,
      x: shot?.x ?? null,
      y: shot?.y ?? null,
      fired: shot?.t ?? null,
      source: null,
      heading: null,
      side: null,
    });
  }
  return result;
}
