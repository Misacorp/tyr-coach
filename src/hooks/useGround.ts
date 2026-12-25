import { useMemo, useState } from "react";
import { ground } from "../ground";
import type { Report } from "../report";
import type { Matches } from "./useMatches";
/** Use when a replay map needs good and bad ground from every match on it. */
export function useGround(matches: Matches, m: Report) {
  const [shown, turn] = useState(false);
  const [reports, use] = useState([m]);
  const result = useMemo(
    () => (shown ? ground(reports) : { cells: [], matches: 0 }),
    [shown, reports],
  );
  async function show(next: boolean) {
    turn(next);
    if (!next || reports.length > 1) return;
    try {
      use(await matches.onMap(m));
    } catch {
      // This match alone still says something, and the count says so.
    }
  }
  return { shown, show, ...result };
}
