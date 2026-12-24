import { findings, type FindingKind } from "./advice.ts";
import type { Report } from "./report.ts";
import { shotSummary } from "./shots.ts";
import { model } from "./tanks.ts";

/** Newest first. Matches without a date follow by number. */
export const newest = (reports: Report[]) =>
  [...reports].sort(
    (a, b) =>
      (b.played ?? "").localeCompare(a.played ?? "") || b.number - a.number,
  );

/** The matches played before this one, newest first. Never later ones. */
export function earlier(reports: Report[], m: Report) {
  const list = newest(reports);
  return list.slice(list.indexOf(m) + 1);
}

const recent = 10;
/** The tank this player drove. */
export const driven = (m: Report) => model(m, m.squadSuggestion.host);
/** Earlier matches in the same tank. Different tanks play too differently. */
const alike = (reports: Report[], m: Report) =>
  earlier(reports, m).filter((r) => driven(m) && driven(r) === driven(m));
/** Whether this match and those before it in the same tank hold a finding,
 * oldest first. */
export const habit = (reports: Report[], m: Report, kind: FindingKind) =>
  [m, ...alike(reports, m)]
    .slice(0, recent)
    .reverse()
    .map((r) =>
      findings(r, r.squadSuggestion.host).some((f) => f.kind === kind),
    );

/** Damage dealt by the scoreboard, which also counts hits that the recording
 * missed. Unknown when the recording stopped before it. */
export function scored(m: Report, id: string, recorded: number) {
  const total = m.players.find((p) => p.id === id)?.damage;
  return m.scoreboard === "present" && typeof total === "number"
    ? Math.max(recorded, total)
    : null;
}

const enough = 3;
/** The middle result of earlier matches in the same tank, once there are enough. */
export function usual(reports: Report[], m: Report) {
  const sums = alike(reports, m)
    .filter((r) => r.hits)
    .slice(0, recent)
    .map((r) => shotSummary(r, r.squadSuggestion.host));
  if (sums.length < enough) return;
  const middle = (list: number[]) => {
    const sorted = list.sort((a, b) => a - b);
    const half = sorted.length / 2;
    return (sorted[Math.floor(half)] + sorted[Math.ceil(half) - 1]) / 2;
  };
  return {
    dealt: middle(sums.map((x) => x.dealt)),
    taken: middle(sums.map((x) => x.taken)),
  };
}
