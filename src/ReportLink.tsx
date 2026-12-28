import { ClipboardList } from "lucide-react";
import type { Brief } from "./brief";
import { mapName, msg } from "./messages";
import { hrefOf } from "./routes";
import { Link } from "./ui/Link";
type Props = {
  b: Pick<Brief, "number" | "tank" | "map">;
  // One of many in a list needs to say which match it is about.
  listed?: boolean;
  // Beside the result of a match, on its picture.
  small?: boolean;
};
/** Use when a player can go to the report of a match. */
export function ReportLink({ b, listed, small }: Props) {
  return (
    <Link
      variant={listed || small ? "badge" : "accent"}
      href={hrefOf({ page: "match", match: b.number })}
      label={
        listed
          ? msg.reportOf(msg.drove(b.tank ?? msg.unknownTank, mapName(b.map)))
          : undefined
      }
      tip={listed ? "" : undefined}
    >
      <ClipboardList size={listed || small ? 14 : 18} />
      <span>{msg.report}</span>
    </Link>
  );
}
