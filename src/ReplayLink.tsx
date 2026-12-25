import { Play } from "lucide-react";
import { hrefOf } from "./routes";
import type { Scene } from "./scenes";
import { Link } from "./ui/Link";
import { msg } from "./messages";
type Props = { number: number; scene?: Scene };
/** Use when a player can go from a highlight to the whole replay. */
export function ReplayLink({ number, scene }: Props) {
  // Without a highlight the replay starts at the beginning.
  const at = scene?.kind ? scene.start : 0;
  return (
    <Link
      variant="primary"
      href={hrefOf({ page: "replay", match: number, at })}
    >
      <Play size={18} />
      {msg.viewReplay}
    </Link>
  );
}
