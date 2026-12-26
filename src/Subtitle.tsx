import type { Moment } from "./moments";
import { ToneIcon } from "./ToneIcon";
import s from "./replay.module.css";
type Props = {
  moments: Moment[];
  time: number;
  // The own tank would be under it.
  above: (m: Moment) => boolean;
};
/** Use when a tip should be read on the map while its moment plays. */
export function Subtitle({ moments, time, above }: Props) {
  const playing = moments.filter(
    ({ scene }) => time >= scene.start && time <= scene.end,
  );
  // The later one, where two overlap. A tip is about the player, so it wins.
  const now = playing.findLast((x) => x.tone !== "swing") ?? playing[0];
  if (!now) return;
  return (
    <div
      className={[s.subtitle, s[now.tone], above(now) && s.high]
        .filter(Boolean)
        .join(" ")}
    >
      <ToneIcon tone={now.tone} size={18} />
      <p>
        <b>{now.title}</b>
        <span>{now.detail}</span>
      </p>
    </div>
  );
}
