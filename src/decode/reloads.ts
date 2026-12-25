// When the main gun of a tank could not fire, because it was loading.
import { pushTo, round, spend } from "./exact.ts";
import { type State } from "./state.ts";
import type { Reload } from "./types.ts";

const LONGEST = 120; // Seconds. Real ones take up to 15.
// A tank that comes into sight again repeats the reload it is in.
const SAME = 0.3;

/**
 * Reloads by time. `end` is when the gun is ready, or when the reload was
 * dropped, for example for other ammunition. Only for tanks in sight: no row
 * does not mean loaded.
 */
export function readReloads(
  state: State,
  pawns: Map<number, string>,
): Reload[] {
  const byPlayer = new Map<string, Reload[]>();
  for (const [pawn, updates] of state.reloads) {
    const player = pawns.get(pawn);
    if (!player) continue;
    let start: number | undefined;
    let length = 0;
    let open: Reload | undefined;
    for (const [i, row] of updates.entries()) {
      spend(1);
      if (row.start !== undefined) start = row.start;
      if (row.length !== undefined) length = row.length;
      // Both values of one update arrive one after the other.
      if (updates[i + 1]?.t === row.t) continue;
      if (open && row.t < open.end) open.end = Math.max(open.t, row.t);
      open = undefined;
      if (start === undefined || !(length > 0 && length < LONGEST)) continue;
      const end = start + length;
      // Old news, from before the tank came into sight.
      if (end <= row.t) continue;
      open = { t: Math.max(0, start), end, player };
      pushTo(byPlayer, player, open);
    }
  }
  const result: Reload[] = [];
  for (const rows of byPlayer.values()) {
    rows.sort((a, b) => a.t - b.t);
    let last: Reload | undefined;
    for (const row of rows) {
      if (last && row.t - last.t < SAME) {
        last.end = Math.max(last.end, row.end);
        continue;
      }
      // One gun loads one thing at a time.
      if (last) last.end = Math.min(last.end, row.t);
      last = row;
      result.push(row);
    }
  }
  return result
    .map(({ t, end, player }) => ({
      t: round(t, 2),
      end: Math.min(round(end, 2), Math.floor(state.time * 100) / 100),
      player,
    }))
    .filter(({ t, end }) => t < end)
    .sort((a, b) => a.t - b.t);
}
