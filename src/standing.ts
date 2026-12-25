import type { Report } from "./report.ts";

/** Which team was ahead when a recording stopped before the result. */
export type Standing = "ahead" | "behind" | "even";

// Standing v1. In every finished match so far, the team that held this share of
// all health after a loss went on to win. See docs/replays.md#left-early.
const lead = 0.6;

/** Nothing when the match has a result or the scoreboard, or no health. */
export function standingOf(m: Report): Standing | null {
  if (m.outcome || m.scoreboard === "present") return null;
  const side = m.players.find((p) => p.id === m.squadSuggestion.host)!.team;
  const last = (team: number) =>
    m.teamHealth.findLast((h) => h.team === team)?.hp;
  const ours = last(side),
    theirs = last(1 - side);
  if (ours === undefined || theirs === undefined || !(ours + theirs))
    return null;
  const share = ours / (ours + theirs);
  return share >= lead ? "ahead" : share <= 1 - lead ? "behind" : "even";
}
