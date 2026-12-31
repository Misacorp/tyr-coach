import { useMemo, useState } from "react";
import type { Brief } from "./brief";
import { useMedia } from "./hooks/useMedia";
import { clock, count, msg, share } from "./messages";
import {
  enough,
  type Measure,
  measures,
  sorted,
  statsOf,
  type TankStats,
} from "./stats";
import { Story } from "./Story";
import { TankIcon } from "./TankIcon";
import { Button } from "./ui/Button";
import { Steps } from "./ui/Steps";
import s from "./stats.module.css";
type Props = {
  matches: Brief[];
  // The tank that the rest of the page is about.
  chosen?: string;
};
const text = msg.stories.stats;
// As many rows as fit above the first graph.
const few = 8;
const written = (of: Measure, value: number) =>
  of === "lived" ? clock(value) : of === "wins" ? share(value) : count(value);
/** Use when asking in which tank the player does the most of something. */
export function StatsTable({ matches, chosen }: Props) {
  const [by, sort] = useState<Measure>("dealt");
  const [all, showAll] = useState(false);
  // A phone has room for one number, so that one gets a bar to compare.
  const narrow = useMedia("(max-width: 600px)");
  const { rows, best } = useMemo(() => statsOf(matches), [matches]);
  const order = useMemo(() => sorted(rows, by), [rows, by]);
  const first = order.find((r) => r[by].n >= enough && r[by].mean);
  // Before any tank has enough matches, the highest of them all.
  const top = best[by] || Math.max(...rows.map((r) => r[by].mean ?? 0));
  const seen = order.filter((r, i) => all || i < few || r.tank === chosen);
  const choice = (of: Measure) => (
    <Button
      variant="small"
      pressed={by === of}
      tip={msg.sortBy(text.columns[of])}
      action={() => sort(of)}
    >
      {text.columns[of]}
    </Button>
  );
  const cell = (row: TankStats, of: Measure) => {
    const { n, mean } = row[of];
    const sure = n >= enough;
    return (
      <td
        key={of}
        className={[
          of === by && s.by,
          !sure && s.few,
          sure && mean === best[of] && mean > 0 && s.best,
        ]
          .filter(Boolean)
          .join(" ")}
      >
        {mean === null ? msg.dash : written(of, mean)}
        <svg viewBox="0 0 100 4" preserveAspectRatio="none" aria-hidden="true">
          <rect
            // A few matches may lie above the best one.
            width={top ? Math.min(100, (100 * (mean ?? 0)) / top) : 0}
            height="4"
          />
        </svg>
      </td>
    );
  };
  return (
    <Story
      wide
      name={text.name}
      finding={first && text.most[by](first.tank)}
      note={text.note(enough)}
    >
      {narrow && (
        <div className={s.choices}>
          <Steps label={msg.sort} across>
            {measures.map((of) => (
              <span key={of}>{choice(of)}</span>
            ))}
          </Steps>
        </div>
      )}
      <table className={s.table} aria-label={text.name}>
        {!narrow && (
          <thead>
            <tr>
              <th scope="col">{msg.filters.tank}</th>
              {measures.map((of) => (
                <th
                  key={of}
                  scope="col"
                  aria-sort={by === of ? "descending" : undefined}
                >
                  {choice(of)}
                </th>
              ))}
            </tr>
          </thead>
        )}
        <tbody>
          {seen.map((row) => (
            <tr
              key={row.tank}
              className={row.tank === chosen ? s.chosen : undefined}
            >
              <th scope="row">
                <div>
                  <TankIcon tank={row.tank} />
                  <span>
                    {row.tank}
                    <small>{msg.evidence(row.matches)}</small>
                  </span>
                </div>
              </th>
              {(narrow ? [by] : measures).map((of) => cell(row, of))}
            </tr>
          ))}
        </tbody>
      </table>
      {order.length > few && (
        <Button open={all} action={() => showAll(!all)}>
          {all ? msg.fewerTanks : msg.everyTank(order.length)}
        </Button>
      )}
    </Story>
  );
}
