import { useMemo } from "react";
import { position } from "./analysis";
import { Backdrop } from "./Backdrop";
import { magnify, steer } from "./camera";
import { healthAt } from "./combat";
import { headingAt } from "./headings";
import { projection } from "./data";
import { spottedAt } from "./exposure";
import { Marker } from "./Marker";
import { Outlines } from "./Outlines";
import type { Report } from "./report";
import { deathPoint } from "./review";
import { roleOf, sideOf } from "./role";
import { Shells } from "./Shells";
import { msg } from "./messages";
import s from "./board.module.css";
type Props = {
  m: Report;
  id: string;
  time: number;
  speed: number;
  paused: boolean;
  toggle: () => void;
};
// Metres from the middle to the edge. Holds every opponent the advice counts.
const reach = 260;
// The middle of the usual 800 unit map, so tanks and numbers look larger.
const half = 240;
/** Use when a small map only has to play one moment around one tank. */
export function Stage({ m, id, time, speed, paused, toggle }: Props) {
  const full = useMemo(() => projection(m), [m]);
  const track = m.players.find((p) => p.id === id)!.positions;
  const me =
    position(track, time) ?? track.findLast((p) => p.t <= time) ?? track[0];
  if (!me) return null;
  const zoom = Math.max(1, half / reach / full.scale);
  const middle = steer({ x: full.x(me.x), y: full.y(me.y) }, zoom, half);
  const view = magnify(full, zoom, middle);
  const tanks = m.players
    .flatMap((p) => {
      const loss = m.deaths.find((d) => d.victim === p.id && d.t <= time);
      const at = loss ? deathPoint(m, loss) : position(p.positions, time);
      return at ? [{ id: p.id, at, lost: !!loss }] : [];
    })
    .sort((a, b) => rank(a) - rank(b));
  function rank(p: { id: string; lost: boolean }) {
    return p.id === id ? 2 : p.lost ? 0 : 1;
  }
  return (
    <svg
      viewBox={[400 - half, 400 - half, 2 * half, 2 * half].join(" ")}
      className={s.stage}
      role="img"
      aria-label={msg.stage}
      onClick={toggle}
    >
      <Outlines />
      <Backdrop map={m.map} view={view} bare />
      {tanks.map((p) => {
        const hp = healthAt(m, p.id, time);
        const hidden = !p.lost && spottedAt(m, p.id, time) === false;
        return (
          <g
            key={p.id}
            className={roleOf(m, p.id)}
            opacity={hidden ? 0.55 : 1}
            transform={
              "translate(" + [view.x(p.at.x), view.y(p.at.y)].join(" ") + ")"
            }
          >
            <Marker
              m={m}
              id={p.id}
              turn={headingAt(m, p.id, time)}
              role={sideOf(m, p.id)}
              lost={p.lost}
              health={hp ? hp.hp / hp.max : 1}
              strong={p.id === id}
            />
          </g>
        );
      })}
      <Shells m={m} time={time} speed={speed} view={view} about={id} />
      {paused && (
        <g className={s.paused}>
          <circle cx="400" cy="400" r="36" />
          <path d="M390 382L418 400L390 418Z" />
        </g>
      )}
    </svg>
  );
}
