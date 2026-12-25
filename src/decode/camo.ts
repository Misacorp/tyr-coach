// How well each tank hides, in percent, as the game changes it during a match.
import { round } from "./exact.ts";
import { type State } from "./state.ts";
import type { Camo } from "./types.ts";

/** Every change, by time. `owners` turns actors into players. */
export function readCamo(
  state: State,
  owners: Map<number, string | undefined>,
): Camo[] {
  const last = new Map<string, number>();
  const result: Camo[] = [];
  for (const { t, actor, value } of state.camo) {
    const player = owners.get(actor);
    if (!player || !(value >= 0 && value <= 100)) continue;
    const next = round(value, 1);
    if (last.get(player) === next) continue;
    last.set(player, next);
    result.push({ t, player, value: next });
  }
  return result.sort((a, b) => a.t - b.t);
}
