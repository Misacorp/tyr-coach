import s from "./home.module.css";
type Props = { dealt: number; taken: number };
/** Use when two amounts should show at a glance which one is larger. */
export function TradeBar({ dealt, taken }: Props) {
  const all = dealt + taken;
  // The slanted edge needs room on both sides.
  const x = all ? Math.min(98, Math.max(2, (100 * dealt) / all)) : 50;
  return (
    <svg
      className={s.bar}
      viewBox="0 0 100 10"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <path className={s.dealt} d={`M0 0H${x + 1}L${x - 1.4} 10H0Z`} />
      <path className={s.taken} d={`M${x + 1.6} 0H100V10H${x - 0.8}Z`} />
      {/* The mark in the middle is an even trade. */}
      <rect className={s.even} x="49.8" width=".4" height="10" />
    </svg>
  );
}
