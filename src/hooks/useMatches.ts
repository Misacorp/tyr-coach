import { useMemo, useRef } from "react";
import { briefOf, type Brief } from "../brief";
import { example } from "../example";
import { alike, newest, recent } from "../history";
import type { Pool } from "../online";
import type { Report } from "../report";
import type { useOnline } from "./useOnline";
// Enough to see a pattern on a map, and about five megabytes to load.
const others = 20;
export type Matches = ReturnType<typeof useMatches>;
/** Use when screens need matches, wherever these come from. */
export function useMatches(
  opened: Report[],
  online: ReturnType<typeof useOnline>,
  pool?: Pool,
) {
  const { look, older, more } = online;
  const list = useMemo(() => {
    const known = new Set(online.matches.map((b) => b.played));
    const here = opened
      .filter((m) => !m.played || !known.has(m.played))
      .map(briefOf);
    const all = newest([...online.matches, ...here]);
    // With a server, a made-up match would look like one's own.
    return all.length || pool ? all : [briefOf(example)];
  }, [opened, online.matches, pool]);
  const latest = useRef(list);
  latest.current = list;
  return useMemo(() => {
    /** Without waiting, if this browser has it. */
    const here = (number: number) =>
      [...opened, ...(pool ? [] : [example])].find((m) => m.number === number);
    const report = async (number: number) =>
      (await pool?.report(number)) ?? here(number);
    return {
      list,
      // Without a server nothing arrives.
      look: pool && look,
      more,
      older,
      here: (number: number) =>
        online.matches.some((b) => b.number === number)
          ? undefined
          : here(number),
      report,
      /** Earlier matches in the same tank, or nothing while some are missing. */
      alike(b: Brief) {
        const found = alike(list, b);
        return !more || found.length >= recent ? found : undefined;
      },
      async before(b: Brief) {
        const theirs = (await pool?.before(b, recent)) ?? [];
        const known = new Set(theirs.map((x) => x.number));
        const mine = list.filter((x) => !known.has(x.number));
        return alike([...theirs, ...mine], b);
      },
      /** Every match on the same map that this app may use at once. */
      async onMap(m: Report) {
        await older("all");
        // Drawing comes before the next line, so the list is the new one.
        await new Promise(requestAnimationFrame);
        const same = latest.current
          .filter((b) => b.map === m.map && b.number !== m.number)
          .slice(0, others - 1);
        const found = await Promise.all(same.map((b) => report(b.number)));
        return [m, ...found.filter((r) => r?.build === m.build)] as Report[];
      },
    };
  }, [list, look, more, older, opened, online.matches, pool]);
}
