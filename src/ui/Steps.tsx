import type { ReactNode } from "react";
import { Toolbar } from "react-aria-components";
type Props = { label: string; children: ReactNode };
/** Use when a long list of buttons should be one tab stop, with arrow keys inside. */
export function Steps({ label, children }: Props) {
  return (
    <Toolbar orientation="vertical" aria-label={label}>
      {children}
    </Toolbar>
  );
}
