import type { ReactNode } from "react";
import {
  MessageSquareText,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
} from "lucide-react";
import type { useClock } from "./hooks/useClock";
import { Lessons } from "./Lessons";
import { clock, msg } from "./messages";
import type { Moment } from "./moments";
import type { Report } from "./report";
import { SpeedButton } from "./SpeedButton";
import { Timeline } from "./Timeline";
import { Button } from "./ui/Button";
import s from "./replay.module.css";
type Props = {
  m: Report;
  moments: Moment[];
  timer: ReturnType<typeof useClock>;
  // Shows the moment of a tip, with the tank it is about.
  teach: (t: number) => void;
  tell?: () => void;
  // What changes the map.
  children: ReactNode;
};
/** Use when a whole match is played, with its story along the timeline. */
export function Playback(props: Props) {
  const { m, moments, timer, teach, tell, children } = props;
  const { playing, speed, rate, time, seek, toggle } = timer;
  return (
    <div className={s.bar}>
      <div className={s.keys}>
        <Button
          action={() => seek(time - 10)}
          variant="quiet"
          label={msg.reset}
          disabled={time <= 0}
        >
          <RotateCcw size={18} />
        </Button>
        <Button
          action={toggle}
          variant="primary"
          label={playing ? msg.pause : msg.play}
        >
          {playing ? <Pause size={22} /> : <Play size={22} />}
        </Button>
        <Button
          action={() => seek(time + 10)}
          variant="quiet"
          label={msg.next}
          disabled={time >= m.durationS}
        >
          <RotateCw size={18} />
        </Button>
        <span className={s.clock}>{clock(time)}</span>
        <SpeedButton speed={speed} change={rate} />
      </div>
      <div className={s.story}>
        <Lessons
          moments={moments}
          time={time}
          end={Math.ceil(m.durationS)}
          seek={teach}
        />
        <Timeline m={m} moments={moments} time={time} seek={seek} />
      </div>
      <div className={s.keys}>
        {children}
        {tell && (
          <Button variant="quiet" label={msg.tellNow} action={tell}>
            <MessageSquareText size={18} />
          </Button>
        )}
      </div>
    </div>
  );
}
