import assert from "node:assert/strict";
import { test } from "node:test";
import { type Brief, briefOf } from "../src/brief.ts";
import { example } from "../src/example.ts";
import { seenBy } from "../src/merge.ts";
import type { Report } from "../src/report.ts";
import {
  type Award,
  awardsOf,
  type Highlight,
  bestOf,
  cardsOf,
  proofsOf,
  scoresOf,
  sessionOf,
} from "../src/session.ts";
import { frameOf, momentOf } from "../src/scenes.ts";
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
  const first = { t: 10, lasts: 19, amount: 200, destroyed: 0, by: "Finch" };
  assert.deepEqual(burst(...early), first);
  // A better one later. A stranger adds nothing to it.
  const best = burst(...early, hit(30, "p3", "p9"), hit(35, "p2", "p10", 150));
  assert.deepEqual(best, first);
  const last = [hit(33, "p1", "p9"), hit(35, "p2", "p10", 150)];
  const later = burst(...early, ...last);
  assert.deepEqual(later, {
    ...{ t: 29, lasts: 6, amount: 350, destroyed: 1, by: "Rowan" },
  });
  // It plays until just after the last hit, and stays inside the match.
  const m = match({ hits: [...early, hit(30, "p3", "p9"), ...last] });
  const scene = momentOf(m, later!);
  assert.deepEqual(scene, {
    kind: "squad",
    good: true,
    id: "p2",
    by: ["p1", "p2"],
    start: 27,
    end: 38,
  });
  assert.equal(momentOf(m, { ...later!, t: 1 }).start, 0);
  assert.equal(momentOf(m, { ...later!, t: m.durationS }).end, m.durationS);
  // Every hit that the title counts is on the map, whoever dealt it.
  const { x, y, reach } = frameOf(m, scene)!;
  for (const h of m.hits!.filter((h) => h.t >= 29 && h.shooter !== "p3")) {
    const { positions } = m.players.find((p) => p.id === h.victim)!;
    const target = positions.findLast((p) => p.t <= h.t)!;
    for (const point of [target, { x: h.x!, y: h.y! }])
      assert.ok(
        Math.max(Math.abs(point.x - x), Math.abs(point.y - y)) <= reach + 1e-9,
      );
  }
  assert.equal(frameOf(m, { ...scene, by: undefined }), undefined);
  assert.equal(frameOf(m, { ...scene, by: ["p5"] }), undefined);
});
test("healing counts what was given to others, and what came back", () => {
  const health = [400, 1000, 700, 900, 1300, 1200, 0, 500].map((hp, t) => ({
    t,
    player: "p1",
    hp,
  }));
  const heal = { t: 3, player: "p1", healer: "p2", amount: 200 };
  const { Finch, Rowan } = mates(match({ health, heals: [heal] }));
  assert.deepEqual([Finch.healed, Rowan.healed], [0, 200]);
  // Neither the start, nor a higher maximum, nor a new tank is healing. The
  // rise from 900 to 1300 passes the old maximum of 1000.
  assert.deepEqual([Finch.regained, Rowan.regained], [300, 0]);
  // An old report does not know who healed.
  assert.equal(mates(match({ health })).Rowan.healed, null);
});
test("the way of a tank counts, but not its trembling or an error", () => {
  const way = (...places: [number, number][]) => {
    const players = example.players.map((p) =>
      p.id === "p1"
        ? { ...p, positions: places.map(([x, y], t) => ({ t, x, y, z: 0 })) }
        : p,
    );
    return mates(match({ players })).Finch.driven;
  };
  assert.equal(way(), 0);
  // Forth and back is a way too.
  assert.equal(way([0, 0], [30, 40], [30, 0], [0, 0]), 120);
  assert.equal(way([5, 5], [5.4, 5], [5, 5.4], [5.3, 5.2]), 0);
  // Slow steps add up.
  assert.equal(way([0, 0], [0.6, 0], [1.2, 0], [1.8, 0], [2.4, 0]), 2);
  // An Alecto dashes 24 meters at once. Nothing jumps 300.
  assert.equal(way([0, 0], [24, 0], [324, 0], [334, 0]), 34);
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
  healed: 0,
  regained: 0,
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
  squad: list
    ? { whole, opened: null, openedAt: null, burst: null, mates: list }
    : null,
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
test("healing does not make somebody the eyes of the squad", () => {
  const kinds = (healer: Partial<Mate>, assist = 0) =>
    scoresOf(
      [0, 10, 20, 30].map((t) =>
        at(t, [mate("Ann", healer), mate("Bob", { assist })]),
      ),
    )
      .highlights.filter((h) => h.kind === "eyes")
      .map((h) => [h.who?.name, h.amount]);
  const card = (healer: Partial<Mate>) =>
    cardsOf(at(0, [mate("Ann", healer), mate("Bob")]))
      .filter(({ award }) => award.kind === "eyes")
      .map(({ award, proof }) => [award.who?.name, proof.amount]);
  // All of it was healing, or most of it.
  assert.deepEqual(kinds({ assist: 900, healed: 900 }), []);
  assert.deepEqual(card({ assist: 900, healed: 900 }), []);
  assert.deepEqual(kinds({ assist: 900, healed: 500 }, 600), [["Bob", 600]]);
  // What is left is spotting.
  assert.deepEqual(kinds({ assist: 1900, healed: 500 }), [["Ann", 1400]]);
  assert.deepEqual(card({ assist: 1900, healed: 100 }), [["Ann", 1800]]);
  // An older report does not say who healed. Only a Valor can have.
  const old = { assist: 900, healed: null };
  assert.deepEqual(kinds({ ...old, tank: "Valor" }), []);
  assert.deepEqual(card({ ...old, tank: "Valor" }), []);
  assert.deepEqual(kinds({ ...old, tank: "Maul" }), [["Ann", 900]]);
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
test("a session has one best moment", () => {
  const burst = (amount: number) => ({
    t: 9,
    lasts: 5,
    amount,
    destroyed: 0,
    by: "Ann",
  });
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
});
const one = (
  kind: Highlight["kind"],
  name?: string,
  change: Partial<Highlight> = {},
) => ({
  ...{ kind, who: name ? { name, you: false } : null },
  ...{ amount: 3, of: 4, lift: 2 },
  ...change,
});
test("each friend gets one card, and only for something good", () => {
  const cards = (...list: Highlight[]) => {
    const { given, others } = awardsOf(list);
    return [
      given.map((h) => h.who!.name + " " + h.kind),
      others.map((h) => (h.who ? h.who.name + " " : "") + h.kind),
    ];
  };
  assert.deepEqual(
    cards(
      one("first", "Ann"),
      one("eyes", "Bob"),
      one("wall", "Ann"),
      one("focus"),
      one("first", "Cy"),
      one("regained", "Cy"),
      one("last", "Bob"),
    ),
    [
      ["Bob eyes", "Ann wall"],
      ["Ann first", "focus", "Cy first", "Cy regained", "Bob last"],
    ],
  );
  // A small lead is enough for a card, and not for a line. The table shows the
  // most damage already.
  assert.deepEqual(
    cards(
      one("eyes", "Ann"),
      one("damage", "Ann"),
      one("wall", "Bob", { lift: 1.1 }),
      one("medic", "Bob", { lift: 1.05 }),
    ),
    [["Ann eyes", "Bob wall"], []],
  );
});
test("the highest average gets the card, however many matches it was", () => {
  const play = (list: Record<string, number | null>[], key = "blocked") =>
    scoresOf(
      list.map((row, i) =>
        at(
          10 * i,
          Object.entries(row).map(([name, value]) =>
            mate(name, { [key]: value }),
          ),
        ),
      ),
    )
      .highlights.filter((h) =>
        ["wall", "medic", "regained", "driven"].includes(h.kind),
      )
      .map((h) => [h.kind, h.who?.name, h.amount, h.of, h.best]);
  const times = <T>(n: number, x: T) => Array.from({ length: n }, () => x);
  // Matches without a scoreboard do not count, not even as zero.
  assert.deepEqual(
    play([
      ...times(3, { Ann: 500, Bob: 100 }),
      { Ann: 900, Bob: 100 },
      { Ann: null, Bob: null },
    ]),
    [["wall", "Ann", 600, 4, 900]],
  );
  // Ann has the highest sum. Bob came late.
  assert.deepEqual(
    play([
      ...times(9, { Ann: 400, Cy: 0 }),
      ...times(3, { Ann: 400, Bob: 700, Cy: 0 }),
    ]),
    [["wall", "Bob", 700, 3, 700]],
  );
  // A small lead counts too, but the same is no lead.
  assert.equal(play(times(4, { Ann: 500, Bob: 450 }))[0][1], "Ann");
  assert.deepEqual(play(times(4, { Ann: 500, Bob: 500 })), []);
  // Too little, too few matches, and nobody to compare with.
  assert.deepEqual(play(times(3, { Ann: 150, Bob: 0 })), []);
  assert.deepEqual(play(times(2, { Ann: 900, Bob: 0 })), []);
  assert.deepEqual(play(times(4, { Ann: 900 })), []);
  const heals = times(3, { Ann: 540, Bob: 0 });
  assert.deepEqual(play(heals, "healed"), [["medic", "Ann", 540, 3, 540]]);
  assert.deepEqual(play(heals, "regained")[0][0], "regained");
  assert.deepEqual(play(times(3, { Ann: 2000, Bob: 1500 }), "driven"), [
    ["driven", "Ann", 2000, 3, 2000],
  ]);
  // Old matches do not say who healed.
  assert.deepEqual(play(times(3, { Ann: null, Bob: null }), "healed"), []);
});
test("a card shows the match where a friend did the most of it", () => {
  const on = (minute: number, map: string, ann: Partial<Mate>, bob = {}) => ({
    ...at(minute, [mate("Ann", ann), mate("Bob", { fell: 50, ...bob })]),
    map,
  });
  const whom = { name: "Bob", you: false };
  const list = [
    on(0, "Glade", { damage: 900, tank: "Ark", fell: 9, assist: null }),
    on(10, "Fields", { damage: 2000, tank: "Maul", finished: ["Bob"] }),
    on(
      20,
      "Scorch",
      { damage: 2000, tank: "Pyre" },
      { struck: 12, backed: { Ann: 9 } },
    ),
    on(30, "Core", {
      damage: 100,
      tank: null,
      alone: 5,
      blocked: 70,
      driven: 1500,
    }),
    on(40, "Ruins", { damage: null, finished: ["Cy"] }, { backed: { Ann: 2 } }),
  ];
  const award = (kind: Award["kind"], whom?: Highlight["whom"]) =>
    one(kind, "Ann", { whom }) as Award;
  const proof = (kind: Award["kind"], x?: Highlight["whom"]) => {
    const found = proofsOf(list, [award(kind, x)]).get(kind);
    return found && [found.map, found.tank, found.amount];
  };
  // The later one of two that are the same, in any order of the list.
  assert.deepEqual(proof("damage"), ["Scorch", "Pyre", 2000]);
  list.reverse();
  assert.deepEqual(proof("damage"), ["Scorch", "Pyre", 2000]);
  assert.deepEqual(proof("last"), ["Core", null, 5]);
  assert.deepEqual(proof("wall"), ["Core", null, 70]);
  assert.deepEqual(proof("driven"), ["Core", null, 1500]);
  assert.deepEqual(proof("finish", whom), ["Fields", "Maul", 1]);
  assert.deepEqual(proof("back", whom), ["Scorch", "Pyre", 9]);
  // Nothing that shows it, a match alone, and nobody in particular.
  assert.equal(proof("eyes"), undefined);
  assert.equal(proof("opened"), undefined);
  assert.equal(proofsOf([at(50)], [award("eyes")]).size, 0);
  // Two cards would show Scorch. Only one of them has another match as good.
  const both = proofsOf(list, [award("damage"), award("back", whom)]);
  assert.deepEqual(both.get("damage"), {
    ...{ number: 11, map: "Fields", tank: "Maul", amount: 2000, at: 0 },
  });
  assert.deepEqual(both.get("back"), {
    ...{ number: 21, map: "Scorch", tank: "Pyre", amount: 9, at: 0 },
  });
  // The earliest first hit is the best one, and the replay begins before it.
  const opening = [50, 38, 60].map((openedAt, i) => {
    const b = at(10 * i, [mate("Ann"), mate("Bob")]);
    return { ...b, squad: { ...b.squad!, opened: "Ann", openedAt } };
  });
  const first = proofsOf(opening, [award("opened")]).get("opened")!;
  assert.deepEqual([first.number, first.amount, first.at], [11, 38, 35]);
});

test("a match deals its own cards, for what one did and the others did not", () => {
  const deal = (list: Mate[], opened: string | null = null) => {
    const b = at(0, list);
    const squad = { ...b.squad!, opened, openedAt: opened ? 49 : null };
    return cardsOf({ ...b, squad }).map(({ award, proof }) =>
      [award.who!.name, award.kind, award.whom?.name, proof.amount]
        .filter((x) => x !== undefined)
        .join(" "),
    );
  };
  assert.deepEqual(cardsOf(at(0)), []);
  // Nothing apart from what everybody did.
  assert.deepEqual(deal([mate("Ann"), mate("Bob")]), []);
  // A clear lead is needed, and an amount that is worth telling.
  const wall = (ann: number, bob: number) =>
    deal([mate("Ann", { blocked: ann }), mate("Bob", { blocked: bob })]);
  assert.deepEqual(wall(500, 100), ["Ann wall 500"]);
  assert.deepEqual(wall(500, 450), []);
  assert.deepEqual(wall(190, 0), []);
  // Without a scoreboard those numbers are unknown, and nobody has a card.
  const unknown = { damage: null, assist: null, blocked: null };
  assert.deepEqual(deal([mate("Ann", unknown), mate("Bob", unknown)]), []);
  // One card each, with the largest lead first. The first hit is for whoever
  // has nothing better.
  const list = [
    mate("Ann", { assist: 900, blocked: 300, struck: 7 }),
    mate("Bob", { healed: 754, backed: { Cy: 3 } }),
    mate("Cy", { backed: { Ann: 1 } }),
  ];
  assert.deepEqual(deal(list, "Cy"), [
    "Bob medic 754",
    "Ann eyes 900",
    "Cy back Bob 3",
  ]);
  assert.deepEqual(deal([mate("Ann"), mate("Bob")], "Bob"), ["Bob opened 49"]);
  assert.deepEqual(deal(list, "Ann")[1], "Ann eyes 900");
  // Friends in one place drove as far. Older briefs do not know it.
  const drive = (ann: number, bob?: number) =>
    deal([mate("Ann", { driven: ann }), mate("Bob", { driven: bob })]);
  assert.deepEqual(drive(3404, 1200), ["Ann driven 3404"]);
  assert.deepEqual(drive(2100, 1900), []);
  assert.deepEqual(drive(900, 100), []);
  assert.deepEqual(deal([mate("Ann"), mate("Bob")]), []);
  // One tank is no pattern, two are.
  const finish = (...finished: string[]) =>
    deal([mate("Ann", { finished }), mate("Bob")]);
  assert.deepEqual(finish("Bob"), []);
  assert.deepEqual(finish("Bob", "Bob"), ["Ann finish Bob 2"]);
});
