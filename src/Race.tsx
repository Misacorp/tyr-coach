import { useEffect, useMemo, useState } from "react";
import { Pause, Play, RotateCcw } from "lucide-react";
import { BushRings } from "./BushRings";
import { BushRow } from "./BushRow";
import { projection } from "./data";
import { type Bush, inBush, opening } from "./hides";
import { useClock } from "./hooks/useClock";
import { useSpaceKey } from "./hooks/useSpaceKey";
import { clock, count, msg } from "./messages";
import { RunMap } from "./RunMap";
import { RunRow } from "./RunRow";
import { type Run, ranked, viewOf } from "./runs";
import { loudWithin } from "./sight";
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
  // Where the other team likes to hide, and from how many matches that comes.
  theirs: { starts: number; bushes: Bush[] };
  // The bushes instead of the runs.
  hiding: boolean;
  hide: (hiding: boolean) => void;
};
// A match takes half a minute like this.
const slowest = 4;
// Seconds that somebody may stay in a bush after the opening.
const after = 30;
/** Use when runs from the same start should play together until the last one ends. Nobody knows the winner before that. */
export function Race(props: Props) {
  const { map, runs, own, missing, all, theirs, hiding, hide } = props;
  const { bushes } = theirs;
  const { tank } = runs[0].b;
  const most = useMemo(
    () => (hiding ? opening + after : Math.max(...runs.map((r) => r.end))),
    [runs, hiding],
  );
  const view = useMemo(
    () => (hiding ? projection({ map, players: [] }) : viewOf(map, runs)),
    [map, runs, hiding],
  );
  const order = useMemo(() => ranked(runs), [runs]);
  const timer = useClock(most, still() ? (hiding ? opening / 2 : most) : 0, {
    speed: hiding ? slowest : 2 * slowest,
    playing: !still(),
  });
  const { time, playing, speed, rate, toggle, seek } = timer;
  useSpaceKey(toggle);
  const [told, tell] = useState(false);
  useEffect(() => {
    if (time >= most && !hiding) tell(true);
  }, [time, most, hiding]);
  const [chosen, choose] = useState<number>();
  const [pointed, point] = useState<number>();
  const [bush, pickBush] = useState<number | undefined>(0);
  const toggleBush = (at: number) => pickBush(bush === at ? undefined : at);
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
          quiet={hiding}
        >
          {hiding && (
            <BushRings
              {...{ bushes, view, time }}
              chosen={bush}
              choose={toggleBush}
              tank={tank}
            />
          )}
        </RunMap>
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
      <section className={s.side} aria-label={hiding ? msg.bushes : title}>
        <header>
          <Button variant="small" pressed={!hiding} action={() => hide(false)}>
            {title}
          </Button>
          <Button variant="small" pressed={hiding} action={() => hide(true)}>
            {msg.bushes}
          </Button>
          {hiding && (
            <Info label={msg.explain(msg.bushes)}>
              {msg.aboutBushes(theirs.starts)}
            </Info>
          )}
          {!hiding && best && (
            <Info label={msg.explain(msg.bestRun)}>{msg.aboutBest}</Info>
          )}
          {!hiding && missing > 0 && (
            <small>{msg.notLoadedRuns(missing)}</small>
          )}
        </header>
        {hiding && bush !== undefined && bushes[bush] && (
          <p className={s.hint}>
            {msg.safeFrom(tank ?? msg.unknownTank, count(loudWithin(tank)))}
          </p>
        )}
        {hiding && !bushes.length && (
          <p className={s.note}>
            {inBush(map, { x: 0, y: 0 }) === undefined
              ? msg.unknownBushes
              : msg.noBushes(theirs.starts)}
          </p>
        )}
        <ol>
          {hiding &&
            bushes.map((x, at) => (
              <li key={at} className={bush === at ? s.shown : undefined}>
                <BushRow
                  bush={x}
                  time={time}
                  chosen={bush === at}
                  choose={() => toggleBush(at)}
                />
              </li>
            ))}
          {!hiding &&
            (told ? order : runs).map((run) => (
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
