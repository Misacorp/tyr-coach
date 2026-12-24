import { useMemo } from "react";
import { ArmorGraph } from "./ArmorGraph";
import { FallGraph } from "./FallGraph";
import { driven, newest } from "./history";
import { Mark } from "./Mark";
import { count, mapName, msg } from "./messages";
import { RangeGraph } from "./RangeGraph";
import type { Report } from "./report";
import { RivalGraph } from "./RivalGraph";
import { TradeGraph } from "./TradeGraph";
import { Picker } from "./ui/Picker";
import h from "./home.module.css";
import s from "./patterns.module.css";
type Props = {
  reports: Report[];
  tank?: string;
  map?: string;
  filter: (tank?: string, map?: string) => void;
};
const options = (any: string, list: (string | undefined)[]) => [
  { value: "", label: any },
  ...[...new Set(list)]
    .filter((x) => x !== undefined)
    .sort()
    .map((value) => ({ value, label: value })),
];
/** Use when a player looks back at all their matches, for one tank or map. */
export function Patterns({ reports, tank, map, filter }: Props) {
  const all = useMemo(() => newest(reports).reverse(), [reports]);
  const shown = useMemo(
    () =>
      all.filter(
        (m) =>
          (!tank || driven(m) === tank) && (!map || mapName(m.map) === map),
      ),
    [all, tank, map],
  );
  const ends = (["win", "loss", null] as const).map((outcome) => ({
    outcome,
    n: shown.filter((m) => m.outcome === outcome).length,
  }));
  return (
    <section className={s.page} aria-label={msg.patterns}>
      <header className={[h.group, s.top].join(" ")}>
        <h2>{msg.patterns}</h2>
        <p
          role="img"
          aria-label={msg.tally(ends[0].n, ends[1].n, ends[2].n)}
          className={s.tally}
        >
          {ends
            .filter(({ n }) => n)
            .map(({ outcome, n }) => (
              <span key={outcome}>
                <Mark outcome={outcome} />
                {count(n)}
              </span>
            ))}
        </p>
        <Picker
          label={msg.tankFilter}
          value={tank ?? ""}
          choose={(value) => filter(value || undefined, map)}
          // A name from the address stays a choice, even without matches.
          options={options(msg.anyTank, [...all.map(driven), tank])}
        />
        <Picker
          label={msg.mapFilter}
          value={map ?? ""}
          choose={(value) => filter(tank, value || undefined)}
          options={options(msg.anyMap, [
            ...all.map((m) => mapName(m.map)),
            map,
          ])}
        />
      </header>
      {shown.length ? (
        <div className={[h.group, s.stories].join(" ")}>
          <TradeGraph reports={shown} />
          <RangeGraph reports={shown} />
          <RivalGraph reports={shown} />
          <FallGraph reports={shown} />
          <ArmorGraph reports={shown} />
        </div>
      ) : (
        <p className={s.story}>{msg.noneLike}</p>
      )}
    </section>
  );
}
