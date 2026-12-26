import { useEffect, useMemo, useState } from "react";
import { type Filter, filtered, startOf } from "../filter";
import { minuteOf } from "../online";
import type { Matches } from "./useMatches";
/** Use when a page shows only some of the matches, and older ones may be missing. */
export function useFiltered(matches: Matches, filter: Filter) {
  const { list, more, older } = matches;
  const { tank, map, since } = filter;
  // The server counts what it reads. A time needs only the matches since then.
  // For a tank it would read all of them each time, so they come once instead.
  const want = since
    ? minuteOf(startOf(since))
    : tank || map
      ? ("all" as const)
      : undefined;
  const [got, done] = useState<typeof want>();
  useEffect(() => {
    if (want !== undefined && more) older(want).then(() => done(want));
  }, [want, more]);
  const shown = useMemo(
    () => filtered(list, { tank, map, since }),
    [list, tank, map, since],
  );
  return {
    shown,
    loading: more && want !== undefined && got !== want,
    // Page after page only makes sense without a filter.
    older: want === undefined && more ? older : undefined,
  };
}
