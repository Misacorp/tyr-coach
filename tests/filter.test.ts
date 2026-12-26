import assert from "node:assert/strict";
import { test } from "node:test";
import { briefOf } from "../src/brief.ts";
import { example } from "../src/example.ts";
import { choices, filtered, startOf, wall } from "../src/filter.ts";
import { routeOf } from "../src/routes.ts";

test("time begins at midnight, on Monday and on the first", () => {
  // A Sunday, which belongs to the week before it.
  const sunday = new Date(2027, 0, 3, 23, 59, 59);
  assert.equal(startOf("today", sunday), "2027-01-03T00:00:00");
  assert.equal(startOf("week", sunday), "2026-12-28T00:00:00");
  assert.equal(startOf("month", sunday), "2027-01-01T00:00:00");
  const monday = new Date(2027, 0, 4, 0, 0, 0);
  assert.equal(startOf("week", monday), wall(monday));
});
test("a filter keeps what fits all of it", () => {
  const at = (played: string, map: string) => ({
    ...briefOf({ ...example, map }),
    played,
  });
  const list = [
    at("2026-12-16T00:00:00", "Ravine"),
    at("2026-12-15T23:59:59", "WindValley"),
    { ...briefOf(example), map: "Ravine" },
  ];
  const now = new Date(2026, 11, 16, 12);
  const left = (filter: Parameters<typeof filtered>[1]) =>
    filtered(list, filter, now).map((b) => list.indexOf(b));
  assert.deepEqual(left({}), [0, 1, 2]);
  assert.deepEqual(left({ since: "today" }), [0]);
  assert.deepEqual(left({ since: "week" }), [0, 1]);
  assert.deepEqual(left({ map: "Wind Valley" }), [1]);
  assert.deepEqual(left({ map: "Ravine", since: "week" }), [0]);
  assert.deepEqual(left({ tank: "Maul" }), []);
});
test("the most played comes first, and a name from an address stays", () => {
  assert.deepEqual(choices(["Ark", "Maul", null, "Maul", "Fuse"], "Rook"), [
    "Maul",
    "Ark",
    "Fuse",
    "Rook",
  ]);
  const route = routeOf("#/matches?since=forever");
  assert.ok(route.page === "matches" && route.since === undefined);
});
