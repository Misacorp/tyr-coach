import { MatchHead } from "./MatchHead";
import type { Report } from "./report";
import s from "./match.module.css";
type Props = {
  m: Report;
  // A part belongs to the row above it.
  rows: { label: string; value: string; look?: "dealt" | "taken" | "part" }[];
};
/** Use when a mark in a graph stands for a match and someone points at it. */
export function MatchCard({ m, rows }: Props) {
  return (
    <div className={s.card}>
      <MatchHead m={m} named />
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
