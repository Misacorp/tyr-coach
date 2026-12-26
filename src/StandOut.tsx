import {
  Crosshair,
  Crown,
  Eye,
  Handshake,
  Link2Off,
  Shield,
  Skull,
  Target,
} from "lucide-react";
import type { ReactNode } from "react";
import type { Highlight, Kind } from "./session";
import { count, msg } from "./messages";
import s from "./squad.module.css";
type Props = {
  highlight: Highlight;
  // Turns the title into a button.
  wrap?: (title: string) => ReactNode;
};
const icons: Record<Kind, typeof Eye> = {
  first: Skull,
  last: Crown,
  opened: Crosshair,
  finish: Handshake,
  followed: Link2Off,
  eyes: Eye,
  wall: Shield,
  focus: Target,
};
/** Use when telling friends one thing that stands out in their squad. */
export function StandOut({ highlight: h, wrap }: Props) {
  const { title, detail } = msg.standOut[h.kind]({
    who: h.who?.you ? msg.you : (h.who?.name ?? ""),
    you: !!h.who?.you,
    whom: h.whom?.you ? msg.you.toLowerCase() : (h.whom?.name ?? ""),
    amount: count(h.amount),
    of: count(h.of),
    more: h.more === undefined ? undefined : count(h.more),
  });
  const Icon = icons[h.kind];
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
