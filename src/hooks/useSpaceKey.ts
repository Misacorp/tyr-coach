import { useEffect, useRef } from "react";
/** Use when the space key must play and pause, whatever has the focus. */
export function useSpaceKey(toggle: () => void) {
  const latest = useRef(toggle);
  latest.current = toggle;
  // Whether the focus came from the keyboard, or was left behind by a click.
  const clicked = useRef(false);
  useEffect(() => {
    function press(e: KeyboardEvent) {
      if (e.code !== "Space" || e.ctrlKey || e.metaKey || e.altKey) return;
      // An open drawer or list covers the player, and text needs its spaces.
      const on = e.target instanceof Element ? e.target : null;
      if (
        on?.closest("[role=dialog], [role=listbox], textarea, input[type=text]")
      )
        return;
      // A clicked button must not light up as if the keyboard had chosen it.
      if (clicked.current && on instanceof HTMLElement) on.blur();
      // Before the focused control hears it, so nothing is pressed as well.
      e.preventDefault();
      e.stopPropagation();
      if (e.type === "keydown" && !e.repeat) latest.current();
    }
    const point = () => (clicked.current = true);
    const step = (e: KeyboardEvent) => {
      if (e.code === "Tab") clicked.current = false;
    };
    window.addEventListener("pointerdown", point, true);
    window.addEventListener("keydown", step, true);
    window.addEventListener("keydown", press, true);
    window.addEventListener("keyup", press, true);
    return () => {
      window.removeEventListener("pointerdown", point, true);
      window.removeEventListener("keydown", step, true);
      window.removeEventListener("keydown", press, true);
      window.removeEventListener("keyup", press, true);
    };
  }, []);
}
