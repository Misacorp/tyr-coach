import { mapFrame } from "./maps";
import { theme } from "./theme";
import { msg } from "./messages";
import type { projection } from "./data";
import s from "./board.module.css";
type Props = {
  map: string;
  view: ReturnType<typeof projection>;
  plain?: boolean;
  // Leave out the scale, for a view that is cropped.
  bare?: boolean;
};
/** Use when a map needs its picture, or a 100 metre grid without one. */
export function Backdrop({ map, view, plain, bare }: Props) {
  const cell = view.scale * 100;
  const frame = mapFrame(map);
  return (
    <>
      <defs>
        <pattern
          id="grid"
          width={cell}
          height={cell}
          patternUnits="userSpaceOnUse"
          x={view.x(0)}
          y={view.y(0)}
        >
          <path
            d={"M0 " + cell + "V0H" + cell}
            stroke={theme.guide}
            fill="none"
            strokeWidth="2"
          />
        </pattern>
      </defs>
      {frame?.picture ? (
        <>
          <image
            className={plain ? s.plain : undefined}
            href={frame.picture}
            x={view.x(frame.x - frame.size / 2)}
            y={view.y(frame.y - frame.size / 2)}
            width={frame.size * view.scale}
            height={frame.size * view.scale}
          />
          <rect
            x={view.x(frame.x - frame.size / 2)}
            y={view.y(frame.y - frame.size / 2)}
            width={frame.size * view.scale}
            height={frame.size * view.scale}
            fill={theme.canvas}
            opacity=".35"
          />
        </>
      ) : (
        <rect width="800" height="800" fill="url(#grid)" />
      )}
      {!bare && (
        <g className={s.measure}>
          <path
            d={"M20 772v6h" + cell + "v-6"}
            stroke="currentColor"
            strokeWidth="2"
            fill="none"
          />
          <text x="20" y="764">
            {100} {msg.meters}
          </text>
        </g>
      )}
    </>
  );
}
