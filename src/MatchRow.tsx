import { ThumbsUp, TrendingUp } from "lucide-react";
import type { Brief } from "./brief";
import { MatchHead } from "./MatchHead";
import { count, msg } from "./messages";
import { ReportLink } from "./ReportLink";
import { hrefOf } from "./routes";
import { Link } from "./ui/Link";
import b from "./board.module.css";
import s from "./matches.module.css";
type Props = {
  m: Brief;
  // The match that was on screen before.
  current: boolean;
};
// Damage at the end of a bar. Few matches have more, and those end there too.
const most = 4000;
/** Use when a match in a list leads to its replay and to its report. */
export function MatchRow({ m, current }: Props) {
  const amounts = {
    dealt: m.total ?? m.sums?.dealt ?? 0,
    taken: m.sums?.taken ?? 0,
  };
  return (
    <div className={s.row}>
      <Link
        variant="card"
        href={hrefOf({ page: "replay", match: m.number })}
        current={current}
      >
        <MatchHead b={m} dated>
          <span className={s.tips}>
            {m.tips.map((f) => (
              <span key={f.kind} className={b.aside}>
                {f.good ? (
                  <ThumbsUp size={14} className={b.gain} />
                ) : (
                  <TrendingUp size={14} className={b.lead} />
                )}
                {msg.advice[f.kind]("", "").title}
              </span>
            ))}
          </span>
        </MatchHead>
        <span className={s.numbers}>
          {(["dealt", "taken"] as const).map((key) => (
            <span key={key} className={s[key]}>
              <span className={b.name}>{msg[key]}</span>
              {count(amounts[key])}
              <svg
                viewBox="0 0 100 8"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                <rect
                  width={Math.min(100, (100 * amounts[key]) / most)}
                  height="8"
                  fill="currentColor"
                />
              </svg>
            </span>
          ))}
        </span>
      </Link>
      <ReportLink b={m} listed />
    </div>
  );
}
