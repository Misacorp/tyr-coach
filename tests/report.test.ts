import { test } from "node:test";
import assert from "node:assert/strict";
import { example } from "../src/example.ts";
import { parseReports, reportByteLimit, type Report } from "../src/report.ts";
import { reviewWindow } from "../src/review.ts";

function encode(...matches: Report[]) {
  return JSON.stringify({ version: 1, matches });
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
  const reports = parseReports(encode(example, partial));
  assert.equal(encode(...reports), encode(example, partial));
  assert.equal(reviewWindow(example, 0)?.end, 133);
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
    (m) => (m.outcome = "win"),
    (m) => (m.scoreboard = "missing"),
    (m) => (m.players[0].positions[1].t = 5),
    (m) => (m.players[0].positions[0].x = 1e20),
    (m) => (m.durationS = 1e20),
    (m) => (m.deaths[0].killer = "unknown"),
    (m) => (m.deaths[0].x = 1),
    (m) => (m.teamHealth[0].team = 8),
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
