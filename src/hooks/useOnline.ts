import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Brief } from "../brief";
import { msg } from "../messages";
import type { Answer, Pool } from "../online";
export type Online = {
  pool: Pool;
  // What the first look found, or nothing if it failed.
  first?: Extract<Answer, { is: "in" | "new" }>;
};
const minute = 60_000;
// After trouble it looks sooner, but not all browsers at once for long.
const soon = 15_000;
/** What the app knows from the server. */
export type Hosted = ReturnType<typeof useOnline>;
/** Use when matches that the server read should appear by themselves. */
export function useOnline(online?: Online) {
  const pool = online?.pool;
  const [matches, update] = useState<Brief[]>(() => pool?.matches() ?? []);
  const first = online?.first?.is === "in" ? online.first : undefined;
  const [name, call] = useState(first?.name);
  // Signed in, but no player yet. A sender becomes one with the first replay.
  const [nobody, lose] = useState(online?.first?.is === "new");
  const [trouble, say] = useState(
    online && !online.first ? msg.unreachable : "",
  );
  const [out, leave] = useState(false);
  // When own replays arrived lately that nobody could read.
  const [unread, miss] = useState(first?.unread ?? []);
  const ask = useRef<() => Promise<boolean | undefined>>(undefined);
  useEffect(() => {
    if (!online) return;
    let timer = 0,
      failures = 0,
      looking = false,
      over = false;
    /** Whether there was something new, or nothing if the server did not say. */
    async function look() {
      window.clearTimeout(timer);
      // Nobody waits for a match in a hidden tab.
      if (looking || over || document.hidden) return;
      looking = true;
      let fresh: boolean | undefined;
      try {
        const answer = await online!.pool.look();
        if (over) return;
        if (answer.is === "in") {
          failures = 0;
          say("");
          call(answer.name);
          lose(false);
          miss(answer.unread);
          fresh = answer.fresh;
          if (fresh) update(online!.pool.matches());
        } else if (answer.is === "new") {
          failures = 0;
          say("");
          lose(true);
        } else {
          over = true;
          leave(true);
          return void say(msg.signedOut);
        }
      } catch {
        failures++;
        if (!over) say(msg.unreachable);
      } finally {
        looking = false;
      }
      timer = window.setTimeout(
        look,
        failures ? Math.min(minute, soon * failures) : minute,
      );
      return fresh;
    }
    ask.current = look;
    if (online.first) timer = window.setTimeout(look, minute);
    else look();
    document.addEventListener("visibilitychange", look);
    return () => {
      over = true;
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", look);
    };
  }, [online]);
  /** Looks at once, for somebody who does not want to wait for the next time. */
  const look = useCallback(async () => ask.current?.(), []);
  const older = useMemo(
    () => async (want?: Parameters<Pool["older"]>[0]) => {
      try {
        await pool?.older(want);
        say("");
      } catch {
        say(msg.unreachable);
      }
      if (pool) update(pool.matches());
    },
    [pool],
  );
  return {
    name,
    nobody,
    // The server said who this is, or that it does not know.
    known: !!name || nobody,
    matches,
    trouble,
    // Signed out, so nothing new will come.
    out,
    look,
    older,
    more: pool?.more() ?? false,
    unread,
    // The newest replay is one of them, so somebody may be waiting for it.
    missed: unread[0] > (pool?.latest() ?? 0) ? unread[0] : undefined,
  };
}
