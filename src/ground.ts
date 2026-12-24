import { position, type Point } from "./analysis.ts";
import { ourSide } from "./data.ts";
import type { Report } from "./report.ts";

export const cellSize = 20;
const reach = 60;
export type Cell = Point & { net: number; dealt: number; taken: number };
type Event = Point & { dealt: number; taken: number };

// Every hit counts twice: at the launch point for the shooter and at the
// target for the victim. Hits without a place are left out.
function events(m: Report): Event[] {
  const ids = m.players.filter((p) => p.team === ourSide(m)).map((p) => p.id);
  return (m.hits ?? []).flatMap((h) => {
    if (h.shooter && ids.includes(h.shooter) && h.x !== null && h.y !== null)
      return { x: h.x, y: h.y, dealt: h.amount, taken: 0 };
    if (!ids.includes(h.victim)) return [];
    const track = m.players.find((p) => p.id === h.victim)!.positions;
    const at = position(track, h.t);
    return at ? { x: at.x, y: at.y, dealt: 0, taken: h.amount } : [];
  });
}

// Ground v2. Damage our team dealt from a place minus damage it took there,
// spread over the 60 m around each event. Describes finished matches only.
export function ground(reports: Report[]) {
  const cells = new Map<string, Cell>();
  let matches = 0;
  for (const m of reports) {
    const found = events(m);
    if (found.length) matches++;
    for (const e of found) {
      const near: [string, Point, number][] = [];
      const first = (n: number) => Math.floor((n - reach) / cellSize);
      const last = (n: number) => Math.floor((n + reach) / cellSize);
      for (let i = first(e.x); i <= last(e.x); i++)
        for (let j = first(e.y); j <= last(e.y); j++) {
          const at = { x: (i + 0.5) * cellSize, y: (j + 0.5) * cellSize };
          const far = Math.hypot(at.x - e.x, at.y - e.y) / reach;
          if (far < 1) near.push([i + "," + j, at, (1 - far * far) ** 2]);
        }
      const all = near.reduce((n, [, , w]) => n + w, 0);
      for (const [key, at, w] of near) {
        const cell = cells.get(key) ?? { ...at, net: 0, dealt: 0, taken: 0 };
        cell.dealt += (e.dealt * w) / all;
        cell.taken += (e.taken * w) / all;
        cell.net = cell.dealt - cell.taken;
        cells.set(key, cell);
      }
    }
  }
  return { cells: [...cells.values()], matches };
}
