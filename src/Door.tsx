import type { ReactNode } from "react";
import { Logo } from "./Logo";
import { msg } from "./messages";
import { Scenery } from "./Scenery";
import s from "./board.module.css";
type Props = { children: ReactNode };
/** Use when a page stands in front of the app, such as signing in. */
export function Door({ children }: Props) {
  return (
    <div className={s.door}>
      <Scenery />
      <main>
        <h1>
          <Logo size={48} />
          {msg.title}
        </h1>
        {children}
      </main>
    </div>
  );
}
