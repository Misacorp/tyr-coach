import { msg } from "./messages";
import type { Moment } from "./moments";
import { ToneIcon } from "./ToneIcon";
import { Stretch } from "./ui/Stretch";
import s from "./replay.module.css";
type Props = {
  moments: Moment[];
  time: number;
  start: number;
  end: number;
  seek: (t: number) => void;
  // For a tip, which is about the player's own tank.
  teach: (t: number) => void;
};
/** Use when the player's own tips and the turning point are colored stretches of the timeline. */
export function Lessons({ moments, time, start, end, seek, teach }: Props) {
  if (!moments.length) return;
  const share = (t: number) => (100 * t) / (end - start) + "%";
  return (
    <section aria-label={msg.lessons}>
      {moments.map(({ tone, title, detail, scene }) => (
        <div
          key={scene.kind}
          className={[s.lesson, s[tone]].join(" ")}
          style={{
            /* frontend-ignore token -- the moment of the tip on the timeline */
            left: share(Math.max(0, scene.start - start)),
            width: share(Math.min(end, scene.end) - scene.start),
          }}
        >
          <Stretch
            label={title}
            known={time >= scene.start && time <= scene.end}
            action={() => (tone === "swing" ? seek : teach)(scene.start)}
          >
            <span className={s.title}>
              <ToneIcon tone={tone} size={14} named />
              <b>{title}</b>
            </span>
            {detail}
          </Stretch>
        </div>
      ))}
    </section>
  );
}
