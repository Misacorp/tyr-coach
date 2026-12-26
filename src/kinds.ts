import {
  BriefcaseMedical,
  Crosshair,
  Crown,
  Eye,
  Flame,
  Handshake,
  HeartHandshake,
  HeartPulse,
  Link2Off,
  Route,
  Shield,
  Skull,
  Target,
} from "lucide-react";
import { count, msg } from "./messages";
import type { Highlight, Kind } from "./session";
/** The icon of each thing that can stand out in a squad. */
export const kindIcons: Record<Kind, typeof Eye> = {
  first: Skull,
  last: Crown,
  opened: Crosshair,
  finish: Handshake,
  followed: Link2Off,
  eyes: Eye,
  wall: Shield,
  damage: Flame,
  back: HeartHandshake,
  medic: BriefcaseMedical,
  driven: Route,
  regained: HeartPulse,
  focus: Target,
};
/** The names and numbers of a highlight, ready for a sentence. */
export const toldOf = ({ who, whom, amount, of, more, best }: Highlight) => ({
  who: who?.you ? msg.you : (who?.name ?? ""),
  you: !!who?.you,
  whom: whom?.you ? msg.you.toLowerCase() : (whom?.name ?? ""),
  amount: count(amount),
  of: count(of),
  more: more === undefined ? undefined : count(more),
  best: best === undefined ? "" : count(best),
});
