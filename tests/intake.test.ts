import { test } from "node:test";
import assert from "node:assert/strict";
import { example } from "../src/example.ts";
import { include, includeAll, playerOf, rejoin } from "../src/intake.ts";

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
test("numbers in addresses stay as long as they are free", () => {
  const day = (n: number) => "2026-01-0" + n + "T10:00:00";
  const saved = [at(3, day(3)), at(1, day(1))];
  const numbers = (list: { number: number; played?: string }[]) =>
    list.map((m) => [m.played?.slice(9, 10), m.number]);
  // The page has its own copy of day 1 and uses number 3 for another match.
  const own = [at(7, day(1)), at(3, day(5))];
  assert.deepEqual(numbers(rejoin(own, saved)), [
    ["5", 3],
    ["3", 8],
    ["1", 7],
  ]);
  assert.deepEqual(numbers(rejoin([], saved)), [
    ["3", 3],
    ["1", 1],
  ]);
  // A file that is opened on purpose replaces the match, under its old number.
  assert.deepEqual(numbers(includeAll(own, [at(2, day(1))])), [
    ["5", 3],
    ["1", 7],
  ]);
});
