import assert from "node:assert/strict";
import { test } from "node:test";
import { briefOf } from "../src/brief.ts";
import { moveOff } from "../src/data.ts";
import { example } from "../src/example.ts";
import { mapFrame } from "../src/maps.ts";
import type { Report } from "../src/report.ts";
import { ranked, type Run, runOf, viewOf } from "../src/runs.ts";
import { spawnOf } from "../src/spawn.ts";

const frame = mapFrame("Core")!;
const host = example.squadSuggestion.host;
/** The example on Core, where its player begins at one place and time. */
function starting(y: number, t = 0): Report {
  return {
    ...example,
    map: "Core",
    players: example.players.map((p) =>
      p.id === host ? { ...p, positions: [{ t, x: frame.x, y }] } : p,
    ),
  };
}
test("a team begins in the north or in the south", () => {
  assert.equal(spawnOf(starting(frame.y - 200), host), "north");
  assert.equal(spawnOf(starting(frame.y + 200), host), "south");
  assert.equal(briefOf(starting(frame.y + 200)).from, "south");
});
test("a start that nobody recorded stays unknown", () => {
  // The recording began later, or the map or the tank is not known.
  assert.equal(spawnOf(starting(frame.y + 200, 40), host), null);
  assert.equal(spawnOf({ ...starting(0), map: "Nowhere" }, host), null);
  assert.equal(spawnOf(starting(0), "p99"), null);
});
test("a run counts from the moment when tanks can drive, to its end", () => {
  const off = moveOff(example);
  const until = (deaths: Report["deaths"], outcome: Report["outcome"]) =>
    runOf({ ...example, deaths, outcome }, briefOf(example))!;
  const t = off + 60;
  const fell = until(
    [{ t, victim: host, killer: null, x: null, y: null }],
    "loss",
  );
  assert.equal(fell.how, "fell");
  assert.equal(Math.round(fell.end), 60);
  // Nothing of what came after it.
  assert.ok(fell.track.every((p) => p.t <= fell.end));
  assert.ok(fell.hits.every((hit) => hit <= fell.end));
  const other = example.players.find((p) => p.id !== host)!.id;
  const alive = [{ t, victim: other, killer: null, x: null, y: null }];
  assert.equal(until(alive, "win").how, "survived");
  assert.equal(until(alive, "win").end, example.durationS - off);
  // Without a result nobody knows what happened after the recording.
  assert.equal(until(alive, null).how, "left");
});
const run = (
  how: Run["how"],
  outcome: Report["outcome"],
  total: number,
  end: number,
): Run => ({
  b: { ...briefOf(example), outcome, total },
  ...{ how, end, track: [], headings: [], health: [], hits: [] },
});
test("the best run survived and won, and then dealt the most", () => {
  const order = [
    run("survived", "win", 900, 200),
    run("survived", "win", 400, 300),
    run("survived", "loss", 2000, 300),
    run("fell", "win", 100, 250),
    // Leaving early is not surviving.
    run("left", null, 3000, 240),
    run("fell", "loss", 2500, 100),
  ];
  assert.deepEqual(ranked([...order].reverse()), order);
});
test("the map shows every route, and never too little around them", () => {
  const at = (x: number, y: number) => ({
    t: 0,
    x: frame.x + x,
    y: frame.y + y,
  });
  const inside = (
    view: ReturnType<typeof viewOf>,
    p: { x: number; y: number },
  ) => [view.x(p.x), view.y(p.y)].every((n) => n >= 0 && n <= 800);
  const full = viewOf("Core", [
    { ...run("fell", null, 0, 1), track: [at(-300, -300), at(300, 300)] },
  ]);
  assert.ok(inside(full, at(-300, -300)) && inside(full, at(300, 300)));
  const small = { ...run("fell", null, 0, 1), track: [at(200, 200)] };
  const close = viewOf("Core", [small]);
  assert.ok(inside(close, at(200, 200)));
  assert.ok(close.scale <= full.scale * 2.51);
});
