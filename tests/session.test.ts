import assert from "node:assert/strict";
import { test } from "node:test";
import { type Brief, briefOf } from "../src/brief.ts";
import { example } from "../src/example.ts";
import { seenBy } from "../src/merge.ts";
import type { Report } from "../src/report.ts";
import {
  awardsOf,
  type Highlight,
  bestOf,
  isOver,
  proofsOf,
  scoresOf,
  sessionOf,
} from "../src/session.ts";
import { momentOf } from "../src/scenes.ts";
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
test("the best moment needs two of them, close in time", () => {
  const burst = (...hits: ReturnType<typeof hit>[]) =>
    squadOf(match({ hits, deaths: [loss(35, "p9", "p2")] }))!.burst;
  assert.equal(burst(hit(10, "p1", "p9", 900), hit(12, "p3", "p9")), null);
  assert.equal(burst(hit(10, "p1", "p9"), hit(31, "p2", "p9")), null);
  const early = [hit(10, "p1", "p9"), hit(29, "p2", "p9")];
  assert.deepEqual(burst(...early), {
    t: 10,
    amount: 200,
    destroyed: 0,
    by: "Finch",
  });
  // A better one later. A stranger adds nothing to it.
  const best = burst(...early, hit(30, "p3", "p9"), hit(35, "p2", "p10", 150));
  assert.deepEqual(best, { t: 10, amount: 200, destroyed: 0, by: "Finch" });
  const later = burst(...early, hit(33, "p1", "p9"), hit(35, "p2", "p10", 150));
  assert.deepEqual(later, { t: 29, amount: 350, destroyed: 1, by: "Rowan" });
  // The map follows whoever did the most, and stays inside the match.
  const m = match({});
  assert.deepEqual(momentOf(m, later!), {
    kind: "squad",
    good: true,
    id: "p2",
    start: 27,
    end: 50,
  });
  assert.equal(momentOf(m, { ...later!, t: 1 }).start, 0);
  assert.equal(momentOf(m, { ...later!, t: m.durationS }).end, m.durationS);
});
test("hitting back counts soon after, and only at whoever hit", () => {
  const { Finch, Rowan } = mates(
    match({
      hits: [
        hit(10, "p9", "p1"),
        hit(19, "p2", "p9"),
        // Too late, before it, another opponent, and a stranger.
        hit(40, "p9", "p1"),
        hit(51, "p2", "p9"),
        hit(60, "p2", "p10"),
        hit(61, "p10", "p1"),
        hit(80, "p9", "p1"),
        hit(81, "p2", "p10"),
        hit(82, "p3", "p9"),
        // A tank that hits itself or a teammate is nobody to hit back at.
        hit(90, "p3", "p1"),
      ].sort((a, b) => a.t - b.t),
    }),
  );
  assert.deepEqual([Finch.struck, Finch.backed], [4, { Rowan: 1 }]);
  assert.deepEqual([Rowan.struck, Rowan.backed], [0, {}]);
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
  struck: 0,
  backed: {},
  ...change,
});
/** One match of 5 minutes, that began this many minutes after eight. */
const at = (minute: number, list?: Mate[], whole = true): Brief => ({
  ...briefOf(example),
  number: minute + 1,
  played: new Date(Date.UTC(2026, 0, 1, 20, minute)).toISOString().slice(0, 19),
  durationS: 300,
  squad: list ? { whole, opened: null, burst: null, mates: list } : null,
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
  const session = (n: number, make: (i: number) => Mate[], whole = true) =>
    scoresOf(
      Array.from({ length: n }, (_, i) => at(10 * i, make(i), whole)),
    ).highlights.map((h) => [h.kind, h.who?.name, h.amount, h.of]);
  const falls = (i: number) => [
    mate("Ann", { fell: 100, alone: 0 }),
    mate("Bob", { fell: i % 4 ? 50 : 150 }),
  ];
  // Too few matches, then enough.
  assert.deepEqual(session(3, falls), []);
  assert.deepEqual(session(8, falls), [
    ["first", "Bob", 6, 8],
    ["last", "Ann", 6, 8],
  ]);
  // Half of the time is what chance gives to two players.
  const even = (i: number) => [
    mate("Ann", { fell: 100 }),
    mate("Bob", { fell: i % 2 ? 50 : 150 }),
  ];
  assert.deepEqual(session(8, even), []);
  // Who is left is unknown when the recording stopped.
  const one = () => [mate("Ann"), mate("Bob", { fell: 50 })];
  assert.deepEqual(session(4, one, false), [["first", "Bob", 4, 4]]);
  const strong = () => [
    mate("Ann", { assist: 900, followed: 150, shared: 400 }),
    mate("Bob", { assist: 300, blocked: 100, finished: ["Ann"] }),
  ];
  assert.deepEqual(session(4, strong).sort(), [
    ["eyes", "Ann", 900, 4],
    ["finish", "Bob", 4, 4],
    ["focus", undefined, 40, 4],
    ["followed", "Ann", 150, 4],
  ]);
});
test("a friend has somebody's back more often than by chance", () => {
  const backs = (struck: number, times: number, n = 3) =>
    scoresOf(
      Array.from({ length: n }, (_, i) =>
        at(10 * i, [
          mate("Ann", { struck, backed: { Bob: times } }),
          mate("Bob"),
        ]),
      ),
    ).highlights.map((h) => [
      h.kind,
      h.who?.name,
      h.whom?.name,
      h.amount,
      h.of,
    ]);
  assert.deepEqual(backs(10, 2), [["back", "Bob", "Ann", 6, 30]]);
  // As often as anybody nearby, too few of them, and too few matches.
  assert.deepEqual(backs(20, 2), []);
  assert.deepEqual(backs(4, 1), []);
  assert.deepEqual(backs(10, 5, 2), []);
});
test("a session has one best moment, and an end", () => {
  const burst = (amount: number) => ({ t: 9, amount, destroyed: 0, by: "Ann" });
  const played = (minute: number, amount?: number) => {
    const b = at(minute, [mate("Ann"), mate("Bob")]);
    return {
      ...b,
      squad: { ...b.squad!, burst: amount ? burst(amount) : null },
    };
  };
  const list = [played(20), played(10, 700), played(0, 500), at(30)];
  assert.equal(bestOf(list)?.b.number, 11);
  assert.equal(bestOf([played(0), at(9)]), undefined);
  // The last match ended after five minutes, and twenty more may pass.
  const last = at(30);
  const start = Date.parse(last.played!);
  assert.equal(isOver([last], start + 24 * 60_000), false);
  assert.equal(isOver([last], start + 26 * 60_000), true);
  assert.equal(isOver([{ ...last, played: undefined }], start), false);
});
test("each friend is known for one thing, and falling first comes last", () => {
  const one = (kind: Highlight["kind"], name?: string): Highlight => ({
    kind,
    who: name ? { name, you: false } : null,
    amount: 3,
    of: 4,
  });
  const { given, others } = awardsOf([
    one("first", "Ann"),
    one("eyes", "Bob"),
    one("wall", "Ann"),
    one("focus"),
    one("first", "Cy"),
  ]);
  assert.deepEqual(
    given.map((h) => [h.who!.name, h.kind]),
    [
      ["Bob", "eyes"],
      ["Ann", "wall"],
      ["Cy", "first"],
    ],
  );
  assert.deepEqual(
    others.map((h) => h.kind),
    ["first", "focus"],
  );
});
test("the most damage is worth a card, but not a line below the scores", () => {
  const deal = (ann: number, bob: number, n = 3) =>
    scoresOf(
      Array.from({ length: n }, (_, i) =>
        at(10 * i, [
          mate("Ann", { damage: ann, fell: 60 }),
          mate("Bob", { damage: bob, fell: 90 }),
        ]),
      ),
    ).highlights;
  const kinds = (list: Highlight[]) => list.map((h) => [h.kind, h.who?.name]);
  // Ann also falls first each time, and is not known for that.
  const { given, others } = awardsOf(deal(2000, 1000));
  assert.deepEqual(kinds(given).sort(), [
    ["damage", "Ann"],
    ["last", "Bob"],
  ]);
  assert.deepEqual(kinds(others), [["first", "Ann"]]);
  assert.equal(given.find((h) => h.kind === "damage")!.amount, 2000);
  // Whoever has another card needs no line about it.
  const both = awardsOf([
    { kind: "eyes", who: { name: "Ann", you: false }, amount: 1, of: 3 },
    { kind: "damage", who: { name: "Ann", you: false }, amount: 1, of: 3 },
  ]);
  assert.deepEqual([kinds(both.given), both.others], [[["eyes", "Ann"]], []]);
  // Nearly the same, too little, and too few matches.
  for (const list of [deal(1200, 1000), deal(900, 100), deal(2000, 1000, 2)])
    assert.ok(!list.some((h) => h.kind === "damage"));
});
test("a card shows the match where a friend did the most of it", () => {
  const on = (minute: number, map: string, ann: Partial<Mate>, bob = {}) => ({
    ...at(minute, [mate("Ann", ann), mate("Bob", { fell: 50, ...bob })]),
    map,
  });
  const who = { name: "Ann", you: false };
  const whom = { name: "Bob", you: false };
  const list = [
    on(0, "Glade", { damage: 900, tank: "Ark", fell: 9, assist: null }),
    on(10, "Fields", { damage: 2000, tank: "Maul", finished: ["Bob"] }),
    on(20, "Scorch", { damage: 2000, tank: "Pyre" }, { backed: { Ann: 9 } }),
    on(30, "Core", { damage: 100, tank: null, alone: 5, blocked: 70 }),
    on(40, "Ruins", { damage: null, finished: ["Cy"] }, { backed: { Ann: 2 } }),
  ];
  const proof = (kind: Highlight["kind"], x?: Highlight["whom"]) => {
    const h: Highlight = { kind, who, whom: x, amount: 1, of: 1 };
    const found = proofsOf(list, [h]).get(kind);
    return found && [found.map, found.tank];
  };
  // The later one of two that are the same, in any order of the list.
  assert.deepEqual(proof("damage"), ["Scorch", "Pyre"]);
  list.reverse();
  assert.deepEqual(proof("damage"), ["Scorch", "Pyre"]);
  assert.deepEqual(proof("first"), ["Glade", "Ark"]);
  assert.deepEqual(proof("last"), ["Core", null]);
  assert.deepEqual(proof("wall"), ["Core", null]);
  assert.deepEqual(proof("finish", whom), ["Fields", "Maul"]);
  assert.deepEqual(proof("back", whom), ["Scorch", "Pyre"]);
  // Nothing that shows it, a match alone, and nobody in particular.
  assert.equal(proof("eyes"), undefined);
  assert.equal(proof("opened"), undefined);
  const one = (kind: Highlight["kind"], whom?: Highlight["whom"]) => ({
    ...{ kind, who, whom, amount: 1, of: 1 },
  });
  assert.equal(proofsOf([at(50)], [one("eyes")]).size, 0);
  assert.equal(proofsOf(list, [{ ...one("focus"), who: null }]).size, 0);
  // Two cards would show Scorch. Only one of them has another match as good.
  const both = proofsOf(list, [one("damage"), one("back", whom)]);
  assert.deepEqual(both.get("damage"), { map: "Fields", tank: "Maul" });
  assert.deepEqual(both.get("back"), { map: "Scorch", tank: "Pyre" });
});
