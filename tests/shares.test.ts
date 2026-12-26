import { test } from "node:test";
import assert from "node:assert/strict";
import { endingOf } from "../src/ending.ts";
import { example } from "../src/example.ts";
import { sharesOf } from "../src/shares.ts";
import { shotSummary } from "../src/shots.ts";
import type { Report } from "../src/report.ts";

type Hit = NonNullable<Report["hits"]>[number];
const hit = (
  victim: string,
  shooter: string | null,
  amount: number,
  source: Hit["source"] = "shell",
): Hit => ({ t: 10, victim, shooter, amount, source, x: null, y: null });
const m: Report = {
  ...example,
  hits: [
    hit("p9", "p1", 100),
    hit("p10", "p1", 250),
    hit("p9", "p1", 90, "ram"),
    hit("p1", "p9", 80),
    hit("p1", null, 20, "fire"),
    hit("p1", null, 20, "fire"),
    hit("p1", null, 60, null),
    hit("p2", "p9", 500),
  ],
};

test("the shares name each tank once, and a cause where no tank is known", () => {
  assert.deepEqual(
    sharesOf(m, "p1", "dealt").map((x) => [x.other, x.amount]),
    [
      ["p10", 250],
      ["p9", 190],
    ],
  );
  assert.deepEqual(
    sharesOf(m, "p1", "taken").map((x) => [x.other ?? x.cause, x.amount]),
    [
      ["p9", 80],
      ["unknown", 60],
      ["fire", 40],
    ],
  );
  assert.deepEqual(sharesOf({ ...m, hits: undefined }, "p1", "taken"), []);
});
test("the shares add up to the totals of the summary", () => {
  for (const { id } of example.players)
    for (const kind of ["dealt", "taken"] as const)
      assert.equal(
        sharesOf(example, id, kind).reduce((n, x) => n + x.amount, 0),
        shotSummary(example, id)[kind],
      );
});
test("an end that could go either way is not worth a guess", () => {
  const left = (standing: "ahead" | "even") =>
    endingOf({ outcome: null, standing });
  assert.equal(left("ahead").guess, "Likely win");
  assert.equal(left("even").guess, undefined);
  assert.equal(left("even").title, "Left early");
  assert.equal(left("even").left, true);
  assert.equal(endingOf({ outcome: "win", standing: null }).left, undefined);
});
