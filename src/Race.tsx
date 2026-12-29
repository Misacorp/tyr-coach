import { useEffect, useMemo, useState } from "react";
import { Pause, Play, RotateCcw } from "lucide-react";
import { useClock } from "./hooks/useClock";
import { useSpaceKey } from "./hooks/useSpaceKey";
import { clock, msg } from "./messages";
import { RunMap } from "./RunMap";
import { RunRow } from "./RunRow";
import { type Run, ranked, viewOf } from "./runs";
import { SpeedButton } from "./SpeedButton";
import { still } from "./still";
import { Button } from "./ui/Button";
import { Info } from "./ui/Info";
import { TimelineSlider } from "./ui/TimelineSlider";
import b from "./board.module.css";
import s from "./openings.module.css";
type Props = {
  map: string;
  // At least one, the newest first.
  runs: Run[];
  // The match that led here.
  own?: number;
  missing: number;
  // How many matches there are, with those that are too old to play.
  all: number;
};
// A match takes half a minute like this.
const slowest = 4;
/** Use when runs from the same start should play together until the last one ends. Nobody knows the winner before that. */
export function Race({ map, runs, own, missing, all }: Props) {
  const most = useMemo(() => Math.max(...runs.map((r) => r.end)), [runs]);
  const view = useMemo(() => viewOf(map, runs), [map, runs]);
  const order = useMemo(() => ranked(runs), [runs]);
  const timer = useClock(most, still() ? most : 0, {
    speed: 2 * slowest,
    playing: !still(),
  });
  const { time, playing, speed, rate, toggle, seek } = timer;
  useSpaceKey(toggle);
  const [told, tell] = useState(false);
  useEffect(() => {
    if (time >= most) tell(true);
  }, [time, most]);
  const [chosen, choose] = useState<number>();
  const [pointed, point] = useState<number>();
  const title = msg.runs(runs.length, all);
  const best = runs.length > 1 ? order[0] : undefined;
  const look = (run: Run) =>
    !told
      ? b.you
      : run === best
        ? s.best
        : { win: s.won, loss: s.lost, none: s.open }[run.b.outcome ?? "none"];
  const pick = (match: number) => choose(chosen === match ? undefined : match);
  const lit = pointed ?? chosen;
  // What matters most is drawn last.
  const rank = ({ b }: Run) =>
    b.number === lit ? 3 : told && b === best?.b ? 2 : Number(b.number === own);
  return (
    <div className={s.race}>
      <div className={s.field}>
        <RunMap
          map={map}
          view={view}
          runs={[...runs].sort((x, y) => rank(x) - rank(y))}
          time={time}
          speed={speed}
          look={look}
          lit={lit}
          own={own}
          point={point}
          choose={pick}
        />
      </div>
      <div className={s.bar}>
        <Button
          variant="primary"
          label={playing ? msg.pause : time >= most ? msg.again : msg.play}
          action={toggle}
        >
          {playing ? (
            <Pause size={18} />
          ) : time >= most ? (
            <RotateCcw size={18} />
          ) : (
            <Play size={18} />
          )}
        </Button>
        <TimelineSlider value={time} start={0} end={most} seek={seek}>
          <span className={s.line} />
        </TimelineSlider>
        <span className={b.mono}>{clock(time)}</span>
        <SpeedButton speed={speed} change={rate} slowest={slowest} />
      </div>
      <section className={s.side} aria-label={title}>
        <header>
          <h3>{title}</h3>
          {best && (
            <Info label={msg.explain(msg.bestRun)}>{msg.aboutBest}</Info>
          )}
          {missing > 0 && <small>{msg.notLoadedRuns(missing)}</small>}
        </header>
        <ol>
          {(told ? order : runs).map((run) => (
            <li
              key={run.b.number}
              className={lit === run.b.number ? s.shown : undefined}
              // Rows change places, so a pointer that rests chooses nothing.
              onPointerMove={(e) =>
                e.pointerType === "mouse" &&
                (e.movementX || e.movementY) &&
                point(run.b.number)
              }
              onPointerLeave={() => point(undefined)}
            >
              <RunRow
                run={run}
                time={time}
                most={most}
                look={look(run)}
                told={told}
                best={run === best}
                own={run.b.number === own}
                chosen={chosen === run.b.number}
                choose={() => pick(run.b.number)}
              />
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
