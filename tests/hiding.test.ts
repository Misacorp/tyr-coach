import { test } from "node:test";
import assert from "node:assert/strict";
import { advice, findings } from "../src/advice.ts";
import { example } from "../src/example.ts";
import { gaveAway } from "../src/hiding.ts";
import type { Report } from "../src/report.ts";

type Hit = NonNullable<Report["hits"]>[number];
const shell = (
  fired: number,
  shooter: string,
  victim: string,
  amount: number,
): Hit => ({
  t: fired + 0.5,
  victim,
  amount,
  shooter,
  x: 0,
  y: 0,
  source: "shell",
  fired,
  heading: null,
  side: null,
});
const shot = shell(20, "p1", "p6", 100);
const answer = [shell(22, "p6", "p1", 250), shell(26, "p6", "p1", 150)];
// The player hides beside four teammates, 150 m from the only opponent, and is
// spotted half a second after the shot.
const match = (hits: Hit[], rest: Partial<Report> = {}, far = 150): Report => {
  const xs = [0, -20, -40, -60, -80, far];
  return {
    ...example,
    durationS: 99,
    modules: [],
    blocked: [],
    missed: [],
    deaths: [],
    teamHealth: [],
    outcome: null,
    spotted: [
      { t: 0, player: "p1", seen: false },
      { t: 20.5, player: "p1", seen: true },
    ],
    health: xs.map((_, i) => ({ t: 0, player: "p" + (i + 1), hp: 1000 })),
    players: xs.map((x, i) => ({
      id: "p" + (i + 1),
      team: i < 5 ? 0 : 1,
      tank: null,
      damage: null,
      positions: Array.from({ length: 100 }, (_, t) => ({ t, x, y: 0 })),
    })),
    roster: Object.fromEntries(
      xs.map((_, i) => ["p" + (i + 1), { name: "N" + i, tank: "Fuse" }]),
    ),
    squadSuggestion: { ...example.squadSuggestion, host: "p1" },
    hits,
    ...rest,
  };
};
const cost = (m: Report) => gaveAway(m, "p1", 300)?.amount;

test("a shot from hiding that got the tank hit is a mistake", () => {
  const m = match([shot, ...answer]);
  assert.deepEqual(gaveAway(m, "p1", 300), { t: 20, amount: 400, until: 26.5 });
  const tip = advice(m, "p1").find((f) => !f.good)!;
  assert.deepEqual(
    [tip.kind, tip.t, tip.amount, tip.of],
    ["revealed", 18, 400, 1000],
  );
});
test("a shell that hit nothing gives a tank away as well", () => {
  const missed = [
    { t: 21, shooter: "p1", x: 0, y: 0, fired: 20, endX: 90, endY: 0 },
  ];
  assert.equal(cost(match(answer, { missed })), 400);
  assert.equal(cost(match(answer)), undefined);
});
test("only what followed that one shot counts", () => {
  const other = [shell(15, "p6", "p1", 200), shell(32, "p6", "p1", 200)];
  assert.equal(cost(match([other[0], shot, ...answer, other[1]])), 400);
  // Of two such shots the costlier one, never the sum.
  const spotted = [
    { t: 0, player: "p1", seen: false },
    { t: 20.5, player: "p1", seen: true },
    { t: 45, player: "p1", seen: false },
    { t: 60.5, player: "p1", seen: true },
  ];
  const second = [
    shell(60, "p1", "p6", 100),
    shell(63, "p6", "p1", 250),
    shell(67, "p6", "p1", 250),
  ];
  assert.equal(cost(match([shot, ...answer, ...second], { spotted })), 500);
});
test("no fault without a warning, a cost or a choice", () => {
  const hits = [shot, ...answer];
  // Too far away for the shot to matter much.
  assert.equal(cost(match(hits, {}, 250)), undefined);
  // It stayed hidden, was seen before, or nobody knows.
  const seen = (seen: boolean | null) => [{ t: 0, player: "p1", seen }];
  for (const spotted of [seen(false), seen(true), seen(null), []])
    assert.equal(cost(match(hits, { spotted })), undefined);
  // It dealt as much as it took.
  assert.equal(cost(match([shell(20, "p1", "p6", 400), ...answer])), undefined);
  // The opponent was only seen afterwards, so nobody knew of it.
  const late = match(hits);
  late.players[5].positions = late.players[5].positions.filter((p) => p.t > 20);
  assert.equal(cost(late), undefined);
  // The last tanks of a losing team cannot choose their fights.
  const lost = ["p2", "p3"].map((victim) => ({
    t: 5,
    victim,
    killer: "p6",
    x: null,
    y: null,
  }));
  assert.equal(cost(match(hits, { deaths: lost })), undefined);
  // Opponents are only in the recording while we see them.
  const other = match(hits);
  other.squadSuggestion.host = "p6";
  assert.ok(!findings(other, "p1").some((f) => f.kind === "revealed"));
});
