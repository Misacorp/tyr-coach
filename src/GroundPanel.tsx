import { Map } from "lucide-react";
import { Button } from "./ui/Button";
import { msg } from "./messages";
import s from "./board.module.css";
type Props = {
  shown: boolean;
  show: (shown: boolean) => void;
  matches: number;
};
/** Use when switching good and bad ground on the replay map on or off. */
export function GroundPanel({ shown, show, matches }: Props) {
  return (
    <div className={s.ground}>
      <Button
        variant="small"
        pressed={shown}
        tip={msg.groundNote}
        action={() => show(!shown)}
      >
        <Map size={15} />
        {msg.ground}
      </Button>
      {shown && (
        <p className={s.key}>
          <span className={s.gain}>{msg.goodGround}</span>
          <span className={s.harm}>{msg.badGround}</span>
          <span>{msg.evidence(matches)}</span>
        </p>
      )}
    </div>
  );
}
