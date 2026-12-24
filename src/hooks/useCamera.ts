import { useRef, useState, type PointerEvent } from "react";
import { steer } from "../camera";
import type { Point } from "../analysis";
/** Use when a map needs set zoom levels, dragging and an optional tank to follow. */
export function useCamera(target?: Point) {
  const [zoom, setZoom] = useState(1);
  const [follow, setFollow] = useState(false);
  const [rest, setRest] = useState<Point>({ x: 400, y: 400 });
  const grip = useRef<{ at: Point; from: Point; moved: boolean }>(null);
  const center = steer(follow && target ? target : rest, zoom);
  function level(next: number) {
    // Zoom in on the tank that matters first, then keep the current place.
    setRest(zoom === 1 && target ? target : center);
    setZoom(next);
    if (next === 1) setFollow(false);
  }
  function track() {
    if (!follow && zoom === 1) setZoom(2);
    setRest(center);
    setFollow(!follow);
  }
  const drag = {
    onPointerDown(e: PointerEvent<SVGSVGElement>) {
      grip.current =
        zoom > 1 && e.button === 0
          ? { at: { x: e.clientX, y: e.clientY }, from: center, moved: false }
          : null;
    },
    onPointerMove(e: PointerEvent<SVGSVGElement>) {
      const held = grip.current;
      if (!held || !e.buttons) return;
      const x = e.clientX - held.at.x,
        y = e.clientY - held.at.y;
      if (!held.moved && Math.hypot(x, y) < 5) return;
      if (!held.moved) e.currentTarget.setPointerCapture(e.pointerId);
      held.moved = true;
      const box = e.currentTarget.getBoundingClientRect();
      const unit = 800 / Math.min(box.width, box.height) / zoom;
      setFollow(false);
      setRest(
        steer({ x: held.from.x - x * unit, y: held.from.y - y * unit }, zoom),
      );
    },
    // The click that ends a drag must not change the selection.
    onClickCapture(e: { stopPropagation: () => void }) {
      if (grip.current?.moved) e.stopPropagation();
      grip.current = null;
    },
  };
  return { zoom, follow, center, level, track, look: setRest, drag };
}
