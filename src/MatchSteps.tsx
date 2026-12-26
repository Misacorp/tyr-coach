import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect } from "react";
import type { Matches } from "./hooks/useMatches";
import { msg } from "./messages";
import { hrefOf } from "./routes";
import { Refresh } from "./Refresh";
import { Link } from "./ui/Link";
import s from "./match.module.css";
type Props = {
  matches: Matches;
  number: number;
};
/** Use when going through matches one by one, in the order they were played. */
export function MatchSteps({ matches, number }: Props) {
  const { list, more, older } = matches;
  const at = list.findIndex((b) => b.number === number);
  const before = at >= 0 && at + 1 < list.length;
  // At the end of what is loaded there may be another page.
  const missing = at >= 0 && !before && more;
  useEffect(() => {
    if (missing) older();
  }, [missing]);
  // The last match has the address that also follows a new one.
  const to = (i: number) =>
    hrefOf({ page: "match", match: i ? list[i].number : undefined });
  const step = (i: number, label: string, back: boolean) => (
    <Link variant="small" href={to(i)}>
      {back && <ChevronLeft size={16} />}
      {label}
      {!back && <ChevronRight size={16} />}
    </Link>
  );
  return (
    <nav className={s.steps} aria-label={msg.otherMatches}>
      {/* An empty place keeps the others where they are. */}
      <span>{before && step(at + 1, msg.previousMatch, true)}</span>
      <span>
        {at > 0 && (
          <Link variant="small" href={to(0)}>
            {msg.latestMatch}
          </Link>
        )}
      </span>
      <span>
        {at > 0
          ? step(at - 1, msg.nextMatch, false)
          : // The next match goes here once it is there.
            matches.look && <Refresh look={matches.look} />}
      </span>
    </nav>
  );
}
