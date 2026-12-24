import { newest } from "./history.ts";
import type { Report } from "./report.ts";

/** The player these matches are about, if they agree. */
export function playerOf(reports: Report[]) {
  const names = new Set(
    reports.map((m) => m.roster?.[m.squadSuggestion.host].name),
  );
  return names.size === 1 ? [...names][0] : undefined;
}

const twin = (reports: Report[], m: Report) =>
  reports.find((r) => r.played && r.played === m.played);

/** Add one match. The same match again takes the place of the first. A wanted
 * number is kept while it is free, because addresses contain it. */
export function include(reports: Report[], m: Report, wanted?: number) {
  const old = twin(reports, m);
  const taken = reports.map((r) => r.number);
  const free = wanted !== undefined && !taken.includes(wanted);
  const number = old?.number ?? (free ? wanted : Math.max(0, ...taken) + 1);
  const added = { ...m, number };
  return {
    added,
    reports: newest([...reports.filter((r) => r !== old), added]),
  };
}

/** Add several matches, each under its own number if possible. */
export const includeAll = (reports: Report[], more: Report[]) =>
  [...more]
    .sort((a, b) => a.number - b.number)
    .reduce((list, m) => include(list, m, m.number).reports, reports);

/** Matches from an earlier visit join the ones that came with the page. The
 * page's own copy wins. */
export const rejoin = (own: Report[], saved: Report[]) =>
  includeAll(
    own,
    saved.filter((m) => !twin(own, m)),
  );
