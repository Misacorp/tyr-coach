import type { View } from "./camera";
import type { Chances } from "./chances";
import type { Bush } from "./hides";
import { count, msg, share } from "./messages";
import { loudWithin } from "./sight";
import type { Tank } from "./tanks";
import { Button } from "./ui/Button";
import b from "./board.module.css";
import s from "./openings.module.css";
type Props = {
  bushes: (Bush & { chances: Chances })[];
  view: View;
  time: number;
  // The one that is open beside the map.
  chosen?: number;
  choose: (at: number) => void;
  // What the player drives here, when that is known.
  tank?: Tank;
};
/** So far from the edge of the map that a finger hits it, but not a neighbor. */
const edge = (from: number, room: number) =>
  "calc(" + from / 8 + "% - min(var(--target) / 2, " + room / 8 + "%))";
/** Use when a map shows which bushes the other team likes. The number is the share of starts, and a ring fills with the chance that somebody is there now. */
export function BushMarks(props: Props) {
  const { bushes, view, time, chosen, choose, tank } = props;
  const places = bushes.map((bush, at) => ({
    ...{ bush, at, x: view.x(bush.x), y: view.y(bush.y) },
  }));
  // Two bushes side by side have their numbers on the outside.
  const spots = places.map((p) => ({
    ...p,
    left: places.some(
      (o) =>
        o.at !== p.at &&
        Math.abs(o.y - p.y) < 40 &&
        o.x - p.x < 80 &&
        (o.x > p.x || (o.x === p.x && o.at > p.at)),
    ),
  }));
  // Half the way to the next one above or below that has its number on the same
  // side, so that each can be pressed.
  const room = (at: number, way: 1 | -1) =>
    Math.min(
      ...spots
        .filter(
          (o) =>
            o.left === spots[at].left &&
            Math.abs(o.x - spots[at].x) < 60 &&
            way * (o.y - spots[at].y) > 0,
        )
        .map((o) => Math.abs(o.y - spots[at].y) / 2),
      800,
    );
  const open = tank && spots.find(({ at }) => at === chosen);
  const top = Math.max(...bushes.map((x) => x.chances.peak));
  return (
    <div className={s.marks}>
      <svg viewBox="0 0 800 800" aria-hidden="true">
        {open && <Range tank={tank} x={open.x} y={open.y} scale={view.scale} />}
        {spots.map(({ bush, at, x, y, left }) => {
          const now = bush.chances.total[Math.floor(time)] ?? 0;
          return (
            <g
              key={at}
              data-bush={at}
              className={[s.bush, at === chosen && s.lit]
                .filter(Boolean)
                .join(" ")}
              transform={"translate(" + x + " " + y + ")"}
            >
              <circle className={s.hole} r="15" />
              <circle r="15" fillOpacity={(0.9 * now) / top} />
              <text
                x={left ? -22 : 22}
                y="8"
                textAnchor={left ? "end" : "start"}
              >
                {share(bush.share)}
              </text>
            </g>
          );
        })}
      </svg>
      {spots.map(({ bush, at, x, y, left }) => (
        <div
          key={at}
          className={left ? s.left : undefined}
          style={{
            /* frontend-ignore token -- the place of the bush on the map */
            inset: [
              edge(y, room(at, -1)),
              "auto",
              edge(800 - y, room(at, 1)),
              x / 8 + "%",
            ].join(" "),
          }}
        >
          <Button
            variant="spot"
            label={msg.hideHere(share(bush.share))}
            tip=""
            pressed={at === chosen}
            action={() => choose(at)}
          >
            {null}
          </Button>
        </div>
      ))}
    </div>
  );
}
type RangeProps = { tank: Tank; x: number; y: number; scale: number };
/** From where a shot into the bush does not show the player's tank to it. */
function Range({ tank, x, y, scale }: RangeProps) {
  const range = loudWithin(tank);
  const far = range * scale;
  // The first place on the circle where the words are inside the map.
  const place = [-90, 90, -60, -120, 60, 120, -30, -150, 30, 150, 0, 180]
    .map((turn) => (turn * Math.PI) / 180)
    .map((turn) => [x + far * Math.cos(turn), y + far * Math.sin(turn)])
    .find(([x, y]) => x > 90 && x < 710 && y > 40 && y < 760);
  return (
    <g className={b.sight}>
      <circle className={b.seen} cx={x} cy={y} r={far} />
      {place && (
        <text
          className={s.metres}
          x={place[0]}
          y={place[1] + (place[1] > y ? 30 : -10)}
        >
          {tank + " " + msg.metres(count(range))}
        </text>
      )}
    </g>
  );
}
