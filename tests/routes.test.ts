import { test } from "node:test";
import assert from "node:assert/strict";
import { hrefOf, routeOf, type Route } from "../src/routes.ts";

test("every page survives its own address", () => {
  const pages: Route[] = [
    { page: "match", match: undefined, tip: undefined },
    { page: "match", match: 0, tip: undefined },
    { page: "match", match: 12, tip: undefined },
    { page: "match", match: 12, tip: "crossfire" },
    { page: "matches", tank: undefined, map: undefined, since: undefined },
    { page: "replay", match: 12, at: 141 },
    { page: "replay", match: 12, at: undefined },
    { page: "replay", match: undefined, at: 5 },
    { page: "patterns", tank: undefined, map: undefined, since: undefined },
    {
      page: "patterns",
      tank: "Helio",
      map: "Wind Valley & more",
      since: undefined,
    },
    { page: "matches", tank: undefined, map: "Dunes", since: "week" },
    {
      page: "openings",
      tank: "Atlas",
      map: "Core",
      from: "south",
      match: 12,
    },
    {
      page: "openings",
      tank: undefined,
      map: undefined,
      from: undefined,
      match: undefined,
    },
    { page: "settings" },
  ];
  for (const page of pages) assert.deepEqual(routeOf(hrefOf(page)), page);
  assert.equal(hrefOf({ page: "match" }), "#/");
});
test("an unknown address leads to the last match", () => {
  for (const hash of [
    "",
    "#",
    "#/",
    "#/x",
    "#/match/",
    "#/match/a",
    "#/match/1/x",
  ])
    assert.deepEqual(
      { match: undefined, tip: undefined, ...routeOf(hash) },
      { page: "match", match: undefined, tip: undefined },
      hash,
    );
  const replay = routeOf("#/match/3/replay?t=-4");
  assert.deepEqual(replay, { page: "replay", match: 3, at: undefined });
  assert.deepEqual(routeOf("#/match/3/replay?t=x"), replay);
  // A side that no map has, and a match that is no number.
  assert.equal(hrefOf(routeOf("#/openings?from=up&match=x")), "#/openings");
  // What the openings no longer have.
  assert.equal(
    hrefOf(routeOf("#/openings?map=Core&since=week&show=bushes")),
    "#/openings?map=Core",
  );
});
