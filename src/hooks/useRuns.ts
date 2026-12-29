import { useEffect, useRef, useState } from "react";
import type { Brief } from "../brief";
import { type Run, runOf } from "../runs";
import type { Matches } from "./useMatches";
/** Use when many matches play at once. Each one needs its whole report, so ask only for those on screen. */
export function useRuns(matches: Matches, list: Brief[]) {
  // Nothing instead of a run is a match that did not load.
  const [found, add] = useState(new Map<number, Run | undefined>());
  const asked = useRef(new Set<number>());
  useEffect(() => {
    for (const b of list) {
      if (asked.current.has(b.number)) continue;
      asked.current.add(b.number);
      const keep = (run?: Run) => add((old) => new Map(old).set(b.number, run));
      matches.report(b.number).then(
        (m) => keep(m && runOf(m, b)),
        () => keep(),
      );
    }
  }, [list]);
  const known = list.filter((b) => found.has(b.number));
  const runs = known.flatMap((b) => found.get(b.number) ?? []);
  return {
    runs,
    ready: known.length,
    missing: known.length - runs.length,
  };
}
