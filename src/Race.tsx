import { useEffect, useMemo, useRef, useState } from "react";
import { CircleDot, Pause, Play, RotateCcw, Spline } from "lucide-react";
import { BushMarks } from "./BushMarks";
import { BushPanel } from "./BushPanel";
import { chancesOf, span } from "./chances";
import { type Bush, inBush } from "./hides";
import { useClock } from "./hooks/useClock";
import { useSpaceKey } from "./hooks/useSpaceKey";
import { LayerMenu } from "./LayerMenu";
import { clock, msg } from "./messages";
import { RunList } from "./RunList";
import { RunMap } from "./RunMap";
import { type Run, ranked, viewOf } from "./runs";
import { SpeedButton } from "./SpeedButton";
import { still } from "./still";
import type { Tank } from "./tanks";
import { Button } from "./ui/Button";
import { TimelineSlider } from "./ui/TimelineSlider";
import b from "./board.module.css";
import s from "./openings.module.css";
type Layers = { runs: boolean; bushes: boolean };
type Props = {
  map: string;
  // The newest first.
  runs: Run[];
  // The match that led here.
  own?: number;
  missing: number;
  // How many matches there are, with those that are too old to play.
  all: number;
  // The only one that the runs are about.
  tank?: Tank;
  // Where the other team likes to hide, and from how many matches that comes.
  theirs: { starts: number; bushes: Bush[] };
  shown: Layers;
  show: (shown: Layers) => void;
};
// A match takes half a minute like this.
const normal = 8;
/** Use when runs from the same start should play together until the last one ends. Nobody knows the winner before that. */
export function Race(props: Props) {
  const { map, runs, own, missing, all, tank, theirs, shown, show } = props;
  const bushes = useMemo(
    () => theirs.bushes.map((x) => ({ ...x, chances: chancesOf(x) })),
    [theirs],
  );
  const set = runs.map((r) => r.b.number).join(" ");
  const most = useMemo(
    () => (runs.length ? Math.max(...runs.map((r) => r.end)) : span),
    [set],
  );
  const view = useMemo(
    () => viewOf(map, runs, theirs.bushes),
    [map, set, theirs],
  );
  const order = useMemo(() => ranked(runs), [set]);
  const timer = useClock(most, still() ? most : 0, {
    speed: normal,
    playing: !still(),
  });
  const { time, playing, speed, rate, toggle, seek, pause, resume } = timer;
  useSpaceKey(toggle);
  const [told, tell] = useState(false);
  useEffect(() => {
    if (time >= most) tell(true);
  }, [time, most]);
  const [chosen, choose] = useState<number>();
  const [pointed, point] = useState<number>();
  const [picked, pick] = useState<number>();
  const bush = picked === undefined ? undefined : bushes[picked];
  // Other runs start again, but not under somebody who reads about a bush.
  const before = useRef(set);
  useEffect(() => {
    if (before.current === set) return;
    before.current = set;
    choose(undefined);
    tell(false);
    if (bush) return;
    seek(still() ? most : 0);
    if (!still()) resume();
  }, [set]);
  const field = useRef<HTMLDivElement>(null);
  function open(at: number) {
    if (at === picked) return shut();
    pick(at);
    pause();
    const { total, peak } = bushes[at].chances;
    // Where nobody is, there is nothing to read.
    if (!(total[Math.floor(time)] > peak / 4)) seek(total.indexOf(peak));
  }
  function shut() {
    // The keyboard goes back to the bush.
    const ring = field.current?.querySelector("[aria-pressed=true]");
    if (ring instanceof HTMLElement) ring.focus({ preventScroll: true });
    pick(undefined);
  }
  const best = runs.length > 1 ? order[0] : undefined;
  const look = (run: Run) =>
    !told
      ? b.you
      : run === best
        ? s.best
        : { win: s.won, loss: s.lost, none: s.open }[run.b.outcome ?? "none"];
  const toggleRun = (match: number) =>
    choose(chosen === match ? undefined : match);
  const lit = pointed ?? chosen;
  // What matters most is drawn last.
  const rank = ({ b }: Run) =>
    b.number === lit ? 3 : told && b === best?.b ? 2 : Number(b.number === own);
  return (
    <div
      className={s.race}
      // On its ring as well as in its panel.
      onKeyDown={(e) => e.key === "Escape" && bush && shut()}
    >
      <div
        className={s.field}
        ref={field}
        // Anywhere on the map but on a bush. The keyboard has Escape.
        onClick={(e) =>
          (e.target as Element).closest("button") || pick(undefined)
        }
      >
        <RunMap
          map={map}
          view={view}
          // Without that layer, a row still shows its own run.
          runs={runs
            .filter((r) => shown.runs || r.b.number === lit)
            .sort((x, y) => rank(x) - rank(y))}
          time={time}
          speed={speed}
          look={look}
          lit={lit}
          own={own}
          point={point}
          choose={toggleRun}
        />
        {shown.bushes && (
          <BushMarks
            {...{ bushes, view, time, tank }}
            chosen={picked}
            choose={open}
          />
        )}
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
        <SpeedButton speed={speed} change={rate} slowest={normal / 2} />
        <LayerMenu
          layers={[
            {
              name: msg.ownRuns,
              on: shown.runs,
              press: () => show({ ...shown, runs: !shown.runs }),
              sample: <Spline className={b.you} />,
            },
            {
              name: msg.bushes,
              on: shown.bushes,
              press: () => {
                pick(undefined);
                show({ ...shown, bushes: !shown.bushes });
              },
              sample: <CircleDot className={s.theirs} />,
              more: bushes.length
                ? undefined
                : inBush(map, { x: 0, y: 0 }) === undefined
                  ? msg.unknownBushes
                  : msg.noBushes(theirs.starts),
            },
          ]}
        />
      </div>
      {bush ? (
        <BushPanel
          key={picked}
          {...{ bush, time, tank }}
          seek={(t) => {
            pause();
            seek(t);
          }}
          close={shut}
        />
      ) : (
        <RunList
          {...{ told, best, own, missing, all, time, most, look, lit, chosen }}
          runs={told ? order : runs}
          point={point}
          choose={toggleRun}
        />
      )}
    </div>
  );
}
