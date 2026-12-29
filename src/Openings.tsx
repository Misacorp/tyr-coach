import { ArrowDown, ArrowUp } from "lucide-react";
import { useEffect, useMemo } from "react";
import { type Filter, filtered } from "./filter";
import { Filters } from "./Filters";
import type { Matches } from "./hooks/useMatches";
import { useRuns } from "./hooks/useRuns";
import { mapName, msg } from "./messages";
import { Race } from "./Race";
import { most } from "./runs";
import { type Spawn, spawns } from "./spawn";
import { Button } from "./ui/Button";
import b from "./board.module.css";
import h from "./home.module.css";
import s from "./openings.module.css";
type Props = {
  matches: Matches;
  filter: Filter & { from?: Spawn; match?: number };
  choose: (filter: Props["filter"]) => void;
};
/** Use when a player compares every start they made from one side of a map. */
export function Openings({ matches, filter, choose }: Props) {
  const { list, more, older } = matches;
  useEffect(() => {
    if (more) older("all");
  }, [more]);
  const { tank, since, match } = filter;
  const known = useMemo(() => list.filter((m) => m.from), [list]);
  // Without a wish it is about the last match.
  const map = filter.map ?? (known[0] && mapName(known[0].map));
  const there = useMemo(
    () => known.filter((m) => mapName(m.map) === map),
    [known, map],
  );
  const from = filter.from ?? there[0]?.from ?? spawns[0];
  const here = useMemo(
    () => there.filter((m) => m.from === from),
    [there, from],
  );
  const shown = useMemo(
    () => (more ? [] : filtered(here, { tank, since })),
    [more, here, tank, since],
  );
  // The match somebody came from is there, also when it is an old one.
  const few = useMemo(
    () => shown.filter((m, i) => i < most || m.number === match),
    [shown, match],
  );
  const { runs, ready, missing } = useRuns(matches, few);
  const loaded = !more && ready === few.length;
  return (
    <section className={[b.sheet, s.page].join(" ")} aria-label={msg.openings}>
      <div className={h.group}>
        <Filters
          matches={matches}
          filter={{ tank, since, map }}
          // Another map has its own sides and tanks.
          choose={(next) =>
            choose(
              next.map === map
                ? { ...next, from, match }
                : { map: next.map, since: next.since },
            )
          }
          about={here}
          title={msg.openings}
        >
          {map && (
            <>
              <b>{map}</b>
              <div role="group" aria-label={msg.start} className={s.sides}>
                {spawns.map((spawn) => (
                  <Button
                    key={spawn}
                    pressed={spawn === from}
                    action={() => choose({ since, map, from: spawn, match })}
                  >
                    {spawn === "north" ? (
                      <ArrowUp size={16} />
                    ) : (
                      <ArrowDown size={16} />
                    )}
                    {msg.spawns[spawn]}
                  </Button>
                ))}
              </div>
            </>
          )}
        </Filters>
      </div>
      {!loaded ? (
        <p role="status" className={s.note}>
          {msg.loading}
        </p>
      ) : runs.length ? (
        <Race
          key={[map, from, tank, since].join(" ")}
          map={shown[0].map}
          runs={runs}
          own={match}
          missing={missing}
          all={shown.length}
        />
      ) : (
        <p className={s.note}>
          {known.length ? msg.noOpenings : msg.noOpeningsYet}
        </p>
      )}
    </section>
  );
}
