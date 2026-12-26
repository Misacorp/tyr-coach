import { useMemo } from "react";
import { Aims } from "./Aims";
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
import { frameOf, gunsAt, type Scene } from "./scenes";
import { deathPoint } from "./review";
import { roleOf, sideOf } from "./role";
import { Shells } from "./Shells";
import { msg } from "./messages";
import s from "./board.module.css";
type Props = {
  m: Report;
  scene: Scene;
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
export function Stage({ m, scene, time, speed, paused, toggle }: Props) {
  const id = scene.id ?? m.squadSuggestion.host;
  const full = useMemo(() => projection(m), [m]);
  const frame = useMemo(() => frameOf(m, scene), [m, scene]);
  const track = m.players.find((p) => p.id === id)!.positions;
  const me =
    position(track, time) ?? track.findLast((p) => p.t <= time) ?? track[0];
  if (!me) return null;
  const guns = gunsAt(scene, time);
  // A frame may show the whole map, with room for numbers at its edge.
  const wide = Math.max(reach, 1.25 * (frame?.reach ?? 0));
  const zoom = Math.max(frame ? half / 400 : 1, half / wide / full.scale);
  const at = frame ?? me;
  const middle = steer({ x: full.x(at.x), y: full.y(at.y) }, zoom, half);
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
      {guns && <Aims m={m} id={id} guns={guns} time={time} view={view} />}
      <Shells
        m={m}
        time={time}
        speed={speed}
        view={view}
        about={id}
        by={scene.by}
      />
      {paused && (
        <g className={s.paused}>
          <circle cx="400" cy="400" r="36" />
          <path d="M390 382L418 400L390 418Z" />
        </g>
      )}
    </svg>
  );
}
