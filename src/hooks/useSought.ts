import { useEffect, useState } from "react";
import type { Matches } from "./useMatches";
/** Use when an address names a match that may be further back than the list. */
export function useSought({ list, more, older }: Matches, wanted?: number) {
  const [sought, seek] = useState<number>();
  const found = list.find((b) => b.number === wanted);
  const missing = wanted !== undefined && !found;
  const seeking = missing && more && sought !== wanted;
  useEffect(() => {
    if (seeking) older(wanted).then(() => seek(wanted));
  }, [seeking, wanted]);
  return { found, seeking, missing: missing && !seeking };
}
