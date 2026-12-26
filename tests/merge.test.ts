import assert from "node:assert/strict";
import { test } from "node:test";
import { example } from "../src/example.ts";
import { complete, join, seenBy } from "../src/merge.ts";
import { parseReports, type Report } from "../src/report.ts";

const id = "01234567-89ab-cdef-0123-456789abcdef";
const names = Object.fromEntries(
  example.players.map((p) => [p.id, { name: "Name " + p.id, tank: null }]),
);
/** All of a made-up match, with a scoreboard and a result. */
const whole: Report = {
  ...structuredClone(example),
  roster: names,
  game: { id, ahead: 100 },
  scoreboard: "present",
  players: example.players.map((p, i) => ({
    ...structuredClone(p),
    damage: 100 * i,
    blocked: 10 * i,
    assist: i,
  })),
  teamHealth: [0, 1].map((team) => ({
    t: example.durationS,
    team,
    hp: team ? 900 : 0,
  })),
  outcome: "loss",
  modules: [
    {
      t: 90,
      end: 150,
      player: "p1",
      module: "track",
      shooter: null,
      x: null,
      y: null,
    },
  ],
  heals: [
    { t: 90, player: "p1", healer: "p2", amount: 250 },
    { t: 130, player: "p2", healer: "p3", amount: 200 },
  ],
  counts: [
    { t: 80, player: "p1", stat: "damage", total: 200 },
    { t: 130, player: "p1", stat: "damage", total: 450 },
    { t: 140, player: "p9", stat: "kills", total: 1 },
  ],
  camo: [
    { t: 0, player: "p1", value: 39 },
    { t: 130, player: "p9", value: 6 },
  ],
  bases: [
    { t: 5, team: 0, points: 0, attackers: 0, defenders: 8 },
    { t: 110, team: 1, points: 1, attackers: 1, defenders: 0 },
    { t: 130, team: 1, points: 21, attackers: 2, defenders: 0 },
  ],
  zones: [
    {
      kind: "health",
      x: 10,
      y: 20,
      taken: [
        { t: 40, end: 220 },
        { t: 221, end: 401 },
      ],
    },
    { kind: "ammo", x: 10, y: 20, taken: [{ t: 125, end: 305 }] },
    { kind: "ammo", x: -50, y: 20, taken: [] },
  ],
  clockEnd: 616,
  reloads: [
    { t: 100, end: 108, player: "p1" },
    { t: 115, end: 125, player: "p9" },
    { t: 126, end: 134, player: "p1" },
  ],
};
const until = <T extends { t: number }>(rows: T[], end: number) =>
  rows.filter((row) => row.t <= end);
/** The same recording, stopped early. */
const cut = (m: Report, end: number): Report => ({
  ...m,
  durationS: end,
  scoreboard: "missing",
  outcome: null,
  players: m.players.map((p) => ({
    ...p,
    damage: null,
    blocked: null,
    assist: null,
    positions: until(p.positions, end),
    ...(p.headings && { headings: until(p.headings, end) }),
  })),
  deaths: until(m.deaths, end),
  teamHealth: until(m.teamHealth, end),
  ...(m.health && { health: until(m.health, end) }),
  ...(m.hits && { hits: until(m.hits, end) }),
  ...(m.blocked && { blocked: until(m.blocked, end) }),
  ...(m.missed && { missed: until(m.missed, end) }),
  ...(m.spotted && { spotted: until(m.spotted, end) }),
  ...(m.heals && { heals: until(m.heals, end) }),
  ...(m.counts && { counts: until(m.counts, end) }),
  ...(m.camo && { camo: until(m.camo, end) }),
  ...(m.bases && { bases: until(m.bases, end) }),
  ...(m.zones && {
    zones: m.zones.map((z) => ({ ...z, taken: until(z.taken, end) })),
  }),
  ...(m.reloads && {
    reloads: until(m.reloads, end).map((r) => ({
      ...r,
      end: Math.min(r.end, end),
    })),
  }),
  ...(m.modules && {
    modules: until(m.modules, end).map((b) => ({
      ...b,
      end: Math.min(b.end, end),
    })),
  }),
});
/** As another computer records it: other ids, and it began `late` seconds
 * later. */
function elsewhere(m: Report, host: string, late: number): Report {
  const order = [...m.players].reverse();
  const to = (old: string) => "p" + (order.findIndex((p) => p.id === old) + 1);
  const move = (value: unknown, key = ""): unknown => {
    if (Array.isArray(value)) return value.map((x) => move(x));
    if (value && typeof value === "object")
      return Object.fromEntries(
        Object.entries(value).map(([k, x]) => [k, move(x, k)]),
      );
    if (typeof value === "number" && ["t", "end", "fired"].includes(key))
      return value - late;
    return typeof value === "string" && /^p\d+$/.test(value)
      ? to(value)
      : value;
  };
  const moved = move({ ...m, players: order, roster: undefined }) as Report;
  return {
    ...moved,
    durationS: m.durationS - late,
    game: { id, ahead: m.game!.ahead + late },
    roster: Object.fromEntries(order.map((p) => [to(p.id), m.roster![p.id]])),
    squadSuggestion: {
      host: to(host),
      members: [to(host)],
      source: "self",
      needsReview: true,
    },
  };
}
const valid = (m: Report) =>
  parseReports(JSON.stringify({ version: 2, matches: [m] }))[0];

test("a recording that stopped early is completed by a teammate", () => {
  const short = cut(whole, 120);
  const mate = elsewhere(whole, "p2", 0);
  const full = complete(short, mate);
  valid(full);
  assert.deepEqual(full, whole);
  // Nothing of the recordings themselves changes.
  assert.equal(short.durationS, 120);
  assert.deepEqual(short, cut(whole, 120));
});

test("the clock of the server lines two recordings up", () => {
  // Began 40 seconds later, so its times are smaller.
  const late = elsewhere(whole, "p2", 40);
  assert.equal(late.deaths[0].t, whole.deaths[0].t - 40);
  const full = complete(cut(whole, 120), late);
  assert.equal(full.durationS, whole.durationS);
  assert.deepEqual(full.deaths, whole.deaths);
  assert.deepEqual(full.hits, whole.hits);
  assert.deepEqual(full.modules, whole.modules);
  assert.deepEqual(full.counts, whole.counts);
  assert.deepEqual(full.reloads, whole.reloads);
  assert.deepEqual(full.bases, whole.bases);
  assert.deepEqual(full.heals, whole.heals);
  assert.deepEqual(full.zones, whole.zones);
  assert.equal(full.clockEnd, whole.clockEnd);
});

test("a zone taken at the seam counts once", () => {
  // Shown just before the end here, and a little later on the other computer.
  const other = elsewhere(whole, "p2", -0.3);
  const full = complete(cut(whole, 125.1), other);
  assert.deepEqual(full.zones![1].taken, [{ t: 125, end: 305 }]);
});

test("a report from before the totals is completed without them", () => {
  const old = cut(whole, 120);
  delete old.counts;
  delete old.reloads;
  delete old.bases;
  delete old.zones;
  delete old.clockEnd;
  const full = valid(complete(old, elsewhere(whole, "p2", 0)));
  assert.equal(full.durationS, whole.durationS);
  assert.equal(full.counts, undefined);
  assert.equal(full.reloads, undefined);
  for (const key of ["bases", "zones", "clockEnd"])
    assert.ok(!Object.hasOwn(full, key));
  // The other way round, what the first recording has stays.
  const { counts: _c, reloads: _r, bases: _b, zones: _z, ...plain } = whole;
  const kept = valid(complete(cut(whole, 120), elsewhere(plain, "p2", 0)));
  assert.deepEqual(kept.counts, cut(whole, 120).counts);
  assert.deepEqual(kept.bases, cut(whole, 120).bases);
  assert.deepEqual(kept.zones, cut(whole, 120).zones);
});

test("a hit at the seam counts once", () => {
  const hit = whole.hits!.find((h) => h.t > 60)!;
  // It arrived a little later at the other computer.
  const other = elsewhere(whole, "p2", -0.3);
  const full = complete(cut(whole, hit.t + 0.1), other);
  const sum = (m: Report) => m.hits!.reduce((n, h) => n + h.amount, 0);
  assert.equal(sum(full), sum(whole));
  assert.equal(full.deaths.length, whole.deaths.length);
});

test("the other team brings the result, never what it alone could see", () => {
  const short = cut(whole, 120);
  const rival = elsewhere(seenBy(whole, "p9"), "p9", 0);
  assert.equal(rival.outcome, "loss" === whole.outcome ? "win" : "loss");
  const full = complete(short, rival);
  assert.equal(full.outcome, whole.outcome);
  assert.deepEqual(
    full.players.map((p) => p.damage),
    whole.players.map((p) => p.damage),
  );
  assert.equal(full.durationS, 120);
  for (const [i, p] of full.players.entries())
    assert.deepEqual(p.positions, short.players[i].positions);
  assert.deepEqual(full.hits, short.hits);
});

test("a recording that knows the winner keeps it", () => {
  const known: Report = { ...whole, scoreboard: "partial" };
  const other = { ...elsewhere(whole, "p2", 0), outcome: null };
  assert.equal(complete(known, other).outcome, "loss");
});

test("different matches and names that do not fit stay apart", () => {
  const short = cut(whole, 120);
  const mate = elsewhere(whole, "p2", 0);
  const apart = (change: Partial<Report>) =>
    assert.equal(complete(short, { ...mate, ...change }), short);
  apart({ game: { id: id.replace("0", "1"), ahead: 100 } });
  apart({ game: undefined });
  apart({ roster: { ...mate.roster, p3: { name: "Other", tank: null } } });
  apart({ roster: { ...mate.roster, p3: mate.roster!.p4 } });
  const twins = { ...short, roster: { ...names, p2: names.p1 } };
  assert.equal(complete(twins, mate), twins);
});

test("a match is shown from the side of whoever looks", () => {
  const { members } = whole.squadSuggestion;
  const mate = members[1];
  assert.equal(seenBy(whole, members[0]), whole);
  assert.deepEqual(seenBy(whole, mate).squadSuggestion, {
    ...whole.squadSuggestion,
    host: mate,
  });
  const stranger = seenBy(whole, "p5");
  assert.deepEqual(stranger.squadSuggestion.members, ["p5"]);
  assert.equal(stranger.outcome, whole.outcome);
  assert.equal(seenBy(whole, "p9").outcome, "win");
  for (const who of [mate, "p5", "p9"]) valid(seenBy(whole, who));
});

test("one's own recording leads, and rivals alone make no match", () => {
  const me = whole.squadSuggestion.host;
  const mine = { m: cut(whole, 120), seat: me };
  const long = { m: elsewhere(whole, "p2", 0), seat: "p16" };
  const rival = { m: elsewhere(seenBy(whole, "p9"), "p9", 0), seat: "p16" };
  assert.equal(join([long, rival, mine])!.players[0].id, me);
  assert.deepEqual(join([rival, long, mine]), whole);
  // Without it, the longest one of the team.
  const short = { m: elsewhere(cut(whole, 60), "p3", 0), seat: "p16" };
  assert.equal(join([short, long])!.durationS, whole.durationS);
  assert.equal(join([long])!.squadSuggestion.host, "p16");
  assert.equal(join([rival]), undefined);
  assert.equal(join([]), undefined);
});
