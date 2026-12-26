// Names on the map, 800 units wide. Tanks that fight stand close together, so
// their names would cover each other.
import type { Point } from "./analysis.ts";

export type Edge = "left" | "right" | undefined;
export type Plate = {
  id: string;
  at: Point;
  tank: string;
  name: string;
  /** Lines of state below the name. */
  lines: number;
};
export const line = 28;
const size = 800;
const [name, notes] = [44, 200];
/** Text near a border grows away from it. */
export const edgeOf = ({ x }: Point): Edge =>
  x < 110 ? "left" : x > size - 110 ? "right" : undefined;

/** A little too wide rather than too narrow. Fancy letters are wider. */
const widthOf = (text: string, letter: number) =>
  [...text].reduce((sum, c) => sum + (c > "\u024f" ? 1.7 : 1) * letter, 0);

/** The top of each name. Those that would cover each other move apart. */
export function arrange(plates: Plate[]) {
  const boxes = plates
    .map(({ id, at, tank, name: owner, lines }) => {
      const width = Math.max(
        widthOf(tank, 14),
        widthOf(owner, 9),
        lines ? notes : 0,
      );
      const edge = edgeOf(at);
      const left =
        edge === "left" ? at.x : at.x - (edge === "right" ? width : width / 2);
      const height = name + line * lines;
      // Below its tank, or above it where the map ends.
      const below = at.y + 40;
      const top = below + height + 8 > size ? at.y - 32 - height : below;
      return { id, left, right: left + width, top, height };
    })
    .sort((a, b) => a.top - b.top || (a.id < b.id ? -1 : 1));
  type Box = (typeof boxes)[number];
  const beside = (a: Box, b: Box) => a.right <= b.left || b.right <= a.left;
  // Down first. What then hangs over the lower border pushes back up.
  for (const [i, box] of boxes.entries())
    for (const above of boxes.slice(0, i).sort((a, b) => a.top - b.top))
      if (!beside(box, above) && box.top < above.top + above.height)
        box.top = above.top + above.height;
  for (const [i, box] of [...boxes.entries()].reverse()) {
    box.top = Math.min(box.top, size - box.height);
    for (const under of boxes.slice(i + 1))
      if (!beside(box, under) && box.top + box.height > under.top)
        box.top = under.top - box.height;
  }
  return new Map(boxes.map((box) => [box.id, box.top]));
}
