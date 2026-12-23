import { test } from "node:test";
import assert from "node:assert/strict";
import { gaps, spacing, recurrence, heat, position } from "../src/analysis.ts";
import { demo } from "./demo.ts";
test("enemy positions and later outcomes cannot change earlier spacing", () => {
  const m = structuredClone(demo);
  m.players.push({ ...m.players[0], id: "hidden", team: 2 });
  m.deaths = [];
  assert.deepEqual(gaps(m, "Misa"), gaps(demo, "Misa"));
  assert.equal(gaps(m, "Misa").length, 1);
  assert.equal(spacing(demo, "Misa", 147), undefined);
});
test("missing allies and stale data suppress coaching", () => {
  const m = structuredClone(demo);
  m.players[1].positions = [];
  assert.deepEqual(gaps(m, "Misa"), []);
  assert.equal(position([{ t: 4, x: 2, y: 1 }], 3), undefined);
  assert.equal(position([{ t: 4, x: 2, y: 1 }], 6), undefined);
});
test("duplicates cannot trigger recurrence", () => {
  const results = Array.from({ length: 5 }, (_, i) => ({
    match: String(i),
    flag: i < 3,
  }));
  assert.equal(recurrence(results).repeat, true);
  results[4] = results[0];
  assert.equal(recurrence(results).repeat, false);
});
test("weighted map cells preserve totals and negative coordinates", () => {
  assert.deepEqual(heat([1, 4, 0].map((weight) => ({ x: -2, y: 5, weight }))), [
    { x: -20, y: 20, value: 5 },
  ]);
});
import { priorOccupancy } from "../src/analysis.ts";
test("historical observations exclude this match, future matches, duplicates and gaps", () => {
  const current = { key: "now", started: 100, cohort: "map1-west-opening" };
  const base = { ended: 99, cohort: current.cohort, occupied: true };
  const rows = Array.from({ length: 20 }, (_, i) => ({
    ...base,
    key: String(i),
    occupied: i < 6,
  }));
  const extras = [
    rows[0],
    { ...base, key: "now" },
    { ...base, key: "late", ended: 100 },
    { ...base, key: "other", cohort: "east" },
    { ...base, key: "missing", occupied: null },
  ];
  assert.deepEqual(priorOccupancy([...rows, ...extras], current), {
    occupied: 6,
    observed: 20,
  });
  assert.equal(
    priorOccupancy(
      [...rows, ...extras, { ...base, key: "0", occupied: false }],
      current,
    ),
    undefined,
  );
});
import { openingSpacing } from "../src/analysis.ts";
test("a late separation cannot leak into an earlier comparison", () => {
  const m = structuredClone(demo);
  assert.equal(openingSpacing(m, "Misa").first, undefined);
  for (const point of m.players[0].positions) if (point.t >= 60) point.x += 500;
  assert.deepEqual(openingSpacing(m, "Misa"), {
    far: 30,
    known: 30,
    first: 60,
  });
  m.players[1].positions = [];
  assert.deepEqual(openingSpacing(m, "Misa"), {
    far: 0,
    known: 0,
    first: undefined,
  });
});
