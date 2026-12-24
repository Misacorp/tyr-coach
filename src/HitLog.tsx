import { useEffect, useRef } from "react";
import { interactions, isAhead } from "./interactions";
import { Exchanges } from "./Exchanges";
import type { Light } from "./Board";
import type { Report } from "./report";
import { Steps } from "./ui/Steps";
import { msg } from "./messages";
import s from "./board.module.css";
type Props = {
  m: Report;
  id: string;
  time: number;
  light: Light;
};
/** Use when listing every exchange of one tank in a short list that follows the playhead. */
export function HitLog({ m, id, time, light }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const rows = interactions(m, id);
  const passed = rows.filter((r) => !isAhead(r, time)).length;
  // Keep the latest exchange and its neighbours in view. A row that is already
  // comfortably visible stays put, so the list never moves under the pointer.
  useEffect(() => {
    const list = box.current;
    if (!list) return;
    const row = list.querySelectorAll<HTMLElement>("[data-row]")[passed - 1];
    const top = row ? row.offsetTop : 0;
    const tall = row?.offsetHeight ?? 0;
    const above = top - tall < list.scrollTop;
    const below = top + 2 * tall > list.scrollTop + list.clientHeight;
    if (!row || above || below)
      list.scrollTop = top - (list.clientHeight - tall) / 2;
  }, [passed, id]);
  if (!rows.length) return <small>{msg.noHits}</small>;
  return (
    <div ref={box} className={s.scroll}>
      <Steps label={msg.fullLog}>
        <Exchanges m={m} id={id} rows={rows} time={time} light={light} />
      </Steps>
    </div>
  );
}
