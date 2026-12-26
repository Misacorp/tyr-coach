import { useEffect, useState } from "react";
// A little under one frame at 60 per second, so faster screens skip some. A
// loop may play for hours beside a game, so it takes half of that.
const frame = 14,
  easy = 30;
// A loop rests when nobody has touched the app for this long.
const patience = 60_000;
const signs = ["pointermove", "pointerdown", "keydown", "wheel"] as const;
// Only the newest loop plays. The one under a drawer waits.
const loops: object[] = [];
type Options = {
  speed?: number;
  playing?: boolean;
  // Nothing before this is worth playing.
  first?: number;
  // Play only this part, over and over.
  loop?: { start: number; end: number };
};
/** Use when replay controls share a bounded clock, for a whole match or a loop. */
export function useClock(end: number, start: number, options?: Options) {
  const first = options?.first ?? 0;
  const [time, set] = useState(Math.max(first, start)),
    [playing, play] = useState(options?.playing ?? false),
    [speed, rate] = useState(options?.speed ?? 1);
  const from = options?.loop?.start,
    to = options?.loop?.end;
  useEffect(() => {
    if (!playing) return;
    const looping = from !== undefined && to !== undefined;
    const me = {};
    let previous = performance.now(),
      seen = previous,
      id = requestAnimationFrame(step);
    function step(now: number) {
      id = 0;
      if (looping && (document.hidden || now - seen > patience)) return;
      id = requestAnimationFrame(step);
      if (looping && loops.at(-1) !== me) return void (previous = now);
      if (now - previous < (looping ? easy : frame)) return;
      const delta = (now - previous) / 1000;
      previous = now;
      set((t) => {
        const next = t + delta * speed;
        return looping ? (next < to ? next : from) : Math.min(end, next);
      });
    }
    // A match must not end while nobody looks.
    const stop = () => play(false);
    function wake() {
      seen = performance.now();
      if (id) return;
      previous = seen;
      id = requestAnimationFrame(step);
    }
    const passive = { capture: true, passive: true };
    if (looping) {
      loops.push(me);
      for (const sign of signs) window.addEventListener(sign, wake, passive);
    }
    const look = looping ? wake : stop;
    document.addEventListener("visibilitychange", look);
    return () => {
      cancelAnimationFrame(id);
      if (looping) loops.splice(loops.indexOf(me), 1);
      for (const sign of signs) window.removeEventListener(sign, wake, passive);
      document.removeEventListener("visibilitychange", look);
    };
  }, [playing, speed, end, from, to]);
  useEffect(() => {
    if (time >= end) play(false);
  }, [time, end]);
  function seek(t: number) {
    set(Math.max(first, Math.min(t, end)));
  }
  function toggle() {
    if (time >= end) set(first);
    play(!playing);
  }
  const pause = () => play(false),
    resume = () => play(true);
  return { time, first, playing, speed, rate, toggle, seek, pause, resume };
}
