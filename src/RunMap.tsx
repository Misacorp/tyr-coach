import { memo, type ReactNode } from "react";
import { position } from "./analysis";
import { Backdrop } from "./Backdrop";
import { trail } from "./data";
import { turnIn } from "./headings";
import { msg } from "./messages";
import { Outlines } from "./Outlines";
import type { Run } from "./runs";
import { TopTank } from "./TopTank";
import type { View } from "./camera";
import b from "./board.module.css";
import s from "./openings.module.css";
type Props = {
  map: string;
  view: View;
  runs: Run[];
  time: number;
  speed: number;
  // How each run ended, or nothing while they still play.
  look: (run: Run) => string;
  // The match somebody points at or has chosen.
  lit?: number;
  // The runs are only there to compare something else with them.
  quiet?: boolean;
  // The match that led here.
  own?: number;
  point: (match?: number) => void;
  choose: (match: number) => void;
  // Something above all runs.
  children?: ReactNode;
};
// Seconds of a route that stay bright, and how often the rest is drawn again.
const bright = 14,
  step = 5;
/** The part of a route that is over. It changes only now and then. */
const Past = memo(({ run, until, view }: PastProps) => (
  <path className={s.past} d={trail(run.track, until, view, Infinity)} />
));
type PastProps = { run: Run; until: number; view: View };
/** Use when the same start of many matches should play at once. */
export function RunMap(props: Props) {
  const { map, view, runs, time, speed, look, lit, own, point, choose } = props;
  const { quiet, children } = props;
  return (
    <svg
      viewBox="0 0 800 800"
      className={s.map}
      role="img"
      aria-label={msg.openingsMap}
    >
      <Outlines />
      <Backdrop map={map} view={view} bare />
      {runs.map((run) => {
        const { number, tank } = run.b;
        const now = Math.min(time, run.end);
        const over = time >= run.end && run.how === "fell";
        const at =
          position(run.track, now) ??
          run.track.findLast((p) => p.t <= now) ??
          run.track[0];
        const age = (time - run.end) / speed;
        const hp = run.health.findLast((h) => h.t <= now)?.hp;
        const full = Math.max(1, ...run.health.map((h) => h.hp));
        const hurt = run.hits.some((t) => t <= now && now - t < 0.35 * speed);
        const turn = turnIn(run.headings, now);
        return (
          <g
            key={number}
            data-run={number}
            className={[
              look(run),
              s.run,
              quiet && s.quiet,
              lit !== undefined && lit !== number && b.dimmed,
              lit === number && s.lit,
              own === number && s.mine,
              over && s.over,
            ]
              .filter(Boolean)
              .join(" ")}
            // A tank that drives under a pointer at rest means nothing.
            onPointerMove={(e) =>
              e.pointerType === "mouse" &&
              (e.movementX || e.movementY) &&
              point(number)
            }
            onPointerLeave={() => point()}
            onClick={() => choose(number)}
          >
            <Past
              run={run}
              view={view}
              until={now === run.end ? now : Math.floor(now / step) * step}
            />
            <path className={s.now} d={trail(run.track, now, view, bright)} />
            <g
              transform={
                "translate(" + [view.x(at.x), view.y(at.y)].join(" ") + ")"
              }
            >
              {over ? (
                <>
                  {age < 0.5 && (
                    <circle className={s.burst} r={12 + 80 * age} />
                  )}
                  <path className={s.back} d="M-9 -9L9 9M9 -9L-9 9" />
                  <path className={s.cross} d="M-9 -9L9 9M9 -9L-9 9" />
                </>
              ) : tank && turn ? (
                <g transform="scale(.7)">
                  <TopTank
                    tank={tank}
                    turn={turn}
                    lost={false}
                    health={hp === undefined ? 1 : hp / full}
                    strong={lit === number || own === number}
                    id={"run-" + number}
                  />
                </g>
              ) : (
                <circle r="9" fill="currentColor" />
              )}
              {hurt && <circle className={s.burst} r="26" />}
              <circle r="24" fill="transparent" />
            </g>
          </g>
        );
      })}
      {children}
    </svg>
  );
}
