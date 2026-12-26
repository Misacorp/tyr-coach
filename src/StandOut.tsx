import { kindIcons, toldOf } from "./kinds";
import type { Highlight } from "./session";
import { msg } from "./messages";
type Props = { highlight: Highlight };
/** Use when telling friends one thing that stands out in their squad. */
export function StandOut({ highlight: h }: Props) {
  const { title, detail } = msg.standOut[h.kind](toldOf(h));
  const Icon = kindIcons[h.kind];
  return (
    <>
      <h3>
        <Icon size={16} aria-hidden="true" />
        {title}
      </h3>
      <p>{detail}</p>
    </>
  );
}
