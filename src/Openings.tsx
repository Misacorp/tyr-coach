import { useEffect, useMemo, useRef, useState } from "react";
import { choices, type Filter, filtered } from "./filter";
import { Heading } from "./Heading";
import { usualBushes } from "./hides";
import type { Matches } from "./hooks/useMatches";
import { useRuns } from "./hooks/useRuns";
import { MapChoice } from "./MapChoice";
import { mapName, msg } from "./messages";
import { Race } from "./Race";
import { most, type Run } from "./runs";
import { type Spawn, spawns } from "./spawn";
import { TankChoice } from "./TankChoice";
import { isTank } from "./tanks";
import b from "./board.module.css";
import s from "./openings.module.css";
type Props = {
  matches: Matches;
  filter: Omit<Filter, "since"> & { from?: Spawn; match?: number };
  choose: (filter: Props["filter"]) => void;
};
type Kept = { place: string; runs: Run[]; missing: number; all: number };
/** Use when a player compares every start they made from one side of a map. */
export function Openings({ matches, filter, choose }: Props) {
  const { list, more, older } = matches;
  useEffect(() => {
    if (more) older("all");
  }, [more]);
  const { tank, match } = filter;
  // What the map shows stays, whatever map and side it is.
  const [shown, show] = useState({ runs: true, bushes: true });
  const known = useMemo(() => list.filter((m) => m.from), [list]);
  // Without a wish it is about the last match.
  const map = filter.map ?? (known[0] && mapName(known[0].map));
  const maps = useMemo(
    () =>
      choices(
        list.map((m) => mapName(m.map)),
        map,
      ),
    [list, map],
  );
  const there = useMemo(
    () => known.filter((m) => mapName(m.map) === map),
    [known, map],
  );
  const from = filter.from ?? there[0]?.from ?? spawns[0];
  const here = useMemo(
    () => there.filter((m) => m.from === from),
    [there, from],
  );
  const theirs = useMemo(
    () => usualBushes(there, from === "north" ? "south" : "north"),
    [there, from],
  );
  const fit = useMemo(
    () => (more ? [] : filtered(here, { tank })),
    [more, here, tank],
  );
  // The match somebody came from is there, also when it is an old one.
  const few = useMemo(
    () => fit.filter((m, i) => i < most || m.number === match),
    [fit, match],
  );
  const { runs, ready, missing } = useRuns(matches, few);
  const place = [map, from].join(" ");
  // While the runs of another tank load, the ones before stay on the map.
  const last = useRef<Kept>(undefined);
  if (!more && ready === few.length)
    last.current = { place, runs, missing, all: fit.length };
  const now = last.current?.place === place ? last.current : undefined;
  return (
    <section className={[b.sheet, s.page].join(" ")} aria-label={msg.openings}>
      <Heading title={msg.openings}>
        {map && (
          <div className={s.choice}>
            <MapChoice
              {...{ map, from, maps }}
              // Another map has its own tanks.
              change={(next, side) =>
                choose({
                  ...(next === map && filter),
                  ...{ map: next, from: side },
                })
              }
            />
            <TankChoice
              tank={tank}
              tanks={choices(
                here.map((m) => m.tank),
                tank,
              )}
              change={(tank) => choose({ ...filter, map, from, tank })}
            />
          </div>
        )}
      </Heading>
      {!now ? (
        <p role="status" className={s.note}>
          {msg.loading}
        </p>
      ) : there.length && (now.runs.length || theirs.bushes.length) ? (
        <Race
          key={place}
          map={there[0].map}
          {...now}
          own={match}
          tank={isTank(tank) ? tank : undefined}
          theirs={theirs}
          shown={shown}
          show={show}
        />
      ) : (
        <p className={s.note}>
          {known.length ? msg.noOpenings : msg.noOpeningsYet}
        </p>
      )}
    </section>
  );
}
