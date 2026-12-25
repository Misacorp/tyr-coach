import { useEffect, useMemo } from "react";
import { ArmorGraph } from "./ArmorGraph";
import type { Brief } from "./brief";
import { FallGraph } from "./FallGraph";
import { newest } from "./history";
import type { Matches } from "./hooks/useMatches";
import { Mark } from "./Mark";
import { count, mapName, msg } from "./messages";
import { RangeGraph } from "./RangeGraph";
import { RivalGraph } from "./RivalGraph";
import { TradeGraph } from "./TradeGraph";
import { Picker } from "./ui/Picker";
import h from "./home.module.css";
import s from "./patterns.module.css";
type Props = {
  matches: Matches;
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
type End = Pick<Brief, "outcome" | "standing">;
const kinds: End[] = [
  { outcome: "win", standing: null },
  { outcome: "loss", standing: null },
  { outcome: null, standing: "ahead" },
  { outcome: null, standing: "behind" },
  { outcome: null, standing: null },
];
// An even match that nobody saw the end of is as open as one without health.
const sure = (b: End) => (b.standing === "even" ? null : b.standing);
/** Use when a player looks back at all their matches, for one tank or map. */
export function Patterns({ matches, tank, map, filter }: Props) {
  const { list, more, older } = matches;
  // A pattern needs every match, but only a line about each.
  useEffect(() => {
    if (more) older("all");
  }, [more]);
  const all = useMemo(() => newest(list).reverse(), [list]);
  const shown = useMemo(
    () =>
      all.filter(
        (m) => (!tank || m.tank === tank) && (!map || mapName(m.map) === map),
      ),
    [all, tank, map],
  );
  const ends = kinds.map((b) => ({
    b,
    n: shown.filter((m) => m.outcome === b.outcome && sure(m) === sure(b))
      .length,
  }));
  const [won, lost, ahead, behind, open] = ends.map(({ n }) => n);
  return (
    <section className={s.page} aria-label={msg.patterns}>
      <header className={[h.group, s.top].join(" ")}>
        <h2>{msg.patterns}</h2>
        <p
          role="img"
          aria-label={msg.tally(won, lost, ahead, behind, open)}
          className={s.tally}
        >
          {ends
            .filter(({ n }) => n)
            .map(({ b, n }, i) => (
              <span key={i}>
                <Mark b={b} />
                {count(n)}
              </span>
            ))}
        </p>
        <Picker
          label={msg.tankFilter}
          value={tank ?? ""}
          choose={(value) => filter(value || undefined, map)}
          // A name from the address stays a choice, even without matches.
          options={options(msg.anyTank, [
            ...all.map((m) => m.tank ?? undefined),
            tank,
          ])}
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
          <TradeGraph matches={shown} />
          <RangeGraph matches={shown} />
          <RivalGraph matches={shown} />
          <FallGraph matches={shown} />
          <ArmorGraph matches={shown} />
        </div>
      ) : (
        <p className={s.story}>{msg.noneLike}</p>
      )}
    </section>
  );
}
