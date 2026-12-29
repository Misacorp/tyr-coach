import type { Match } from "./analysis.ts";
import { spottedAt } from "./exposure.ts";
import { toll } from "./hiding.ts";
import { choice } from "./odds.ts";
import { driven } from "./squad.ts";

// Tracked v1. Driving on in plain sight until a shell breaks the track.
// Evidence: docs/replays.md.
const before = 15;
const seen = 5;

/** The broken track that cost most, for a tank that had been in plain sight for
 * five seconds and drove on. It starts where the tank was found, and counts the
 * health lost in the ten seconds after the track broke. Nothing when the tank
 * dealt as much in all that time. */
export function tracked(m: Match, id: string, least: number) {
  const { positions } = m.players.find((p) => p.id === id)!;
  const way = (from: number, to: number) =>
    driven(positions.filter((p) => p.t >= from && p.t <= to));
  let worst: { t: number; amount: number; until: number } | undefined;
  for (const { t, player, module } of m.modules ?? []) {
    if (player !== id || module !== "track" || !spottedAt(m, id, t)) continue;
    const found = m.spotted!.findLast((s) => s.player === id && s.t <= t)!.t;
    const start = Math.max(found, t - before);
    // Time to choose, still on the way, and with teammates left to wait for.
    if (t - found < seen || way(start, t) < 30 || way(t - 3, t) < 9) continue;
    if (!choice(m, id, t)) continue;
    // Whoever rams somebody breaks a track without any shell.
    const rammed = m.hits?.some(
      (h) =>
        h.victim === id &&
        Math.abs(h.t - t) < 0.2 &&
        h.source &&
        h.source !== "shell",
    );
    if (rammed) continue;
    // That shell itself does not count.
    const cost = toll(m, id, least, t + 0.2, start);
    if (cost && cost.amount > (worst?.amount ?? 0))
      worst = { t: start, ...cost };
  }
  return worst;
}
