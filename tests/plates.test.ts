import assert from "node:assert/strict";
import { test } from "node:test";
import { arrange, type Plate } from "../src/plates.ts";

const plate = (id: string, x: number, y: number, lines = 0): Plate => ({
  id,
  at: { x, y },
  tank: "Tricera",
  name: "Somebody",
  lines,
});
const tops = (...plates: Plate[]) => Object.fromEntries(arrange(plates));

test("a name alone stands below its tank, and above it at the lower border", () => {
  assert.deepEqual(tops(plate("p1", 400, 300)), { p1: 340 });
  assert.deepEqual(tops(plate("p1", 400, 780)), { p1: 704 });
});
test("names of tanks side by side stay where they are", () => {
  assert.deepEqual(tops(plate("p1", 200, 300), plate("p2", 500, 300)), {
    p1: 340,
    p2: 340,
  });
});
test("names of close tanks move apart, also with lines of state", () => {
  assert.deepEqual(tops(plate("p1", 400, 300), plate("p2", 410, 310)), {
    p1: 340,
    p2: 384,
  });
  const three = tops(
    plate("p1", 400, 300, 1),
    plate("p2", 420, 302),
    plate("p3", 380, 304),
  );
  assert.deepEqual(three, { p1: 340, p2: 412, p3: 456 });
});
test("a pile at the lower border grows upwards and stays on the map", () => {
  const pile = tops(
    plate("p1", 400, 700),
    plate("p2", 400, 705),
    plate("p3", 400, 710),
  );
  const all = Object.values(pile).sort((a, b) => a - b);
  assert.ok(all[2] + 44 <= 800);
  assert.ok(all[1] - all[0] >= 44 && all[2] - all[1] >= 44);
});
