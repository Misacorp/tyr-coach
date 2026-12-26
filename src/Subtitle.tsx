import { ThumbsUp, TrendingUp } from "lucide-react";
import { count, msg } from "./messages";
import type { Moment } from "./moments";
import s from "./replay.module.css";
type Props = {
  moments: Moment[];
  time: number;
  // The own tank would be under it.
  above: (m: Moment) => boolean;
};
/** Use when a tip should be read on the map while its moment plays. */
export function Subtitle({ moments, time, above }: Props) {
  // The later one, where two overlap.
  const now = moments.findLast(
    ({ scene }) => time >= scene.start && time <= scene.end,
  );
  if (!now) return;
  const { f } = now;
  const Icon = f.good ? ThumbsUp : TrendingUp;
  const { title, detail } = msg.advice[f.kind](count(f.amount), count(f.of));
  return (
    <div
      className={[s.subtitle, f.good ? s.good : s.better, above(now) && s.high]
        .filter(Boolean)
        .join(" ")}
    >
      <Icon size={18} aria-hidden="true" />
      <p>
        <b>{title}</b>
        <span>{detail}</span>
      </p>
    </div>
  );
}
