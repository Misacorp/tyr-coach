import { useSyncExternalStore } from "react";
/** Use when the content depends on the window, and a style alone cannot do it. */
export function useMedia(query: string) {
  return useSyncExternalStore(
    (change) => {
      const list = matchMedia(query);
      list.addEventListener("change", change);
      return () => list.removeEventListener("change", change);
    },
    () => matchMedia(query).matches,
  );
}
