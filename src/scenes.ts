import { outnumbered, type Finding } from "./advice.ts";
import type { Report } from "./report.ts";
import { type Burst, burstS } from "./squad.ts";

export type Scene = {
  // Nothing stands for the whole match.
  kind: Finding["kind"] | "squad" | null;
  // Whom to follow, if it is not the player.
  id?: string;
  good: boolean;
  start: number;
  end: number;
};
// The findings point at ten seconds and start two seconds before them.
const usual = 14;
const longest = 30;
// Long enough to see the tank burn, before the loop starts again.
const after = 3;

/** The part of a match to watch for one finding, if it has a moment. */
export function sceneOf(m: Report, id: string, f: Finding): Scene | undefined {
  if (f.t === null) return;
  let end = f.t + usual;
  // This one starts at the warning, so it has to reach the losses.
  if (f.kind === "outnumbered") {
    const last = Math.max(...outnumbered(m, id).map((h) => h.t));
    end = Math.max(end, Math.min(f.t + longest, last + after));
  }
  const death = m.deaths.find((d) => d.victim === id && d.t > f.t!)?.t;
  end = Math.min(end, (death ?? Infinity) + after, m.durationS);
  return { kind: f.kind, good: f.good, start: f.t, end };
}

/** The best moment of a squad, around whoever did the most in it. */
export function momentOf(m: Report, { t, by }: Burst): Scene {
  const { members } = m.squadSuggestion;
  return {
    kind: "squad",
    good: true,
    id: members.find((id) => m.roster?.[id]?.name === by),
    start: Math.max(0, t - 2),
    end: Math.min(m.durationS, t + burstS + 1),
  };
}
