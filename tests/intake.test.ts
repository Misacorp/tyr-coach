import { test } from "node:test";
import assert from "node:assert/strict";
import { example } from "../src/example.ts";
import { include, playerOf } from "../src/intake.ts";

const at = (number: number, played?: string) => ({
  ...example,
  number,
  ...(played ? { played } : {}),
});
test("a new match joins the others with the next number", () => {
  const list = [at(4, "2026-01-01T10:00:00")];
  const { added, reports } = include(list, at(1, "2026-01-02T10:00:00"));
  assert.equal(added.number, 5);
  assert.deepEqual(
    reports.map((m) => m.number),
    [5, 4],
  );
  assert.equal(include([], at(9)).added.number, 1);
});
test("the same match twice stays one match", () => {
  const list = [at(4, "2026-01-01T10:00:00"), at(2, "2026-01-03T10:00:00")];
  const { added, reports } = include(list, at(1, "2026-01-01T10:00:00"));
  assert.equal(added.number, 4);
  assert.equal(reports.length, 2);
  // Without a date nothing proves that two are the same.
  assert.equal(include([at(1)], at(1)).reports.length, 2);
});
test("the player is known only when all matches agree", () => {
  const name = example.roster![example.squadSuggestion.host].name;
  assert.equal(playerOf([at(1), at(2)]), name);
  const other = structuredClone(example);
  other.roster![other.squadSuggestion.host].name = "Someone";
  assert.equal(playerOf([example, other]), undefined);
  assert.equal(playerOf([]), undefined);
});
