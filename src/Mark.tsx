import type { Brief } from "./brief";
import s from "./patterns.module.css";
type Props = { b: Pick<Brief, "outcome" | "standing"> };
/** Use when one small mark stands for a match. Shape and color say how it ended, and an empty shape is a likely end. */
export function Mark({ b }: Props) {
  const won = b.outcome === "win" || b.standing === "ahead";
  const lost = b.outcome === "loss" || b.standing === "behind";
  const likely = b.outcome ? "" : s.likely;
  return (
    <svg viewBox="0 0 16 16" className={s.outcome} aria-hidden="true">
      {won ? (
        <path className={[s.win, likely].join(" ")} d="M1 14L8 2L15 14Z" />
      ) : lost ? (
        <path className={[s.loss, likely].join(" ")} d="M1 2L8 14L15 2Z" />
      ) : (
        <rect className={s.open} x="4" y="4" width="8" height="8" />
      )}
    </svg>
  );
}
