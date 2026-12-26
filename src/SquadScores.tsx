import type { Brief } from "./brief";
import { useDeck } from "./hooks/useDeck";
import { Mark } from "./Mark";
import { Poster } from "./Poster";
import { awardsOf, proofsOf, type scoresOf } from "./session";
import { StandOut } from "./StandOut";
import { count, msg } from "./messages";
import { Info } from "./ui/Info";
import s from "./squad.module.css";
type Props = {
  // The matches of the session with a squad, oldest first.
  matches: Brief[];
  found: ReturnType<typeof scoresOf>;
};
/** Use when friends compare how they did over one session. */
export function SquadScores({ matches, found }: Props) {
  const { scores, highlights } = found;
  const { given, others } = awardsOf(highlights);
  const proofs = proofsOf(matches, given);
  const deck = useDeck<HTMLUListElement>();
  const best = (of: (x: (typeof scores)[number]) => number | null) =>
    Math.max(...scores.map((x) => of(x) ?? -1));
  const share = (x: (typeof scores)[number]) =>
    x.ends ? x.survived / x.ends : null;
  const [damage, assist, survived] = [
    best((x) => x.damage),
    best((x) => x.assist),
    best(share),
  ];
  const cell = (value: number | null, top: number) => (
    <td className={value !== null && value === top && top > 0 ? s.best : ""}>
      {value === null ? msg.dash : count(Math.round(value))}
    </td>
  );
  return (
    <div className={s.scores}>
      <p className={s.marks}>
        {matches.map((b) => (
          <Mark key={b.number} b={b} />
        ))}
        {msg.togetherIn(matches.length)}
      </p>
      <table>
        <thead>
          <tr>
            <th scope="col">{msg.player}</th>
            {msg.scoreColumns.map(([name, about]) => (
              <th key={name} scope="col">
                <Info label={name} word>
                  {about}
                </Info>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {scores.map((x) => (
            <tr key={x.name}>
              <th scope="row" className={x.you ? s.you : undefined}>
                {x.you ? msg.you : x.name}
              </th>
              <td>{count(x.matches)}</td>
              {cell(x.damage, damage)}
              {cell(x.assist, assist)}
              <td
                className={
                  x.ends && share(x) === survived && survived > 0 ? s.best : ""
                }
              >
                {x.ends ? msg.survivedOf(x.survived, x.ends) : msg.dash}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <ul ref={deck} className={s.awards} aria-label={msg.knownFor}>
        {given.map((h) => {
          const proof = proofs.get(h.kind);
          return (
            proof && (
              <li key={h.kind}>
                <Poster award={h} proof={proof} />
              </li>
            )
          );
        })}
      </ul>
      <ul>
        {others.map((h) => (
          <li key={h.kind}>
            <StandOut highlight={h} />
          </li>
        ))}
      </ul>
    </div>
  );
}
