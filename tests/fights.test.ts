import { test } from "node:test";
import assert from "node:assert/strict";
import { fightAt, fights, landed } from "../src/fights.ts";
import type { Interaction } from "../src/interactions.ts";
import { leadOf } from "../src/lead.ts";
import { example } from "../src/example.ts";

const row = (
  t: number,
  kind: Interaction["kind"],
  other: string | null,
  more: Partial<Interaction> = {},
): Interaction => ({
  t,
  end: t,
  kind,
  other,
  amount: 100,
  source: "shell",
  lethal: false,
  modules: [],
  blocked: false,
  view: null,
  side: null,
  fired: null,
  ...more,
});
const list = [
  row(10, "dealt", "p9"),
  row(15, "dealt", "p9"),
  row(19, "taken", "p10", { amount: 60 }),
  row(20, "taken", null, { source: "fire", end: 26 }),
  row(35.9, "dealt", "p9"),
  row(46, "dealt", "p9"),
];

test("a pause of ten seconds ends a fight, counted from the end of a fire", () => {
  const all = fights(list);
  assert.deepEqual(
    all.map((f) => [f.start, f.end, f.dealt, f.taken, f.others]),
    [
      [10, 35.9, 300, 160, ["p9", "p10"]],
      [46, 46, 100, 0, ["p9"]],
    ],
  );
  assert.deepEqual(fights([]), []);
});
test("only the same thing in a row becomes one line", () => {
  const sizes = (rows: Interaction[]) =>
    fights(rows).flatMap((f) => f.volleys.map((v) => v.length));
  assert.deepEqual(sizes(list), [2, 1, 1, 1, 1]);
  assert.deepEqual(
    sizes([
      row(1, "dealt", "p9", { view: "hidden" }),
      row(2, "dealt", "p9", { view: "revealed" }),
      row(3, "dealt", "p9", { view: "revealed", source: "ram" }),
      row(4, "dealt", "p10", { view: "revealed" }),
    ]),
    [1, 1, 1, 1],
  );
});
test("the open fight starts a little before its first hit", () => {
  const all = fights(list);
  assert.equal(fightAt(all, 0), 0);
  assert.equal(fightAt(all, 43.9), 0);
  assert.equal(fightAt(all, 44), 1);
  assert.equal(fightAt(all, 99), 1);
});
test("a line counts what landed so far, and all of it before", () => {
  const [volley] = fights(list)[0].volleys;
  assert.equal(landed(volley, 5).length, 2);
  assert.equal(landed(volley, 12).length, 1);
  assert.equal(landed(volley, 15).length, 2);
});
test("the lead waits until every tank is counted, and follows each change", () => {
  const m = {
    ...example,
    teamHealth: [
      { t: 0, team: 1, hp: 5000 },
      { t: 0, team: 0, hp: 8000 },
      { t: 3, team: 1, hp: 9000 },
      { t: 40, team: 0, hp: 7500 },
      { t: 50, team: 1, hp: 6000 },
    ],
  };
  assert.deepEqual(leadOf(m), [
    { t: 40, by: -1000 },
    { t: 40, by: -1500 },
    { t: 50, by: 1500 },
  ]);
  assert.deepEqual(leadOf({ ...m, teamHealth: m.teamHealth.slice(0, 3) }), []);
  assert.deepEqual(leadOf({ ...m, teamHealth: [] }), []);
});
