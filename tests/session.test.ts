import assert from "node:assert/strict";
import { test } from "node:test";
import { type Brief, briefOf } from "../src/brief.ts";
import { example } from "../src/example.ts";
import { seenBy } from "../src/merge.ts";
import type { Report } from "../src/report.ts";
import { scoresOf, sessionOf } from "../src/session.ts";
import { type Mate, squadOf } from "../src/squad.ts";

/** Finch and Rowan against Flint and Dawn. */
const match = (change: Partial<Report>): Report => ({
  ...example,
  hits: [],
  blocked: [],
  modules: [],
  deaths: [],
  ...change,
});
const [plain] = example.hits!;
const hit = (t: number, shooter: string, victim: string, amount = 100) => ({
  ...plain,
  t,
  fired: t - 0.5,
  shooter,
  victim,
  amount,
});
const loss = (t: number, victim: string, killer: string | null = null) => ({
  t,
  victim,
  killer,
  x: null,
  y: null,
});
const track = (t: number, player: string, shooter: string) => ({
  t,
  end: t + 5,
  player,
  module: "track" as const,
  shooter,
  x: 0,
  y: 0,
});
const mates = (m: Report) =>
  Object.fromEntries(squadOf(m)!.mates.map((x) => [x.name, x]));

test("a player alone has no squad", () => {
  const { squadSuggestion } = example;
  const alone = { ...squadSuggestion, members: ["p1"] };
  assert.equal(squadOf({ ...example, squadSuggestion: alone }), null);
  assert.equal(squadOf({ ...example, hits: undefined }), null);
  // Somebody else in the match sees nothing about the squad, a member does.
  assert.equal(squadOf(seenBy(example, "p5")), null);
  assert.deepEqual(
    squadOf(seenBy(example, "p2"))!.mates.map((x) => [x.name, x.you]),
    [
      ["Finch", false],
      ["Rowan", true],
    ],
  );
});
test("damage counts as shared, followed or alone only when it is", () => {
  const { Finch, Rowan } = mates(
    match({
      hits: [
        hit(10, "p1", "p9"),
        // Within ten seconds on the same tank, which cannot move.
        hit(14, "p2", "p9", 200),
        // Too late, and another tank.
        hit(40, "p2", "p9", 50),
        hit(41, "p1", "p10", 30),
        // After Rowan fell.
        hit(90, "p1", "p10", 70),
        // Somebody outside the squad.
        hit(15, "p3", "p9", 500),
      ],
      modules: [track(10, "p9", "p1"), track(39, "p9", "p3")],
      deaths: [loss(80, "p2")],
    }),
  );
  assert.deepEqual([Finch.dealt, Finch.shared, Finch.alone], [200, 100, 70]);
  assert.deepEqual([Rowan.dealt, Rowan.shared, Rowan.alone], [250, 200, 0]);
  assert.deepEqual([Finch.followed, Rowan.followed], [200, 0]);
  assert.deepEqual([Finch.fell, Rowan.fell], [null, 80]);
});
test("a tank is finished for whoever did most of the damage", () => {
  const finished = (first: string, amount = 300) =>
    mates(
      match({
        hits: [hit(10, first, "p9", amount), hit(20, "p1", "p9", 100)],
        deaths: [loss(20, "p9", "p1")],
      }),
    ).Finch.finished;
  assert.deepEqual(finished("p2"), ["Rowan"]);
  // Their own tank, and one that a stranger wore down.
  assert.deepEqual(finished("p2", 50), []);
  assert.deepEqual(finished("p3"), []);
});
test("nobody is called alive after a recording stopped early", () => {
  const left = { scoreboard: "missing", outcome: null } as const;
  assert.equal(squadOf(match({}))!.whole, true);
  assert.equal(
    squadOf(match({ ...left, deaths: [loss(9, "p1")] }))!.whole,
    false,
  );
  const both = [loss(9, "p1"), loss(12, "p2")];
  assert.equal(squadOf(match({ ...left, deaths: both }))!.whole, true);
  const [mate] = squadOf(match(left))!.mates;
  assert.deepEqual(
    [mate.damage, mate.assist, mate.blocked],
    [null, null, null],
  );
});

const mate = (name: string, change: Partial<Mate> = {}): Mate => ({
  name,
  you: name === "Ann",
  tank: null,
  damage: 1000,
  assist: 0,
  blocked: 0,
  fell: null,
  dealt: 500,
  shared: 0,
  alone: 0,
  followed: 0,
  finished: [],
  ...change,
});
/** One match of 5 minutes, that began this many minutes after eight. */
const at = (minute: number, list?: Mate[], whole = true): Brief => ({
  ...briefOf(example),
  number: minute + 1,
  played: new Date(Date.UTC(2026, 0, 1, 20, minute)).toISOString().slice(0, 19),
  durationS: 300,
  squad: list ? { whole, opened: null, mates: list } : null,
});
test("a session ends with a long break", () => {
  const list = [at(0), at(10), at(35), at(61), at(70)];
  const minutes = (minute: number) =>
    sessionOf(list, at(minute)).map((b) => b.number - 1);
  // From the end of one match to the beginning of the next one.
  assert.deepEqual(minutes(0), [35, 10, 0]);
  assert.deepEqual(minutes(35), [35, 10, 0]);
  assert.deepEqual(minutes(70), [70, 61]);
  // Without a date it stands alone.
  const undated = { ...at(5), played: undefined };
  assert.deepEqual(sessionOf([...list, undated], undated), [undated]);
});
test("who joins late is not behind", () => {
  const ann = (damage: number | null) => mate("Ann", { damage });
  const { scores, matches } = scoresOf([
    at(0),
    at(10, [ann(1000), mate("Bob", { damage: 900, fell: 9 })]),
    at(20, [ann(2000), mate("Bob", { damage: 900, fell: 9 })]),
    at(30, [ann(null), mate("Cy", { damage: null, fell: 3 })], false),
    at(40, [ann(1200), mate("Cy", { damage: 3000 })]),
  ]);
  assert.equal(matches, 4);
  assert.deepEqual(
    scores.map((x) => [x.name, x.matches, x.damage, x.survived, x.ends]),
    [
      ["Cy", 2, 3000, 1, 1],
      ["Ann", 4, 1400, 3, 3],
      ["Bob", 2, 900, 0, 2],
    ],
  );
});
test("something stands out only when it is no chance", () => {
  const evening = (n: number, make: (i: number) => Mate[], whole = true) =>
    scoresOf(
      Array.from({ length: n }, (_, i) => at(10 * i, make(i), whole)),
    ).highlights.map((h) => [h.kind, h.who?.name, h.amount, h.of]);
  const falls = (i: number) => [
    mate("Ann", { fell: 100, alone: 0 }),
    mate("Bob", { fell: i % 4 ? 50 : 150 }),
  ];
  // Too few matches, then enough.
  assert.deepEqual(evening(3, falls), []);
  assert.deepEqual(evening(8, falls), [
    ["first", "Bob", 6, 8],
    ["last", "Ann", 6, 8],
  ]);
  // Half of the time is what chance gives to two players.
  const even = (i: number) => [
    mate("Ann", { fell: 100 }),
    mate("Bob", { fell: i % 2 ? 50 : 150 }),
  ];
  assert.deepEqual(evening(8, even), []);
  // Who is left is unknown when the recording stopped.
  const one = () => [mate("Ann"), mate("Bob", { fell: 50 })];
  assert.deepEqual(evening(4, one, false), [["first", "Bob", 4, 4]]);
  const strong = () => [
    mate("Ann", { assist: 900, followed: 150, shared: 400 }),
    mate("Bob", { assist: 300, blocked: 100, finished: ["Ann"] }),
  ];
  assert.deepEqual(evening(4, strong).sort(), [
    ["eyes", "Ann", 900, 4],
    ["finish", "Bob", 4, 4],
    ["focus", undefined, 40, 4],
    ["followed", "Ann", 150, 4],
  ]);
});
