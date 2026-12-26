import type { Brief } from "./brief";
import { Duel } from "./Duel";
import { useAlike } from "./hooks/useAlike";
import type { Matches } from "./hooks/useMatches";
import { usual } from "./history";
import { msg } from "./messages";
import { Result } from "./Result";
import { hrefOf } from "./routes";
import { Tip } from "./Tip";
import b from "./board.module.css";
import s from "./matches.module.css";
type Props = { m: Brief; matches: Matches };
/** Use when a match in a list should show its lessons before it is opened. */
export function QuickLook({ m, matches }: Props) {
  const before = useAlike(matches, m);
  return (
    <div className={[b.lesson, s.quick].join(" ")}>
      <Result b={m} undated />
      {!m.tips.length && <p className={b.advice}>{msg.nothing}</p>}
      {m.tips.map((f) => (
        <Tip
          key={f.kind}
          finding={f}
          href={
            f.t === null
              ? undefined
              : hrefOf({ page: "match", match: m.number, tip: f.kind })
          }
        />
      ))}
      <Duel b={m} usual={usual(before)} />
    </div>
  );
}
