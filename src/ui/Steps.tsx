import type { ReactNode } from "react";
import { Toolbar } from "react-aria-components";
import styles from "./ui.module.css";
type Props = {
  label: string;
  // Side by side, such as the marks of a graph. The layout is the parent's.
  across?: boolean;
  children: ReactNode;
};
/** Use when a long list of buttons or links should be one tab stop, with arrow keys inside. */
export function Steps({ label, across, children }: Props) {
  return (
    <Toolbar
      orientation={across ? "horizontal" : "vertical"}
      className={across ? styles.across : undefined}
      aria-label={label}
    >
      {children}
    </Toolbar>
  );
}
