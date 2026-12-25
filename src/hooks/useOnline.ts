import { useEffect, useState } from "react";
import { msg } from "../messages";
import type { Answer } from "../online";
import type { Report } from "../report";
export type Online = {
  look: () => Promise<Answer>;
  // What the first look found, or nothing if it failed.
  first?: { name: string; matches: Report[]; more: boolean };
};
const minute = 60_000;
/** Use when matches that the server read should appear by themselves. */
export function useOnline(online?: Online) {
  const [matches, update] = useState(online?.first?.matches ?? []);
  const [name, call] = useState(online?.first?.name);
  const [trouble, say] = useState(
    online && !online.first ? msg.unreachable : "",
  );
  useEffect(() => {
    if (!online) return;
    let timer = 0,
      looking = false,
      over = false;
    async function look() {
      window.clearTimeout(timer);
      // Nobody waits for a match in a hidden tab.
      if (looking || over || document.hidden) return;
      looking = true;
      let next = minute;
      try {
        const answer = await online!.look();
        if (over) return;
        if (answer.is === "in") {
          say("");
          call(answer.name);
          if (answer.fresh) update(answer.matches);
          if (answer.more) next = 0;
        } else {
          over = true;
          return say(msg.signedOut);
        }
      } catch {
        if (!over) say(msg.unreachable);
      } finally {
        looking = false;
      }
      timer = window.setTimeout(look, next);
    }
    if (online.first?.more === false) timer = window.setTimeout(look, minute);
    else look();
    document.addEventListener("visibilitychange", look);
    return () => {
      over = true;
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", look);
    };
  }, [online]);
  return { name, matches, trouble };
}
