import { test } from "node:test";
import assert from "node:assert/strict";
import { example } from "../src/example.ts";
import { sceneOf } from "../src/scenes.ts";
import type { Finding } from "../src/advice.ts";

const finding = (t: number | null): Finding => ({
  kind: "trade",
  good: true,
  t,
  amount: 1,
  of: 1,
  weight: 1,
});
test("a scene runs from the moment and stays inside the match", () => {
  const { start, end } = sceneOf(example, "p10", finding(100))!;
  assert.deepEqual([start, end], [100, 114]);
  assert.equal(sceneOf(example, "p10", finding(230))!.end, example.durationS);
  assert.equal(sceneOf(example, "p10", finding(null)), undefined);
});
test("a scene ends shortly after the tank is lost", () => {
  // p3 is lost at 109 s.
  assert.equal(sceneOf(example, "p3", finding(100))!.end, 112);
});
