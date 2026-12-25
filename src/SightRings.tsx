import type { Point } from "./analysis";
import type { View } from "./camera";
import { count, msg } from "./messages";
import type { Report } from "./report";
import { spottedWithin, vision } from "./sight";
import s from "./board.module.css";
type Props = { m: Report; id: string; time: number; at: Point; view: View };
/** Use when a tank under the pointer should show how far it sees and from how far it is seen. */
export function SightRings({ m, id, time, at, view }: Props) {
  const found = spottedWithin(m, id, time);
  const label = (range: number, text: string) => {
    const r = range * view.scale;
    // Above the tank, or below it when that is outside the map.
    const y = at.y - r > 24 ? at.y - r - 8 : at.y + r + 20;
    return (
      <text x={Math.max(120, Math.min(680, at.x))} y={y}>
        {text}
      </text>
    );
  };
  return (
    <g className={s.sight}>
      <circle className={s.sees} cx={at.x} cy={at.y} r={vision * view.scale} />
      {label(vision, msg.sees(count(vision)))}
      {found && (
        <>
          <circle
            className={s.seen}
            cx={at.x}
            cy={at.y}
            r={found.range * view.scale}
          />
          {found.range < vision - 30 &&
            label(
              found.range,
              (found.exact ? msg.spottedWithin : msg.usuallyWithin)(
                count(found.range),
              ),
            )}
        </>
      )}
    </g>
  );
}
