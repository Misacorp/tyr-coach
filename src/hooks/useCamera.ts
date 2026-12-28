import { useRef, useState, type PointerEvent } from "react";
import { steer, zoomLevels } from "../camera";
import type { Point } from "../analysis";
/** Use when a map needs set zoom levels, dragging and an optional tank to follow. */
export function useCamera(target?: Point) {
  const [zoom, setZoom] = useState(1);
  const [follow, setFollow] = useState(false);
  const [rest, setRest] = useState<Point>({ x: 400, y: 400 });
  const grip = useRef<{ at: Point; from: Point; moved: boolean }>(null);
  const fingers = useRef(new Map<number, Point>());
  // How far apart two fingers were at the last change of the level.
  const gap = useRef(0);
  const center = steer(follow && target ? target : rest, zoom);
  function level(next: number, at?: Point) {
    // Zoom in on the tank that matters first, then keep the current place.
    setRest(at ?? (zoom === 1 && target ? target : center));
    setZoom(next);
    if (next === 1) setFollow(false);
  }
  function track() {
    if (!follow && zoom === 1) setZoom(2);
    setRest(center);
    setFollow(!follow);
  }
  const apart = () => {
    const [a, b] = fingers.current.values();
    return Math.hypot(a.x - b.x, a.y - b.y);
  };
  // The same steps as the buttons. What is between the fingers stays there.
  function pinch(box: DOMRect) {
    const ratio = apart() / gap.current;
    const by = ratio > 1.4 ? 1 : ratio < 1 / 1.4 ? -1 : 0;
    const next = zoomLevels[zoomLevels.indexOf(zoom) + by];
    if (!by || !next) return;
    gap.current = apart();
    const [a, b] = fingers.current.values();
    const shift = (800 / box.width) * (1 / zoom - 1 / next);
    setFollow(false);
    level(next, {
      x: center.x + ((a.x + b.x) / 2 - box.x - box.width / 2) * shift,
      y: center.y + ((a.y + b.y) / 2 - box.y - box.height / 2) * shift,
    });
  }
  const lift = (e: PointerEvent) => {
    fingers.current.delete(e.pointerId);
  };
  const drag = {
    onPointerUp: lift,
    onPointerCancel: lift,
    onPointerDown(e: PointerEvent<SVGSVGElement>) {
      if (e.pointerType === "touch")
        fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (fingers.current.size === 2) {
        gap.current = apart();
        grip.current = null;
        return;
      }
      grip.current =
        zoom > 1 && e.button === 0
          ? { at: { x: e.clientX, y: e.clientY }, from: center, moved: false }
          : null;
    },
    onPointerMove(e: PointerEvent<SVGSVGElement>) {
      if (fingers.current.has(e.pointerId))
        fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (fingers.current.size === 2)
        return pinch(e.currentTarget.getBoundingClientRect());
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
