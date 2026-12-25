import { useEffect, useState } from "react";
import type { Brief } from "../brief";
import type { Matches } from "./useMatches";
// A pointer that only passes over a list asks for nothing.
const pause = 150;
/** Use when a match is compared with earlier ones in the same tank. */
export function useAlike(matches: Matches, b: Brief): Brief[] {
  const [found, keep] = useState<{ number: number; list: Brief[] }>();
  const here = matches.alike(b);
  useEffect(() => {
    if (here || found?.number === b.number) return;
    let over = false;
    const timer = setTimeout(
      () =>
        matches
          .before(b)
          .then((list) => over || keep({ number: b.number, list }))
          // The page is whole without it.
          .catch(() => {}),
      pause,
    );
    return () => {
      over = true;
      clearTimeout(timer);
    };
  }, [!here, b.number]);
  return here ?? (found?.number === b.number ? found.list : []);
}
