import { position } from "./analysis";
import type { projection } from "./data";
import type { Report } from "./report";
import { roleOf } from "./role";
import s from "./board.module.css";
type Props = { m: Report; id: string; view: ReturnType<typeof projection> };
/** Use when mapping where every hit on the selected tank came from. */
export function Incoming({ m, id, view }: Props) {
  const track = m.players.find((p) => p.id === id)?.positions ?? [];
  return (
    <g className={s.combat}>
      {m.hits
        ?.filter((h) => h.victim === id && h.shooter)
        .map((h) => {
          const at = position(track, h.t);
          if (!at || h.x === null || h.y === null) return null;
          return (
            <g key={h.t} className={roleOf(m, h.shooter!)} opacity=".5">
              <path
                d={
                  "M" +
                  [view.x(h.x), view.y(h.y)] +
                  "L" +
                  [view.x(at.x), view.y(at.y)]
                }
                stroke="currentColor"
                strokeWidth="2"
              />
              <circle
                cx={view.x(at.x)}
                cy={view.y(at.y)}
                r="4"
                fill="currentColor"
              />
            </g>
          );
        })}
    </g>
  );
}
