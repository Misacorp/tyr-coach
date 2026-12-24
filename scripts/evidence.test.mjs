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
test("directions count from where the first shell came", () => {
  const hit = { ...example.hits[0], victim: "p1", shooter: "p2", heading: 0 };
  const m = {
    ...example,
    durationS: 99,
    deaths: [],
    blocked: [],
    modules: [],
    spotted: [],
    roster: {
      p1: { name: "a", tank: "Helio" },
      p2: { name: "b", tank: "Ark" },
    },
    health: ["p1", "p2"].map((player) => ({ t: 0, player, hp: 1000 })),
    // The first shell flies to the right, so it came from the left: 180.
    hits: [
      { ...hit, t: 10, amount: 100, side: 0 },
      { ...hit, t: 20, amount: 250, side: 0 },
      { ...hit, t: 60, amount: 100, side: 0 },
    ],
    players: ["p1", "p2"].map((id, team) => ({
      id,
      team,
      tank: null,
      damage: null,
      positions: track(0),
      headings: [
        { t: 0, hull: 0, gun: 0 },
        { t: 12, hull: 180, gun: 170 },
      ],
    })),
  };
  const row = (text) =>
    evidence([m])
      .compared.find(([name]) => name.startsWith(text))
      .slice(1);
  // Unready at 10 s, ready at 60 s. The shell at 20 s follows too soon.
  assert.deepEqual(row("Gun away"), ["25% / 0%", "0% / 0%", "1 / 1"]);
  assert.deepEqual(row("Front to the shooter"), ["13% / —", "0% / —", "2 / 0"]);
  delete m.players[0].headings;
  assert.deepEqual(row("Gun away"), ["— / —", "— / —", "0 / 0"]);
});
test("the page holds counts and own match numbers, but no names", () => {
  const text = page(evidence([example]));
  assert.match(text, /1 matches, 16 players/);
  assert.match(text, /49 to go/);
  for (const { name } of Object.values(example.roster))
    assert.ok(!text.includes(name));
});
