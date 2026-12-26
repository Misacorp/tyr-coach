import { useEffect, useMemo, useRef } from "react";
import type { Light } from "./Board";
import { fightAt, fights, lead } from "./fights";
import { interactions, isAhead } from "./interactions";
import { clock, count, msg } from "./messages";
import type { Report } from "./report";
import { TankIcon } from "./TankIcon";
import { model } from "./tanks";
import { Button } from "./ui/Button";
import { Steps } from "./ui/Steps";
import { VolleyRow } from "./VolleyRow";
import b from "./board.module.css";
import s from "./replay.module.css";
type Props = {
  m: Report;
  id: string;
  time: number;
  seek: (t: number) => void;
  light: Light;
};
/** Use when listing the fights of one tank, with the hits of the one on screen. */
export function FightList({ m, id, time, seek, light }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const list = useMemo(() => fights(interactions(m, id)), [m, id]);
  const now = fightAt(list, time);
  const passed =
    list[now]?.volleys.filter((v) => !isAhead(v[0], time)).length ?? 0;
  // Keep the latest hit and its neighbours in view. What is comfortably visible
  // already stays put, so the list never moves under the pointer.
  useEffect(() => {
    const all = box.current;
    const open = all?.querySelector<HTMLElement>("[data-open]");
    if (!all || !open) return;
    const rows = open.querySelectorAll<HTMLElement>("[data-row]");
    const row = rows[passed - 1] ?? open.firstElementChild;
    const place = row.getBoundingClientRect(),
      frame = all.getBoundingClientRect();
    const tall = place.height;
    if (place.top - tall < frame.top)
      all.scrollTop += place.top - tall - frame.top;
    if (place.bottom + tall > frame.bottom)
      all.scrollTop += place.bottom + tall - frame.bottom;
  }, [now, passed, id]);
  const nameOf = (x: string) =>
    [model(m, x) ?? msg.unknownTank, m.roster?.[x].name]
      .filter(Boolean)
      .join(msg.separator);
  if (!list.length) return <p className={s.none}>{msg.noHits}</p>;
  const most = Math.max(1, ...list.map((f) => Math.max(f.dealt, f.taken)));
  return (
    <div ref={box} className={s.fights}>
      <Steps label={msg.fights}>
        {list.map((f, i) => {
          return (
            <div
              key={f.start}
              data-open={i === now ? "" : undefined}
              className={[
                s.fight,
                i === now && s.open,
                f.start > time && s.later,
              ]
                .filter(Boolean)
                .join(" ")}
            >
              <Button
                variant="dense"
                tip={f.others.map(nameOf).join("\n")}
                action={() => seek(Math.max(0, f.start - lead))}
              >
                <span className={s.brief}>
                  <time>{clock(f.start)}</time>
                  <span className={s.foes}>
                    {f.others.slice(0, 3).map((x) => {
                      const tank = model(m, x);
                      return tank && <TankIcon key={x} tank={tank} />;
                    })}
                  </span>
                  <span className={b.name}>
                    {msg.against(
                      f.others.map((x) => model(m, x) ?? msg.unknownTank),
                    )}
                  </span>
                  <b className={s.dealt}>
                    {f.dealt > 0 && count(f.dealt)}
                    {f.dealt > 0 && <span className={b.name}>{msg.dealt}</span>}
                  </b>
                  <svg
                    viewBox="0 0 100 8"
                    preserveAspectRatio="none"
                    aria-hidden="true"
                  >
                    <rect
                      className={s.dealt}
                      x={49 - (49 * f.dealt) / most}
                      width={(49 * f.dealt) / most}
                      height="8"
                      fill="currentColor"
                    />
                    <rect
                      className={s.taken}
                      x="51"
                      width={(49 * f.taken) / most}
                      height="8"
                      fill="currentColor"
                    />
                  </svg>
                  <b className={s.taken}>
                    {f.taken > 0 && count(f.taken)}
                    {f.taken > 0 && <span className={b.name}>{msg.taken}</span>}
                  </b>
                </span>
              </Button>
              {i === now &&
                f.volleys.map((v) => (
                  <VolleyRow
                    key={[v[0].t, v[0].kind, v[0].other, v[0].blocked].join()}
                    {...{ m, id, time, light }}
                    volley={v}
                  />
                ))}
            </div>
          );
        })}
      </Steps>
    </div>
  );
}
