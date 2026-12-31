import assert from "node:assert/strict";
import { test } from "node:test";
import { type Brief, briefOf } from "../src/brief.ts";
import { bushes } from "../src/bushes.ts";
import { moveOff } from "../src/data.ts";
import { example } from "../src/example.ts";
import {
  type Hide,
  hidesOf,
  inBush,
  stops,
  usualBushes,
} from "../src/hides.ts";
import { mapFrame, mapKey } from "../src/maps.ts";
import type { Report } from "../src/report.ts";
import { loudWithin } from "../src/sight.ts";

const [x, y] = bushes.divide.split(" ").map(Number);
const host = example.squadSuggestion.host;
const off = moveOff(example);
/** The example on Divide, where its player stops at one place for a time. */
function stopping(at: { x: number; y: number }, from: number, to: number) {
  const frame = mapFrame("Divide")!;
  const start = { x: frame.x, y: frame.y + 400 };
  const track = [
    { t: 0, ...start },
    { t: off + 1, ...start, y: start.y - 5 },
    { t: off + from - 1, ...start, y: start.y - 50 },
    { t: off + from, ...at },
    { t: off + to, x: at.x + 60, y: at.y },
    { t: off + to + 1, x: at.x + 120, y: at.y },
  ];
  // All others have nothing to say, so that only this tank counts.
  return {
    ...example,
    map: "Divide",
    deaths: [],
    players: example.players.map((p) => ({
      ...p,
      positions: p.id === host ? track : [{ t: 0, ...start }],
      headings: [],
    })),
  } as Report;
}
const mine = (m: Report) => hidesOf(m)!;
test("every map with bushes has its place in the world", () => {
  for (const [map, text] of Object.entries(bushes)) {
    const { x, y, size } = mapFrame(map)!;
    const list = text.split(" ").map(Number);
    assert.equal(mapKey(map), map);
    assert.ok(list.length >= 90 && list.length % 3 === 0, map);
    for (let i = 0; i < list.length; i += 3) {
      assert.ok(Math.abs(list[i] - x) <= size / 2 + 1, map);
      assert.ok(Math.abs(list[i + 1] - y) <= size / 2 + 1, map);
      assert.ok(list[i + 2] > 0 && list[i + 2] < 15, map);
    }
  }
});
test("a stop is a tank that hardly moves for some seconds", () => {
  const p = (t: number, x: number) => ({ t, x, y: 0 });
  // Turning on the spot is no driving, and nothing is recorded meanwhile.
  assert.deepEqual(stops([p(0, 0), p(1, 20), p(3, 23), p(20, 60)], 0, 60), [
    { x: 21.5, y: 0, from: 1, to: 20 },
  ]);
  assert.deepEqual(stops([p(0, 0), p(4, 20), p(8, 40), p(12, 60)], 0, 60), []);
  // It has to begin in time.
  assert.deepEqual(stops([p(0, 0), p(5, 20), p(30, 60)], 10, 20), []);
  assert.deepEqual(stops([], 0, 60), []);
});
test("a stop in a bush during the opening counts", () => {
  const found = mine(stopping({ x, y }, 40, 70));
  assert.equal(found.length, 1);
  assert.deepEqual(found[0].slice(0, 4), [x, y, 40, 70]);
  assert.equal(found[0][5], 1);
});
test("a stop in the open, a late one or a short one does not", () => {
  let open = { x, y };
  while (inBush("Divide", open)) open = { x: open.x + 5, y: open.y };
  assert.deepEqual(mine(stopping(open, 40, 70)), []);
  assert.deepEqual(mine(stopping({ x, y }, 130, 170)), []);
  assert.deepEqual(mine(stopping({ x, y }, 40, 45)), []);
});
test("a tank that falls in a bush was there until then", () => {
  const m = stopping({ x, y }, 40, 90);
  const loss = { t: off + 60, victim: host, killer: null, x: null, y: null };
  assert.equal(mine({ ...m, deaths: [loss] })[0][3], 60);
});
test("without a picture or without the start nobody knows", () => {
  const m = stopping({ x, y }, 40, 70);
  assert.equal(hidesOf({ ...m, map: "Dunes" }), undefined);
  assert.equal(inBush("Dunes", { x, y }), undefined);
  assert.ok(briefOf(m).hides);
  const late = m.players.map((p) => ({
    ...p,
    positions: p.positions.filter((s) => s.t > 15),
  }));
  assert.equal(briefOf({ ...m, players: late }).hides, undefined);
});

const start = (from: Brief["from"], ...hides: Hide[]): Brief => ({
  ...briefOf(example),
  ...{ from, hides },
});
test("a bush counts once for each match, and only from that side", () => {
  const list = [
    start("north", [0, 0, 40, 60, "Kestrel", 1], [5, 0, 80, 99, "Fuse", 0]),
    start("north", [8, 0, 50, 70, "Kestrel", 0]),
    start("north", [4, 4, 60, 80, "Ark", 0], [300, 0, 60, 80, "Ark", 0]),
    start("north"),
    start("south", [0, 0, 40, 60, "Maul", 0]),
    // From before anybody looked for bushes.
    { ...start("north"), hides: undefined },
  ];
  const { starts, bushes } = usualBushes(list, "north");
  assert.equal(starts, 4);
  // Two at 300 metres would not be a habit either.
  assert.equal(bushes.length, 1);
  const [bush] = bushes;
  assert.deepEqual([bush.matches, bush.share, bush.squad], [3, 0.75, 1]);
  assert.deepEqual([bush.starts, bush.visits.length], [4, 4]);
  assert.deepEqual(bush.visits[0], {
    ...{ match: 0, from: 40, to: 60, tank: "Kestrel" },
  });
  assert.deepEqual(usualBushes(list, "south").bushes, []);
  assert.deepEqual(usualBushes([], "south"), { starts: 0, bushes: [] });
});
test("a shot shows a tank from farther away, but never beyond sight", () => {
  assert.equal(Math.round(loudWithin("Kestrel")), 366);
  assert.equal(loudWithin("Atlas"), 400);
  assert.equal(loudWithin(null), 400);
});
