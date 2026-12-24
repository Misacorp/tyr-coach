import { memo } from "react";
import { cellSize, type Cell } from "./ground";
import type { View } from "./camera";
import s from "./board.module.css";
type Props = { cells: Cell[]; view: View };
const kinds = [
  [-1, s.harm],
  [1, s.gain],
] as const;
/** Use when coloring the map by damage dealt and taken at each place. */
export const GroundLayer = memo(function GroundLayer({ cells, view }: Props) {
  const size = cellSize * view.scale;
  const top = Math.max(1, ...cells.map((c) => Math.abs(c.net)));
  return (
    <g className={s.combat} data-ground="">
      <filter id="soften" x="-5%" y="-5%" width="110%" height="110%">
        <feGaussianBlur stdDeviation={size / 2.5} />
      </filter>
      {kinds.map(([sign, tone]) => (
        <g
          key={sign}
          className={tone}
          fill="currentColor"
          filter="url(#soften)"
        >
          {cells
            .filter((c) => c.net * sign > top / 60)
            .map((c) => (
              <rect
                key={c.x + "," + c.y}
                x={view.x(c.x) - size / 2}
                y={view.y(c.y) - size / 2}
                width={size + 0.5}
                height={size + 0.5}
                opacity={0.15 + 0.75 * Math.sqrt(Math.abs(c.net) / top)}
              />
            ))}
        </g>
      ))}
    </g>
  );
});
