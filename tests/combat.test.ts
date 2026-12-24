import { test } from "node:test";
import assert from "node:assert/strict";
import { healthAt, recentHits } from "../src/combat.ts";
import { projection } from "../src/data.ts";
import { example } from "../src/example.ts";

test("health uses the last reading and its own maximum", () => {
  const hit = example.hits![0];
  assert.deepEqual(healthAt(example, hit.victim, hit.t - 1), {
    hp: 1000,
    max: 1000,
  });
  assert.equal(healthAt(example, hit.victim, hit.t)?.hp, 690);
  assert.equal(healthAt({ ...example, health: [] }, "p1", 5), undefined);
});
test("hits appear around their moment and only with a known target", () => {
  const hit = example.hits![0];
  const at = (t: number, m = example) =>
    recentHits(m, t, 0.25, 1.6).filter((h) => h.index === 0).length;
  assert.equal(at(hit.t - 1), 0);
  assert.equal(at(hit.t + 1), 1);
  assert.equal(at(hit.t + 2), 0);
  const hidden = structuredClone(example);
  hidden.players.find((p) => p.id === hit.victim)!.positions = [];
  assert.equal(at(hit.t, hidden), 0);
});
test("a hit on the crit module is marked, other hits are not", () => {
  const hit = example.hits![0];
  const first = (module: "bonus" | "track", late = 0) =>
    recentHits(
      {
        ...example,
        modules: [
          {
            t: hit.t + late,
            end: hit.t + late + 1,
            player: hit.victim,
            module,
            shooter: hit.shooter,
            x: hit.x,
            y: hit.y,
          },
        ],
      },
      hit.t,
      0.25,
      1.6,
    ).find((h) => h.index === 0)!.crit;
  assert.equal(first("bonus"), true);
  assert.equal(first("track"), false);
  assert.equal(first("bonus", 0.5), false);
});
test("a calibrated map uses its fixed frame", () => {
  const view = projection({ ...example, map: "/TyrMapX/Maps/Map_WindValley" });
  assert.equal(view.x(-60.06), 400);
  assert.equal(Math.round(view.y(373.8 + 504)), 800);
});
