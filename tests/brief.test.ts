import { test } from "node:test";
import assert from "node:assert/strict";
import {
  type Brief,
  briefOf,
  briefVersion,
  joinBriefs,
  readBrief,
} from "../src/brief.ts";
import { endingOf } from "../src/ending.ts";
import { example } from "../src/example.ts";
import type { Report } from "../src/report.ts";
import { standingOf } from "../src/standing.ts";

const side = example.players.find((p) => p.id === "p1")!.team;
/** A recording that stopped early, with these health totals. */
const left = (ours: number, theirs: number, change: Partial<Report> = {}) => ({
  ...example,
  scoreboard: "missing" as const,
  outcome: null,
  teamHealth: [
    { t: 10, team: side, hp: 9000 },
    { t: 10, team: 1 - side, hp: 9000 },
    { t: 90, team: side, hp: ours },
    { t: 90, team: 1 - side, hp: theirs },
  ],
  ...change,
});
test("a match left early leans to the team with most of the health", () => {
  assert.equal(standingOf(left(6000, 4000)), "ahead");
  assert.equal(standingOf(left(4000, 6000)), "behind");
  // Just short of the line, and even.
  assert.equal(standingOf(left(5990, 4010)), "even");
  assert.equal(standingOf(left(4010, 5990)), "even");
});
test("nobody guesses with a result, a scoreboard or without health", () => {
  assert.equal(standingOf(left(9000, 0, { outcome: "loss" })), null);
  assert.equal(standingOf(left(9000, 0, { scoreboard: "present" })), null);
  assert.equal(standingOf(left(0, 0)), null);
  assert.equal(standingOf(left(1, 1, { teamHealth: [] })), null);
  const half = left(1, 1).teamHealth.filter((h) => h.team === side);
  assert.equal(standingOf(left(1, 1, { teamHealth: half })), null);
});
test("hindsight: the guess uses the last known health and nothing else", () => {
  const m = left(6000, 4000);
  const before = standingOf(m);
  assert.equal(standingOf({ ...m, deaths: [], hits: [] }), before);
});
test("every match has an ending, and a guess never looks like a result", () => {
  const of = (m: Report) => endingOf(briefOf(m));
  const won = of({ ...example, outcome: "win", scoreboard: "present" });
  const likely = of(left(6000, 4000));
  assert.ok(!won.guess);
  assert.ok(likely.guess);
  assert.notEqual(won.title, likely.title);
  const titles = [
    won,
    likely,
    of(left(4000, 6000)),
    of(left(5000, 5000)),
    of(left(0, 0)),
    of({ ...example, outcome: "loss", scoreboard: "present" }),
  ].map((x) => x.title + x.guess);
  assert.equal(new Set(titles).size, titles.length);
});
test("a summary survives the trip, and an older kind is not read", () => {
  const b = briefOf({ ...example, played: "2026-01-01T10:00:00" });
  const text = JSON.stringify(b);
  assert.ok(text.length < 2000);
  assert.deepEqual(readBrief(text), JSON.parse(text));
  const other = { ...b, version: briefVersion + 1 };
  for (const bad of ["", "null", "{}", "[1", JSON.stringify(other)])
    assert.equal(readBrief(bad), undefined, bad);
  // Without a date it has no place in a list.
  assert.equal(readBrief(JSON.stringify(briefOf({ ...example }))), undefined);
  // The names of squadmates, and of nobody else.
  assert.doesNotMatch(text, /roster/);
  assert.deepEqual(text.match(/"name":"\w+"/g), [
    '"name":"Finch"',
    '"name":"Rowan"',
  ]);
});
test("a summary never changes the report it is made from", () => {
  const m = structuredClone(example);
  briefOf(m);
  assert.deepEqual(m, example);
});
test("summaries of several recordings join into one", () => {
  const b = (change: Partial<Brief>): Brief => ({
    ...briefOf(example),
    outcome: null,
    standing: "behind",
    total: null,
    place: null,
    own: false,
    ...change,
  });
  const part = (change: Partial<Brief>, team = true) => ({
    b: b(change),
    team,
  });
  assert.equal(joinBriefs([]), undefined);
  // The other team alone does not show what this player did.
  assert.equal(joinBriefs([part({}, false)]), undefined);
  // The player's own recording leads, then the longest one.
  const own = part({ own: true, durationS: 50 });
  assert.equal(joinBriefs([part({ durationS: 400 }), own])!.durationS, 50);
  assert.equal(
    joinBriefs([part({ durationS: 40 }), part({ durationS: 60 })])!.durationS,
    60,
  );
  // Anybody may know how it ended, and then there is no guess.
  const full = joinBriefs([
    own,
    part({ outcome: "win", total: 5000, place: 3 }, false),
  ])!;
  assert.deepEqual(
    [full.outcome, full.standing, full.total, full.place],
    ["win", null, 5000, null],
  );
  assert.equal(joinBriefs([own, part({ place: 3 })])!.place, 3);
  assert.equal(joinBriefs([own])!.standing, "behind");
  // Another recording of the squad may know how everybody ended.
  const { squad } = briefOf(example);
  const early = { ...squad!, whole: false };
  const squadIn = (...parts: ReturnType<typeof part>[]) =>
    joinBriefs(parts)!.squad;
  const cut = part({ own: true, squad: early });
  assert.equal(squadIn(cut, part({ squad })), squad);
  assert.equal(squadIn(cut, part({ squad }, false)), early);
  assert.equal(squadIn(part({ squad: null }), cut), early);
  assert.equal(squadIn(part({ squad: null })), null);
  // Its seconds are on another clock, so they move, or nobody says them.
  const burst = { t: 60, lasts: 5, amount: 900, destroyed: 0, by: "Finch" };
  const late = { ...squad!, whole: true, openedAt: 40, burst };
  const moved = (mine: number | null, theirs: number | null) => {
    const own = part({ own: true, squad: early, ahead: mine });
    const found = squadIn(own, part({ squad: late, ahead: theirs }))!;
    return [found.burst?.t, found.burst?.amount, found.openedAt];
  };
  assert.deepEqual(moved(10, 25), [75, 900, 55]);
  assert.deepEqual(moved(10, 10), [60, 900, 40]);
  assert.deepEqual(moved(10, null), [undefined, undefined, null]);
});
