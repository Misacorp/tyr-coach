import { useEffect, useState } from "react";
import { isNow, sameRow, type Interaction } from "../interactions";

export type Spot = { id: string; row: Interaction; held: boolean };
/** Use when one exchange should stand out until the player does something else. */
export function useSpotlight(time: number, playing: boolean) {
  const [spot, set] = useState<Spot | null>(null);
  const lit = spot && !playing && isNow(spot.row, time) ? spot : null;
  // Playback or a jump ends it, so it cannot come back later by itself.
  const over = spot !== null && lit === null;
  useEffect(() => {
    if (over) set(null);
  }, [over]);
  const holds = (id: string, row: Interaction) =>
    !!lit?.held && lit.id === id && sameRow(lit.row, row);
  return {
    spot: lit,
    holds,
    clear: () => set(null),
    /** Returns whether the exchange is chosen now. A second press lets go. */
    toggle(id: string, row: Interaction) {
      const held = !holds(id, row);
      set(held ? { id, row, held } : null);
      return held;
    },
    // Pointing at a row is enough when the playhead is already there.
    peek(id: string, row: Interaction | null) {
      if (lit?.held) return;
      set(
        row && !playing && isNow(row, time) ? { id, row, held: false } : null,
      );
    },
  };
}
