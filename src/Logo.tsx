type Props = { size: number };
/** Use when the menu shows which app this is. Advice that moves you up a rank. */
export function Logo({ size }: Props) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <path fill="currentColor" d="M4 5h56v44H32L18 61V49H4z" />
      <path
        fill="none"
        stroke="var(--panel)"
        strokeWidth="6"
        d="M20 25l12-10 12 10M20 39l12-10 12 10"
      />
    </svg>
  );
}
