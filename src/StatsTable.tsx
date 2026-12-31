import { ArrowDown, ArrowDownUp, ArrowUp } from "lucide-react";
import { useMemo, useState } from "react";
import type { Brief } from "./brief";
import { useMedia } from "./hooks/useMedia";
import { clock, count, msg, share } from "./messages";
import {
  enough,
  type Measure,
  measures,
  type Order,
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
  const [order, sort] = useState<Order>({ by: "dealt", reverse: false });
  const [all, showAll] = useState(false);
  // A phone has room for one number, so that one gets a bar to compare.
  const narrow = useMedia("(max-width: 600px)");
  const { rows, best } = useMemo(() => statsOf(matches), [matches]);
  const list = useMemo(() => sorted(rows, order), [rows, order]);
  // The names have no bars, and no number for a phone to show.
  const by = order.by === "tank" ? "dealt" : order.by;
  // The same answer whichever way the rows go.
  const first = rows.find((r) => r[by].n >= enough && r[by].mean === best[by]);
  // Before any tank has enough matches, the highest of them all.
  const top = best[by] || Math.max(...rows.map((r) => r[by].mean ?? 0));
  const seen = list.filter((r, i) => all || i < few || r.tank === chosen);
  const choice = (of: Order["by"]) => {
    const active = order.by === of;
    const name = of === "tank" ? msg.filters.tank : text.columns[of];
    // Highest first, or from A to Z, unless the order is reversed.
    const down = (of === "tank") === order.reverse;
    const Sign = !active ? ArrowDownUp : down ? ArrowDown : ArrowUp;
    return (
      <Button
        variant="small"
        pressed={active}
        // A header says its direction itself, but a button on a phone cannot.
        label={narrow && active ? msg.orderOf(name, order.reverse) : undefined}
        tip={active ? msg.reverse : msg.sortBy(name)}
        action={() => sort({ by: of, reverse: active && !order.reverse })}
      >
        {(active || !narrow) && <Sign size={12} aria-hidden="true" />}
        {name}
      </Button>
    );
  };
  const cell = (row: TankStats, of: Measure) => {
    const { n, mean } = row[of];
    const sure = n >= enough;
    return (
      <td
        key={of}
        className={[
          (narrow || of === order.by) && s.by,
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
      finding={first && best[by] > 0 ? text.most[by](first.tank) : undefined}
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
              {(["tank", ...measures] as const).map((of) => (
                <th
                  key={of}
                  scope="col"
                  aria-sort={
                    order.by !== of
                      ? undefined
                      : (of === "tank") === order.reverse
                        ? "descending"
                        : "ascending"
                  }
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
      {list.length > few && (
        <Button open={all} action={() => showAll(!all)}>
          {all ? msg.fewerTanks : msg.everyTank(list.length)}
        </Button>
      )}
    </Story>
  );
}
