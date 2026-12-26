import {
  Crosshair,
  Crown,
  Eye,
  Flame,
  Handshake,
  HeartHandshake,
  Link2Off,
  Shield,
  Skull,
  Target,
} from "lucide-react";
import type { ReactNode } from "react";
import type { Highlight, Kind } from "./session";
import { count, msg } from "./messages";
type Props = {
  highlight: Highlight;
  // Turns the title into a button.
  wrap?: (title: string) => ReactNode;
  // As what this friend is known for, with the name below.
  award?: boolean;
};
const icons: Record<Kind, typeof Eye> = {
  first: Skull,
  last: Crown,
  opened: Crosshair,
  finish: Handshake,
  followed: Link2Off,
  eyes: Eye,
  wall: Shield,
  damage: Flame,
  back: HeartHandshake,
  focus: Target,
};
/** Use when telling friends one thing that stands out in their squad. */
export function StandOut({ highlight: h, wrap, award }: Props) {
  const who = h.who?.you ? msg.you : (h.who?.name ?? "");
  const { title, detail } = msg.standOut[h.kind]({
    who,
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
        <Icon size={award ? 24 : 16} aria-hidden="true" />
        {award ? msg.awards[h.kind] : wrap ? wrap(title) : title}
      </h3>
      {award && <b>{who}</b>}
      <p>{detail}</p>
    </>
  );
}
