import { useEffect, useRef } from "react";
/** Use when the space key must play and pause, whatever has the focus. */
export function useSpaceKey(toggle: () => void) {
  const latest = useRef(toggle);
  latest.current = toggle;
  useEffect(() => {
    function press(e: KeyboardEvent) {
      if (e.code !== "Space" || e.ctrlKey || e.metaKey || e.altKey) return;
      // An open drawer covers the player, and text needs its spaces.
      const on = e.target instanceof Element ? e.target : null;
      if (on?.closest("[role=dialog], textarea, input[type=text]")) return;
      // Before the focused control hears it, so nothing is pressed as well.
      e.preventDefault();
      e.stopPropagation();
      if (e.type === "keydown" && !e.repeat) latest.current();
    }
    window.addEventListener("keydown", press, true);
    window.addEventListener("keyup", press, true);
    return () => {
      window.removeEventListener("keydown", press, true);
      window.removeEventListener("keyup", press, true);
    };
  }, []);
}
