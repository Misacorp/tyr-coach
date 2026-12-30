import type { ReactNode } from "react";
import s from "./board.module.css";
type Props = {
  // The same word as in the menu.
  title: string;
  // Facts or a choice that belong to the whole page.
  beside?: ReactNode;
  // Filters that are on. A phone has them below the title.
  chosen?: ReactNode;
  // The last control of the line.
  children?: ReactNode;
};
/** Use when a page needs its title. It has the same place on every page, and no box. */
export function Heading({ title, beside, chosen, children }: Props) {
  return (
    <header className={s.heading}>
      <h2>{title}</h2>
      {beside && <div className={s.topic}>{beside}</div>}
      {chosen && <div className={s.chosen}>{chosen}</div>}
      {children}
    </header>
  );
}
