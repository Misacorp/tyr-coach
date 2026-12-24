import { newest } from "./history.ts";
import type { Report } from "./report.ts";

/** The player these matches are about, if they agree. */
export function playerOf(reports: Report[]) {
  const names = new Set(
    reports.map((m) => m.roster?.[m.squadSuggestion.host].name),
  );
  return names.size === 1 ? [...names][0] : undefined;
}

/** Add one match. The same match again takes the place of the first. */
export function include(reports: Report[], m: Report) {
  const old = reports.find((r) => r.played && r.played === m.played);
  const number =
    old?.number ?? Math.max(0, ...reports.map((r) => r.number)) + 1;
  const added = { ...m, number };
  return {
    added,
    reports: newest([...reports.filter((r) => r !== old), added]),
  };
}
