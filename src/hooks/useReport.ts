import { useEffect, useState } from "react";
import type { Brief } from "../brief";
import type { Report } from "../report";
import type { Matches } from "./useMatches";
/** Use when a screen needs a whole match and not only its brief. */
export function useReport(
  matches: Matches,
  b: Brief | undefined,
  trouble: string,
) {
  const [found, keep] = useState<{ number: number; m?: Report }>();
  const number = b?.number;
  const here = number === undefined ? undefined : matches.here(number);
  useEffect(() => {
    if (here || number === undefined) return;
    let over = false;
    matches
      .report(number)
      .then((m) => over || keep({ number, m }))
      // A later look says when the server answers again, and this runs again.
      .catch(() => over || keep(undefined));
    return () => {
      over = true;
    };
    // Another recording of the match gives a new brief.
  }, [here, b, trouble]);
  const loaded = found && found.number === number ? found : undefined;
  return { m: here ?? loaded?.m, gone: !here && !!loaded && !loaded.m };
}
