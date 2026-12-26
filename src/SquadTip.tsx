import { useMemo, useState } from "react";
import { ChevronRight } from "lucide-react";
import type { Brief } from "./brief";
import { scoresOf, sessionOf } from "./session";
import { SquadMark } from "./SquadMark";
import { SquadScores } from "./SquadScores";
import { StandOut } from "./StandOut";
import { msg } from "./messages";
import { Button } from "./ui/Button";
import { Drawer } from "./ui/Drawer";
import s from "./squad.module.css";
type Props = { list: Brief[]; b: Brief };
/** Use when a match belongs to a session with friends. */
export function SquadTip({ list, b }: Props) {
  const [open, show] = useState(false);
  const { matches, found, highlight } = useMemo(() => {
    const session = sessionOf(list, b).reverse();
    const matches = session.filter((x) => x.squad);
    const found = scoresOf(session);
    // Each match shows another one, so the evening does not repeat itself.
    const turn = session.findIndex((x) => x.number === b.number);
    const { highlights } = found;
    return {
      matches,
      found,
      highlight: highlights[Math.max(0, turn) % (highlights.length || 1)],
    };
  }, [list, b]);
  // One match has no average.
  if (matches.length < 2) return;
  const wrap = (title: string) => (
    <Button variant="cover" action={() => show(true)}>
      {title}
    </Button>
  );
  return (
    <div className={s.tip}>
      <SquadMark />
      {highlight ? (
        <StandOut highlight={highlight} wrap={wrap} />
      ) : (
        <>
          <h3>
            {wrap(
              msg.squadWith(
                found.scores.filter((x) => !x.you).map((x) => x.name),
              ),
            )}
          </h3>
          <p>{msg.togetherIn(matches.length)}</p>
        </>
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
        <SquadScores matches={matches} found={found} />
      </Drawer>
    </div>
  );
}
