import { LocateFixed, ZoomIn } from "lucide-react";
import { Button } from "./ui/Button";
import { zoomLevels } from "./camera";
import type { useCamera } from "./hooks/useCamera";
import { msg } from "./messages";
import s from "./board.module.css";
type Props = { camera: ReturnType<typeof useCamera> };
/** Use when a map can be magnified in set steps. */
export function ZoomControls({ camera }: Props) {
  return (
    <div className={s.zoom} role="group" aria-label={msg.zoomLevel}>
      <ZoomIn size={17} aria-hidden="true" />
      {zoomLevels.map((level) => (
        <Button
          key={level}
          variant="small"
          label={msg.zoomTo(level)}
          pressed={camera.zoom === level}
          action={() => camera.level(level)}
        >
          {level}×
        </Button>
      ))}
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
