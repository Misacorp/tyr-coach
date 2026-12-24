import { Play } from "lucide-react";
import type { Report } from "./report";
import { hrefOf } from "./routes";
import type { Scene } from "./scenes";
import { Link } from "./ui/Link";
import { msg } from "./messages";
type Props = { m: Report; scene: Scene };
/** Use when a player can go from a highlight to the whole replay. */
export function ReplayLink({ m, scene }: Props) {
  // Without a highlight the replay starts at the beginning.
  const at = scene.kind ? scene.start : 0;
  return (
    <Link
      variant="primary"
      href={hrefOf({ page: "replay", match: m.number, at })}
    >
      <Play size={18} />
      {msg.viewReplay}
    </Link>
  );
}
