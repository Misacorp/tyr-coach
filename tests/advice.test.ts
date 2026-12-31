import { test } from "node:test";
import assert from "node:assert/strict";
import {
  advice,
  crossfire,
  findings,
  outnumbered,
  sideShown,
  turned,
  unshared,
} from "../src/advice.ts";
import { blockedDamage, shellsAt } from "../src/received.ts";
import { example } from "../src/example.ts";
import type { Report } from "../src/report.ts";
import type { Tank } from "../src/tanks.ts";

type Hit = NonNullable<Report["hits"]>[number];
const still = (x: number) =>
  Array.from({ length: 100 }, (_, t) => ({ t, x, y: 0 }));
const hit = (
  t: number,
  heading: number,
  side: number,
  amount = 200,
  shooter: string | null = "p6",
): Hit => ({
  t,
  victim: "p1",
  amount,
  shooter,
  x: shooter ? 400 : null,
  y: shooter ? 0 : null,
  source: "shell",
  fired: shooter ? t - 0.4 : null,
  heading,
  side,
});
// Five on our side at the given places, one opponent, 1000 health.
const match = (
  hits: Hit[],
  tank: Tank = "Maul",
  mates = [50, 60, 70, 80],
): Report => {
  const xs = [0, ...mates, 400];
  return {
    ...example,
    durationS: 99,
    modules: [],
    blocked: [],
    deaths: [],
    spotted: [{ t: 0, player: "p1", seen: true }],
    health: [{ t: 0, player: "p1", hp: 1000 }],
    players: xs.map((x, i) => ({
      id: "p" + (i + 1),
      team: i === 5 ? 1 : 0,
      tank: null,
      damage: null,
      positions: still(x),
    })),
    roster: Object.fromEntries(
      xs.map((_, i) => ["p" + (i + 1), { name: "N" + i, tank }]),
    ),
    squadSuggestion: { ...example.squadSuggestion, host: "p1" },
    hits: hits.sort((a, b) => a.t - b.t),
  };
};
const kinds = (m: Report) => findings(m, "p1").map((f) => f.kind);

test("side damage alone is never a fault", () => {
  // Shells that bounce off the front cost nothing, so all damage is on the side.
  const m = match([hit(10, 90, 90), hit(40, 90, 90), hit(70, -90, -90)]);
  assert.deepEqual(kinds(m), []);
});
test("a side left open needs a warning from the same direction", () => {
  const twice = [hit(10, 90, 90), hit(15, 95, 95, 400)];
  const m = match(twice);
  assert.deepEqual(
    sideShown(m, "p1", shellsAt(m, "p1")).map((h) => h.t),
    [15],
  );
  const thrice = match([...twice, hit(20, 90, 90)]);
  assert.deepEqual(kinds(thrice), ["side"]);
  assert.deepEqual(kinds(match(thrice.hits!, "Fuse")), []);
  thrice.modules = [
    {
      t: 10,
      end: 30,
      player: "p1",
      module: "track",
      shooter: null,
      x: null,
      y: null,
    },
  ];
  assert.deepEqual(kinds(thrice), []);
});
test("crossfire needs two directions close in time", () => {
  const two = match([hit(10, 0, 0), hit(14, 90, 90)]);
  assert.deepEqual(kinds(two), ["crossfire"]);
  assert.equal(advice(two, "p1")[0].t, 8);
  assert.deepEqual(kinds(match([hit(10, 0, 0), hit(14, 30, 30)])), []);
  assert.deepEqual(kinds(match([hit(10, 0, 0), hit(17, 90, 90)])), []);
  // The tank had left the first place when the second shell came.
  const away = match([hit(10, 0, 0), hit(14, 90, 90)]);
  away.players[0].positions = away.players[0].positions.map((p) =>
    p.t > 12 ? { ...p, x: 45 } : p,
  );
  assert.deepEqual(kinds(away), []);
  // The last tanks of a losing team cannot choose their fights.
  const last = match([hit(10, 0, 0), hit(14, 90, 90)]);
  last.deaths = [
    { t: 5, victim: "p2", killer: "p6", x: null, y: null },
    { t: 5, victim: "p3", killer: "p6", x: null, y: null },
  ];
  assert.deepEqual(kinds(last), []);
  // Directions on both sides of 180 degrees are neighbours.
  assert.deepEqual(kinds(match([hit(10, 175, 0), hit(14, -175, 0)])), []);
  // A blocked shell still shows a second direction, but has no cost.
  const m = match([hit(10, 0, 0)]);
  m.blocked = [
    {
      t: 12,
      victim: "p1",
      shooter: null,
      x: null,
      y: null,
      fired: null,
      heading: 90,
      side: 90,
    },
  ];
  assert.equal(crossfire(m, "p1", shellsAt(m, "p1")).length, 2);
});
test("unseen shooters only count for the team that recorded", () => {
  const hits = [hit(10, 0, 0, 200, null), hit(12, 0, 0, 200, null)];
  assert.deepEqual(kinds(match(hits)), ["unseen"]);
  const other = match(hits);
  other.squadSuggestion.host = "p6";
  assert.deepEqual(kinds(other), []);
});
test("a shell from where an opponent was just seen is no surprise", () => {
  // Heading 180 comes from the right, where the opponent stands.
  const hits = [hit(40, 180, 0, 200, null), hit(44, 180, 0, 200, null)];
  const seen = (from: number, until: number, list = hits) => {
    const m = match(list);
    const rival = m.players[5];
    rival.positions = rival.positions.filter(
      (p) => p.t >= from && p.t <= until,
    );
    return kinds(m);
  };
  assert.deepEqual(seen(0, 25), []);
  // Seen too long ago, only afterwards, or in another direction.
  assert.deepEqual(seen(0, 15), ["unseen"]);
  assert.deepEqual(seen(45, 99), ["unseen"]);
  const other = hits.map((h) => ({ ...h, heading: 170 }));
  assert.deepEqual(seen(0, 99, other), ["unseen"]);
  // A tank that had fallen by then fired nothing.
  const m = match(hits);
  m.deaths = [{ t: 30, victim: "p6", killer: "p1", x: null, y: null }];
  assert.deepEqual(kinds(m), ["unseen"]);
});
test("a narrow angle is praise for an armored tank, blocked or not", () => {
  const m = match([
    hit(10, 10, 10, 50),
    hit(30, 50, 50, 50),
    hit(60, 0, 0, 50),
  ]);
  assert.deepEqual(kinds(m), []);
  m.blocked = [
    {
      t: 80,
      victim: "p1",
      shooter: null,
      x: null,
      y: null,
      fired: null,
      heading: 0,
      side: -20,
    },
  ];
  assert.deepEqual(
    advice(m, "p1").map((f) => [f.kind, f.good, f.amount, f.of]),
    [["front", true, 4, 4]],
  );
});
test("damage from hiding, trades and spotting are praised", () => {
  const dealt = (t: number, amount: number): Hit => ({
    ...hit(t, 0, 0, amount, "p1"),
    victim: "p6",
  });
  const m = match([dealt(10, 500), dealt(40, 600)]);
  assert.deepEqual(kinds(m), ["trade"]);
  m.spotted = [{ t: 0, player: "p1", seen: false }];
  assert.deepEqual(kinds(m), ["hidden", "trade"]);
  m.spotted = [];
  assert.deepEqual(kinds(m), ["trade"]);
  m.players[0].assist = 1500;
  assert.equal(advice(m, "p1")[0].kind, "spotting");
  // The game counts healing as assist, but nobody spotted anything with it.
  const heal = (amount: number) => [
    { t: 5, player: "p2", healer: "p1", amount },
  ];
  const told = (amount: number) =>
    advice({ ...m, heals: heal(amount) }, "p1").find(
      (f) => f.kind === "spotting",
    );
  assert.equal(told(100)?.amount, 1400);
  assert.equal(told(1400), undefined);
});
test("a trade shows the scoreboard's damage, but recorded hits decide", () => {
  const trade = (recorded: number, scoreboard: Report["scoreboard"]) => {
    const m = match([{ ...hit(10, 0, 0, recorded, "p1"), victim: "p6" }]);
    m.scoreboard = scoreboard;
    m.players[0].damage = 1700;
    return findings(m, "p1").map((f) => [f.kind, f.amount, f.weight]);
  };
  assert.deepEqual(trade(1100, "present"), [["trade", 1700, 1.1]]);
  assert.deepEqual(trade(1100, "missing"), [["trade", 1100, 1.1]]);
  assert.deepEqual(trade(900, "present"), []);
});
test("missing hits or health give no advice", () => {
  const m = match([hit(10, 0, 0), hit(14, 90, 90)]);
  assert.deepEqual(findings({ ...m, health: [] }, "p1"), []);
  assert.deepEqual(findings({ ...m, hits: undefined }, "p1"), []);
});
test("hits long after a shell cannot change how it is judged", () => {
  const early = [hit(10, 0, 0), hit(14, 90, 90)];
  const late = [...early, hit(60, 180, 180), hit(62, 0, 0)];
  const judged = (hits: Hit[]) =>
    crossfire(match(hits), "p1", shellsAt(match(hits), "p1")).filter(
      (h) => h.t < 30,
    );
  assert.deepEqual(judged(late), judged(early));
});
test("blocked damage prefers the scoreboard and says when it is a guess", () => {
  const m = match([hit(10, 0, 0, 150), hit(20, 0, 0, 250), hit(30, 0, 0, 250)]);
  assert.deepEqual(blockedDamage(m, "p1"), { amount: 0, exact: false });
  m.blocked = [
    {
      t: 40,
      victim: "p1",
      shooter: "p6",
      x: 400,
      y: 0,
      fired: 39,
      heading: 0,
      side: 0,
    },
  ];
  assert.deepEqual(blockedDamage(m, "p1"), { amount: 250, exact: false });
  m.players[0].blocked = 900;
  assert.deepEqual(blockedDamage(m, "p1"), { amount: 900, exact: true });
  m.players[0].blocked = null;
  m.blocked = undefined;
  assert.equal(blockedDamage(m, "p1"), undefined);
});

// Opponents p6 to p9 stand 400 m away, then come close at the given second.
const swarm = (hits: Hit[], arrive: number, mates = [50, 600, 610, 620]) => {
  const m = match(hits, "Ark", mates);
  const near = (at: number) =>
    still(400).map((p) => ({ ...p, x: p.t >= at ? 200 : 400 }));
  m.players[5].positions = near(arrive);
  for (const id of ["p7", "p8", "p9"]) {
    m.players.push({ ...m.players[5], id, positions: near(arrive) });
    m.roster![id] = m.roster!.p6;
  }
  return m;
};
test("being outnumbered counts only with a warning in time", () => {
  const hits = [hit(40, 0, 0), hit(44, 10, 10)];
  const m = swarm(hits, 30);
  assert.deepEqual(
    outnumbered(m, "p1").map((r) => [r.t, r.warned, r.ours, r.theirs]),
    [
      [40, 31, 2, 4],
      [44, 35, 2, 4],
    ],
  );
  const found = advice(m, "p1").find((f) => !f.good)!;
  assert.deepEqual(
    [found.kind, found.t, found.amount, found.of],
    ["outnumbered", 31, 400, 4],
  );
  // Too late to act on for the first loss.
  assert.deepEqual(
    outnumbered(swarm(hits, 37), "p1").map((r) => r.t),
    [44],
  );
  // Enough teammates close by.
  assert.deepEqual(outnumbered(swarm(hits, 30, [50, 60, 70, 80]), "p1"), []);
});
test("later arrivals and unknown places never make a tank outnumbered", () => {
  const hits = [hit(40, 0, 0), hit(44, 10, 10)];
  assert.deepEqual(outnumbered(swarm(hits, 45), "p1"), []);
  const unknown = swarm(hits, 30);
  unknown.players[1].positions = [];
  assert.deepEqual(outnumbered(unknown, "p1"), []);
  const unseen = swarm(hits, 30);
  for (const p of unseen.players.slice(6)) p.positions = [];
  assert.deepEqual(outnumbered(unseen, "p1"), []);
});
test("a battle of one's own needs little result and no shared targets", () => {
  const hits = [10, 25, 40, 55, 70].map((t) => hit(t, 0, 0, 50));
  const m = match(hits, "Ark");
  assert.deepEqual(
    findings(m, "p1").map((f) => [f.kind, f.amount, f.of]),
    [["apart", 5, 5]],
  );
  const help = { ...hit(41, 0, 0), victim: "p6", shooter: "p2" };
  assert.equal(unshared(match([...hits, help], "Ark"), "p1").list.length, 2);
  assert.deepEqual(kinds(match([...hits, help], "Ark")), []);
  assert.deepEqual(kinds(match(hits.slice(1), "Ark")), []);
  m.players[0].assist = 1000;
  assert.deepEqual(kinds(m), ["spotting"]);
});
test("turning toward the fire needs a wide first shell, then the front", () => {
  const sides = (list: number[]) =>
    shellsAt(match(list.map((side, i) => hit(10 + 5 * i, 0, side, 50))), "p1");
  assert.deepEqual(turned(sides([90, 20, -10])), { t: 8, shells: 2 });
  assert.equal(turned(sides([90, 20])), undefined);
  assert.equal(turned(sides([90, 20, 80])), undefined);
  assert.equal(turned(sides([10, 20, 30])), undefined);
  const m = match([hit(10, 0, 90, 50), hit(15, 0, 5, 50), hit(20, 0, 5, 50)]);
  assert.deepEqual(kinds(m), ["turned"]);
  assert.deepEqual(kinds({ ...m, roster: match([], "Fuse").roster }), []);
});
