import { useEffect, useState } from "react";
/** Use when replay controls share a bounded clock that pauses in the background. */
export function useClock(end: number, start: number) {
  const [time, set] = useState(start),
    [playing, play] = useState(false),
    [speed, rate] = useState(1);
  useEffect(() => {
    if (!playing) return;
    const stop = () => play(false);
    let previous = performance.now();
    const id = window.setInterval(() => {
      const now = performance.now(),
        delta = (now - previous) / 1000;
      previous = now;
      set((t) => Math.min(end, t + delta * speed));
    }, 80);
    document.addEventListener("visibilitychange", stop);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", stop);
    };
  }, [playing, speed, end]);
  useEffect(() => {
    if (time >= end) play(false);
  }, [time, end]);
  function seek(t: number) {
    play(false);
    set(Math.max(0, Math.min(t, end)));
  }
  function toggle() {
    if (time >= end) set(0);
    play(!playing);
  }
  return { time, playing, speed, rate, toggle, seek };
}
