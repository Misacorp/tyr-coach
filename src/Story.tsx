import type { ReactNode } from "react";
import { Info } from "./ui/Info";
import { msg } from "./messages";
import s from "./patterns.module.css";
type Props = {
  name: string;
  // What the matches show. Missing when there are too few to say it.
  finding?: string;
  note: string;
  // Which color is which, for the graph below.
  keys?: [string, string][];
  wide?: boolean;
  children: ReactNode;
};
/** Use when one graph answers one question, with the answer above it. */
export function Story({ name, finding, note, keys, wide, children }: Props) {
  return (
    <section className={[s.story, wide && s.wide].filter(Boolean).join(" ")}>
      <header>
        <div className={s.label}>
          {name}
          <Info label={msg.explain(name)}>{note}</Info>
        </div>
        {keys && (
          <ul className={s.keys}>
            {keys.map(([label, look]) => (
              <li key={label}>
                <span className={s[look]} />
                {label}
              </li>
            ))}
          </ul>
        )}
      </header>
      <h3>{finding ?? msg.early}</h3>
      {children}
    </section>
  );
}
