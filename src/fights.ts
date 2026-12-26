import { type Interaction, isAhead } from "./interactions.ts";

// Fights v1. In 49 matches most exchanges of one tank follow each other within
// ten seconds, and few pauses are just longer. That leaves about four fights.
const pause = 10;
// A press on a fight starts a little before it, so that is part of it already.
export const lead = 2;

/** The same thing in a row, such as three hits on one tank. */
export type Volley = Interaction[];
export type Fight = {
  start: number;
  end: number;
  dealt: number;
  taken: number;
  // Everybody known to be in it, in order of appearance.
  others: string[];
  volleys: Volley[];
};
const same = (a: Interaction, b: Interaction) =>
  a.kind === b.kind &&
  a.other === b.other &&
  a.source === b.source &&
  a.view === b.view;
export const sum = (rows: Interaction[]) =>
  rows.reduce((n, r) => n + r.amount, 0);

/** Every exchange of one tank, in fights. */
export function fights(rows: Interaction[]): Fight[] {
  const groups: Interaction[][] = [];
  for (const row of rows) {
    const last = groups.at(-1);
    if (last && row.t - last.at(-1)!.end < pause) last.push(row);
    else groups.push([row]);
  }
  return groups.map((group) => {
    const volleys: Volley[] = [];
    for (const row of group) {
      const last = volleys.at(-1);
      if (last && same(last[0], row)) last.push(row);
      else volleys.push([row]);
    }
    return {
      start: group[0].t,
      end: group.at(-1)!.end,
      dealt: sum(group.filter((r) => r.kind === "dealt")),
      taken: sum(group.filter((r) => r.kind === "taken")),
      others: [...new Set(group.flatMap((r) => r.other ?? []))],
      volleys,
    };
  });
}
/** The fight at the playhead, or the last one before it. The first one waits
 * open. */
export const fightAt = (list: Fight[], time: number) =>
  Math.max(
    0,
    list.findLastIndex((f) => f.start - lead <= time + 0.05),
  );
/** What a volley did so far. Before its first hit, all of it. */
export function landed(volley: Volley, time: number) {
  const rows = volley.filter((r) => !isAhead(r, time));
  return rows.length ? rows : volley;
}
