import { ChartNoAxesCombined, List } from "lucide-react";
import { msg } from "./messages";
import { hrefOf } from "./routes";
import { Link } from "./ui/Link";
/** Use when the home page should lead on, for somebody who does not know the menu yet. */
export function Shortcuts() {
  return (
    <>
      <Link variant="small" href={hrefOf({ page: "matches" })}>
        <List size={16} />
        {msg.recent}
      </Link>
      <Link variant="small" href={hrefOf({ page: "patterns" })}>
        <ChartNoAxesCombined size={16} />
        {msg.patterns}
      </Link>
    </>
  );
}
