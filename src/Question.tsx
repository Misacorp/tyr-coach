import { MessageSquareText } from "lucide-react";
import type { Brief } from "./brief";
import { mapName, msg } from "./messages";
import { Button } from "./ui/Button";
type Props = { b: Brief; tell: (about: string) => void };
/** Use when a report asks for what only the player knows. */
export function Question({ b, tell }: Props) {
  // Takes turns from match to match, so that both get answers.
  const about = b.tank && b.number % 2 ? "tank" : "map";
  return (
    <Button variant="quiet" action={() => tell(about)}>
      <MessageSquareText size={16} />
      {about === "tank" ? msg.ask.tank(b.tank!) : msg.ask.map(mapName(b.map))}
    </Button>
  );
}
