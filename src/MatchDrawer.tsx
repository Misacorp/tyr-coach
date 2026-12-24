import { useMemo } from "react";
import { ThumbsUp, TrendingUp } from "lucide-react";
import { advice } from "./advice";
import { Forget } from "./Forget";
import { newest } from "./history";
import { MatchHead } from "./MatchHead";
import { Link } from "./ui/Link";
import { hrefOf } from "./routes";
import { Drawer } from "./ui/Drawer";
import type { Report } from "./report";
import { msg } from "./messages";
import s from "./board.module.css";
type Props = {
  reports: Report[];
  m: Report;
  open: boolean;
  close: () => void;
  // A replay leads to another replay, a report to another report.
  page: "match" | "replay";
  // How many matches this browser keeps, and the way to remove them.
  kept: number;
  clear: () => void;
};
/** Use when a player wants another match than the one on screen. */
export function MatchDrawer(props: Props) {
  const { reports, m, open, close, page, kept, clear } = props;
  const list = useMemo(
    () =>
      newest(reports).map((r) => ({
        r,
        tip: advice(r, r.squadSuggestion.host).at(-1),
      })),
    [reports],
  );
  return (
    <Drawer title={msg.recent} shut={msg.close} open={open} close={close}>
      {list.map(({ r, tip }) => (
        <Link
          key={r.number}
          variant="card"
          href={hrefOf({ page, match: r.number })}
          current={r === m}
          also={close}
        >
          <MatchHead m={r}>
            {tip && (
              <span className={s.aside}>
                {tip.good ? (
                  <ThumbsUp size={14} className={s.gain} />
                ) : (
                  <TrendingUp size={14} className={s.lead} />
                )}
                {msg.advice[tip.kind]("", "").title}
              </span>
            )}
          </MatchHead>
        </Link>
      ))}
      {kept > 0 && <Forget kept={kept} clear={clear} />}
    </Drawer>
  );
}
