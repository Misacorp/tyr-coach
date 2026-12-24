import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { headings } from "../src/decode/headings.ts";
import { refill } from "../src/decode/python.ts";
import { example } from "../src/example.ts";
import { headingAt } from "../src/headings.ts";
import { tanks } from "../src/tanks.ts";
import { tops } from "../src/tops.ts";

test("a clear turn of hull or gun makes a row, small ones do not", () => {
  refill();
  const hulls = [
    { t: 1, yaw: 10 },
    { t: 2, yaw: 12 },
    { t: 3, yaw: 175 },
    { t: 4, yaw: 181 },
  ];
  assert.deepEqual(headings(hulls, []), [
    { t: 1, hull: 10, gun: 10 },
    { t: 3, hull: 175, gun: 175 },
    { t: 4, hull: -179, gun: -179 },
  ]);
  // The gun is stored from the hull. Before the first hull nothing is known.
  const turret = [
    { t: 0, yaw: 50 },
    { t: 2.5, yaw: -90 },
  ];
  assert.deepEqual(headings(hulls.slice(0, 2), turret), [
    { t: 1, hull: 10, gun: 60 },
    { t: 2.5, hull: 12, gun: -78 },
  ]);
});
test("a tank turns the short way, and holds its direction in a pause", () => {
  const m = structuredClone(example);
  m.players[0].headings = [
    { t: 1, hull: 170, gun: 0 },
    { t: 2, hull: -170, gun: 10 },
    { t: 9, hull: 0, gun: 90 },
  ];
  assert.deepEqual(headingAt(m, "p1", 1.5), { hull: 180, gun: 5 });
  assert.equal(headingAt(m, "p1", 8.9)?.hull, -170);
  assert.equal(headingAt(m, "p1", 0)?.hull, 170);
  assert.equal(headingAt(m, "p1", 99)?.gun, 90);
  // Older reports do not know, and must not pretend.
  delete m.players[0].headings;
  assert.equal(headingAt(m, "p1", 5), undefined);
});
test("every tank has its pictures", () => {
  for (const name of Object.keys(tanks)) {
    assert.ok(Object.hasOwn(tops, name), name);
    for (const file of ["tanks/" + name, "tops/" + name + "-hull"])
      assert.ok(existsSync("public/stoke/" + file + ".webp"), file);
    assert.ok(existsSync("public/stoke/tops/" + name + "-gun.webp"), name);
  }
});
