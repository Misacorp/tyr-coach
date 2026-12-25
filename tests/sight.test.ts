import { test } from "node:test";
import assert from "node:assert/strict";
import { example } from "../src/example.ts";
import { spottedWithin } from "../src/sight.ts";
import { readCamo } from "../src/decode/camo.ts";
import { Groups, State } from "../src/decode/state.ts";
import type { Report } from "../src/report.ts";
import type { Tank } from "../src/tanks.ts";

const tank = (name: Tank | null, camo?: Report["camo"]): Report => {
  const m = structuredClone(example);
  m.roster!.p1.tank = name;
  return { ...m, ...(camo && { camo }) };
};
const camo = [
  { t: 0, player: "p1", value: 40 },
  { t: 5, player: "p9", value: 5 },
  { t: 20, player: "p1", value: 9 },
  { t: 20.5, player: "p1", value: 40 },
];
test("camouflage decides from how far a tank is spotted", () => {
  const m = tank("Kestrel", camo);
  const at = (t: number) => Math.round(spottedWithin(m, "p1", t)!.range);
  assert.equal(at(10), 240);
  // A shot gives it away for a moment. What comes later does not count yet.
  assert.equal(at(19.9), 240);
  assert.equal(at(20.2), 364);
  assert.equal(at(21), 240);
  assert.equal(spottedWithin(m, "p1", 10)!.exact, true);
});
test("an older report uses what the tank usually has, and says so", () => {
  const found = spottedWithin(tank("Kestrel"), "p1", 10)!;
  assert.equal(Math.round(found.range), 244);
  assert.equal(found.exact, false);
  // The Atlas has none, and the recording never mentions it.
  assert.equal(
    spottedWithin(tank("Atlas", camo.slice(1, 2)), "p1", 9)!.range,
    400,
  );
  // Nothing is known about an unnamed tank.
  assert.equal(spottedWithin(tank(null), "p1", 10), undefined);
});
test("a recording gives each change of camouflage once", () => {
  const s = new State(new Groups());
  const rows: [number, number, number][] = [
    [1, 50, 39],
    [2, 50, 39.00001],
    [3, 51, 6],
    [4, 50, 8.4],
    [5, 52, 10],
    [6, 50, NaN],
    [6, 50, -1],
    [6, 50, 101],
  ];
  for (const [t, actor, value] of rows) s.camo.push({ t, actor, value });
  const owners = new Map([
    [50, "p1"],
    [51, "p2"],
    [52, undefined],
  ]);
  assert.deepEqual(readCamo(s, owners), [
    { t: 1, player: "p1", value: 39 },
    { t: 3, player: "p2", value: 6 },
    { t: 4, player: "p1", value: 8.4 },
  ]);
});
