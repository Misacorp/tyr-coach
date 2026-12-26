import { useEffect, useMemo } from "react";
import { ArmorGraph } from "./ArmorGraph";
import type { Brief } from "./brief";
import { FallGraph } from "./FallGraph";
import { type Filter } from "./filter";
import { Filters } from "./Filters";
import { newest } from "./history";
import { useFiltered } from "./hooks/useFiltered";
import type { Matches } from "./hooks/useMatches";
import { Mark } from "./Mark";
import { count, msg } from "./messages";
import { RangeGraph } from "./RangeGraph";
import { RivalGraph } from "./RivalGraph";
import { TradeGraph } from "./TradeGraph";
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
  const { more, older } = matches;
  // A pattern needs every match, but only a line about each.
  useEffect(() => {
    if (more) older("all");
  }, [more]);
  const found = useFiltered(matches, filter).shown;
  const shown = useMemo(() => newest(found).reverse(), [found]);
  const ends = kinds.map((b) => ({
    b,
    n: shown.filter((m) => m.outcome === b.outcome && sure(m) === sure(b))
      .length,
  }));
  const [won, lost, ahead, behind, open] = ends.map(({ n }) => n);
  return (
    <section className={s.page} aria-label={msg.patterns}>
      <header className={[h.group, s.top].join(" ")}>
        <Filters matches={matches} filter={filter} choose={choose}>
          <div className={s.title}>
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
          </div>
        </Filters>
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
