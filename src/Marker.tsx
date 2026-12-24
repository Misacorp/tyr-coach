import { picture } from "./art";
import type { Turn } from "./headings";
import { model } from "./tanks";
import { TopTank } from "./TopTank";
import type { Report } from "./report";
import s from "./board.module.css";
type Props = {
  m: Report;
  id: string;
  turn: Turn | undefined;
  role: "you" | "friendly" | "opponent";
  lost: boolean;
  health: number;
  strong: boolean;
};
/** Use when drawing one tank at the origin of a positioned map group. */
export function Marker({ m, id, turn, role, lost, health, strong }: Props) {
  const tank = model(m, id);
  // Reports from before version 16 do not know where a tank points.
  const shape = tank ? (
    <image
      href={picture("tanks", tank)}
      x="-29"
      y="-17"
      width="58"
      height="34"
      transform={role === "opponent" ? "scale(-1 1)" : undefined}
    />
  ) : (
    <text y="5" textAnchor="middle" className={s.slot}>
      {id.slice(1)}
    </text>
  );
  const top = tank && turn && (
    <TopTank {...{ tank, turn, lost, health, strong, id }} />
  );
  if (lost)
    return (
      <>
        {top ?? (
          <g filter="url(#wreck)" opacity=".65">
            {shape}
          </g>
        )}
        <path
          d="M-7 -7L7 7M7 -7L-7 7"
          stroke="currentColor"
          strokeWidth="4"
          strokeLinecap="round"
        />
        <rect x="-29" y="-20" width="58" height="40" fill="transparent" />
      </>
    );
  if (top)
    return (
      <>
        {top}
        <circle r="24" fill="transparent" />
      </>
    );
  const weight = strong ? "-strong)" : ")";
  const outline = "url(#outline-" + role + weight;
  return (
    <>
      {/* The bright part of the outline is the health that is left. */}
      <clipPath id={"health-" + id}>
        <rect x="-35" y="-24" width={70 * health} height="48" />
      </clipPath>
      <g filter={"url(#outline-back" + weight}>{shape}</g>
      <g filter={outline} opacity=".35">
        {shape}
      </g>
      <g clipPath={"url(#health-" + id + ")"}>
        <g filter={outline}>{shape}</g>
      </g>
      {shape}
      <rect x="-29" y="-20" width="58" height="40" fill="transparent" />
    </>
  );
}
