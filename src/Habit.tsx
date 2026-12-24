import { msg } from "./messages";
import s from "./board.module.css";
type Props = { streak: boolean[]; tank: string };
/** Use when showing in how many recent matches the same tip came up. */
export function Habit({ streak, tank }: Props) {
  return (
    <small className={s.habit}>
      <svg viewBox={"0 0 " + 12 * streak.length + " 10"} aria-hidden="true">
        {streak.map((yes, i) => (
          <rect
            key={i}
            className={yes ? s.yes : s.no}
            x={12 * i}
            width="10"
            height="10"
          />
        ))}
      </svg>
      {msg.habit(streak.filter(Boolean).length, streak.length, tank)}
    </small>
  );
}
