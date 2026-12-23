import { test } from "node:test";
import assert from "node:assert/strict";
import { compareHealth, deathPoint, reviewWindow } from "../src/review.ts";
import type { Match } from "../src/analysis.ts";

const match: Match = {
  version: 1,
  build: 1,
  map: "test",
  durationS: 65,
  players: [0, 1].map((team) => ({
    team,
    id: String(team),
    tank: null,
    damage: null,
    positions: [
      { t: 30, x: 1, y: 2 },
      { t: 31, x: 10, y: 12 },
    ],
  })),
  teamHealth: [
    { team: 0, t: 1, hp: 100 },
    { team: 1, t: 2, hp: 90 },
    { team: 0, t: 24, hp: 65 },
    { team: 1, t: 30, hp: 95 },
    { team: 0, t: 50, hp: 0 },
  ],
  deaths: [{ victim: "1", killer: null, t: 30.3, x: null, y: null }],
};

test("relative net health includes gains and keeps deaths separate", () => {
  const w = reviewWindow(match, 0)!;
  assert.equal(w.relativeLoss, 40);
  assert.equal(w.ours.deaths, 0);
  assert.equal(w.theirs.deaths, 1);
  assert.equal(w.theirs.netLoss, -5);
  assert.equal(reviewWindow(match, 1), undefined);
});
test("no comparison without both pools and valid times", () => {
  assert.equal(compareHealth(match, 0, 1, 30), undefined);
  assert.equal(compareHealth(match, 0, 20, 66), undefined);
  assert.equal(reviewWindow({ ...match, teamHealth: [] }, 0), undefined);
});
test("later changes do not change a fixed interval", () => {
  const early = compareHealth(match, 0, 2, 30);
  assert.deepEqual(
    early,
    compareHealth(
      { ...match, teamHealth: match.teamHealth.slice(0, -1), deaths: [] },
      0,
      2,
      30,
    ),
  );
});
test("death markers label fresh prior observations and reject stale ones", () => {
  const d = match.deaths[0];
  assert.deepEqual(deathPoint(match, d), {
    source: "last-observed",
    t: 30,
    x: 1,
    y: 2,
  });
  assert.equal(deathPoint(match, { ...d, t: 33 }), undefined);
  assert.equal(deathPoint(match, { ...d, x: 0, y: 0 })?.source, "event");
});
import { projection, trail } from "../src/data.ts";
import { example } from "../src/example.ts";
test("movement trails break at missing spans and large jumps, and exclude future samples", () => {
  const path = trail(
    [
      { t: 1, x: 0, y: 0 },
      { t: 2, x: 2, y: 4 },
      { t: 2.5, x: 200, y: 40 },
      { t: 6, x: 201, y: 41 },
      { t: 7, x: 202, y: 41 },
    ],
    6,
    projection(example),
    6,
  );
  assert.equal(path.replace(/[^ML]/g, ""), "MLMM");
});
