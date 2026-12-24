import { useEffect, useState } from "react";
const place = "tyr-coach-menu";
/** Use when the menu should stay as its user left it. */
export function useMenu(over: boolean) {
  const [wide, setWide] = useState(() => {
    try {
      const saved = localStorage.getItem(place);
      if (saved) return saved === "wide";
    } catch {
      // Storage can be off, for example inside another site.
    }
    return matchMedia("(min-width: 1100px)").matches;
  });
  // Over a map it starts closed each time and is not worth remembering.
  const [peek, setPeek] = useState(false);
  useEffect(() => setPeek(false), [over]);
  function toggle() {
    if (over) return setPeek(!peek);
    setWide(!wide);
    try {
      localStorage.setItem(place, wide ? "narrow" : "wide");
    } catch {
      // See above.
    }
  }
  return { wide: over ? peek : wide, toggle, close: () => setPeek(false) };
}
