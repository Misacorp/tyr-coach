import { MatchHead } from "./MatchHead";
import type { Brief } from "./brief";
import s from "./match.module.css";
type Props = {
  b: Brief;
  // A part belongs to the row above it.
  rows: { label: string; value: string; look?: "dealt" | "taken" | "part" }[];
};
/** Use when a mark in a graph stands for a match and someone points at it. */
export function MatchCard({ b, rows }: Props) {
  return (
    <div className={s.card}>
      <MatchHead b={b} />
      <dl>
        {rows.map(({ label, value, look }) => (
          <div key={label} className={look && s[look]}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
