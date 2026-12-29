import { Button } from "./ui/Button";
import { msg } from "./messages";
type Props = {
  speed: number;
  change: (speed: number) => void;
  slowest?: number;
};
/** Use when one button steps the playback speed through 1×, 2× and 4×, or from another slowest one. */
export function SpeedButton({ speed, change, slowest = 1 }: Props) {
  return (
    <Button
      action={() => change(speed === 4 * slowest ? slowest : speed * 2)}
      variant="quiet"
      label={msg.speed + " " + speed + msg.times}
    >
      {speed + msg.times}
    </Button>
  );
}
