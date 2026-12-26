import { useMemo, useState } from "react";
import { ChevronRight } from "lucide-react";
import type { Brief } from "./brief";
import type { Matches } from "./hooks/useMatches";
import { awardsOf, bestOf, isOver, scoresOf, sessionOf } from "./session";
import { burstS } from "./squad";
import { SquadMark } from "./SquadMark";
import { SquadMoment } from "./SquadMoment";
import { SquadScores } from "./SquadScores";
import { StandOut } from "./StandOut";
import { count, msg } from "./messages";
import { Button } from "./ui/Button";
import { Drawer } from "./ui/Drawer";
import s from "./squad.module.css";
type Props = { matches: Matches; b: Brief };
/** Use when a match belongs to a session with friends. */
export function SquadTip({ matches, b }: Props) {
  const [open, show] = useState(false);
  const { list } = matches;
  const { together, found, highlight, best, over } = useMemo(() => {
    const session = sessionOf(list, b);
    const together = session.filter((x) => x.squad).reverse();
    const found = scoresOf(session);
    // Each match shows another one, so the session does not repeat itself.
    const turn = together.findIndex((x) => x.number === b.number);
    const { given, others } = awardsOf(found.highlights);
    const lines = [...given, ...others];
    return {
      together,
      found,
      highlight: lines[Math.max(0, turn) % (lines.length || 1)],
      best: bestOf(session),
      // The last match is the place to look back.
      over: session[0].number === b.number && isOver(session, Date.now()),
    };
  }, [list, b]);
  // One match has no average.
  if (together.length < 2) return;
  const wrap = (title: string) => (
    <Button variant="cover" action={() => show(true)}>
      {title}
    </Button>
  );
  const moment =
    best && msg.burst(count(best.burst.amount), burstS, best.burst.destroyed);
  const names = found.scores.filter((x) => !x.you).map((x) => x.name);
  const times = msg.togetherIn(together.length);
  const [title, detail] = over
    ? [msg.sessionOver, [times, moment].filter(Boolean).join(msg.separator)]
    : best?.b.number === b.number
      ? [msg.bestMoment, moment]
      : [msg.squadWith(names), times];
  const plain = over || best?.b.number === b.number || !highlight;
  return (
    <div className={s.tip}>
      <SquadMark />
      {plain ? (
        <>
          <h3>{wrap(title)}</h3>
          <p>{detail}</p>
        </>
      ) : (
        <StandOut highlight={highlight} wrap={wrap} />
      )}
      <ChevronRight size={20} aria-hidden="true" />
      <Drawer
        title={msg.session}
        mark={<SquadMark />}
        shut={msg.close}
        open={open}
        wide
        close={() => show(false)}
      >
        <div className={s.session}>
          <SquadScores matches={together} found={found} />
          {best && (
            <SquadMoment matches={matches} b={best.b} burst={best.burst} />
          )}
        </div>
      </Drawer>
    </div>
  );
}
