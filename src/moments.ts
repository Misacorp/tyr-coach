import { advice } from "./advice.ts";
import { count, msg } from "./messages.ts";
import type { Report } from "./report.ts";
import { sceneOf, swingScene, type Scene } from "./scenes.ts";
import { swingOf } from "./swing.ts";

export type Tone = "good" | "better" | "swing";
export type Moment = {
  tone: Tone;
  title: string;
  detail: string;
  scene: Scene;
};

/** The seconds that changed the match most, in words. */
export function swingMoment(m: Report): Moment | undefined {
  const swing = swingOf(m);
  return (
    swing && {
      tone: "swing",
      ...msg.swing(swing),
      scene: swingScene(m, swing),
    }
  );
}

/** What the timeline points out, by time: the player's own tips that have a
 * moment, and the turning point. A tip about the whole match stands only in
 * the report. */
export function momentsOf(m: Report): Moment[] {
  const host = m.squadSuggestion.host;
  return advice(m, host)
    .flatMap((f): Moment[] => {
      const scene = sceneOf(m, host, f);
      const words = msg.advice[f.kind](count(f.amount), count(f.of));
      return scene
        ? [{ tone: f.good ? "good" : "better", ...words, scene }]
        : [];
    })
    .concat(swingMoment(m) ?? [])
    .sort((a, b) => a.scene.start - b.scene.start);
}
