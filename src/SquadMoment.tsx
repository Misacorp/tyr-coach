import { useMemo } from "react";
import type { Brief } from "./brief";
import type { Matches } from "./hooks/useMatches";
import { useReport } from "./hooks/useReport";
import { Preview } from "./Preview";
import { momentOf } from "./scenes";
import { type Burst, burstS } from "./squad";
import { count, msg } from "./messages";
import board from "./board.module.css";
import s from "./squad.module.css";
type Props = { matches: Matches; b: Brief; burst: Burst };
/** Use when friends watch the best moment of their session again. */
export function SquadMoment({ matches, b, burst }: Props) {
  const { m, gone, failed } = useReport(matches, b, "");
  const scenes = useMemo(() => (m ? [momentOf(m, burst)] : []), [m, burst]);
  return (
    <div className={s.moment}>
      <h3>{msg.burst(count(burst.amount), burstS, burst.destroyed)}</h3>
      {m ? (
        <Preview m={m} scenes={scenes} chosen={0} choose={() => {}} />
      ) : gone || failed ? (
        <p role="alert">{msg.notNow}</p>
      ) : (
        <div className={board.waiting} aria-busy="true" />
      )}
    </div>
  );
}
