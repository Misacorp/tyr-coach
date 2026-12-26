// Health that comes back, and the shells that bring it. The game has no total
// for either. See docs/replays.md#squad-sessions.
import { due, nearest, shooter, teamsOf, tracksOf } from "./combat.ts";
import { spend } from "./exact.ts";
import type { Heal, Player, Reading, Shot } from "./types.ts";

/** The code of the only tank whose shells heal teammates. */
export const HEALER = "Healer";

/** Every time a tank got health back. A higher maximum at the start or from a
 * boost is new health, so only what refills up to the highest value counts. */
export function rises(readings: Reading[]) {
  const last = new Map<string, { hp: number; peak: number }>();
  return readings.flatMap(({ t, player, hp }) => {
    const before = last.get(player) ?? { hp, peak: hp };
    last.set(player, { hp, peak: Math.max(before.peak, hp) });
    const amount = Math.min(hp, before.peak) - before.hp;
    return amount > 0 && before.hp > 0 ? [{ t, player, amount }] : [];
  });
}

/** Rises that exactly one healer of the same team explains with a shell. */
export function findHeals(
  shots: Shot[],
  readings: Reading[],
  healers: Set<string>,
  players: Player[],
): Heal[] {
  const teams = teamsOf(players);
  const tracks = tracksOf(players);
  const healing = shots.filter((s) => healers.has(s.player));
  return rises(readings).flatMap(({ t, player, amount }) => {
    spend(healing.length);
    const target = nearest(tracks.get(player)!, t);
    const fits = healing.filter(
      (s) =>
        s.player !== player &&
        teams.get(s.player) === teams.get(player) &&
        due(s, t),
    );
    const healer = target && shooter(fits, target, t)?.player;
    return healer ? [{ t, player, healer, amount }] : [];
  });
}
