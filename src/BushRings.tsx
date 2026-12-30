import type { View } from "./camera";
import type { Bush } from "./hides";
import { count, msg, share } from "./messages";
import { loudWithin } from "./sight";
import type { Tank } from "./tanks";
import b from "./board.module.css";
import s from "./openings.module.css";
type Props = {
  bushes: Bush[];
  view: View;
  time: number;
  // The place in the list.
  chosen?: number;
  choose: (at: number) => void;
  // What the player drives here.
  tank: Tank | null;
};
/** Use when a map shows which bushes the other team likes, and from where a shot into one does not give the player away. */
export function BushRings(props: Props) {
  const { bushes, view, time, chosen, choose, tank } = props;
  const spots = bushes.map((bush, at) => ({
    ...{ bush, at, x: view.x(bush.x), y: view.y(bush.y) },
  }));
  const open = spots.find(({ at }) => at === chosen);
  const range = loudWithin(tank);
  const far = range * view.scale;
  return (
    <>
      {open && (
        <g className={b.sight}>
          <circle className={b.seen} cx={open.x} cy={open.y} r={far} />
          <text
            className={s.metres}
            x={Math.max(60, Math.min(740, open.x))}
            // Above the circle, or below it when that is outside the map.
            y={open.y - far > 32 ? open.y - far - 8 : open.y + far + 26}
          >
            {msg.metres(count(range))}
          </text>
        </g>
      )}
      {spots.map(({ bush, at, x, y }) => {
        // Two bushes side by side have their numbers on the outside.
        const left = spots.some(
          (o) =>
            o.at !== at &&
            Math.abs(o.y - y) < 24 &&
            o.x - x < 80 &&
            (o.x > x || (o.x === x && o.at > at)),
        );
        return (
          <g
            key={at}
            data-bush={at}
            className={[
              s.bush,
              time >= bush.from && time <= bush.to && s.taken,
              at === chosen && s.lit,
            ]
              .filter(Boolean)
              .join(" ")}
            transform={"translate(" + x + " " + y + ")"}
            onClick={() => choose(at)}
          >
            <circle r="15" />
            {/* Easier to hit with a finger. */}
            <circle className={s.touch} r="30" />
            <text x={left ? -22 : 22} y="8" textAnchor={left ? "end" : "start"}>
              {share(bush.share)}
            </text>
          </g>
        );
      })}
    </>
  );
}
