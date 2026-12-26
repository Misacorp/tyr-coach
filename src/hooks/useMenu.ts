import { useEffect, useState } from "react";
const place = "tyr-coach-menu";
const roomy = matchMedia("(min-width: 1100px)");
function saved() {
  try {
    const text = localStorage.getItem(place);
    return text ? text === "wide" : undefined;
  } catch {
    // Storage can be off, for example inside another site.
    return undefined;
  }
}
/** Use when the menu should stay as its user left it. */
export function useMenu(over: boolean) {
  const [chosen, choose] = useState(saved);
  // Until someone chooses, it follows the width of the window.
  const [room, setRoom] = useState(roomy.matches);
  useEffect(() => {
    const change = () => setRoom(roomy.matches);
    roomy.addEventListener("change", change);
    // The window can have changed since the first drawing.
    change();
    return () => roomy.removeEventListener("change", change);
  }, []);
  const wide = chosen ?? room;
  // Over a map it starts closed each time and is not worth remembering.
  const [peek, setPeek] = useState(false);
  useEffect(() => setPeek(false), [over]);
  function toggle() {
    if (over) return setPeek(!peek);
    choose(!wide);
    try {
      localStorage.setItem(place, wide ? "narrow" : "wide");
    } catch {
      // See above.
    }
  }
  return { wide: over ? peek : wide, toggle, close: () => setPeek(false) };
}
