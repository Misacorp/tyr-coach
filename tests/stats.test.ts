import { test } from "node:test";
import assert from "node:assert/strict";
import { type Brief, briefOf, joinBriefs } from "../src/brief.ts";
import { moveOff } from "../src/data.ts";
import { example } from "../src/example.ts";
import type { Report } from "../src/report.ts";
import {
  enough,
  type Order,
  sorted,
  statsOf,
  type Work,
  workOf,
} from "../src/stats.ts";

const id = example.squadSuggestion.host;
const off = moveOff(example);
const fell = off + 100;
const count = (t: number, stat: string, total: number, player = id) =>
  ({ t, player, stat, total }) as NonNullable<Report["counts"]>[number];
/** A recording without a scoreboard of a player who fell. */
const left = (change: Partial<Report> = {}): Report => ({
  ...example,
  scoreboard: "missing",
  outcome: null,
  durationS: fell + 10,
  deaths: [{ t: fell, victim: id, killer: null, x: null, y: null }],
  counts: [
    count(fell - 50, "damage", 300),
    count(fell + 2, "damage", 900),
    count(fell - 9, "assist", 150),
    count(fell - 9, "blocked", 777, "someone else"),
  ],
  ...change,
});
test("running totals of a player who fell stand in for the scoreboard", () => {
  assert.deepEqual(workOf(left(), id), {
    ...{ dealt: 900, assist: 150, blocked: 0, lived: 100 },
  });
});
test("a number that may still grow is not known", () => {
  const nothing = { dealt: null, assist: null, blocked: null };
  // Alive when the recording stopped.
  assert.deepEqual(workOf(left({ deaths: [] }), id), {
    ...{ ...nothing, lived: null },
  });
  // It stopped before the last total could arrive.
  assert.deepEqual(workOf(left({ durationS: fell + 2 }), id), {
    ...{ ...nothing, lived: 100 },
  });
  // From before the totals were read.
  assert.equal(workOf(left({ counts: undefined }), id).dealt, null);
});
test("the scoreboard goes first, and a survivor lives until the end", () => {
  const players = example.players.map((p) =>
    p.id === id ? { ...p, damage: 1200, assist: 40, blocked: null } : p,
  );
  const m = left({ scoreboard: "present", players, deaths: [] });
  assert.deepEqual(workOf(m, id), {
    ...{ dealt: 1200, assist: 40, blocked: null },
    lived: Math.round(fell + 10 - off),
  });
});

const played = (tank: Brief["tank"], work: Partial<Work>, win?: boolean) =>
  ({
    ...briefOf(example),
    ...{ tank, total: null },
    outcome: win === undefined ? null : win ? "win" : "loss",
    work: { dealt: null, assist: null, blocked: null, lived: null, ...work },
  }) as Brief;
const many = (n: number, ...of: Parameters<typeof played>) =>
  Array.from({ length: n }, () => played(...of));
test("only a tank with enough known matches leads", () => {
  const { rows, best } = statsOf([
    ...many(enough, "Maul", { dealt: 1000 }, true),
    ...many(enough, "Atlas", { dealt: 1500 }),
    // Two great matches, and more of which nobody knows the damage.
    ...many(enough - 1, "Helio", { dealt: 3000 }),
    ...many(4, "Helio", {}),
    played(null, { dealt: 9000 }),
  ]);
  const order = (by: Order["by"], reverse = false) =>
    sorted(rows, { by, reverse }).map((r) => r.tank);
  assert.equal(best.dealt, 1500);
  assert.equal(best.blocked, 0);
  assert.deepEqual(order("dealt"), ["Atlas", "Maul", "Helio"]);
  // The other way, a tank with too few matches still is no answer.
  assert.deepEqual(order("dealt", true), ["Maul", "Atlas", "Helio"]);
  assert.deepEqual(order("tank"), ["Atlas", "Helio", "Maul"]);
  assert.deepEqual(order("tank", true), ["Maul", "Helio", "Atlas"]);
  assert.deepEqual(sorted(rows, { by: "wins", reverse: false })[0].wins, {
    n: enough,
    mean: 1,
  });
  const helio = rows.find((r) => r.tank === "Helio")!;
  assert.equal(helio.matches, enough + 3);
  assert.deepEqual(helio.dealt, { n: enough - 1, mean: 3000 });
});
test("the damage is the one that the rest of the app shows", () => {
  const b = { ...played("Maul", { dealt: 1000 }), total: 1100 };
  assert.equal(statsOf([b]).rows[0].dealt.mean, 1100);
  // A summary from before has only that one.
  const old = { ...b, work: undefined };
  assert.equal(statsOf([old]).rows[0].dealt.mean, 1100);
  assert.equal(statsOf([old]).rows[0].lived.mean, null);
});
test("another recording fills in what the first one does not know", () => {
  const first = { ...played("Maul", { lived: 90 }), own: true };
  const other = { ...played("Maul", { lived: 95, blocked: 200 }), own: false };
  const joined = joinBriefs([
    { b: first, team: true },
    { b: other, team: false },
  ])!;
  assert.deepEqual(joined.work, {
    ...{ dealt: null, assist: null, blocked: 200, lived: 90 },
  });
});
