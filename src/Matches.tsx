import { useEffect, useRef, useState } from "react";
import { Forget } from "./Forget";
import type { Matches as Source } from "./hooks/useMatches";
import { useNearEnd } from "./hooks/useNearEnd";
import { MatchRow } from "./MatchRow";
import { day, msg, stamp } from "./messages";
import { pageSize } from "./online";
import { QuickLook } from "./QuickLook";
import h from "./home.module.css";
import s from "./matches.module.css";
type Props = {
  matches: Source;
  // When own replays arrived that nobody could read.
  unread: number[];
  // The match that was on screen before.
  last?: number;
  // How many matches this browser keeps, and the way to remove them.
  kept: number;
  clear: () => void;
};
/** Use when a player looks for one of their matches. */
export function Matches({ matches, unread, last, kept, clear }: Props) {
  const { list, more, older } = matches;
  const from = list.findIndex((b) => b.number === last);
  const [size, resize] = useState(Math.max(0, from) + pageSize);
  const [look, turn] = useState((list[from] ?? list[0]).number);
  const seen = list.find((b) => b.number === look) ?? list[0];
  const rest = more || size < list.length;
  const end = useNearEnd<HTMLParagraphElement>(
    Math.min(size, list.length),
    async () => {
      if (size + pageSize > list.length) await older();
      resize((n) => n + pageSize);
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
    <section className={s.page} aria-label={msg.recent}>
      <div className={h.group}>
        <h2 className={s.title}>{msg.recent}</h2>
        {unread.length > 0 && (
          <p className={s.unread}>
            {msg.missedAll(unread.map((at) => stamp(new Date(at))))}
          </p>
        )}
        <ul ref={place} className={s.list}>
          {list.slice(0, size).map((b, i) => {
            const date = day(b);
            const first = i === 0 || day(list[i - 1]) !== date;
            return (
              <li
                key={b.number}
                className={b === seen ? s.seen : undefined}
                onPointerEnter={() => turn(b.number)}
                onFocus={() => turn(b.number)}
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
                <MatchRow m={b} current={b.number === last} />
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
      <aside className={[h.group, s.look].join(" ")} aria-label={msg.quickLook}>
        <QuickLook key={seen.number} m={seen} matches={matches} />
      </aside>
    </section>
  );
}
