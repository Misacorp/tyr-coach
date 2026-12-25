import type { ModuleName, Point } from "./analysis";
import { BrokenModule } from "./BrokenModule";
import type { Report } from "./report";
import { model } from "./tanks";
import { msg } from "./messages";
import s from "./board.module.css";
type Props = {
  m: Report;
  id: string;
  at: Point;
  // Only for the tank under the pointer: what its looks mean, in words.
  faded: boolean;
  broken: ModuleName[];
};
const line = 28;
/** Use when a tank on the map needs its name and state in words. */
export function Plate({ m, id, at, faded, broken }: Props) {
  const lines = Number(faded) + broken.length;
  // Text near a border grows away from it.
  const edge = at.x < 110 ? "left" : at.x > 690 ? "right" : undefined;
  const y =
    at.y + 84 + line * lines > 800 ? at.y - 64 - line * lines : at.y + 44;
  return (
    <g
      className={s.plate}
      textAnchor={
        edge === "left" ? "start" : edge === "right" ? "end" : "middle"
      }
      transform={"translate(" + at.x + " " + y + ")"}
    >
      <text y="12" className={s.tag}>
        {model(m, id) ?? msg.unknownTank}
      </text>
      <text y="32" className={s.owner}>
        {id === m.squadSuggestion.host ? msg.you : m.roster?.[id].name}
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
