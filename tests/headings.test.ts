import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { headings } from "../src/decode/headings.ts";
import { refill } from "../src/decode/exact.ts";
import { example } from "../src/example.ts";
import { moveOff } from "../src/data.ts";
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

test("a match begins when the first tank turns or drives", () => {
  const still = [0, 0.9, 1.8].map((t) => ({ t, x: 5, y: 5, z: 0 }));
  const wait = (
    drives: number | null,
    headings?: { t: number; hull: number; gun: number }[],
  ) => ({
    ...example,
    players: example.players.map((p, i) => ({
      ...p,
      positions: [
        ...still,
        { t: 7.6, x: 5.3, y: 5, z: 0 },
        ...(i || drives === null ? [] : [{ t: drives, x: 9, y: 5, z: 0 }]),
      ],
      headings: i ? undefined : headings,
    })),
  });
  // The last place before it, because the tank left some time after that.
  assert.equal(moveOff(wait(8.5)), 7);
  const turn = (t: number, hull: number) => ({ t, hull, gun: hull });
  assert.equal(moveOff(wait(20, [turn(1, 178), turn(6.4, -170)])), 6);
  // The gun may turn while everybody waits, and so may the hull a little.
  const gun = [turn(1, 0), { t: 3, hull: 0, gun: 90 }, turn(4, 4)];
  assert.equal(moveOff(wait(8.5, gun)), 7);
  assert.equal(moveOff(wait(null)), 0);
  assert.equal(moveOff(example), 0);
});
