import { position } from "./analysis";
import type { projection } from "./data";
import type { Report } from "./report";
import s from "./board.module.css";
type Props = {
  m: Report;
  id: string;
  guns: string[];
  time: number;
  view: ReturnType<typeof projection>;
};
// Leaves both tanks free.
const gap = 32;
/** Use when a tip is about opponents whose guns point at one tank. */
export function Aims({ m, id, guns, time, view }: Props) {
  const place = (of: string) => {
    const at = position(m.players.find((p) => p.id === of)!.positions, time);
    return at && { x: view.x(at.x), y: view.y(at.y) };
  };
  const me = place(id);
  if (!me) return null;
  return (
    <g className={s.aims} data-aims={guns.length}>
      {guns.map((gun) => {
        const at = place(gun);
        if (!at) return null;
        const whole = Math.hypot(me.x - at.x, me.y - at.y);
        // Side by side there is only room for the head.
        const close = whole < 3 * gap;
        const far = close ? whole / 2 + 7 : whole - gap;
        const angle = (Math.atan2(me.y - at.y, me.x - at.x) * 180) / Math.PI;
        return (
          <g
            key={gun}
            transform={`translate(${at.x} ${at.y}) rotate(${angle})`}
          >
            {!close && (
              <path
                d={`M${gap} 0H${far - 12}`}
                stroke="currentColor"
                strokeWidth="4"
                strokeDasharray="8 6"
              />
            )}
            <path d={`M${far} 0l-14 -8v16z`} fill="currentColor" />
          </g>
        );
      })}
    </g>
  );
}
