import { Button } from "./ui/Button";
import { msg } from "./messages";
type Props = { speed: number; change: (speed: number) => void };
/** Use when one button steps the playback speed through 1×, 2× and 4×. */
export function SpeedButton({ speed, change }: Props) {
  return (
    <Button
      action={() => change(speed === 4 ? 1 : speed * 2)}
      variant="quiet"
      label={msg.speed + " " + speed + msg.times}
    >
      {speed + msg.times}
    </Button>
  );
}
