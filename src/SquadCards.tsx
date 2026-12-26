import type { ReactNode } from "react";
import { useDeck } from "./hooks/useDeck";
import { Poster } from "./Poster";
import type { Award, Proof } from "./session";
import { msg } from "./messages";
import s from "./squad.module.css";
type Props = {
  cards: { award: Award; proof: Proof }[];
  // Leads to the session. Without it, a card leads to its own match.
  open?: () => void;
};
/** Use when friends get a card each, for one match or for a session. */
export function SquadCards({ cards, open }: Props): ReactNode {
  // On Home they are always there, so nobody deals them again and again.
  const deck = useDeck<HTMLUListElement>(!open);
  if (!cards.length) return null;
  return (
    <ul
      ref={deck}
      className={open ? s.hand : s.awards}
      aria-label={open ? msg.didHere : msg.knownFor}
    >
      {cards.map(({ award, proof }) => (
        <li key={award.kind}>
          <Poster award={award} proof={proof} open={open} />
        </li>
      ))}
    </ul>
  );
}
