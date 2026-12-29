import { Route } from "lucide-react";
import type { Brief } from "./brief";
import { mapName, msg } from "./messages";
import { hrefOf } from "./routes";
import { Link } from "./ui/Link";
type Props = { b: Brief };
/** Use when a match leads to all openings from the same side of its map. */
export function OpeningsLink({ b }: Props) {
  if (!b.from) return null;
  const { number: match, from } = b;
  const map = mapName(b.map);
  return (
    <Link
      variant="accent"
      href={hrefOf({ page: "openings", map, from, match })}
      label={msg.compareOpenings(map, msg.spawns[from])}
    >
      <Route size={18} />
      <span>{msg.openings}</span>
    </Link>
  );
}
