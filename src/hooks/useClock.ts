import { useEffect, useState } from "react";
type Options = {
  speed?: number;
  playing?: boolean;
  // Play only this part, over and over.
  loop?: { start: number; end: number };
};
/** Use when replay controls share a bounded clock, for a whole match or a loop. */
export function useClock(end: number, start: number, options?: Options) {
  const [time, set] = useState(start),
    [playing, play] = useState(options?.playing ?? false),
    [speed, rate] = useState(options?.speed ?? 1);
  const from = options?.loop?.start,
    to = options?.loop?.end;
  useEffect(() => {
    if (!playing) return;
    const looping = from !== undefined && to !== undefined;
    const stop = () => play(false);
    let previous = performance.now();
    const id = window.setInterval(() => {
      const now = performance.now(),
        delta = (now - previous) / 1000;
      previous = now;
      set((t) => {
        const next = t + delta * speed;
        return looping ? (next < to ? next : from) : Math.min(end, next);
      });
    }, 50);
    // A loop may go on. A match must not end while nobody looks.
    if (!looping) document.addEventListener("visibilitychange", stop);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", stop);
    };
  }, [playing, speed, end, from, to]);
  useEffect(() => {
    if (time >= end) play(false);
  }, [time, end]);
  function seek(t: number) {
    set(Math.max(0, Math.min(t, end)));
  }
  function toggle() {
    if (time >= end) set(0);
    play(!playing);
  }
  const pause = () => play(false),
    resume = () => play(true);
  return { time, playing, speed, rate, toggle, seek, pause, resume };
}
