import { test } from "node:test";
import assert from "node:assert/strict";
import { example } from "../src/example.ts";
import type { Report } from "../src/report.ts";
import {
  armor,
  armorStory,
  firstThree,
  places,
  ranges,
  rangeStory,
  rivals,
  rivalStory,
  trades,
  tradeStory,
} from "../src/stories.ts";
import { briefOf } from "../src/brief.ts";

type Hit = NonNullable<Report["hits"]>[number];
const still = (x: number) =>
  Array.from({ length: 200 }, (_, t) => ({ t, x, y: 0 }));
// The player stands at 0 and the opponent p9 a chosen distance away.
const plain = (change: Partial<Report> = {}, away = 80): Report => {
  const m = structuredClone(example);
  for (const p of m.players)
    p.positions = still(p.id === "p1" ? 0 : p.id === "p9" ? away : 900);
  return {
    ...m,
    scoreboard: "missing",
    outcome: null,
    deaths: [],
    hits: [],
    blocked: [],
    modules: [],
    ...change,
  };
};
const hit = (mine: boolean, amount: number, away = 80, t = 50): Hit => ({
  ...example.hits![0],
  t,
  amount,
  source: "shell",
  shooter: mine ? "p1" : "p9",
  victim: mine ? "p9" : "p1",
  // Where the shell was fired.
  x: mine ? 0 : away,
  y: 0,
  heading: 0,
  side: 0,
});
const briefs = (list: Report[]) => list.map(briefOf);
const placeOf = (m: Report) => briefOf(structuredClone(m)).place;
const many = (n: number, make: () => Report) => Array.from({ length: n }, make);
const fight =
  (dealt: number, taken: number, away = 80) =>
  () =>
    plain(
      {
        hits: [1, 2].flatMap((n) => [
          hit(true, dealt, away, 50 + n),
          hit(false, taken, away, 50 + n),
        ]),
      },
      away,
    );

test("trade counts the scoreboard when there is one, and says when not", () => {
  const known = plain({ scoreboard: "present", hits: [hit(false, 500)] });
  known.players.find((p) => p.id === "p1")!.damage = 800;
  const open = plain({ hits: [hit(false, 500), hit(true, 300)] });
  const rows = trades(briefs([known, open]));
  assert.deepEqual(
    rows.map(({ dealt, taken, total }) => [dealt, taken, total]),
    [
      [0, 500, 800],
      [300, 500, null],
    ],
  );
  assert.deepEqual(tradeStory(rows), { ahead: 1, of: 2, open: true });
  assert.equal(tradeStory(rows.slice(0, 1)).open, false);
  // No hits recorded is not the same as no damage.
  assert.deepEqual(trades(briefs([plain({ hits: undefined })])), []);
});
test("range sums both sides and keeps unseen shooters apart", () => {
  const unseen = { ...hit(false, 90), shooter: null, x: null, y: null };
  const found = ranges(
    briefs([plain({ hits: [hit(true, 100), hit(false, 200), unseen] })]),
  );
  const band = found.bands.find((b) => b.from === 50)!;
  assert.deepEqual([band.dealt, band.taken, band.hits], [100, 200, 2]);
  assert.equal(found.unseen, 90);
  assert.equal(
    found.bands.reduce((n, b) => n + b.taken, 0),
    200,
  );
});
test("range speaks only with enough fights and a clear margin", () => {
  const story = (n: number, make: () => Report) =>
    rangeStory(ranges(briefs(many(n, make))))?.kind;
  assert.equal(story(3, fight(100, 160)), "costly");
  assert.equal(story(3, fight(100, 140)), "even");
  assert.equal(story(3, fight(130, 100)), "strong");
  assert.equal(story(2, fight(100, 900)), undefined);
  // Far fights say nothing about close ones.
  assert.equal(story(5, fight(100, 900, 180)), undefined);
});
test("opponents name the worst trade, and only after several matches", () => {
  const rows = rivals(briefs(many(3, fight(100, 200))));
  assert.equal(rows.length, 1);
  assert.deepEqual(
    [rows[0].dealt, rows[0].taken, rows[0].matches],
    [600, 1200, 3],
  );
  assert.equal(rivalStory(rows)?.kind, "costly");
  assert.equal(
    rivalStory(rivals(briefs(many(3, fight(100, 100)))))?.kind,
    "even",
  );
  assert.equal(rivalStory(rivals(briefs(many(2, fight(100, 900))))), undefined);
  const nameless = fight(100, 200)();
  nameless.roster!.p9.tank = null;
  assert.deepEqual(rivals(briefs([nameless])), []);
});
test("survival counts who of the own team fell first", () => {
  const team = example.players
    .filter((p) => p.team === example.players[0].team && p.id !== "p1")
    .map((p) => p.id);
  const down = (victim: string, t: number) => ({
    ...example.deaths[0],
    victim,
    t,
  });
  const second = plain({
    deaths: [down(team[0], 40), down("p9", 45), down("p1", 60)],
  });
  assert.equal(placeOf(second), 2);
  // What happens after the player fell must not change the place.
  second.deaths.push(down(team[1], 70));
  assert.equal(placeOf(second), 2);
  assert.equal(placeOf(plain({ scoreboard: "present" })), 8);
  // Still alive when the recording stopped says nothing.
  assert.equal(placeOf(plain()), null);
  assert.deepEqual(firstThree(places(briefs([second, plain()]))), {
    early: 1,
    of: 1,
    chance: 0.375,
  });
});
test("armor compares the front with the rest, for tanks that have armor", () => {
  const shell = (side: number, stopped: boolean) => ({ side, stopped });
  const met = (tank: string, list: ReturnType<typeof shell>[]) => {
    const m = plain({
      hits: list
        .filter((x) => !x.stopped)
        .map(({ side }) => ({ ...hit(false, 100), side })),
      blocked: list
        .filter((x) => x.stopped)
        .map(({ side }) => ({
          t: 50,
          victim: "p1",
          shooter: "p9",
          x: 80,
          y: 0,
          fired: 49,
          heading: 0,
          side,
        })) as Report["blocked"],
    });
    m.roster!.p1.tank = tank;
    return m;
  };
  const times = (n: number, side: number, stopped: boolean) =>
    many(n, () => shell(side, stopped) as never) as never as ReturnType<
      typeof shell
    >[];
  const heavy = met("Helio", [
    ...times(6, 10, true),
    ...times(4, -60, false),
    ...times(1, 61, true),
    ...times(9, 180, false),
  ]);
  const found = armor(briefs([heavy, met("Kestrel", times(20, 0, false))]));
  // The light tank would only blur what the armor does.
  assert.deepEqual(found.tanks, ["Helio"]);
  assert.equal(found.partial, true);
  assert.deepEqual(armorStory(found), { kind: "front", front: 0.6, rest: 0.1 });
  assert.equal(
    found.sides.reduce((n, x) => n + x.hit + x.stopped, 0),
    20,
  );
  const light = armor(briefs([met("Kestrel", times(12, 0, false))]));
  assert.deepEqual(armorStory(light), { kind: "none", of: 12 });
  assert.equal(
    armorStory(armor(briefs([met("Helio", times(9, 0, true))]))),
    undefined,
  );
  assert.equal(
    armorStory(armor(briefs([plain({ blocked: undefined })]))),
    undefined,
  );
});
test("hindsight: a later match never changes what earlier ones say", () => {
  const list = many(4, fight(100, 200));
  const early = list.slice(0, 3);
  const before = JSON.stringify([
    ranges(briefs(early)),
    rivals(briefs(early)),
    trades(briefs(early)),
  ]);
  ranges(briefs(list));
  rivals(briefs(list));
  assert.equal(
    JSON.stringify([
      ranges(briefs(early)),
      rivals(briefs(early)),
      trades(briefs(early)),
    ]),
    before,
  );
  assert.deepEqual(trades(briefs(list)).slice(0, 3), trades(briefs(early)));
});
