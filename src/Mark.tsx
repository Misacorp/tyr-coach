import type { Report } from "./report";
import s from "./patterns.module.css";
type Props = { outcome: Report["outcome"] };
/** Use when one small mark stands for a match. Shape and color say how it ended. */
export function Mark({ outcome }: Props) {
  return (
    <svg viewBox="0 0 16 16" className={s.outcome} aria-hidden="true">
      {outcome === "win" ? (
        <path className={s.win} d="M1 14L8 2L15 14Z" />
      ) : outcome === "loss" ? (
        <path className={s.loss} d="M1 2L8 14L15 2Z" />
      ) : (
        <rect className={s.open} x="4" y="4" width="8" height="8" />
      )}
    </svg>
  );
}
