import { test } from "node:test";
import assert from "node:assert/strict";
import { brokenAt, interactions, linked } from "../src/interactions.ts";
import { magnify, steer } from "../src/camera.ts";
import { example } from "../src/example.ts";
import type { Report } from "../src/report.ts";

const still = (x: number) =>
  Array.from({ length: 100 }, (_, t) => ({ t, x, y: 0 }));
const player = (id: string, team: number, x: number) => ({
  id,
  team,
  tank: null,
  damage: null,
  positions: still(x),
});
type Hit = NonNullable<Report["hits"]>[number];
const hit = (t: number, victim: string, more: Partial<Hit> = {}): Hit => ({
  t,
  victim,
  amount: 100,
  shooter: null,
  x: null,
  y: null,
  source: null,
  ...more,
});
const from = (shooter: string, x: number): Partial<Hit> => ({
  shooter,
  x,
  y: 0,
  source: "shell",
});
const match = (): Report => ({
  ...example,
  map: "Test",
  durationS: 99,
  modules: [],
  blocked: [],
  players: [player("p1", 0, 0), player("p2", 1, 300), player("p3", 1, 90)],
  squadSuggestion: { ...example.squadSuggestion, host: "p1", members: ["p1"] },
  deaths: [{ t: 60, victim: "p2", killer: "p1", x: null, y: null }],
  hits: [
    hit(10, "p1", from("p2", 300)),
    hit(20, "p1", { amount: 20, source: "fire" }),
    hit(21, "p1", { amount: 20, source: "fire" }),
    hit(22, "p1", { amount: 20, source: "fire" }),
    hit(40, "p2", from("p1", 0)),
    hit(60, "p2"),
    hit(70, "p1", from("p3", 90)),
  ],
});

test("interactions show both directions and merge a burn", () => {
  const rows = interactions(match(), "p1");
  assert.deepEqual(
    rows.map((r) => [r.t, r.kind, r.other, r.amount, r.source, r.lethal]),
    [
      [10, "taken", "p2", 100, "shell", false],
      [20, "taken", null, 60, "fire", false],
      [40, "dealt", "p2", 100, "shell", false],
      [60, "dealt", "p2", 100, null, true],
      [70, "taken", "p3", 100, "shell", false],
    ],
  );
  assert.equal(rows[0].range, 300);
});
test("only a recorded opposing killer can name a final hit", () => {
  const m = match();
  m.deaths[0].killer = null;
  assert.equal(interactions(m, "p1").length, 4);
  m.deaths[0].killer = "p3";
  assert.equal(interactions(m, "p3").length, 1);
  assert.equal(interactions(m, "p2").at(-1)!.other, null);
});
test("tanks are linked only while they trade", () => {
  assert.deepEqual(linked(match(), "p1", 40, 0.25, 1.6), ["p2"]);
  assert.deepEqual(linked(match(), "p1", 45, 0.25, 1.6), []);
});
const broke = (
  t: number,
  player: string,
  module: "track" | "gun",
  shooter: string | null = null,
) => ({
  t,
  end: t + 5,
  player,
  module,
  shooter,
  x: shooter ? 0 : null,
  y: shooter ? 0 : null,
});
test("a broken part joins its hit, or stands alone without health loss", () => {
  const m = match();
  m.modules = [
    broke(10.05, "p1", "track", "p2"),
    broke(30, "p2", "track", "p1"),
    broke(30, "p2", "gun", "p1"),
    broke(50, "p3", "track"),
  ];
  const rows = interactions(m, "p1");
  assert.deepEqual(
    rows
      .filter((r) => r.modules.length)
      .map((r) => [r.t, r.kind, r.other, r.amount, r.modules, r.range]),
    [
      [10, "taken", "p2", 100, ["track"], 300],
      [30, "dealt", "p2", 0, ["track", "gun"], 300],
    ],
  );
  assert.equal(
    interactions(match(), "p1").every((r) => !r.modules.length),
    true,
  );
});
test("a part is broken only until it is repaired, never before", () => {
  const m = { ...match(), modules: [broke(10, "p1", "track")] };
  assert.deepEqual(brokenAt(m, "p1", 9.9), []);
  assert.deepEqual(brokenAt(m, "p1", 10), ["track"]);
  assert.deepEqual(brokenAt(m, "p1", 15), []);
  assert.deepEqual(brokenAt(m, "p2", 12), []);
  assert.deepEqual(brokenAt(match(), "p1", 12), []);
});
test("the map view stays inside the map at every zoom", () => {
  assert.deepEqual(steer({ x: 0, y: 900 }, 1), { x: 400, y: 400 });
  assert.deepEqual(steer({ x: 0, y: 900 }, 4), { x: 100, y: 700 });
  const same = (n: number) => n;
  const view = magnify({ scale: 1, x: same, y: same }, 2, { x: 200, y: 300 });
  assert.deepEqual([view.x(200), view.y(300), view.x(250)], [400, 400, 500]);
  assert.equal(view.scale, 2);
});
