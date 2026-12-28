import { useState } from "react";
import { Aims } from "./Aims";
import { position } from "./analysis";
import { deathPoint } from "./review";
import type { Report } from "./report";
import { trail, ourSide } from "./data";
import { Trail } from "./Trail";
import type { View } from "./camera";
import type { useCamera } from "./hooks/useCamera";
import { roleOf, sideOf } from "./role";
import { healthAt } from "./combat";
import { headingAt } from "./headings";
import { spottedAt } from "./exposure";
import { Outlines } from "./Outlines";
import { Incoming } from "./Incoming";
import { Plate } from "./Plate";
import { arrange } from "./plates";
import { Marker } from "./Marker";
import { ModuleIcon } from "./ModuleIcon";
import { Backdrop } from "./Backdrop";
import { Shells } from "./Shells";
import { SightRings } from "./SightRings";
import { GroundLayer } from "./GroundLayer";
import type { Cell } from "./ground";
import type { Spot } from "./hooks/useSpotlight";
import { brokenAt, linked } from "./interactions";
import { model } from "./tanks";
import { theme } from "./theme";
import { msg } from "./messages";
import s from "./board.module.css";
type Props = {
  m: Report;
  time: number;
  speed: number;
  focus: string;
  select: (id: string) => void;
  view: View;
  drag: ReturnType<typeof useCamera>["drag"];
  pannable: boolean;
  routes: boolean;
  deaths: boolean;
  cells: Cell[];
  spot: Spot | null;
  // Opponents who aim at the player just now.
  guns?: string[];
};
export function Plot({
  m,
  time,
  speed,
  focus,
  select,
  view,
  drag,
  pannable,
  routes,
  deaths,
  cells,
  spot,
  guns,
}: Props) {
  const [hover, setHover] = useState("");
  const host = m.squadSuggestion.host;
  const side = ourSide(m);
  // Wrecks go below. The selected tank and whoever it trades with go on top.
  const partners = spot
    ? [spot.row.other]
    : focus
      ? linked(m, focus, time, 0.25 * speed, 1.6 * speed)
      : [];
  const gone = new Set(
    m.deaths.filter((d) => d.t <= time).map((d) => d.victim),
  );
  const rank = (id: string) =>
    id === focus
      ? 3
      : gone.has(id)
        ? 0
        : partners.includes(id)
          ? 2
          : id === host
            ? 1.5
            : 1;
  const items = [...m.players]
    .sort((a, b) => rank(a.id) - rank(b.id))
    .map((p) => {
      const loss = m.deaths.find((d) => d.victim === p.id && d.t <= time);
      const spot = !loss
        ? position(p.positions, time)
        : deaths
          ? deathPoint(m, loss)
          : undefined;
      const hp = healthAt(m, p.id, time);
      return {
        id: p.id,
        health: hp ? hp.hp / hp.max : 1,
        faded: !loss && spottedAt(m, p.id, time) === false,
        friend: p.team === side,
        lost: !!loss,
        broken: loss ? [] : brokenAt(m, p.id, time),
        role: roleOf(m, p.id),
        at: spot && { x: view.x(spot.x), y: view.y(spot.y) },
        d: trail(p.positions, time, view, routes ? time : 10),
      };
    });
  // One chosen exchange: its two tanks and its shell. The rest steps back.
  const dim = (id: string) => !!spot && ![spot.id, spot.row.other].includes(id);
  const named = items.flatMap((p) => {
    const shown = [hover, spot ? spot.id : focus, ...partners].includes(p.id);
    if (!shown || !p.at) return [];
    const under = p.id === hover;
    const faded = under && p.faded;
    const broken = under ? p.broken : [];
    return {
      id: p.id,
      at: p.at,
      tank: model(m, p.id) ?? msg.unknownTank,
      name: p.id === host ? msg.you : (m.roster?.[p.id].name ?? ""),
      lines: Number(faded) + broken.length,
      faded,
      broken,
    };
  });
  const tops = arrange(named);
  const seer = items.find((p) => p.id === hover && !p.lost);
  return (
    <svg
      className={s.plot + (pannable ? " " + s.pannable : "")}
      {...drag}
      viewBox="0 0 800 800"
      role="img"
      aria-label={msg.map}
      onClick={() => {
        setHover("");
        select("");
      }}
    >
      <Outlines />
      <Backdrop map={m.map} view={view} plain={cells.length > 0} />
      {cells.length > 0 && <GroundLayer cells={cells} view={view} />}
      {seer?.at && (
        <SightRings m={m} id={hover} time={time} at={seer.at} view={view} />
      )}
      {items.map((p) => (
        <Trail
          key={p.id}
          className={p.role + (dim(p.id) ? " " + s.dimmed : "")}
          d={p.d}
          strong={rank(p.id) > 1}
          solid={p.friend}
        />
      ))}
      {items.map(
        (p) =>
          p.at && (
            <g
              key={p.id}
              data-player={p.id}
              className={[p.role, s.unit, dim(p.id) && s.dimmed]
                .filter(Boolean)
                .join(" ")}
              transform={"translate(" + p.at.x + " " + p.at.y + ")"}
              onClick={(event) => {
                event.stopPropagation();
                select(p.id);
              }}
              onPointerEnter={() => setHover(p.id)}
              // A finger leaves at once, so its tank waits for the next press.
              onPointerLeave={(e) => e.pointerType === "mouse" && setHover("")}
            >
              <g opacity={p.faded ? 0.55 : 1}>
                <Marker
                  m={m}
                  id={p.id}
                  turn={headingAt(m, p.id, time)}
                  role={sideOf(m, p.id)}
                  lost={p.lost}
                  health={p.health}
                  strong={p.id === focus || partners.includes(p.id)}
                />
              </g>
              {p.broken.map((name, i) => (
                <g key={name} className={s.window}>
                  <circle cx={46 + 28 * i} r="13" fill={theme.canvas} />
                  <ModuleIcon name={name} size={20} x={36 + 28 * i} y={-10} />
                </g>
              ))}
            </g>
          ),
      )}
      {guns && <Aims m={m} id={host} guns={guns} time={time} view={view} />}
      {focus && !spot && <Incoming m={m} id={focus} view={view} />}
      {named.map(({ id, lines: _, ...plate }) => (
        <Plate key={id} {...plate} top={tops.get(id)!} />
      ))}
      {/* Numbers pass quickly, so they may cover a name. */}
      <Shells
        m={m}
        time={time}
        speed={speed}
        view={view}
        only={
          spot
            ? {
                victim: spot.row.kind === "taken" ? spot.id : spot.row.other,
                row: spot.row,
              }
            : undefined
        }
      />
    </svg>
  );
}
