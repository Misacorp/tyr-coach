import { ArrowUpDown } from "lucide-react";
import { useEffect, useMemo } from "react";
import { choices, type Filter, filtered } from "./filter";
import { Filters } from "./Filters";
import { usualBushes } from "./hides";
import type { Matches } from "./hooks/useMatches";
import { useRuns } from "./hooks/useRuns";
import { MapPicture } from "./MapPicture";
import { mapName, msg } from "./messages";
import { Race } from "./Race";
import { most } from "./runs";
import { type Spawn, spawns } from "./spawn";
import { Button } from "./ui/Button";
import { Picker } from "./ui/Picker";
import b from "./board.module.css";
import h from "./home.module.css";
import s from "./openings.module.css";
type Props = {
  matches: Matches;
  filter: Filter & { from?: Spawn; match?: number; bushes?: boolean };
  choose: (filter: Props["filter"]) => void;
};
/** Use when a player compares every start they made from one side of a map. */
export function Openings({ matches, filter, choose }: Props) {
  const { list, more, older } = matches;
  useEffect(() => {
    if (more) older("all");
  }, [more]);
  const { tank, since, match, bushes } = filter;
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
  const other = from === "north" ? "south" : "north";
  const here = useMemo(
    () => there.filter((m) => m.from === from),
    [there, from],
  );
  const theirs = useMemo(() => usualBushes(there, other), [there, other]);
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
          choose={(next) => choose({ ...next, from, match, bushes })}
          about={here}
          title={msg.openings}
        >
          {map && (
            <>
              <Picker
                label={msg.filters.map}
                value={map}
                names={maps}
                show={(name) => (
                  <>
                    <MapPicture map={name} />
                    <span>{name}</span>
                  </>
                )}
                // Another map has its own sides and tanks.
                change={(name) => choose({ map: name, since, bushes })}
              />
              <Button
                label={msg.spawns[from] + msg.separator + msg.switchTo(other)}
                tip={msg.switchTo(other)}
                action={() => choose({ ...filter, map, from: other })}
              >
                <ArrowUpDown size={16} />
                <span className={s.long}>{msg.spawns[from]}</span>
                <span className={s.short}>{msg.spawns[from][0]}</span>
              </Button>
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
          key={[map, from, tank, since, bushes].join(" ")}
          map={shown[0].map}
          runs={runs}
          own={match}
          missing={missing}
          all={shown.length}
          theirs={theirs}
          hiding={!!bushes}
          hide={(on) =>
            choose({ ...filter, map, from, bushes: on || undefined })
          }
        />
      ) : (
        <p className={s.note}>
          {known.length ? msg.noOpenings : msg.noOpeningsYet}
        </p>
      )}
    </section>
  );
}
