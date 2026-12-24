import type { projection } from "./data";
import type { Point } from "./analysis";
export type View = ReturnType<typeof projection>;
export const zoomLevels = [1, 2, 4];

// Points here are map units of the full 800 by 800 picture.
// Keep the view inside it.
// Half is the part of the picture that is on screen, from its middle.
export function steer(p: Point, zoom: number, half = 400): Point {
  const edge = half / zoom;
  const hold = (n: number) => Math.max(edge, Math.min(800 - edge, n));
  return { x: hold(p.x), y: hold(p.y) };
}
export function magnify(full: View, zoom: number, center: Point): View {
  return {
    scale: full.scale * zoom,
    x: (p) => 400 + (full.x(p) - center.x) * zoom,
    y: (p) => 400 + (full.y(p) - center.y) * zoom,
  };
}
