import type { ReactNode } from "react";
import { kindIcons, toldOf } from "./kinds";
import type { Highlight } from "./session";
import { msg } from "./messages";
type Props = {
  highlight: Highlight;
  // Turns the title into a button.
  wrap?: (title: string) => ReactNode;
};
/** Use when telling friends one thing that stands out in their squad. */
export function StandOut({ highlight: h, wrap }: Props) {
  const { title, detail } = msg.standOut[h.kind](toldOf(h));
  const Icon = kindIcons[h.kind];
  return (
    <>
      <h3>
        <Icon size={16} aria-hidden="true" />
        {wrap ? wrap(title) : title}
      </h3>
      <p>{detail}</p>
    </>
  );
}
