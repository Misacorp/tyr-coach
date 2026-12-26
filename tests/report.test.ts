import { test } from "node:test";
import assert from "node:assert/strict";
import { example } from "../src/example.ts";
import { parseReports, reportByteLimit, type Report } from "../src/report.ts";

function encode(...matches: Report[]) {
  return JSON.stringify({ version: matches[0]?.roster ? 2 : 1, matches });
}

test("complete and incomplete matches remain distinct, including empty tracks", () => {
  const partial = structuredClone(example);
  partial.number = 0;
  partial.map = "/TyrMapExample/Maps/Map_Test";
  partial.players[2].positions = [];
  partial.players[2].damage = null;
  partial.scoreboard = "partial";
  partial.outcome = null;
  partial.squadSuggestion = {
    host: "p2",
    members: ["p1", "p2"],
    source: "clan",
    needsReview: true,
  };
  partial.teamHealth.at(-1)!.t += 0.00005;
  const anon = structuredClone(example);
  delete anon.roster;
  delete partial.roster;
  // Reports from before version 16 have no directions.
  for (const player of partial.players) delete player.headings;
  const reports = parseReports(encode(anon, partial));
  assert.equal(encode(...reports), encode(anon, partial));
});

test("a team can win with both teams alive, but not without a scoreboard", () => {
  const taken = structuredClone(example);
  for (const row of taken.teamHealth) row.hp = 900;
  const read = (scoreboard: Report["scoreboard"]) =>
    parseReports(encode({ ...taken, scoreboard }))[0].outcome;
  assert.equal(read("present"), "loss");
  assert.equal(read("partial"), "loss");
  assert.throws(() => read("missing"), { message: "INVALID_REPORT" });
});

test("a map may have a revision number, and nothing else", () => {
  const on = (map: string) => () =>
    parseReports(encode({ ...structuredClone(example), map }));
  assert.equal(on("/TyrMapCore/Maps/Map_Core_V2")()[0].map.slice(-3), "_V2");
  for (const bad of ["_V", "_V2_x", "_2", "_V2<b>", "_V1234"])
    assert.throws(on("/TyrMapCore/Maps/Map_Core" + bad), {
      message: "INVALID_REPORT",
    });
});

test("only the private bundle may hold a date", () => {
  const dated = { ...structuredClone(example), played: "2026-01-02T10:00:00" };
  assert.equal(parseReports(encode(dated))[0].played, dated.played);
  delete dated.roster;
  assert.throws(() => parseReports(encode(dated)), {
    message: "INVALID_REPORT",
  });
});
test("only the private bundle may say which match it is", () => {
  const game = { id: "01234567-89ab-cdef-0123-456789abcdef", ahead: 10.5 };
  const named = { ...structuredClone(example), game };
  assert.deepEqual(parseReports(encode(named))[0].game, game);
  for (const wrong of [
    null,
    {},
    { id: game.id },
    { ...game, more: 1 },
    { ...game, id: game.id.toUpperCase() },
    { ...game, id: game.id + "0" },
    { ...game, ahead: -1 },
    { ...game, ahead: 1e7 },
    { ...game, ahead: "1" },
  ])
    assert.throws(
      () => parseReports(encode({ ...named, game: wrong as typeof game })),
      {
        message: "INVALID_REPORT",
      },
    );
  delete named.roster;
  assert.throws(() => parseReports(encode(named)), {
    message: "INVALID_REPORT",
  });
});
test("totals, reloads and heights are optional, and checked when present", () => {
  const full = structuredClone(example);
  full.counts = [
    { t: 5, player: "p1", stat: "damage", total: 0 },
    { t: 9, player: "p1", stat: "kills", total: 1 },
  ];
  full.reloads = [{ t: 5, end: 12.5, player: "p9" }];
  full.camo = [{ t: 5, player: "p9", value: 38.5 }];
  for (const p of full.players[0].positions) p.z = -3.5;
  const [read] = parseReports(encode(full));
  assert.deepEqual(read.counts, full.counts);
  assert.deepEqual(read.reloads, full.reloads);
  assert.deepEqual(read.camo, full.camo);
  assert.equal(read.players[0].positions[1].z, -3.5);
  assert.equal(read.players[1].positions[1].z, undefined);
  const mutations: ((m: Report) => void)[] = [
    (m) => (m.counts![0].player = "p99"),
    (m) => (m.counts![0].stat = "luck" as "kills"),
    (m) => (m.counts![0].total = -1),
    (m) => (m.counts![0].total = 1.5),
    (m) => (m.counts![0].t = 10),
    (m) => Object.assign(m.counts![0], { name: "private" }),
    (m) => (m.counts = null as never),
    (m) => (m.camo![0].player = "p99"),
    (m) => (m.camo![0].value = 101),
    (m) => (m.camo![0].value = -1),
    (m) => Object.assign(m.camo![0], { name: "private" }),
    (m) => (m.reloads![0].player = "p99"),
    (m) => (m.reloads![0].end = 4),
    (m) => (m.reloads![0].end = m.durationS + 1),
    (m) => Object.assign(m.reloads![0], { name: "private" }),
    (m) => (m.players[0].positions[0].z = null as never),
    (m) => (m.players[0].positions[0].z = 1e9),
  ];
  for (const mutate of mutations) {
    const report = structuredClone(full);
    mutate(report);
    assert.throws(
      () => parseReports(encode(report)),
      { message: "INVALID_REPORT" },
      String(mutate),
    );
  }
});
test("bases, zones and the clock are optional, and checked when present", () => {
  const full = structuredClone(example);
  full.bases = [
    { t: 0, team: 0, points: 0, attackers: 0, defenders: 8 },
    { t: 90, team: 1, points: 1, attackers: 2, defenders: 0 },
  ];
  // Open again only after the recording, and never taken.
  full.zones = [
    { kind: "health", x: -10.5, y: 4, taken: [{ t: 200, end: 380 }] },
    { kind: "ammo", x: 0, y: 0, taken: [] },
  ];
  full.clockEnd = 616;
  const [read] = parseReports(encode(full));
  assert.deepEqual(read.bases, full.bases);
  assert.deepEqual(read.zones, full.zones);
  assert.equal(read.clockEnd, 616);
  const mutations: ((m: Report) => void)[] = [
    (m) => (m.bases![0].team = 2),
    (m) => (m.bases![0].points = -1),
    (m) => (m.bases![0].points = 1001),
    (m) => (m.bases![0].attackers = 17),
    (m) => (m.bases![0].defenders = 0.5),
    (m) => (m.bases![0].t = 91),
    (m) => Object.assign(m.bases![0], { name: "private" }),
    (m) => (m.bases = null as never),
    (m) => (m.zones![0].kind = "gold" as "ammo"),
    (m) => (m.zones![0].x = 1e20),
    (m) => (m.zones![0].taken[0].end = 199),
    (m) => (m.zones![0].taken[0].end = 801),
    (m) => (m.zones![0].taken[0].t = m.durationS + 1),
    (m) => (m.zones![0].taken = null as never),
    (m) => Object.assign(m.zones![1], { name: "private" }),
    (m) => (m.zones = Array(51).fill(m.zones![1])),
    (m) => (m.clockEnd = -1),
    (m) => (m.clockEnd = null as never),
  ];
  for (const mutate of mutations) {
    const report = structuredClone(full);
    mutate(report);
    assert.throws(
      () => parseReports(encode(report)),
      { message: "INVALID_REPORT" },
      String(mutate),
    );
  }
});
test("reject malformed and oversized bundles without exposing input", () => {
  for (const text of [
    '{"private":',
    '{"version":2,"matches":[]}',
    encode(),
    encode(example, example),
    " ".repeat(reportByteLimit + 1),
  ]) {
    assert.throws(() => parseReports(text), { message: "INVALID_REPORT" });
  }
});
test("a report may say who healed whom", () => {
  const heals = [{ t: 5, player: "p1", healer: "p2", amount: 250 }];
  const [m] = parseReports(encode({ ...example, heals }));
  assert.deepEqual(m.heals, heals);
});
test("reject extra fields, invalid references, contradictory evidence and unsorted tracks", () => {
  const mutations: ((m: Report) => void)[] = [
    (m) => Object.assign(m, { file: "private" }),
    (m) => Object.assign(m.players[1].positions[1], { name: "private" }),
    (m) => m.squadSuggestion.members.push("p9"),
    (m) => m.squadSuggestion.members.shift(),
    (m) => m.squadSuggestion.members.push("p2"),
    (m) => (m.squadSuggestion.source = "clan"),
    (m) => (m.players[1].id = "p1"),
    (m) => (m.players[0].tank = "../private"),
    (m) => (m.map = "/Users/private"),
    (m) => (m.played = "yesterday"),
    (m) => (m.played = "2026-13-41T10:00:00"),
    (m) => (m.scoreboard = "missing"),
    (m) => (m.players[0].positions[1].t = 5),
    (m) => (m.players[0].positions[0].x = 1e20),
    (m) => (m.players[0].headings![0].hull = 181),
    (m) => (m.players[0].headings![0].gun = null as never),
    (m) => (m.players[0].headings![2].t = 0),
    (m) => (m.durationS = 1e20),
    (m) => (m.deaths[0].killer = "unknown"),
    (m) => (m.deaths[0].x = 1),
    (m) => (m.teamHealth[0].team = 8),
    (m) => delete m.health,
    (m) => (m.spotted![0].player = "p99"),
    (m) => (m.spotted![0].seen = 1 as never),
    (m) => (m.health![0].player = "p99"),
    (m) => (m.hits![0].amount = 0),
    (m) => (m.hits![0].shooter = m.hits![0].victim),
    (m) => (m.hits![0].x = null),
    (m) => (m.hits![0].source = "fire"),
    (m) => (m.hits![0].source = "ram"),
    (m) => Object.assign(m.hits![1], { source: "glom" }),
    (m) => delete m.hits![0].source,
    (m) => (m.players[0].blocked = 5),
    (m) => Object.assign(m.players[0], { blocked: -1, assist: 0 }),
    (m) => (m.hits![0].side = 181),
    (m) => (m.hits![0].heading = null),
    (m) => (m.hits![0].fired = null),
    (m) => (m.hits![0].fired = m.hits![0].t + 2),
    (m) => delete m.hits![0].fired,
    (m) => (m.missed![0].shooter = "p99"),
    (m) => (m.missed![0].endX = null as never),
    (m) => (m.missed![0].fired = m.missed![0].t + 5),
    (m) => Object.assign(m.missed![0], { name: "private" }),
    // Only a teammate heals, and only somebody else.
    ...[
      { healer: "p1" },
      { healer: "p9" },
      { healer: null },
      { amount: 0 },
      { name: "private" },
    ].map(
      (wrong) => (m: Report) =>
        Object.assign(m, {
          heals: [{ t: 5, player: "p1", healer: "p2", amount: 250, ...wrong }],
        }),
    ),
    (m) => (m.blocked![0].shooter = null),
    (m) => (m.blocked![0].shooter = m.blocked![0].victim),
    (m) => (m.blocked![0].heading = null as never),
    (m) => (m.blocked![0].side = -200),
    (m) => Object.assign(m.blocked![0], { name: "private" }),
    (m) => (m.modules![0].end = 0),
    (m) => (m.modules![0].player = "p99"),
    (m) => (m.modules![0].shooter = null),
    (m) => (m.modules![0].shooter = m.modules![0].player),
    (m) => (m.modules![0].module = "hatch" as "gun"),
    (m) => (m.hits!.find((h) => !h.shooter)!.x = 4),
    (m) => (m.teamHealth[0].hp = -1),
    (m) => (m.teamHealth.at(-1)!.t += 1),
  ];
  for (const mutate of mutations) {
    const report = structuredClone(example);
    mutate(report);
    assert.throws(
      () => parseReports(encode(example, { ...report, number: 2 })),
      { message: "INVALID_REPORT" },
      String(mutate),
    );
  }
});

test("a named roster needs exact slots, plain names and known tanks", () => {
  const mutations: ((r: NonNullable<Report["roster"]>) => void)[] = [
    (r) => delete r.p1,
    (r) => (r.p99 = { name: "Extra", tank: null }),
    (r) => (r.p1.name = " "),
    (r) => (r.p1.name = "a\u202eb"),
    (r) => (r.p1.tank = "Bush"),
    (r) => (r.p1.tank = "constructor"),
    (r) => Object.assign(r.p1, { steam: "private" }),
  ];
  for (const mutate of mutations) {
    const report = structuredClone(example);
    mutate(report.roster!);
    assert.throws(
      () => parseReports(encode(report)),
      { message: "INVALID_REPORT" },
      String(mutate),
    );
  }
  const unknown = structuredClone(example);
  unknown.roster!.p1.tank = null;
  assert.equal(parseReports(encode(unknown))[0].roster?.p1.tank, null);
  const mixed = structuredClone(example);
  assert.throws(() =>
    parseReports(JSON.stringify({ version: 1, matches: [mixed] })),
  );
});
