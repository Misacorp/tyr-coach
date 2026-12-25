import { useCallback, useState } from "react";
import type { Insight, Words } from "../insight";
import type { Pool } from "../online";
export type Insights = ReturnType<typeof useInsights>;
/** Use when a screen shows or changes what the player wrote. */
export function useInsights(pool?: Pool) {
  const [list, show] = useState<Insight[]>();
  const [failed, fail] = useState(false);
  const load = useCallback(
    async () =>
      pool?.insights().then(
        (found) => {
          fail(false);
          show(found);
        },
        () => fail(true),
      ),
    [pool],
  );
  async function tell(where: number | Insight, about: string, words: Words) {
    await pool?.tell(where, about, words);
    await load();
  }
  /** What was written about one match. */
  const on = (number: number) => {
    const game = pool?.gameOf(number);
    return list?.filter((x) => x.game === game);
  };
  return { list, failed, load, tell, on };
}
