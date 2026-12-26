type Props = { d: string; className: string; strong: boolean; solid: boolean };
/** Use when a map shows where a tank came from. */
export function Trail({ d, className, strong, solid }: Props) {
  return (
    <path
      className={className}
      d={d}
      stroke="currentColor"
      fill="none"
      strokeWidth="3"
      opacity={strong ? 0.9 : 0.55}
      strokeDasharray={solid ? undefined : "6 4"}
    />
  );
}
