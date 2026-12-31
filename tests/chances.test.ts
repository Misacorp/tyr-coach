import { test } from "node:test";
import assert from "node:assert/strict";
import { chancesOf, span } from "../src/chances.ts";
import type { Bush } from "../src/hides.ts";

const bush = (starts: number, ...visits: Bush["visits"]): Bush => ({
  ...{ x: 0, y: 0, share: 1, matches: 1, squad: 0, starts, visits },
});
const near = (a: number, b: number) =>
  assert.ok(Math.abs(a - b) < 0.01, a + "");

test("the graph is the share of starts with somebody there", () => {
  const { total, tanks, weights, peak, busy } = chancesOf(
    bush(
      4,
      { match: 0, from: 30, to: 90, tank: "Kestrel" },
      { match: 1, from: 30, to: 90, tank: "Maul" },
    ),
  );
  assert.equal(total.length, span + 1);
  near(total[60], 0.5);
  near(peak, 0.5);
  near(total[0], 0);
  near(total[span], 0);
  // Half the peak at the edges, because a stop is spread over some seconds.
  near(total[30], 0.28);
  assert.ok(Math.abs(busy[0] - 30) <= 1 && Math.abs(busy[1] - 89) <= 1);
  near(tanks.find((x) => x.tank === "Maul")!.row[60], 0.25);
  // The weights stand on each other, so together they are the whole.
  for (const t of [20, 60, 88])
    near(
      weights.reduce((sum, { row }) => sum + row[t], 0),
      total[t],
    );
  assert.deepEqual(
    weights.map(({ row }) => Math.round(100 * row[60])),
    [25, 0, 25],
  );
});
test("two tanks of one match are one start, and one tank counts once", () => {
  const { total, tanks } = chancesOf(
    bush(
      2,
      { match: 0, from: 20, to: 100, tank: "Fuse" },
      { match: 0, from: 20, to: 100, tank: "Ark" },
      { match: 1, from: 20, to: 100, tank: "Fuse" },
      { match: 1, from: 20, to: 100, tank: "Fuse" },
    ),
  );
  near(total[60], 1);
  assert.equal(tanks[0].tank, "Fuse");
  near(tanks[0].row[60], 0.75);
});
test("a tank without a name and a stop after the graph add nothing", () => {
  const { total, tanks, peak } = chancesOf(
    bush(
      1,
      { match: 0, from: 20, to: 100, tank: null },
      { match: 0, from: span + 60, to: span + 90, tank: "Ark" },
    ),
  );
  assert.deepEqual(tanks, []);
  assert.equal(peak, 0);
  assert.ok(total.every((n) => n === 0));
});
