import { test } from "node:test";
import assert from "node:assert/strict";
import { readTotals } from "../src/decode/counts.ts";
import { decodeReplay } from "../src/decode/index.ts";
import { receiveProperties } from "../src/decode/properties.ts";
import { readReloads } from "../src/decode/reloads.ts";
import { Groups, State } from "../src/decode/state.ts";
import {
  Bits,
  bunch,
  frame,
  objects,
  opening,
  PLAYER,
  properties,
  recording,
  start,
} from "./recording.ts";

/** One update of running totals: pairs of tag number and total. */
const totals = (rows: [number, number][], removed: number[] = []) => {
  const out = new Bits().bits(0, 65).bits(removed.length, 32);
  out.bits(rows.length, 32);
  for (const key of removed) out.bits(key, 32);
  rows.forEach(([tag, total], key) => {
    out.bits(key + 1, 32).bit(0);
    out.packed(1).sized(new Bits().bit(0).packed(tag));
    out.packed(2).sized(new Bits().bits(total, 32)).packed(0);
  });
  return out;
};

test("an update of totals names each one, and damage stops it", () => {
  const read = (bits: Bits) => [...readTotals(bits.reader())];
  assert.deepEqual(read(totals([[1408, 276]])), [[1408, 276]]);
  assert.deepEqual(
    read(
      totals(
        [
          [3, 0],
          [4, 2 ** 32 - 1],
        ],
        [7, 8],
      ),
    ),
    [
      [3, 0],
      [4, 2 ** 32 - 1],
    ],
  );
  assert.throws(() => read(totals([[1, 1]]).bit(0)));
  assert.throws(() => read(new Bits().bits(0, 97).bits(2 ** 31, 32)));
  assert.throws(() => read(new Bits()));
});

const RECORD = {
  path: "/Game/BP_PlayerRecord.BP_PlayerRecord_C",
  fields: ["PlayerName"],
};
const CALLS = {
  path: "/Game/BP_PlayerRecord.BP_PlayerRecord_C_ClassNetCache",
  fields: ["StatTags"],
};
const TAGS = {
  path: "/Script/NetworkGameplayTagNodeIndex",
  fields: [
    "Gameplay.Stats.Damage",
    "Gameplay.Stats.AssistDamage",
    "Gameplay.Stats.DamageTaken",
    "Gameplay.Stats.Blocked",
    "Gameplay.Stats.Destroyed",
    "Gameplay.Stats.Unheard",
  ],
};
test("a recording holds the running totals of its players", () => {
  const record = (channel: number, actor: number, name: string) =>
    bunch(
      channel,
      opening(actor, 6).add(properties([[0, new Bits().text(name)]])),
      { open: true },
    );
  const update = (channel: number, payload: Bits) =>
    bunch(
      channel,
      new Bits().bit(0).bit(1).sized(new Bits().bit(0).sized(payload)),
    );
  const read = (...frames: Bits[]) =>
    decodeReplay(
      recording([
        frame(
          0.5,
          start(false),
          [PLAYER, RECORD, CALLS, TAGS],
          [...objects, [6, "Default__BP_PlayerRecord_C"]],
        ),
        frame(1, [record(7, 106, "Bea"), record(8, 108, "Nobody")]),
        ...frames,
        frame(61),
      ]),
      { host: "Bea" },
    ).counts;
  assert.deepEqual(
    read(
      frame(5, [
        update(
          7,
          totals([
            [0, 200],
            [4, 1],
            [5, 9],
          ]),
        ),
      ]),
      // Repeated, and from somebody who is not in the match.
      frame(6, [update(7, totals([[0, 200]])), update(8, totals([[0, 50]]))]),
      frame(7, [
        update(
          7,
          totals([
            [1, 100],
            [2, 30],
            [3, 40],
          ]),
        ),
      ]),
      frame(8, [update(7, new Bits().bits(1, 40))]),
      frame(9, [update(7, totals([[0, 350]]))]),
    ),
    [
      { t: 5, player: "p2", stat: "damage", total: 200 },
      { t: 5, player: "p2", stat: "kills", total: 1 },
      { t: 7, player: "p2", stat: "assist", total: 100 },
      { t: 7, player: "p2", stat: "taken", total: 30 },
      { t: 7, player: "p2", stat: "blocked", total: 40 },
      { t: 9, player: "p2", stat: "damage", total: 350 },
    ],
  );
  assert.deepEqual(read(), []);
});

const pawns = new Map([
  [99, "p1"],
  [98, "p1"],
]);
/** Updates of tank 99: second, start and length of its reload. */
const loading = (...rows: [number, number, number, number?][]) => {
  const s = new State(new Groups());
  s.time = 100;
  for (const [t, start, length, pawn = 99] of rows) {
    if (!s.reloads.has(pawn)) s.reloads.set(pawn, []);
    s.reloads.get(pawn)!.push({ t, start }, { t, length });
  }
  return readReloads(s, pawns).map(({ t, end }) => [t, end]);
};
test("a reload runs until the gun is ready or something stops it", () => {
  assert.deepEqual(loading([10.1, 10, 8], [18, -500, 0]), [[10, 18]]);
  // Dropped halfway, for other ammunition.
  assert.deepEqual(loading([10.1, 10, 8], [13, 12.9, 1]), [
    [10, 12.9],
    [12.9, 13.9],
  ]);
  // The match ends first.
  assert.deepEqual(loading([95, 95, 8]), [[95, 100]]);
  // Began before the recording did.
  assert.deepEqual(loading([0.5, -2, 8]), [[0, 6]]);
});
test("a tank that comes back into sight is still in the same reload", () => {
  assert.deepEqual(loading([10.1, 10, 8], [14, 10.1, 8, 98]), [[10, 18.1]]);
  // Finished long ago, so it is no news.
  assert.deepEqual(loading([40, 10, 8]), []);
});
test("a reload without a start, a length or a player is left out", () => {
  const s = new State(new Groups());
  s.time = 100;
  s.reloads.set(99, [{ t: 5, length: 8 }]);
  s.reloads.set(98, [{ t: 5, start: 5 }]);
  s.reloads.set(97, [
    { t: 5, start: 5 },
    { t: 5, length: 8 },
  ]);
  assert.deepEqual(readReloads(s, pawns), []);
  assert.deepEqual(loading([5, 5, -1], [6, 6, 1e9]), []);
});
test("a new start with the same length is a new reload", () => {
  const s = new State(new Groups());
  s.time = 100;
  s.reloads.set(99, [
    { t: 10, start: 10 },
    { t: 10, length: 9 },
    { t: 30, start: 30 },
  ]);
  assert.deepEqual(
    readReloads(s, pawns).map(({ t, end }) => [t, end]),
    [
      [10, 19],
      [30, 39],
    ],
  );
});

/** Send properties by name to a class, as one update. */
const send = (s: State, kind: string, values: [string, Bits][]) => {
  const names = values.map(([name]) => name);
  const group = s.groups.declare("/Script/" + kind, 1, names.length);
  names.forEach((name, handle) => s.groups.setField(group, handle, name));
  const bits = new Bits().bit(0);
  values.forEach(([, value], handle) => bits.packed(handle + 1).sized(value));
  receiveProperties(bits.packed(0).reader(), group, s, 1, 99);
};
test("reloads are in the seconds of the recording, though its clock drifts", () => {
  const s = new State(new Groups());
  const clock = (t: number, server: number) => {
    s.setTime(t);
    send(s, "BP_TyrGameState_C", [
      ["ReplicatedWorldTimeSecondsDouble", new Bits().f64(server)],
    ]);
  };
  const reload = (start: number, length: number) =>
    send(s, "TyrAmmunitionComponent", [
      ["StartServerTime", new Bits().f32(start)],
      ["Duration", new Bits().f32(length)],
    ]);
  reload(60, 8);
  // Nobody knows yet when that was.
  assert.deepEqual(s.reloads.get(99), [{ t: 0, length: 8 }]);
  clock(10, 60);
  reload(60, 8);
  clock(40, 89.5);
  reload(89.5, 8);
  s.setTime(90);
  assert.deepEqual(
    readReloads(s, pawns).map(({ t, end }) => [t, end]),
    [
      [10, 18],
      [40, 48],
    ],
  );
  // The largest difference still lines up two recordings.
  assert.equal(s.ahead, 50);
});
test("a position keeps its height", () => {
  const s = new State(new Groups());
  s.setTime(3);
  const bits = new Bits().bits(0, 4).bits(20, 6).bit(1);
  for (const n of [120_000, -50_000, 1_234])
    bits.bits(BigInt.asUintN(20, BigInt(n)), 20);
  bits.bits(0, 3); // No turn.
  bits.bits(1, 6).bit(0).bits(0, 3).bit(0); // No speed.
  send(s, "BP_Vanguard_C", [["ReplicatedMovement", bits]]);
  assert.deepEqual(s.movement.get(99)?.steps, [
    { t: 3, x: 1200, y: -500, z: 12.34, yaw: 0 },
  ]);
});
