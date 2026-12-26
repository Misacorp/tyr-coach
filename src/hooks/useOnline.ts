import { useEffect, useMemo, useState } from "react";
import type { Brief } from "../brief";
import { msg } from "../messages";
import type { Answer, Pool } from "../online";
export type Online = {
  pool: Pool;
  // What the first look found, or nothing if it failed.
  first?: Extract<Answer, { is: "in" }>;
};
const minute = 60_000;
// After trouble it looks sooner, but not all browsers at once for long.
const soon = 15_000;
/** Use when matches that the server read should appear by themselves. */
export function useOnline(online?: Online) {
  const pool = online?.pool;
  const [matches, update] = useState<Brief[]>(() => pool?.matches() ?? []);
  const [name, call] = useState(online?.first?.name);
  const [trouble, say] = useState(
    online && !online.first ? msg.unreachable : "",
  );
  const [out, leave] = useState(false);
  // When own replays arrived lately that nobody could read.
  const [unread, miss] = useState(online?.first?.unread ?? []);
  useEffect(() => {
    if (!online) return;
    let timer = 0,
      failures = 0,
      looking = false,
      over = false;
    async function look() {
      window.clearTimeout(timer);
      // Nobody waits for a match in a hidden tab.
      if (looking || over || document.hidden) return;
      looking = true;
      try {
        const answer = await online!.pool.look();
        if (over) return;
        if (answer.is === "in") {
          failures = 0;
          say("");
          call(answer.name);
          miss(answer.unread);
          if (answer.fresh) update(online!.pool.matches());
        } else {
          over = true;
          leave(true);
          return say(msg.signedOut);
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
    }
    if (online.first) timer = window.setTimeout(look, minute);
    else look();
    document.addEventListener("visibilitychange", look);
    return () => {
      over = true;
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", look);
    };
  }, [online]);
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
    matches,
    trouble,
    // Signed out, so nothing new will come.
    out,
    older,
    more: pool?.more() ?? false,
    unread,
    // The newest replay is one of them, so somebody may be waiting for it.
    missed: unread[0] > (pool?.latest() ?? 0) ? unread[0] : undefined,
  };
}
