import type { ReactNode } from "react";
import s from "./board.module.css";
type Props = {
  // The same word as in the menu.
  title: string;
  // Facts or a choice that belong to the whole page.
  beside?: ReactNode;
  // Controls at the end of the line.
  children?: ReactNode;
};
/** Use when a page needs its title. It has the same place on every page, and no box. */
export function Heading({ title, beside, children }: Props) {
  return (
    <header className={s.heading}>
      <h2>{title}</h2>
      {beside && <div>{beside}</div>}
      {children}
    </header>
  );
}
