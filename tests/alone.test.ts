import { test } from "node:test";
import assert from "node:assert/strict";
import { advice, findings } from "../src/advice.ts";
import { alone, contact, flanked, strayed } from "../src/alone.ts";
import { example } from "../src/example.ts";
import type { Report } from "../src/report.ts";
import { frameOf, sceneOf } from "../src/scenes.ts";

type Hit = NonNullable<Report["hits"]>[number];
const shell = (
  t: number,
  victim: string,
  shooter: string,
  amount = 300,
): Hit => ({
  t,
  victim,
  shooter,
  amount,
  x: 0,
  y: 0,
  source: "shell",
  fired: t - 0.4,
  heading: null,
  side: null,
});
const cost = [shell(60, "p1", "p6"), shell(64, "p1", "p6")];
// Everybody leaves the start at second 10 and arrives 20 seconds later. The
// player goes up, four teammates go right. The opponent is first seen at 40,
// next to where the player went.
const match = (hits: Hit[], way = [0, 300], found = 50): Report => {
  const goals = [way, [300, 0], [310, 0], [320, 0], [330, 0], [0, 400]];
  const drive = (x: number, y: number) =>
    Array.from({ length: 100 }, (_, t) => {
      const part = Math.min(1, Math.max(0, (t - 10) / 20));
      return { t, x: x * part, y: y * part };
    });
  return {
    ...example,
    durationS: 99,
    modules: [],
    blocked: [],
    missed: [],
    deaths: [],
    teamHealth: [],
    outcome: null,
    spotted: [{ t: found, player: "p1", seen: true }],
    health: goals.map((_, i) => ({ t: 0, player: "p" + (i + 1), hp: 1000 })),
    players: goals.map(([x, y], i) => ({
      id: "p" + (i + 1),
      team: i < 5 ? 0 : 1,
      tank: null,
      damage: null,
      positions: drive(x, y).filter((p) => i < 5 || p.t >= 40),
    })),
    roster: Object.fromEntries(
      goals.map((_, i) => ["p" + (i + 1), { name: "N" + i, tank: "Fuse" }]),
    ),
    squadSuggestion: { ...example.squadSuggestion, host: "p1" },
    hits,
  };
};
const kinds = (m: Report) => findings(m, "p1").map((f) => f.kind);
const times = (m: Report) => alone(m, "p1").map((h) => h.t);

test("fighting alone needs a known opponent near and four teammates", () => {
  assert.deepEqual(times(match(cost)), [60, 64]);
  // With a teammate near, or with every opponent far away, it cost nothing.
  assert.deepEqual(times(match(cost, [300, 60])), []);
  const far = match(cost);
  far.players[5].positions = far.players[5].positions.map((p) => ({
    ...p,
    y: 510,
  }));
  assert.deepEqual(times(far), []);
  // Seen only afterwards, so nobody could have known.
  const late = match(cost);
  late.players[5].positions = late.players[5].positions.filter((p) => p.t > 64);
  assert.deepEqual(times(late), []);
  const lost = match(cost);
  lost.deaths = [{ t: 5, victim: "p2", killer: "p6", x: null, y: null }];
  assert.deepEqual(times(lost), []);
  const unknown = match(cost);
  unknown.players[1].positions = [];
  assert.deepEqual(times(unknown), []);
});
test("the hit that destroys a lone tank counts too", () => {
  const m = match(cost);
  m.deaths = [{ t: 64, victim: "p1", killer: "p6", x: null, y: null }];
  assert.deepEqual(times(m), [60, 64]);
});
test("a tank that took another way than its team hears of that choice", () => {
  const m = match(cost);
  assert.equal(contact(m, 0), 39);
  assert.equal(Math.round(strayed(m, "p1")!.gap), 424);
  assert.deepEqual(kinds(m).slice(0, 1), ["flank"]);
  const tip = advice(m, "p1").find((f) => !f.good)!;
  assert.deepEqual([tip.t, tip.amount, tip.of], [37, 600, 424]);
  // It plays from the choice until what came of it.
  const { start, end } = sceneOf(m, "p1", tip)!;
  assert.deepEqual([start, end], [37, 67]);
  // The small map holds the whole team, or nobody sees the other way.
  assert.deepEqual(frameOf(m, sceneOf(m, "p1", tip)!), {
    x: 165,
    y: 150,
    reach: 165,
  });
});
test("a way with the team, or one that worked, is no mistake", () => {
  assert.equal(strayed(match(cost, [280, 170]), "p1"), undefined);
  // Still at the start.
  assert.equal(strayed(match(cost, [0, 20]), "p1"), undefined);
  // A scout that nobody found.
  const hidden = match(cost);
  hidden.spotted = [];
  assert.equal(flanked(hidden, "p1"), undefined);
  assert.ok(!kinds(hidden).includes("flank"));
  // Found long after the opening.
  assert.equal(flanked(match(cost, undefined, 120), "p1"), undefined);
  // It dealt as much as it took.
  const even = match([...cost, shell(62, "p6", "p1", 600)]);
  assert.equal(flanked(even, "p1"), undefined);
  // It spotted for the team.
  const eyes = match(cost);
  eyes.players[0].assist = 1000;
  assert.ok(!kinds(eyes).includes("flank"));
  // One small loss is not worth a tip.
  assert.ok(!kinds(match([shell(60, "p1", "p6")])).includes("flank"));
});
test("the choice is judged by what was known before the first contact", () => {
  // Teammates that come afterwards change nothing about the choice.
  const m = match(cost);
  const before = strayed(m, "p1");
  for (const p of m.players.slice(1, 5))
    p.positions = p.positions.map((q) =>
      q.t > 45 ? { ...q, x: 0, y: 300 } : q,
    );
  assert.deepEqual(strayed(m, "p1"), before);
  // But then it did not fight alone.
  assert.ok(!kinds(m).includes("flank"));
  const unknown = match(cost);
  unknown.players[1].positions = unknown.players[1].positions.filter(
    (p) => p.t < 30,
  );
  assert.equal(strayed(unknown, "p1"), undefined);
  // The recording began in the middle of a fight.
  const late = match(cost);
  late.players[5].positions = [{ t: 5, x: 0, y: 400 }];
  assert.equal(contact(late, 0), undefined);
  // Opponents are only in the recording while we see them.
  assert.ok(!findings(match(cost), "p6").some((f) => f.kind === "flank"));
});
