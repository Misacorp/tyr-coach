import { LocateFixed, Minus, Plus } from "lucide-react";
import { Button } from "./ui/Button";
import { zoomLevels } from "./camera";
import type { useCamera } from "./hooks/useCamera";
import { msg } from "./messages";
import s from "./replay.module.css";
type Props = { camera: ReturnType<typeof useCamera> };
/** Use when a map can be magnified in set steps. */
export function ZoomControls({ camera }: Props) {
  const at = zoomLevels.indexOf(camera.zoom);
  const step = (by: number, label: string, Icon: typeof Plus) => (
    <Button
      variant="small"
      label={label}
      disabled={!zoomLevels[at + by]}
      action={() => camera.level(zoomLevels[at + by])}
    >
      <Icon size={17} />
    </Button>
  );
  return (
    <div className={s.zoom} role="group" aria-label={msg.zoomLevel}>
      {step(1, msg.zoomIn, Plus)}
      <span>{camera.zoom + msg.times}</span>
      {step(-1, msg.zoomOut, Minus)}
      <Button
        variant="small"
        label={msg.zoom}
        pressed={camera.follow}
        action={camera.track}
      >
        <LocateFixed size={17} />
      </Button>
    </div>
  );
}
