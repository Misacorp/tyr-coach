import type { Report } from "./report";
import { Play, Pause, RotateCcw, RotateCw, SkipBack } from "lucide-react";
import { ourSide } from "./data";
import { TimelineSlider } from "./ui/TimelineSlider";
import { Button } from "./ui/Button";
import type { useClock } from "./hooks/useClock";
import { msg, clock, count } from "./messages";
import s from "./board.module.css";
type Props = {
  m: Report;
  timer: ReturnType<typeof useClock>;
  start: number;
  end: number;
};
export function Playback({ m, timer, start, end }: Props) {
  const { playing, speed, rate, time, seek, toggle } = timer;
  const max = Math.max(1, ...m.teamHealth.map((h) => h.hp));
  const x = (t: number) => (1000 * t) / m.durationS;
  const side = ourSide(m);
  const lines = [side, 1 - side].map((team) => {
    const samples = m.teamHealth.filter((h) => h.team === team);
    const points = samples
      .map(
        (h, i) =>
          (i ? "H" : "M") + x(h.t) + (i ? "V" : " ") + (69 - (h.hp / max) * 64),
      )
      .join("");
    return {
      points: points ? points + "H1000" : "",
      hp: samples.findLast((h) => h.t <= time)?.hp,
      style: team === side ? s.friendly : s.opponent,
    };
  });
  return (
    <div className={s.playback}>
      <div className={s.row}>
        <strong>{msg.teamHealth}</strong>
        {lines.map((l, i) => (
          <span key={i} className={l.style}>
            {i ? msg.theirs : msg.yourTeam}{" "}
            {l.hp === undefined ? msg.dash : count(l.hp)}
          </span>
        ))}
      </div>
      <svg
        className={s.chart}
        viewBox="0 0 1000 72"
        preserveAspectRatio="none"
        aria-label={msg.timeline}
        role="img"
      >
        <rect
          x={x(start)}
          width={x(end - start)}
          height="72"
          className={s.band}
        />
        {lines.map((l, i) => (
          <path
            key={i}
            d={l.points}
            stroke="currentColor"
            strokeWidth="2"
            strokeDasharray={i ? "5 3" : undefined}
            className={l.style}
            fill="none"
          />
        ))}
        <path
          d={"M" + x(time) + " 0v72"}
          stroke="currentColor"
          strokeWidth="2"
        />
      </svg>
      <TimelineSlider
        value={Math.floor(time)}
        end={Math.ceil(m.durationS)}
        seek={seek}
      />
      <div className={s.row}>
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
        <span className={s.mono}>
          {clock(time)} / {clock(m.durationS)}
        </span>
        <Button
          action={() => rate(speed === 4 ? 1 : speed * 2)}
          label={msg.speed + " " + speed}
        >
          {speed}×
        </Button>
      </div>
    </div>
  );
}
