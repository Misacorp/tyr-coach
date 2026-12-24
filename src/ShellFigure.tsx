import { shellsAt } from "./received";
import type { Report } from "./report";
import { msg } from "./messages";
import s from "./board.module.css";
type Props = {
  m: Report;
  id: string;
  // The time of the one shell to point out.
  lit?: number;
};
/** Use when showing the exact angle of every shell that reached one tank. */
export function ShellFigure({ m, id, lit }: Props) {
  const shells = shellsAt(m, id).filter((h) => h.side !== null);
  if (!shells.length) return null;
  const stopped = shells.filter((h) => h.blocked).length;
  const found = shells.some((h) => h.t === lit);
  const top = Math.max(1, ...shells.map((h) => h.amount));
  return (
    <svg
      viewBox="0 0 120 120"
      className={s.hull}
      role="img"
      aria-label={msg.shells(shells.length - stopped, stopped)}
    >
      <circle className={s.rim} cx="60" cy="60" r="56" />
      {/* Front up. A shell from the driver's right comes in from the right. */}
      {shells.map((h, i) => (
        <g
          key={i}
          className={found && h.t !== lit ? s.dimmed : undefined}
          transform={"rotate(" + h.side + " 60 60)"}
        >
          {h.blocked ? (
            <path className={s.stopped} d="M60 7V24M54 26H66" />
          ) : (
            <path
              className={s.pierced}
              d="M60 7V37"
              strokeWidth={2 + (4 * h.amount) / top}
            />
          )}
        </g>
      ))}
      <path className={s.tank} d="M50 78V52L60 42L70 52V78Z" />
    </svg>
  );
}
