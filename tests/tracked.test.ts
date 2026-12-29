import test from "node:test";
import assert from "node:assert/strict";
import { advice, findings } from "../src/advice.ts";
import type { Report } from "../src/report.ts";
import { sceneOf } from "../src/scenes.ts";
import { tracked } from "../src/tracked.ts";
import { match, shell } from "./ambush.ts";

// Spotted at 20.5 s, tracked at 30 s, and hit twice more before 40 s.
const first = shell(29.5, "p6", "p1", 100);
const answer = [shell(31, "p6", "p1", 250), shell(36, "p6", "p1", 200)];
const broken = {
  ...{ t: 30, end: 34, player: "p1", module: "track" as const },
  ...{ shooter: "p6", x: 0, y: 0 },
};
/** The player drives this many metres a second until the track breaks. */
function drive(
  rest: Partial<Report> = {},
  speed = 8,
  hits = [first, ...answer],
) {
  const m = match(hits, { modules: [broken], ...rest });
  m.players[0].positions = m.players[0].positions.map((p) => ({
    ...p,
    y: Math.min(p.t, 30) * speed,
  }));
  return m;
}
const cost = (m: Report) => tracked(m, "p1", 300)?.amount;

test("driving on in plain sight until a track breaks is a mistake", () => {
  const m = drive();
  // Only what came after the track broke, not the shell that broke it.
  assert.deepEqual(tracked(m, "p1", 300), {
    t: 20.5,
    amount: 450,
    until: 36.5,
  });
  const tip = advice(m, "p1").find((f) => !f.good)!;
  assert.deepEqual([tip.kind, tip.t, tip.amount], ["tracked", 18.5, 450]);
  // It plays from the moment the tank was found until the last loss.
  const { start, end } = sceneOf(m, "p1", tip)!;
  assert.deepEqual([start, end], [18.5, 39.5]);
});
test("a long time in plain sight starts fifteen seconds before", () => {
  const spotted = [{ t: 2, player: "p1", seen: true }];
  assert.equal(tracked(drive({ spotted }), "p1", 300)!.t, 15);
});
test("of two broken tracks the costlier one counts, never the sum", () => {
  const again = { ...broken, t: 28, end: 29 };
  assert.equal(cost(drive({ modules: [again, broken] })), 550);
});
test("no fault without time to choose, a way in the open or a cost", () => {
  // It stood still, or crept.
  assert.equal(cost(drive({}, 0)), undefined);
  assert.equal(cost(drive({}, 2)), undefined);
  // Hidden, found just before, or nobody knows.
  const seen = (t: number, seen: boolean | null) => [{ t, player: "p1", seen }];
  for (const spotted of [seen(0, false), seen(27, true), seen(0, null), []])
    assert.equal(cost(drive({ spotted })), undefined);
  // Another part broke, or somebody else's track.
  for (const other of [{ module: "gun" as const }, { player: "p2" }])
    assert.equal(
      cost(drive({ modules: [{ ...broken, ...other }] })),
      undefined,
    );
  assert.equal(cost(drive({ modules: undefined })), undefined);
  // One more hit, or less than asked for.
  assert.equal(
    cost(drive({}, 8, [first, shell(31, "p6", "p1", 400)])),
    undefined,
  );
  assert.equal(tracked(drive(), "p1", 500), undefined);
  // It was rammed.
  const ram = { ...first, source: "ram" as const, fired: null };
  assert.equal(cost(drive({}, 8, [ram, ...answer])), undefined);
  // It dealt as much.
  const back = shell(32, "p1", "p6", 450);
  assert.equal(cost(drive({}, 8, [first, ...answer, back])), undefined);
  // The last tanks of a losing team have nowhere to wait.
  const deaths = ["p2", "p3"].map((victim) => ({
    ...{ t: 5, victim, killer: "p6", x: null, y: null },
  }));
  assert.equal(cost(drive({ deaths })), undefined);
});
test("what came later does not change it", () => {
  const late = shell(45, "p6", "p1", 200);
  assert.equal(cost(drive({}, 8, [first, ...answer, late])), 450);
  assert.equal(cost(drive({ outcome: "win" })), 450);
});
test("nobody can tell how long an opponent was in plain sight", () => {
  const m = drive();
  m.squadSuggestion.host = "p6";
  assert.ok(!findings(m, "p1").some((f) => f.kind === "tracked"));
});
