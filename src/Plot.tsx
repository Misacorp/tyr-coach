import { useMemo } from "react";
import { position } from "./analysis";
import { deathPoint } from "./review";
import type { Report } from "./report";
import { playerLabel, projection, trail, ourSide } from "./data";
import { theme } from "./theme";
import { msg } from "./messages";
import s from "./board.module.css";
type Props = {
  m: Report;
  time: number;
  members: string[];
  focus: string;
  select: (id: string) => void;
  zoom: boolean;
  routes: boolean;
  deaths: boolean;
};
export function Plot({
  m,
  time,
  members,
  focus,
  select,
  zoom,
  routes,
  deaths,
}: Props) {
  const full = useMemo(() => projection(m), [m]);
  const selected = m.players.find(
    (p) => p.id === (focus || m.squadSuggestion.host),
  );
  const center = selected?.positions.findLast((sample) => sample.t <= time);
  const view =
    zoom && center
      ? {
          scale: 1.55,
          x: (x: number) => 440 + (x - center.x) * 1.55,
          y: (y: number) => 280 + (y - center.y) * 1.55,
        }
      : full;
  const side = ourSide(m);
  const tracks = [...m.players].sort(
    (a, b) => Number(members.includes(a.id)) - Number(members.includes(b.id)),
  );
  const paths = tracks.map((p) => {
    const lost = m.deaths.find((d) => d.victim === p.id && d.t <= time);
    const pt = lost ? undefined : position(p.positions, time);
    const friend = p.team === side;
    const squad = members.includes(p.id);
    const role = squad ? s.squad : friend ? s.friendly : s.opponent;
    const desc = playerLabel(m, p.id, members);
    const active = focus === p.id;
    const isHost = p.id === m.squadSuggestion.host;
    const mark = lost && deaths ? deathPoint(m, lost) : undefined;
    return {
      id: p.id,
      route: (
        <path
          key={p.id}
          className={role}
          d={trail(p.positions, time, view, routes ? time : 10)}
          stroke="currentColor"
          fill="none"
          strokeWidth={squad ? 3 : 2}
          opacity={squad || active ? 0.84 : 0.42}
          strokeDasharray={friend ? undefined : "6 4"}
        />
      ),
      marker:
        pt || mark ? (
          <g
            key={p.id}
            className={role}
            transform={
              "translate(" +
              view.x((pt || mark)!.x) +
              " " +
              view.y((pt || mark)!.y) +
              ")"
            }
            onClick={() => select(p.id)}
            onContextMenu={(e) => {
              e.preventDefault();
              select(p.id);
            }}
          >
            <title>{mark ? desc + msg.separator + msg.atDeath : desc}</title>
            <circle r="19" fill="transparent" />
            {active && (
              <circle r="18" stroke={theme.text} fill="none" strokeWidth="2" />
            )}
            {mark ? (
              <path
                d="M-7 -7L7 7M7 -7L-7 7"
                stroke="currentColor"
                strokeWidth="4"
              />
            ) : (
              <>
                <path
                  d={friend ? "M-11 -10H11V10H-11Z" : "M0 -15L15 0L0 15L-15 0Z"}
                  stroke={theme.canvas}
                  strokeWidth="2"
                  fill="currentColor"
                />
                <text y="4" textAnchor="middle" className={s.slot}>
                  {p.id.slice(1)}
                </text>
              </>
            )}
            {(isHost || active) && (
              <text y="-24" textAnchor="middle" className={s.tag}>
                {isHost ? msg.you : desc}
              </text>
            )}
          </g>
        ) : null,
    };
  });
  return (
    <svg
      className={s.plot}
      viewBox="0 0 880 560"
      role="img"
      aria-label={msg.map}
    >
      <defs>
        <pattern
          id="grid"
          width={view.scale * 100}
          height={view.scale * 100}
          patternUnits="userSpaceOnUse"
          x={view.x(0)}
          y={view.y(0)}
        >
          <path
            d={"M0 " + view.scale * 100 + "V0H" + view.scale * 100}
            stroke={theme.guide}
            fill="none"
            strokeWidth="2"
          />
          <circle r="3" fill={theme.muted} opacity=".35" />
        </pattern>
      </defs>
      <rect width="880" height="560" fill="url(#grid)" />
      {paths.map((p) => p.route)}
      {paths.filter((p) => p.id !== focus).map((p) => p.marker)}
      {paths.find((p) => p.id === focus)?.marker}
      <g className={s.measure}>
        <path
          d={"M26 517v6h" + 100 * view.scale + "v-6"}
          stroke="currentColor"
          fill="none"
        />
        <text x="26" y="544">
          {100} {msg.meters}
        </text>
      </g>
    </svg>
  );
}
