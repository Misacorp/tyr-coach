import { MessageSquareText } from "lucide-react";
import type { Brief } from "./brief";
import { endingOf } from "./ending";
import { msg } from "./messages";
import { Button } from "./ui/Button";
type Props = { b: Brief; tell: (about: string) => void };
/** Use when a report asks for what only the player knows. */
export function Question({ b, tell }: Props) {
  return (
    <Button variant="quiet" action={() => tell("match")}>
      <MessageSquareText size={16} />
      {msg.ask.match(endingOf(b).look)}
    </Button>
  );
}
