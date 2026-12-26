import { test } from "node:test";
import assert from "node:assert/strict";
import { hitRange, spottedAt } from "../src/exposure.ts";
import type { Match } from "../src/analysis.ts";

const still = (x: number) =>
  Array.from({ length: 100 }, (_, t) => ({ t, x, y: 0 }));
const player = (id: string, team: number, x: number) => ({
  id,
  team,
  tank: null,
  damage: null,
  positions: still(x),
});
const hit = (t: number, victim: string, shooter: string | null, x = 0) => ({
  t,
  victim,
  amount: 100,
  shooter,
  x: shooter ? x : null,
  y: shooter ? 0 : null,
});
const match = (): Match => ({
  version: 1,
  build: 0,
  map: "Test",
  durationS: 99,
  players: [player("p1", 0, 0), player("p2", 1, 300)],
  teamHealth: [],
  deaths: [{ t: 60, victim: "p1", killer: "p2", x: null, y: null }],
  spotted: [
    { t: 0, player: "p1", seen: false },
    { t: 10, player: "p1", seen: true },
    { t: 20, player: "p1", seen: false },
    { t: 50, player: "p1", seen: true },
    { t: 70, player: "p1", seen: false },
  ],
  hits: [
    hit(9.8, "p1", "p2", 300),
    hit(15, "p2", "p1"),
    hit(30, "p1", null),
    hit(40, "p2", "p1"),
    hit(60, "p1", "p2", 300),
  ],
});

test("missing or unclear status is not unspotted", () => {
  const m = match();
  assert.equal(spottedAt(m, "p1", 5), false);
  assert.equal(spottedAt(m, "p1", 12), true);
  assert.equal(spottedAt(m, "p2", 12), null);
  m.spotted![1].seen = null;
  assert.equal(spottedAt(m, "p1", 12), null);
  delete m.spotted;
  assert.equal(spottedAt(m, "p1", 12), null);
});
test("range needs a launch point and a fresh target position", () => {
  const m = match();
  assert.equal(hitRange(m, m.hits![0]), 300);
  assert.equal(hitRange(m, m.hits![2]), undefined);
  m.players[0].positions = [];
  assert.equal(hitRange(m, m.hits![0]), undefined);
});
