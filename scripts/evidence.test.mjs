import { test } from "node:test";
import assert from "node:assert/strict";
import { evidence, page } from "./evidence.mjs";
import { example } from "../src/example.ts";

const track = (x) => Array.from({ length: 100 }, (_, t) => ({ t, x, y: 0 }));
test("compares outnumbered tanks with tanks at even numbers", () => {
  // p1 stands alone against three. p2 has one mate against nobody.
  const xs = [0, 5000, 5010, 100, 110, 120];
  const m = {
    ...example,
    durationS: 99,
    deaths: [],
    blocked: [],
    modules: [],
    spotted: [],
    health: xs.map((_, i) => ({ t: 0, player: "p" + (i + 1), hp: 1000 })),
    hits: [
      { ...example.hits[0], t: 45, victim: "p1", shooter: "p4", amount: 500 },
    ],
    players: xs.map((x, i) => ({
      id: "p" + (i + 1),
      team: i < 3 ? 0 : 1,
      tank: null,
      damage: null,
      positions: track(x),
    })),
  };
  const [row] = evidence([m]).compared;
  // Samples at 30, 40, 50, 60 and 70 s. The loss follows two of them.
  assert.deepEqual(row.slice(1), ["20% / —", "0% / —", "5 / 0"]);
});
test("the page holds counts and own match numbers, but no names", () => {
  const text = page(evidence([example]));
  assert.match(text, /1 matches, 16 players/);
  assert.match(text, /49 to go/);
  for (const { name } of Object.values(example.roster))
    assert.ok(!text.includes(name));
});
