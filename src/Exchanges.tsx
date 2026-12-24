import { Eye } from "lucide-react";
import { grouped, isAhead, type Interaction } from "./interactions";
import { InteractionRow } from "./InteractionRow";
import type { Light } from "./Board";
import type { Report } from "./report";
import { clock, msg } from "./messages";
import s from "./board.module.css";
type Props = {
  m: Report;
  id: string;
  rows: Interaction[];
  time: number;
  light: Light;
};
/** Use when listing exchanges with a rail beside those that happened while spotted. */
export function Exchanges({ m, id, rows, time, light }: Props) {
  const next = rows.find((r) => isAhead(r, time));
  return grouped(m, id, rows).map(({ stretch, rows: list }) => (
    <div
      key={(stretch?.start ?? "hidden") + "-" + (list[0]?.t ?? "")}
      className={stretch ? s.spotted : s.unspotted}
    >
      {stretch && (
        <p className={s.stretch}>
          <Eye size={14} role="img" aria-label={msg.spotted} />
          {clock(stretch.start)}
          {msg.until}
          {clock(stretch.end)}
        </p>
      )}
      {list.map((row) => (
        <InteractionRow
          key={row.kind + row.t + row.other + row.blocked}
          m={m}
          id={id}
          row={row}
          next={row === next}
          time={time}
          light={light}
        />
      ))}
    </div>
  ));
}
