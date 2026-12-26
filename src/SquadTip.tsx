import { useMemo, useState } from "react";
import { ChevronRight } from "lucide-react";
import type { Brief } from "./brief";
import type { Matches } from "./hooks/useMatches";
import { bestOf, cardsOf, scoresOf, sessionOf } from "./session";
import { SquadCards } from "./SquadCards";
import { SquadMark } from "./SquadMark";
import { SquadMoment } from "./SquadMoment";
import { SquadScores } from "./SquadScores";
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
  const { together, found, cards, best } = useMemo(() => {
    const session = sessionOf(list, b);
    return {
      together: session.filter((x) => x.squad).reverse(),
      found: scoresOf(session),
      cards: cardsOf(b).slice(0, most),
      best: bestOf(session),
    };
  }, [list, b]);
  if (!together.length) return;
  const here = b.squad?.mates ?? found.scores;
  const names = here.filter((x) => !x.you).map((x) => x.name);
  return (
    <div className={[h.group, s.squad].join(" ")}>
      <div className={s.tip}>
        <SquadMark />
        <h3>
          <Button variant="cover" action={() => show(true)}>
            {msg.squadWith(names)}
          </Button>
        </h3>
        <p>{msg.inSession(together.length)}</p>
        <ChevronRight size={16} aria-hidden="true" />
      </div>
      <SquadCards cards={cards} open={() => show(true)} />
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
