import type { ReactNode } from "react";
import type { Brief } from "./brief";
import { useDeck } from "./hooks/useDeck";
import { Poster } from "./Poster";
import { proofsOf, type Award } from "./session";
import { msg } from "./messages";
import s from "./squad.module.css";
type Props = {
  // The matches of the session with a squad.
  matches: Brief[];
  given: Award[];
  // Leads to the session. Without it, a card leads to its own match.
  open?: () => void;
};
/** Use when friends get a card for what each of them is known for. */
export function SquadCards({ matches, given, open }: Props): ReactNode {
  const proofs = proofsOf(matches, given);
  // On Home they are always there, so nobody deals them again and again.
  const deck = useDeck<HTMLUListElement>(!open);
  if (!proofs.size) return null;
  return (
    <ul
      ref={deck}
      className={open ? s.hand : s.awards}
      aria-label={msg.knownFor}
    >
      {given.map((h) => {
        const proof = proofs.get(h.kind);
        return (
          proof && (
            <li key={h.kind}>
              <Poster award={h} proof={proof} open={open} />
            </li>
          )
        );
      })}
    </ul>
  );
}
