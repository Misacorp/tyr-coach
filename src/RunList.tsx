import { msg } from "./messages";
import { RunRow } from "./RunRow";
import type { Run } from "./runs";
import { SideHead } from "./SideHead";
import s from "./openings.module.css";
type Props = {
  // In the order of the list.
  runs: Run[];
  // The runs are over, so their results are no secret.
  told: boolean;
  best?: Run;
  own?: number;
  missing: number;
  all: number;
  time: number;
  most: number;
  look: (run: Run) => string;
  lit?: number;
  chosen?: number;
  point: (match?: number) => void;
  choose: (match: number) => void;
};
/** Use when the runs on a map need their names, results and replays beside it. */
export function RunList(props: Props) {
  const { runs, told, best, own, missing, all, time, most, look } = props;
  const { lit, chosen, point, choose } = props;
  const title = msg.runs(runs.length, all);
  return (
    <section className={s.side} aria-label={title}>
      {runs.length ? (
        <SideHead title={title}>
          {missing > 0 && <small>{msg.notLoadedRuns(missing)}</small>}
        </SideHead>
      ) : (
        <p className={s.note}>{msg.noOpenings}</p>
      )}
      <ol>
        {runs.map((run) => (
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
              choose={() => choose(run.b.number)}
            />
          </li>
        ))}
      </ol>
    </section>
  );
}
