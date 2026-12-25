import type { ModuleName, Point } from "./analysis";
import { BrokenModule } from "./BrokenModule";
import { edgeOf, line } from "./plates";
import { msg } from "./messages";
import s from "./board.module.css";
type Props = {
  tank: string;
  name: string;
  at: Point;
  // Not always right below the tank, so that names do not cover each other.
  top: number;
  // Only for the tank under the pointer: what its looks mean, in words.
  faded: boolean;
  broken: ModuleName[];
};
/** Use when a tank on the map needs its name and state in words. */
export function Plate({ tank, name, at, top, faded, broken }: Props) {
  const lines = Number(faded) + broken.length;
  const edge = edgeOf(at);
  return (
    <g
      className={s.plate}
      textAnchor={
        edge === "left" ? "start" : edge === "right" ? "end" : "middle"
      }
      transform={"translate(" + at.x + " " + (top + 4) + ")"}
    >
      <text y="12" className={s.tag}>
        {tank}
      </text>
      <text y="32" className={s.owner}>
        {name}
      </text>
      {lines > 0 && (
        <foreignObject
          x={edge === "left" ? 0 : edge === "right" ? -200 : -100}
          y="40"
          width="200"
          height={line * lines}
        >
          <div className={s.notes} data-edge={edge}>
            {faded && <span>{msg.unspotted}</span>}
            {broken.map((name) => (
              <span key={name}>
                <BrokenModule name={name} size={22} />
                {msg.outOfOrder[name]}
              </span>
            ))}
          </div>
        </foreignObject>
      )}
    </g>
  );
}
