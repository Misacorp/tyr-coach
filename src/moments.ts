import { advice, type Finding } from "./advice.ts";
import type { Report } from "./report.ts";
import { sceneOf, type Scene } from "./scenes.ts";

export type Moment = { f: Finding; scene: Scene };
/** The player's own tips that have a moment, by time. A tip about the whole
 * match has none, and stands only in the report. */
export function momentsOf(m: Report): Moment[] {
  const host = m.squadSuggestion.host;
  return advice(m, host)
    .flatMap((f) => {
      const scene = sceneOf(m, host, f);
      return scene ? { f, scene } : [];
    })
    .sort((a, b) => a.scene.start - b.scene.start);
}
