import {
  Bomb,
  CircleHelp,
  EyeOff,
  Flame,
  Hammer,
  TriangleAlert,
} from "lucide-react";
import { msg } from "./messages";

// What cost health when no tank is known: an icon, a name and an explanation.
export const causes = {
  shell: [EyeOff, msg.unseen, msg.unseenNote],
  ram: [Hammer, msg.rammed, msg.rammed],
  glom: [Bomb, msg.glom, msg.glom],
  fire: [Flame, msg.fire, msg.fireNote],
  crash: [TriangleAlert, msg.crash, msg.crashNote],
  unknown: [CircleHelp, msg.unknownSource, msg.unknownNote],
} as const;
