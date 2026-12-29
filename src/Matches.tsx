import { useEffect, useRef, useState } from "react";
import type { Filter } from "./filter";
import { Filters } from "./Filters";
import { Forget } from "./Forget";
import type { Matches as Source } from "./hooks/useMatches";
import { useFiltered } from "./hooks/useFiltered";
import { useNearEnd } from "./hooks/useNearEnd";
import { MatchRow } from "./MatchRow";
import { day, msg, stamp } from "./messages";
import { QuickLook } from "./QuickLook";
import b from "./board.module.css";
import h from "./home.module.css";
import s from "./matches.module.css";
// Rows on the page at first, and more of them each time.
const step = 20;
type Props = {
  matches: Source;
  filter: Filter;
  choose: (filter: Filter) => void;
  // When own replays arrived that nobody could read.
  unread: number[];
  // The match that was on screen before.
  last?: number;
  // How many matches this browser keeps, and the way to remove them.
  kept: number;
  clear: () => void;
};
/** Use when a player looks for one of their matches. */
export function Matches(props: Props) {
  const { matches, filter, choose, unread, last, kept, clear } = props;
  const { shown: list, loading, older } = useFiltered(matches, filter);
  const from = list.findIndex((b) => b.number === last);
  const [size, resize] = useState(Math.max(0, from) + step);
  const [look, turn] = useState((list[from] ?? list[0])?.number);
  const seen = list.find((b) => b.number === look) ?? list[0];
  const rest = loading || !!older || size < list.length;
  const end = useNearEnd<HTMLParagraphElement>(
    Math.min(size, list.length),
    async () => {
      if (size + step > list.length) await older?.();
      resize((n) => n + step);
    },
  );
  // Whoever returns finds the match they came from, also from the menu.
  const place = useRef<HTMLUListElement>(null);
  useEffect(() => {
    const link = place.current?.querySelector<HTMLElement>("[aria-current]");
    if (!link) return;
    link.focus({ preventScroll: true });
    const { top, bottom } = link.getBoundingClientRect();
    if (top < 0 || bottom > window.innerHeight)
      link.scrollIntoView({ block: "center" });
  }, []);
  return (
    <section className={[b.sheet, s.page].join(" ")} aria-label={msg.recent}>
      <div className={h.group}>
        <Filters
          matches={matches}
          filter={filter}
          choose={choose}
          title={msg.recent}
        />
        {unread.length > 0 && (
          <p className={s.unread}>
            {msg.missedAll(unread.map((at) => stamp(new Date(at))))}
          </p>
        )}
        {!list.length && !loading && <p>{msg.noneLike}</p>}
        <ul ref={place} className={s.list}>
          {list.slice(0, size).map((m, i) => {
            const date = day(m);
            const first = i === 0 || day(list[i - 1]) !== date;
            return (
              <li
                key={m.number}
                className={m === seen ? s.seen : undefined}
                onPointerEnter={() => turn(m.number)}
                onFocus={() => turn(m.number)}
              >
                {first && date && (
                  <h3>
                    {date}
                    {i === 0 && (
                      <span aria-hidden="true">
                        {msg.dealt} / {msg.taken}
                      </span>
                    )}
                  </h3>
                )}
                <MatchRow m={m} current={m.number === last} />
              </li>
            );
          })}
        </ul>
        {rest && (
          <p ref={end} className={s.rest}>
            {msg.loadingOlder}
          </p>
        )}
        {kept > 0 && !rest && <Forget kept={kept} clear={clear} />}
      </div>
      {seen && (
        <aside
          className={[h.group, s.look].join(" ")}
          aria-label={msg.quickLook}
        >
          <QuickLook key={seen.number} m={seen} matches={matches} />
        </aside>
      )}
    </section>
  );
}
