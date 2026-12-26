import s from "./replay.module.css";
type Props = { share: number };
/** Use when the health of one tank is a line in the color of its side. */
export function HealthBar({ share }: Props) {
  return (
    <svg
      viewBox="0 0 100 3"
      preserveAspectRatio="none"
      className={s.life}
      aria-hidden="true"
    >
      <rect width="100" height="3" fill="currentColor" opacity=".25" />
      <rect width={100 * share} height="3" fill="currentColor" />
    </svg>
  );
}
