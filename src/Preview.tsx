import { useEffect, useMemo, useRef } from "react";
import { Pause, Play } from "lucide-react";
import { useClock } from "./hooks/useClock";
import { useSpaceKey } from "./hooks/useSpaceKey";
import { swingMoment } from "./moments";
import { ReplayLink } from "./ReplayLink";
import type { Scene } from "./scenes";
import { still } from "./still";
import { SpeedButton } from "./SpeedButton";
import { Stage } from "./Stage";
import { Button } from "./ui/Button";
import { moveOff } from "./data";
import type { Report } from "./report";
import { clock, msg } from "./messages";
import s from "./board.module.css";
type Props = {
  m: Report;
  scenes: Scene[];
  chosen: number;
  choose: (index: number) => void;
};
/** Use when a player can watch the moment behind each tip in a loop. */
export function Preview({ m, scenes, chosen, choose }: Props) {
  const loop = scenes[chosen];
  const timer = useClock(m.durationS, loop.start, {
    speed: 2,
    playing: !still(),
    loop,
  });
  const { time, playing, speed, rate, toggle, seek } = timer;
  useSpaceKey(toggle);
  // Another tip starts at its own beginning.
  useEffect(() => seek(loop.start), [loop.start]);
  // On a phone the map can be below the tip that somebody chose.
  const box = useRef<HTMLDivElement>(null);
  const shown = useRef(chosen);
  useEffect(() => {
    if (shown.current === chosen) return;
    shown.current = chosen;
    const behavior = still() ? "auto" : "smooth";
    box.current?.scrollIntoView({ block: "nearest", behavior });
  }, [chosen]);
  const swing = useMemo(() => swingMoment(m), [m]);
  const first = useMemo(() => moveOff(m), [m]);
  const x = (t: number) => (1000 * (t - first)) / (m.durationS - first);
  return (
    <div ref={box} className={s.preview}>
      <div className={s.billing}>
        <p>
          <strong>{loop.kind ? msg.actionReplay : msg.wholeMatch}</strong>
          {loop.kind && (
            <span>
              {loop.kind === "squad"
                ? msg.bestMoment
                : loop.kind === "swing"
                  ? swing?.title
                  : msg.advice[loop.kind]("", "").title}
            </span>
          )}
        </p>
        <ReplayLink number={m.number} scene={loop} />
      </div>
      <Stage
        m={m}
        scene={loop}
        time={time}
        speed={speed}
        paused={!playing}
        toggle={toggle}
      />
      <div className={s.controls}>
        <Button
          variant="quiet"
          label={playing ? msg.pause : msg.play}
          action={toggle}
        >
          {playing ? <Pause size={18} /> : <Play size={18} />}
        </Button>
        {/* The tips themselves are the keyboard way to choose a moment. */}
        <svg
          className={s.moments}
          viewBox="0 0 1000 48"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          {scenes.map((scene, i) => {
            const width = Math.max(20, x(scene.end) - x(scene.start));
            const left = Math.min(1000 - width, x(scene.start));
            const lane = scenes.length > 1 ? 24 * i : 12;
            return (
              <g
                key={scene.kind ?? "match"}
                data-scene={i}
                className={i === chosen ? undefined : s.other}
                onClick={() => {
                  choose(i);
                  seek(scene.start);
                  timer.resume();
                }}
              >
                <rect
                  className={s.rail}
                  y={lane + 10}
                  width="1000"
                  height="4"
                />
                <rect
                  className={scene.good ? s.gainArea : s.leadArea}
                  x={left}
                  y={lane + 4}
                  width={width}
                  height="16"
                />
                <rect
                  x={left - 10}
                  y={lane}
                  width={width + 20}
                  height="24"
                  fill="transparent"
                />
              </g>
            );
          })}
          <rect className={s.playhead} x={x(time) - 2} width="4" height="48" />
        </svg>
        <span className={s.mono}>{clock(time)}</span>
        <SpeedButton speed={speed} change={rate} />
      </div>
    </div>
  );
}
