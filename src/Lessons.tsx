import { ThumbsUp, TrendingUp } from "lucide-react";
import { count, msg } from "./messages";
import type { Moment } from "./moments";
import { Button } from "./ui/Button";
import s from "./replay.module.css";
type Props = {
  // By time.
  moments: Moment[];
  time: number;
  end: number;
  seek: (t: number) => void;
};
/** Use when the player's own tips stand at their moments on the timeline. */
export function Lessons({ moments, time, end, seek }: Props) {
  if (!moments.length) return;
  const share = (t: number) => (100 * t) / end + "%";
  return (
    <section className={s.lessons} aria-label={msg.lessons}>
      <span style={{ flexBasis: share(moments[0].scene.start) }} />
      {moments.map(({ f, scene }, i) => {
        const Icon = f.good ? ThumbsUp : TrendingUp;
        const { title, detail } = msg.advice[f.kind](
          count(f.amount),
          count(f.of),
        );
        const next = moments[i + 1]?.scene.start;
        const now = time >= scene.start && time <= scene.end;
        return (
          // At least as wide as its words, so two tips never overlap.
          <div
            key={f.kind}
            className={[f.good ? s.good : s.better, now && s.now]
              .filter(Boolean)
              .join(" ")}
            style={{ flexBasis: next && share(next - scene.start) }}
          >
            <Button
              variant="small"
              tip={detail}
              action={() => seek(scene.start)}
            >
              <Icon
                size={14}
                role="img"
                aria-label={f.good ? msg.keep : msg.change}
              />
              {title}
            </Button>
          </div>
        );
      })}
    </section>
  );
}
