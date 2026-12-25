import { useEffect, useRef } from "react";
/** Use when a long list should grow before its reader reaches the end. */
export function useNearEnd<T extends Element>(size: number, grow: () => void) {
  const end = useRef<T>(null);
  const latest = useRef(grow);
  latest.current = grow;
  useEffect(() => {
    if (!end.current) return;
    // A new one for each size, because it only reports changes.
    const watch = new IntersectionObserver(
      ([entry]) => entry.isIntersecting && latest.current(),
      { rootMargin: "800px" },
    );
    watch.observe(end.current);
    return () => watch.disconnect();
  }, [size]);
  return end;
}
