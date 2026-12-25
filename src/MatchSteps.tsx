import { ChevronLeft, ChevronRight } from "lucide-react";
import { newest } from "./history";
import { msg } from "./messages";
import type { Report } from "./report";
import { hrefOf } from "./routes";
import { Link } from "./ui/Link";
import s from "./match.module.css";
type Props = { reports: Report[]; m: Report };
/** Use when going through matches one by one, in the order they were played. */
export function MatchSteps({ reports, m }: Props) {
  const list = newest(reports);
  const at = list.indexOf(m);
  // The last match has the address that also follows a new one.
  const to = (i: number) =>
    hrefOf({ page: "match", match: i ? list[i].number : undefined });
  const before = at >= 0 && at + 1 < list.length;
  if (!before && at < 1) return;
  return (
    <nav className={s.steps} aria-label={msg.otherMatches}>
      {/* An empty place keeps the others where they are. */}
      <span>
        {before && (
          <Link variant="small" href={to(at + 1)}>
            <ChevronLeft size={16} />
            {msg.previousMatch}
          </Link>
        )}
      </span>
      <span>
        {at > 0 && (
          <Link variant="small" href={to(0)}>
            {msg.latestMatch}
          </Link>
        )}
      </span>
      <span>
        {at > 0 && (
          <Link variant="small" href={to(at - 1)}>
            {msg.nextMatch}
            <ChevronRight size={16} />
          </Link>
        )}
      </span>
    </nav>
  );
}
