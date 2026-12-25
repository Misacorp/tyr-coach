import { useMemo } from "react";
import { advice } from "./advice";
import { sceneOf } from "./scenes";
import type { Report } from "./report";
import {
  Play,
  Pause,
  RotateCcw,
  RotateCw,
  SkipBack,
  Route,
  Skull,
  CircleHelp,
  MessageSquareText,
} from "lucide-react";
import { ourSide } from "./data";
import { TimelineSlider } from "./ui/TimelineSlider";
import { SpeedButton } from "./SpeedButton";
import { Button } from "./ui/Button";
import type { useClock } from "./hooks/useClock";
import { msg, clock } from "./messages";
import s from "./board.module.css";
type Layers = { routes: boolean; deaths: boolean; key: boolean };
type Props = {
  m: Report;
  timer: ReturnType<typeof useClock>;
  layers: Layers;
  change: (layers: Layers) => void;
  tell?: () => void;
};
export function Playback({ m, timer, layers, change, tell }: Props) {
  const { playing, speed, rate, time, seek, toggle } = timer;
  const max = Math.max(1, ...m.teamHealth.map((h) => h.hp));
  const x = (t: number) => (1000 * t) / Math.ceil(m.durationS);
  const side = ourSide(m);
  const teams = [side, 1 - side].map((team) => {
    const points = m.teamHealth
      .filter((h) => h.team === team)
      .map(
        (h, i) =>
          (i ? "H" : "M") + x(h.t) + (i ? "V" : " ") + (69 - (h.hp / max) * 64),
      )
      .join("");
    const losses = m.deaths.filter(
      (d) => m.players.find((p) => p.id === d.victim)?.team === team,
    );
    return {
      points: points ? points + "H1000" : "",
      losses: losses.map((d) => "M" + x(d.t) + " 60v12").join(""),
      style: team === side ? s.friendly : s.opponent,
    };
  });
  const host = m.squadSuggestion.host;
  const scenes = useMemo(
    () => advice(m, host).flatMap((f) => sceneOf(m, host, f) ?? []),
    [m, host],
  );
  const toggles = [
    ["routes", msg.routes, Route],
    ["deaths", msg.deaths, Skull],
    ["key", msg.key, CircleHelp],
  ] as const;
  return (
    <div className={s.playback}>
      <div className={s.group}>
        <Button
          action={() => seek(0)}
          variant="quiet"
          label={msg.startOver}
          disabled={time <= 0}
        >
          <SkipBack size={17} />
        </Button>
        <Button
          action={() => seek(time - 10)}
          variant="quiet"
          label={msg.reset}
          disabled={time <= 0}
        >
          <RotateCcw size={17} />
        </Button>
        <Button
          action={toggle}
          variant="primary"
          label={playing ? msg.pause : msg.play}
        >
          {playing ? <Pause size={18} /> : <Play size={18} />}
        </Button>
        <Button
          action={() => seek(time + 10)}
          variant="quiet"
          label={msg.next}
          disabled={time >= m.durationS}
        >
          <RotateCw size={17} />
        </Button>
        <SpeedButton speed={speed} change={rate} />
      </div>
      <span className={s.mono}>
        {clock(time)} / {clock(m.durationS)}
      </span>
      <TimelineSlider value={time} end={m.durationS} seek={seek}>
        <svg
          className={s.chart}
          viewBox="0 0 1000 72"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          {scenes.map((x1) => (
            <rect
              key={x1.kind}
              className={x1.good ? s.gainArea : s.leadArea}
              x={x(x1.start)}
              width={x(x1.end - x1.start)}
              height="6"
            />
          ))}
          {teams.map((team, i) => (
            <g key={i} className={team.style} stroke="currentColor" fill="none">
              <path
                d={team.points}
                strokeWidth="2"
                strokeDasharray={i ? "5 3" : undefined}
              />
              <path d={team.losses} strokeWidth="4" />
            </g>
          ))}
        </svg>
      </TimelineSlider>
      <div className={s.group}>
        {toggles.map(([key, label, Icon]) => (
          <Button
            key={key}
            variant="quiet"
            label={label}
            pressed={layers[key]}
            action={() => change({ ...layers, [key]: !layers[key] })}
          >
            <Icon size={17} />
          </Button>
        ))}
        {tell && (
          <Button variant="quiet" label={msg.tellNow} action={tell}>
            <MessageSquareText size={17} />
          </Button>
        )}
      </div>
    </div>
  );
}
