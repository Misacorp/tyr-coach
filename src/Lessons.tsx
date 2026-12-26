import { ThumbsUp, TrendingUp } from "lucide-react";
import { count, msg } from "./messages";
import type { Moment } from "./moments";
import { Stretch } from "./ui/Stretch";
import s from "./replay.module.css";
type Props = {
  moments: Moment[];
  time: number;
  start: number;
  end: number;
  seek: (t: number) => void;
};
/** Use when the player's own tips are colored stretches of the timeline. */
export function Lessons({ moments, time, start, end, seek }: Props) {
  if (!moments.length) return;
  const share = (t: number) => (100 * t) / (end - start) + "%";
  return (
    <section aria-label={msg.lessons}>
      {moments.map(({ f, scene }) => {
        const Icon = f.good ? ThumbsUp : TrendingUp;
        const { title, detail } = msg.advice[f.kind](
          count(f.amount),
          count(f.of),
        );
        return (
          <div
            key={f.kind}
            className={[s.lesson, f.good ? s.good : s.better].join(" ")}
            style={{
              /* frontend-ignore token -- the moment of the tip on the timeline */
              left: share(Math.max(0, scene.start - start)),
              width: share(Math.min(end, scene.end) - scene.start),
            }}
          >
            <Stretch
              label={title}
              known={time >= scene.start && time <= scene.end}
              action={() => seek(scene.start)}
            >
              <span className={s.title}>
                <Icon
                  size={14}
                  role="img"
                  aria-label={f.good ? msg.keep : msg.change}
                />
                <b>{title}</b>
              </span>
              {detail}
            </Stretch>
          </div>
        );
      })}
    </section>
  );
}
