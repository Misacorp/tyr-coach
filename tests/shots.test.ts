import { test } from "node:test";
import assert from "node:assert/strict";
import { returnFire, shotSummary, shotView, sideOfHit } from "../src/shots.ts";
import { grouped, interactions } from "../src/interactions.ts";
import { ground } from "../src/ground.ts";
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
const dealt = (fired: number, amount = 100): Hit => ({
  t: fired + 0.4,
  victim: "p2",
  amount,
  shooter: "p1",
  x: 0,
  y: 0,
  source: "shell",
  fired,
  heading: 0,
  side: 0,
});
const taken = (t: number, side: number, amount = 100): Hit => ({
  t,
  victim: "p1",
  amount,
  shooter: "p2",
  x: 400,
  y: 0,
  source: "shell",
  fired: t - 0.4,
  heading: 180,
  side,
});
const match = (hits: Hit[], tank: "Maul" | "Fuse" = "Maul"): Report => ({
  ...example,
  map: "Test",
  durationS: 99,
  modules: [],
  blocked: [],
  health: [],
  deaths: [],
  players: [player("p1", 0, 0), player("p2", 1, 400)],
  roster: { p1: { name: "Finch", tank }, p2: { name: "Wren", tank: "Ark" } },
  squadSuggestion: { ...example.squadSuggestion, host: "p1", members: ["p1"] },
  spotted: [
    { t: 0, player: "p1", seen: false },
    { t: 20.6, player: "p1", seen: true },
    { t: 40, player: "p1", seen: false },
    { t: 60, player: "p1", seen: true },
    { t: 62, player: "p1", seen: false },
  ],
  hits: hits.sort((a, b) => a.t - b.t),
});

test("a shot stays hidden, reveals the tank or comes from a spotted one", () => {
  const m = match([]);
  assert.equal(shotView(m, "p1", 10), "hidden");
  assert.equal(shotView(m, "p1", 20), "revealed");
  assert.equal(shotView(m, "p1", 30), "spotted");
  // Spotted more than a second later is not blamed on the shot.
  assert.equal(shotView(m, "p1", 58), "hidden");
});
test("missing status or launch time never reads as hidden", () => {
  const m = match([dealt(10)]);
  assert.equal(shotView(m, "p1", null), null);
  assert.equal(shotView(m, "p2", 10), null);
  m.spotted = undefined;
  assert.equal(shotView(m, "p1", 10), null);
  assert.equal(shotSummary(m, "p1").hidden, null);
});
test("only the second after a shot can change its view", () => {
  const m = match([]);
  m.spotted = m.spotted!.filter((s) => s.t < 21);
  assert.equal(shotView(m, "p1", 20), "revealed");
  assert.equal(shotView(m, "p1", 10), "hidden");
});
test("damage while hidden leaves out revealing shots", () => {
  const m = match([dealt(10), dealt(20, 200), dealt(30, 400)]);
  const summary = shotSummary(m, "p1");
  assert.deepEqual([summary.hidden, summary.dealt], [100, 700]);
});
test("hit side splits around the hull", () => {
  assert.deepEqual([0, -45, 46, -90, 180, -135].map(sideOfHit), [
    "front",
    "front",
    "right",
    "left",
    "rear",
    "rear",
  ]);
});
test("the log keeps a revealing shot with the stretch it started", () => {
  const m = match([dealt(10), dealt(20), taken(30, 0), dealt(50)]);
  m.blocked = [
    {
      t: 35,
      victim: "p1",
      shooter: null,
      x: null,
      y: null,
      fired: null,
      heading: 0,
      side: 180,
    },
  ];
  const rows = interactions(m, "p1");
  assert.deepEqual(
    rows.map((r) => [r.view, r.side, r.blocked]),
    [
      ["hidden", "front", false],
      ["revealed", "front", false],
      [null, "front", false],
      [null, "rear", true],
      ["hidden", "front", false],
    ],
  );
  assert.deepEqual(
    grouped(m, "p1", rows).map((g) => [
      g.stretch?.start ?? null,
      g.rows.length,
    ]),
    [
      [null, 1],
      [20.6, 3],
      [null, 1],
      [60, 0],
    ],
  );
});
test("ground is good where our team deals more than it takes", () => {
  const m = match([dealt(10, 500), taken(30, 0, 100)]);
  const one = ground([m]);
  const total = one.cells.reduce((n, c) => n + c.net, 0);
  assert.equal(Math.round(total), 400);
  // Only our own end of each exchange counts, never the opponent's.
  assert.equal(
    one.cells.every((c) => c.x < 100),
    true,
  );
  const twice = ground([m, { ...m, number: 2 }]);
  assert.equal(twice.matches, 2);
  assert.equal(
    Math.round(twice.cells.reduce((n, c) => n + c.net, 0)),
    2 * Math.round(total),
  );
});
test("ground leaves out what has no place", () => {
  const m = match([taken(30, 0)]);
  m.players[0].positions = [];
  assert.deepEqual(ground([m]), { cells: [], matches: 0 });
});
test("rams and Glom are parts of the damage dealt", () => {
  const ram: Hit = {
    ...dealt(30, 300),
    source: "ram",
    fired: null,
    heading: null,
    side: null,
  };
  const glom: Hit = { ...ram, t: 35, amount: 150, source: "glom", fired: 10 };
  const all = shotSummary(match([dealt(10), ram, glom]), "p1");
  assert.deepEqual(
    [all.dealt, all.ram, all.glom, all.hidden],
    [550, 300, 150, 250],
  );
  // A charge with an unseen launch leaves the hidden share open.
  const open = shotSummary(match([{ ...glom, fired: null }]), "p1");
  assert.equal(open.hidden, null);
  const rows = interactions(match([ram]), "p1");
  assert.deepEqual(
    rows.map((r) => [r.kind, r.source, r.view]),
    [["dealt", "ram", null]],
  );
});
test("return fire is split by who could see the shot", () => {
  const m = match([
    dealt(5),
    dealt(30),
    taken(35, 0, 70),
    taken(50, 0, 500),
    dealt(95),
  ]);
  // The last hit has less than ten seconds of recording left.
  assert.deepEqual(returnFire(m, "p1"), { hidden: [0], seen: [70] });
  m.spotted = undefined;
  assert.deepEqual(returnFire(m, "p1"), { hidden: [], seen: [] });
});
