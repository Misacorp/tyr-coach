import { useEffect, useState } from "react";
import type { Brief } from "../brief";
import type { Report } from "../report";
import type { Matches } from "./useMatches";
const pause = 10_000;
/** Use when a screen needs a whole match and not only its brief. */
export function useReport(
  matches: Matches,
  b: Brief | undefined,
  trouble: string,
) {
  const [tries, again] = useState(0);
  const [found, keep] = useState<{
    number: number;
    m?: Report;
    failed?: boolean;
  }>();
  const number = b?.number;
  const here = number === undefined ? undefined : matches.here(number);
  useEffect(() => {
    if (here || number === undefined) return;
    let over = false,
      timer = 0;
    matches
      .report(number)
      .then((m) => over || keep({ number, m }))
      .catch(() => {
        if (over) return;
        keep({ number, failed: true });
        timer = window.setTimeout(() => again(tries + 1), pause);
      });
    return () => {
      over = true;
      window.clearTimeout(timer);
    };
    // Another recording of the match gives a new brief.
  }, [here, b, trouble, tries]);
  const loaded = found && found.number === number ? found : undefined;
  const failed = !here && !!loaded?.failed;
  return {
    m: here ?? loaded?.m,
    // It was removed, or it is damaged.
    gone: !here && !failed && !!loaded && !loaded.m,
    failed,
  };
}
