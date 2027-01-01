import { useCallback, useEffect, useState } from "react";
import { type Sending, sending } from "../sending";
const soon = 10_000;
const minute = 60_000;
/** Use when a page says whether the player's own upload link works. */
export function useSending(on: boolean) {
  const [now, know] = useState<Sending>();
  const [failed, fail] = useState(false);
  const look = useCallback(async () => {
    try {
      know(await sending());
      fail(false);
    } catch {
      fail(true);
    }
  }, []);
  const waiting = now?.link?.state === "waiting";
  useEffect(() => {
    if (on) look();
  }, [on, look]);
  // Somebody who sets it up right now wants to see that it worked.
  useEffect(() => {
    if (!on || !waiting) return;
    const again = () => void (document.hidden || look());
    let looks = 0;
    let timer = 0;
    // Ten minutes are enough to set it up. Then an open page costs less.
    const next = () => {
      timer = window.setTimeout(
        () => {
          again();
          next();
        },
        looks++ < 60 ? soon : minute,
      );
    };
    next();
    document.addEventListener("visibilitychange", again);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", again);
    };
  }, [on, waiting, look]);
  return { link: now?.link, failed, look };
}
