import { test } from "node:test";
import assert from "node:assert/strict";
import { advice } from "../src/advice.ts";
import { example } from "../src/example.ts";
import { momentsOf } from "../src/moments.ts";
import { between, shared } from "../src/pincer.ts";
import type { Report } from "../src/report.ts";
import { gunsAt, sceneOf } from "../src/scenes.ts";

type Hit = NonNullable<Report["hits"]>[number];
const shell = (
  t: number,
  victim: string,
  shooter: string,
  [x, y]: number[],
  amount = 300,
): Hit => ({
  t,
  victim,
  shooter,
  amount,
  x,
  y,
  source: "shell",
  fired: t - 0.4,
  heading: null,
  side: null,
});
// The player p1 stands in the middle of four teammates. One opponent is to the
// right and one below, and both point at the player from second 20 on.
const match = (hits: Hit[], aims = 20): Report => {
  const at = [
    [0, 0],
    [-20, 0],
    [-40, 0],
    [-60, 0],
    [-80, 0],
    [150, 0],
    [0, 150],
  ];
  const guns = [180, -90];
  return {
    ...example,
    durationS: 99,
    modules: [],
    blocked: [],
    deaths: [],
    teamHealth: [],
    spotted: [],
    outcome: null,
    health: at.map((_, i) => ({ t: 0, player: "p" + (i + 1), hp: 1000 })),
    players: at.map(([x, y], i) => ({
      id: "p" + (i + 1),
      team: i < 5 ? 0 : 1,
      tank: null,
      damage: null,
      positions: Array.from({ length: 100 }, (_, t) => ({ t, x, y })),
      headings:
        i < 5
          ? []
          : [
              { t: 0, hull: 0, gun: guns[i - 5] + 90 },
              { t: aims, hull: 0, gun: guns[i - 5] },
            ],
    })),
    roster: Object.fromEntries(
      at.map((_, i) => ["p" + (i + 1), { name: "N" + i, tank: "Fuse" }]),
    ),
    squadSuggestion: { ...example.squadSuggestion, host: "p1" },
    hits,
  };
};
const right = [150, 0],
  below = [0, 150];
const pair = [shell(30, "p1", "p6", right), shell(34, "p1", "p7", below)];
const told = (m: Report) => between(m, "p1", 300).map((c) => [c.t, c.amount]);

test("guns on two sides are a warning before their shells", () => {
  const m = match(pair);
  assert.deepEqual(told(m), [[20, 600]]);
  const tip = advice(m, "p1").find((f) => !f.good)!;
  assert.deepEqual(
    [tip.kind, tip.t, tip.amount, tip.of, tip.guns],
    ["between", 20, 600, 2, ["p6", "p7"]],
  );
  const scene = sceneOf(m, "p1", tip)!;
  assert.deepEqual([scene.start, scene.end], [20, 37]);
  assert.deepEqual(gunsAt(scene, 22), ["p6", "p7"]);
  assert.equal(gunsAt(scene, 27), undefined);
  assert.deepEqual(
    momentsOf(m).map((x) => [x.tone, x.title]),
    [["better", "Two sides had their guns on you"]],
  );
});
test("no warning without two sides, time to act or a choice", () => {
  // Both on one side.
  const same = match(pair);
  same.players[6].positions = same.players[6].positions.map((p) => ({
    ...p,
    x: 150,
    y: 40,
  }));
  same.players[6].headings = [{ t: 0, hull: 0, gun: 195 }];
  assert.deepEqual(told(same), []);
  // The guns came two seconds before the first shell, so only one shell counts.
  assert.deepEqual(told(match(pair, 28)), []);
  // A hit just before makes it a fight that goes on.
  const hot = match([shell(21, "p1", "p6", right, 10), ...pair]);
  assert.deepEqual(told(hot), []);
  // One of the last tanks.
  const last = match(pair);
  last.deaths = ["p2", "p3"].map((victim) => ({
    t: 5,
    victim,
    killer: "p6",
    x: null,
    y: null,
  }));
  assert.deepEqual(told(last), []);
  // All of the damage came from somebody else.
  const other = match(
    pair.map((h) => ({ ...h, shooter: null, x: null, y: null, heading: 45 })),
  );
  assert.deepEqual(told(other), []);
});
test("only what the team saw at that moment is a warning", () => {
  const hidden = match(pair);
  hidden.spotted = [{ t: 0, player: "p7", seen: false }];
  assert.deepEqual(told(hidden), []);
  const unknown = match(pair);
  unknown.players[6].positions = unknown.players[6].positions.filter(
    (p) => p.t >= 34,
  );
  assert.deepEqual(told(unknown), []);
  const old = match(pair);
  for (const p of old.players) delete p.headings;
  assert.deepEqual(told(old), []);
  assert.deepEqual(between({ ...old, hits: undefined }, "p1", 300), []);
  // What happens later changes nothing before it.
  const early = match(pair);
  early.players[5].headings!.push({ t: 40, hull: 0, gun: 0 });
  assert.deepEqual(told(early), [[20, 600]]);
});
test("a team crossfire needs a teammate on another side, and a fallen tank", () => {
  const mine = (t: number, victim = "p6") => shell(t, victim, "p1", [0, 0]);
  const mate = (t: number, victim = "p6", from = [150, 90]) =>
    shell(t, victim, "p2", from);
  const twice = [mine(10), mate(14), mine(50, "p7"), mate(52, "p7", [90, 150])];
  const m = match(twice);
  assert.deepEqual(
    shared(m, "p1").map((x) => [x.victim, x.t, x.fell]),
    [
      ["p6", 10, false],
      ["p7", 50, false],
    ],
  );
  const kinds = () => advice(m, "p1").map((f) => [f.kind, f.amount, f.of]);
  assert.deepEqual(kinds(), []);
  m.deaths = [{ t: 60, victim: "p7", killer: "p2", x: null, y: null }];
  assert.deepEqual(kinds(), [["pincer", 2, 1]]);
  assert.equal(advice(m, "p1")[0].t, 48);
  // Too late, from the same side, or without a known place.
  assert.deepEqual(shared(match([mine(10), mate(19)]), "p1"), []);
  assert.deepEqual(shared(match([mine(10), mate(14, "p6", [0, 9])]), "p1"), []);
  const blind = { ...mate(14), x: null, y: null };
  assert.deepEqual(shared(match([mine(10), blind]), "p1"), []);
});
