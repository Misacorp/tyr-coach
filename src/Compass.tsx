import type { Spawn } from "./spawn";
import s from "./compass.module.css";
type Props = { side: Spawn };
/** Use when a control is about the side of a map where a team starts. Its button has the words. */
export function Compass({ side }: Props) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={[s.compass, s[side]].join(" ")}
      aria-hidden="true"
    >
      <g className={s.ring}>
        <circle cx="12" cy="13" r="8.5" />
        <path d="M8.2 3.2L12 .2l3.8 3" />
      </g>
      {/* The letters N and S, around the middle of the ring on their side. */}
      <path className={s.n} d="M9.5 16.4V9.6l5 6.8V9.6" />
      <path
        className={s.s}
        d="M14.4 9.1c-.3-1-1.2-1.6-2.4-1.6-1.4 0-2.4.7-2.4 1.8 0 2.5 4.9 1 4.9 3.5 0 1.1-1.1 1.8-2.5 1.8-1.3 0-2.3-.6-2.6-1.6"
      />
    </svg>
  );
}
