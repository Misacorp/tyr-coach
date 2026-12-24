import { useMemo, useState } from "react";
import { ground } from "../ground";
import type { Report } from "../report";
/** Use when a replay map needs good and bad ground from every match on it. */
export function useGround(reports: Report[], m: Report) {
  const [shown, show] = useState(false);
  const result = useMemo(
    () =>
      shown
        ? ground(reports.filter((r) => r.map === m.map && r.build === m.build))
        : { cells: [], matches: 0 },
    [shown, reports, m],
  );
  return { shown, show, ...result };
}
