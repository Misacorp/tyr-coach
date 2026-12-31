import { useEffect, useMemo } from "react";
import { ArmorGraph } from "./ArmorGraph";
import type { Brief } from "./brief";
import { FallGraph } from "./FallGraph";
import { type Filter, filtered } from "./filter";
import { Filters } from "./Filters";
import { newest } from "./history";
import { useFiltered } from "./hooks/useFiltered";
import type { Matches } from "./hooks/useMatches";
import { Mark } from "./Mark";
import { count, msg } from "./messages";
import { RangeGraph } from "./RangeGraph";
import { RivalGraph } from "./RivalGraph";
import { StatsTable } from "./StatsTable";
import { TradeGraph } from "./TradeGraph";
import b from "./board.module.css";
import h from "./home.module.css";
import s from "./patterns.module.css";
type Props = {
  matches: Matches;
  filter: Filter;
  choose: (filter: Filter) => void;
};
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
export function Patterns({ matches, filter, choose }: Props) {
  const { list, more, older } = matches;
  const { tank, map, since } = filter;
  // A pattern needs every match, but only a line about each.
  useEffect(() => {
    if (more) older("all");
  }, [more]);
  const found = useFiltered(matches, filter).shown;
  const shown = useMemo(() => newest(found).reverse(), [found]);
  // It compares the tanks, so the choice of one does not hide the others.
  const every = useMemo(
    () => filtered(list, { map, since }),
    [list, map, since],
  );
  const ends = kinds.map((end) => ({
    end,
    n: shown.filter((m) => m.outcome === end.outcome && sure(m) === sure(end))
      .length,
  }));
  const [won, lost, ahead, behind, open] = ends.map(({ n }) => n);
  return (
    <section className={[b.sheet, s.page].join(" ")} aria-label={msg.patterns}>
      <div className={h.group}>
        <Filters
          matches={matches}
          filter={filter}
          choose={choose}
          title={msg.patterns}
        >
          <p
            role="img"
            aria-label={msg.tally(won, lost, ahead, behind, open)}
            className={s.tally}
          >
            {ends
              .filter(({ n }) => n)
              .map(({ end, n }, i) => (
                <span key={i}>
                  <Mark b={end} />
                  {count(n)}
                </span>
              ))}
          </p>
        </Filters>
      </div>
      {shown.length ? (
        <div className={[h.group, s.stories].join(" ")}>
          <StatsTable matches={every} chosen={tank} />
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
