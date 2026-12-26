import { useMemo, useState } from "react";
import { ChevronRight } from "lucide-react";
import type { Brief } from "./brief";
import type { Matches } from "./hooks/useMatches";
import { awardsOf, bestOf, isOver, scoresOf, sessionOf } from "./session";
import { SquadCards } from "./SquadCards";
import { SquadMark } from "./SquadMark";
import { SquadMoment } from "./SquadMoment";
import { SquadScores } from "./SquadScores";
import { StandOut } from "./StandOut";
import { msg } from "./messages";
import { Button } from "./ui/Button";
import { Drawer } from "./ui/Drawer";
import h from "./home.module.css";
import s from "./squad.module.css";
type Props = { matches: Matches; b: Brief };
// More do not fit beside each other.
const most = 3;
/** Use when a match belongs to a session with friends. */
export function SquadTip({ matches, b }: Props) {
  const [open, show] = useState(false);
  const { list } = matches;
  const { together, found, highlight, cards, best, over } = useMemo(() => {
    const session = sessionOf(list, b);
    const together = session.filter((x) => x.squad).reverse();
    const found = scoresOf(session);
    // Each match shows another one, so the session does not repeat itself.
    const turn = together.findIndex((x) => x.number === b.number);
    const { given, others } = awardsOf(found.highlights);
    const next = <T,>(all: T[]) => {
      const at = Math.max(0, turn) % (all.length || 1);
      return [...all.slice(at), ...all.slice(0, at)];
    };
    return {
      together,
      found,
      highlight: next(others)[0],
      cards: given.length > most ? next(given).slice(0, most) : given,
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
  const moment = best && msg.burst(best.burst);
  const names = found.scores.filter((x) => !x.you).map((x) => x.name);
  const times = msg.togetherIn(together.length);
  const [title, detail] = over
    ? [msg.sessionOver, [times, moment].filter(Boolean).join(msg.separator)]
    : best?.b.number === b.number
      ? [msg.bestMoment, moment]
      : [msg.squadWith(names), times];
  const plain = over || best?.b.number === b.number || !highlight;
  return (
    <div className={h.group}>
      {cards.length ? (
        <SquadCards matches={together} given={cards} open={() => show(true)} />
      ) : (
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
        </div>
      )}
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
