import { mapFrame } from "./maps.ts";
import type { Report } from "./report.ts";

export const spawns = ["north", "south"] as const;
/** The end of the map where a team begins. */
export type Spawn = (typeof spawns)[number];
export const isSpawn = (text: unknown): text is Spawn =>
  spawns.some((spawn) => spawn === text);
// Everybody waits for the start in these seconds.
const wait = 15;
/** Where a tank began. In 139 matches every team began at least 30% of the
 * map away from its middle, and always as a whole on one side. */
export function spawnOf(m: Report, id: string): Spawn | null {
  const frame = mapFrame(m.map);
  const first = m.players.find((p) => p.id === id)?.positions[0];
  if (!frame || !first || first.t > wait) return null;
  return first.y < frame.y ? "north" : "south";
}
