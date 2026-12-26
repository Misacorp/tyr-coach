import { test } from "node:test";
import assert from "node:assert/strict";
import { example } from "../src/example.ts";
import { swingMoment } from "../src/moments.ts";
import type { Report } from "../src/report.ts";
import { swingOf } from "../src/swing.ts";

const match = (rows: number[][], outcome: Report["outcome"]): Report => ({
  ...example,
  outcome,
  deaths: [],
  teamHealth: rows.flatMap(([t, ours, theirs]) => [
    { t, team: 0, hp: ours },
    { t, team: 1, hp: theirs },
  ]),
});
const rows = [
  [0, 10000, 10000],
  [40, 9500, 10000],
  [100, 9500, 8800],
  [112, 9500, 7600],
  [180, 8700, 7600],
];

test("the largest change of the lead within twenty seconds stands out", () => {
  const m = match(rows, "win");
  assert.deepEqual(swingOf(m), {
    start: 92,
    end: 112,
    by: 2400,
    ours: 0,
    theirs: 0,
    decided: true,
  });
  assert.equal(swingMoment(m)!.title, "Turning point");
  assert.equal(swingMoment(m)!.detail, "The lead moved 2,400 health your way.");
  // Nobody can say whether it decided a match that was lost, or cut off.
  for (const outcome of ["loss", null] as const)
    assert.equal(swingMoment(match(rows, outcome))!.title, "Biggest swing");
});
test("a match without a large change or without health has none", () => {
  const calm = rows.map(([t, a, b]) => [t, a, Math.max(b, 9000)]);
  assert.equal(swingOf(match(calm, "win")), undefined);
  assert.equal(swingOf(match([], "win")), undefined);
});
test("lost tanks are counted for both sides", () => {
  const m = match(rows, "win");
  const [ours] = m.players.filter((p) => p.team === 0);
  const theirs = m.players.filter((p) => p.team === 1);
  m.deaths = [
    { t: 100, victim: theirs[0].id, killer: null, x: null, y: null },
    { t: 112, victim: theirs[1].id, killer: null, x: null, y: null },
    { t: 105, victim: ours.id, killer: null, x: null, y: null },
    { t: 150, victim: theirs[2].id, killer: null, x: null, y: null },
  ];
  assert.match(swingMoment(m)!.detail, /^You lost 1 tank, they lost 2\. /);
});
