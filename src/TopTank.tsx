import { picture } from "./art";
import type { Turn } from "./headings";
import type { Tank } from "./tanks";
import { span, tops } from "./tops";
import s from "./board.module.css";
type Props = {
  tank: Tank;
  turn: Turn;
  lost: boolean;
  health: number;
  strong: boolean;
  // Unique on the page, for the part of the outline that shows health.
  id: string;
};
// Far larger than the map's scale, but tanks keep their sizes to each other.
const metre = 6.5;
/** Use when a tank on the map is seen from above and its direction is known. */
export function TopTank({ tank, turn, lost, health, strong, id }: Props) {
  const top = tops[tank];
  const hull = "rotate(" + turn.hull + ")";
  const gun =
    hull + "rotate(" + [turn.gun - turn.hull, top.pivot, 0].join(" ") + ")";
  const box = { x: -span / 2, y: -span / 2, width: span, height: span };
  const image = (
    <g filter={lost ? "url(#wreck)" : undefined} pointerEvents="none">
      <image {...box} href={picture("tops", tank + "-hull")} transform={hull} />
      <image {...box} href={picture("tops", tank + "-gun")} transform={gun} />
    </g>
  );
  const scale = "scale(" + metre + ")";
  if (lost)
    return (
      <g transform={scale} opacity=".6">
        {image}
      </g>
    );
  const outline = (width: number, back?: string) => (
    <g
      className={back}
      stroke="currentColor"
      fill="currentColor"
      strokeWidth={(2 * width) / metre}
      strokeLinejoin="round"
    >
      <path d={top.hull} transform={hull} />
      <path d={top.gun} transform={gun} />
    </g>
  );
  const width = strong ? 4 : 2.5;
  // The bright part of the outline is the health that is left.
  const angle = (turn.hull * Math.PI) / 180;
  const [long, wide] = top.reach;
  const half =
    Math.abs(Math.cos(angle)) * long + Math.abs(Math.sin(angle)) * wide;
  const end = health < 1 ? half * (2 * health - 1) : span;
  return (
    <g transform={scale}>
      <clipPath id={"health-" + id}>
        <rect x={-span} y={-span} width={span + end} height={2 * span} />
      </clipPath>
      {outline(width + 1.5, s.back)}
      <g opacity=".35">{outline(width)}</g>
      <g clipPath={"url(#health-" + id + ")"}>{outline(width)}</g>
      {image}
    </g>
  );
}
