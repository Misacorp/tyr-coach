import { test } from "node:test";
import assert from "node:assert/strict";
import {
  decodeReplay,
  decodeWithAccount,
  HostUnknown,
} from "../src/decode/index.ts";
import { accountNumber } from "../src/decode/properties.ts";
import { ByteReader, padded } from "../src/decode/reader.ts";
import { Groups, State } from "../src/decode/state.ts";
import { readStream } from "../src/decode/stream.ts";

import {
  Bits,
  frame,
  recording,
  bunch,
  account,
  accountBits,
  PLAYER,
  player,
  objects,
  opening,
  properties,
  start,
  match,
} from "./recording.ts";

test("a made-up recording becomes a match", () => {
  const result = decodeReplay(match(), { host: " STRASSE 1 ", number: 7 });
  assert.deepEqual(result.roster, {
    p1: { name: "Straße 1", tank: null },
    p2: { name: "Bea", tank: null },
  });
  assert.deepEqual(result.squadSuggestion, {
    host: "p1",
    members: ["p1"],
    source: "self",
    needsReview: true,
  });
  assert.equal(result.played, "2026-01-02T10:00:00");
  assert.equal(result.durationS, 61.0625);
  assert.equal(result.number, 7);
  assert.equal(result.scoreboard, "missing");
  assert.equal(result.outcome, null);
  assert.doesNotMatch(JSON.stringify(result), /7656119/);
  assert.deepEqual(
    decodeReplay(match(true), { host: "straße 1", number: 7 }),
    result,
  );
});
test("a recording names its match, the server's clock and its accounts", () => {
  const GAME = {
    path: "/Game/BP_TyrGameState.BP_TyrGameState_C",
    fields: ["Matchdetailsid", "ReplicatedWorldTimeSecondsDouble"],
  };
  const id = "01234567-89AB-CDEF-0123-456789ABCDEF";
  // Each update holds an id, a clock or both, at a second of the recording.
  const read = (...updates: { t: number; id?: string; clock?: number }[]) =>
    decodeWithAccount(
      recording([
        frame(
          0.5,
          start(false),
          [PLAYER, GAME],
          [...objects, [5, "Default__BP_TyrGameState_C"]],
        ),
        ...updates.map(({ t, id, clock }, i) => {
          const values: [number, Bits][] = [];
          if (id !== undefined) values.push([0, new Bits().text(id)]);
          if (clock !== undefined) values.push([1, new Bits().f64(clock)]);
          const update = properties(values);
          return frame(t, [
            i
              ? bunch(6, update)
              : bunch(6, opening(104, 5).add(update), { open: true }),
          ]);
        }),
        frame(61),
      ]),
      { host: "Bea" },
    );
  // The least delayed update counts, and the first id.
  const { match: found, accounts } = read(
    { t: 1, id, clock: 10.5 },
    { t: 5, clock: 15 },
    { t: 9, clock: 18.25, id: id.replace("0", "9") },
  );
  assert.deepEqual(found.game, { id: id.toLowerCase(), ahead: 10 });
  assert.deepEqual(accounts, { p1: account(1), p2: account(2) });
  assert.doesNotMatch(JSON.stringify(found), /7656119/);
  // One without the other cannot be joined, and nonsense counts as missing.
  for (const updates of [
    [{ t: 1, id }],
    [{ t: 1, clock: 11 }],
    [{ t: 1, id: "x".repeat(36), clock: 11 }],
    [{ t: 1, id, clock: NaN }],
    [{ t: 1, id, clock: Infinity }],
    [{ t: 1, id, clock: -5 }],
  ])
    assert.equal(read(...updates).match.game, undefined);
});
test("the last message of a recording holds the scoreboard and the winner", () => {
  const GAME = "/Game/BP_TyrGameState.BP_TyrGameState_C";
  const END = "Multicast_SendEndGameStats";
  const row = (name: string, team: number) =>
    new Bits().text(name).bits(0, 49).bits(team, 1).bits(0, 300);
  const result = (winner: number) => {
    const stats = new Bits().bit(0).packed(1);
    stats.sized(new Bits().bits(winner, 32)).packed(2);
    stats.sized(row("Straße 1", 0).add(row("Bea", 1))).packed(0);
    // Four calls have numbers of two bits.
    const call = new Bits().bits(0, 2).sized(stats);
    const recorded = recording([
      frame(
        0.5,
        [
          ...start(false),
          bunch(6, opening(104, 5).add(properties([])), { open: true }),
        ],
        [
          PLAYER,
          { path: GAME, fields: ["MatchTime"] },
          { path: GAME + "_ClassNetCache", fields: [END, "B", "C", "D"] },
          { path: GAME + ":" + END, fields: ["WinningTeamIndex_24", "Stats"] },
        ],
        [...objects, [5, "Default__BP_TyrGameState_C"]],
      ),
      frame(61, [bunch(6, new Bits().bit(0).bit(1).sized(call))]),
    ]);
    const { scoreboard, outcome } = decodeReplay(recorded, { host: "Bea" });
    return [scoreboard, outcome];
  };
  assert.deepEqual(result(1), ["present", "win"]);
  assert.deepEqual(result(0), ["present", "loss"]);
  assert.deepEqual(result(0xffffffff), ["present", null]);
});
test("an unknown host lists the players", () => {
  for (const host of [undefined, "", "  ", "Someone"])
    assert.throws(
      () => decodeReplay(match(), { host }),
      (error) => {
        assert.ok(error instanceof HostUnknown);
        assert.deepEqual(error.names, ["Bea", "Straße 1"]);
        assert.equal(error.message, "Unknown host");
        return true;
      },
    );
});
test("other files are refused without details", () => {
  const refuse = (bytes: Uint8Array, message: string) =>
    assert.throws(() => decodeReplay(bytes, { host: "Bea" }), { message });
  refuse(new Uint8Array(), "Incomplete recording");
  refuse(new TextEncoder().encode("Not a recording"), "Not a Tyr recording");
  refuse(match().slice(0, 40), "Incomplete recording");
  refuse(recording([], { packed: 1, started: 0n }), "Compressed recording");
  refuse(recording([frame(1)]), "Recording names no players");
});
test("every cut of a recording ends cleanly", () => {
  const whole = match();
  for (let size = 0; size < whole.length; size++)
    try {
      decodeReplay(whole.slice(0, size), { host: "Bea" });
    } catch (error) {
      assert.match((error as Error).message, /recording|host|player|roster/i);
      assert.doesNotMatch((error as Error).message, /Bea|Stra|undefined/);
    }
});
test("damaged bits never cause other errors", () => {
  const whole = match();
  let seed = 1;
  for (let round = 0; round < 3000; round++) {
    const bytes = whole.slice();
    for (let i = 0; i < 1 + (round % 5); i++) {
      seed = (seed * 48271) % 2147483647;
      bytes[seed % bytes.length] ^= 1 << ((seed >> 8) % 8);
    }
    try {
      decodeReplay(bytes, { host: "Bea" });
    } catch (error) {
      assert.ok(error instanceof Error);
      assert.ok(!/TypeError|RangeError/.test(error.name), error.stack);
    }
  }
});
test("huge counts cost no time or memory", () => {
  const huge = 2 ** 30;
  const claims = [
    new Bits().bits(0, 32).f32(1).packed(huge),
    new Bits().bits(0, 32).f32(1).packed(0).packed(huge),
    new Bits().bits(0, 32).f32(1).packed(0).packed(0).packed(huge),
    new Bits().bits(0, 32).f32(1).packed(0).packed(0).packed(0).packed(huge),
    new Bits().bits(0, 32).f32(1).bits(0, 32).bits(huge, 32),
  ];
  const began = performance.now();
  for (const claim of claims)
    assert.throws(() => decodeReplay(recording([claim]), {}), {
      message: "Recording names no players",
    });
  assert.ok(performance.now() - began < 1000);
});
test("too many classes end in an error", () => {
  const groups = new Groups();
  assert.throws(() => {
    for (let i = 0; i < 1e6; i++) groups.declare("/Game/" + i, i, 1);
  }, /too complex/);
});
test("a field name that arrives late still explains earlier bunches", () => {
  const bytes = recording([
    frame(0.5, start(false), [], objects),
    frame(1, [], [PLAYER]),
  ]);
  assert.deepEqual(
    Object.values(decodeReplay(bytes, { host: "bea" }).roster).length,
    2,
  );
});
test("a last part without a first part is ignored", () => {
  const lost = bunch(4, new Bits().bits(255, 8), { partial: "last" });
  const data = padded(frame(1, [lost]).done());
  const state = readStream({
    data: padded(
      new Bits()
        .bits(0, 64)
        .bits(data.length - 8, 32)
        .bits(0, 32)
        .bytes(data)
        .done(),
    ),
    build: 1,
    map: "Demo",
    chunks: [{ start: 0, end: data.length + 8 }],
  });
  assert.equal(state.opened.length, 0);
  assert.equal(state.time, 1);
});

test("bits are read from the lowest up, across bytes", () => {
  const bits = new Bits().bits(5, 3).bits(0xdeadbeef, 32).bits(1, 1).reader();
  assert.equal(bits.bits(3), 5);
  assert.equal(bits.bits(32), 0xdeadbeef);
  assert.equal(bits.bit(), true);
  assert.equal(bits.done, true);
  assert.throws(() => bits.bit());
  assert.throws(() => bits.bits(1));
  assert.throws(() => bits.u8());
  assert.throws(() => bits.take(1));
  assert.equal(bits.bits(0), 0);
});
test("a nested payload cannot read past its end", () => {
  const bits = new Bits().bits(0, 1).bits(0xff, 8).bits(0xff, 8).reader();
  bits.bit();
  const inner = bits.take(7);
  assert.equal(inner.bits(7), 127);
  assert.throws(() => inner.bit());
  assert.equal(bits.left, 9);
});
test("numbers up to 35 bits stay exact", () => {
  for (const value of [0, 127, 128, 2 ** 31, 2 ** 32 + 1, 2 ** 35 - 1]) {
    const bits = new Bits().bit(1).packed(value).reader();
    bits.bit();
    assert.equal(bits.packed(), value);
    const bytes = new Bits().packed(value).done();
    const whole = new ByteReader(padded(bytes), 0, bytes.length);
    assert.equal(whole.packed(), value);
  }
  const endless = padded(new Uint8Array(20).fill(255));
  assert.throws(() => new ByteReader(endless, 0, 20).packed());
});
test("limited numbers use only the bits they need", () => {
  const bits = new Bits().bits(9, 4).bits(0, 4).reader();
  assert.equal(bits.below(15), 9);
  assert.equal(bits.left, 4);
});
test("vectors keep signs and scale", () => {
  const signed = (size: number, scaled: 0 | 1, ...values: bigint[]) => {
    const bits = new Bits().bits(size, 6).bit(scaled);
    for (const value of values) bits.bits(BigInt.asUintN(size, value), size);
    return bits.reader();
  };
  assert.deepEqual(
    signed(9, 1, -256n, 255n, -1n).vector(100),
    [-2.56, 2.55, -0.01],
  );
  assert.deepEqual(signed(9, 0, -256n, 0n, 7n).vector(100), [-256, 0, 7]);
  assert.deepEqual(signed(32, 0, -(2n ** 31n), 1n, -1n).vector(1), [
    -(2 ** 31),
    1,
    -1,
  ]);
  const far = 2n ** 44n + 3n;
  assert.deepEqual(signed(46, 0, -far, far, 0n).vector(1), [
    -Number(far),
    Number(far),
    0,
  ]);
});
test("texts lose their end mark and never hide a wrong size", () => {
  assert.equal(new Bits().text("Åse\0").reader().string(), "Åse");
  const wide = new Bits()
    .bits(2 ** 32 - 2, 32)
    .bits(0x41, 16)
    .bits(0, 16);
  assert.equal(wide.reader().string(), "A");
  assert.throws(() => new Bits().bits(50, 32).bits(0, 64).reader().string());
  assert.throws(() =>
    new Bits()
      .bits(2 ** 31, 32)
      .reader()
      .string(),
  );
});
test("only a plain account number is accepted", () => {
  const read = (digits: string) =>
    accountNumber(new Uint8Array(accountBits(digits).done()));
  assert.equal(read(account(42)), account(42));
  assert.equal(read("1".repeat(17)), undefined);
  assert.equal(accountNumber(new Uint8Array([0, 1, 0x76])), undefined);
  assert.equal(accountNumber(new Uint8Array([1, 9, 0x76])), undefined);
  assert.equal(accountNumber(new Uint8Array([1, 1, 0xfa])), undefined);
});
test("an unspecific instance name finds its class", () => {
  const groups = new Groups();
  const state = new State(groups);
  const find = (path: string) => {
    state.setPath(9, path);
    return groups.find(state.object(9)!)?.key;
  };
  assert.equal(find("VehicleMovementComponent"), undefined);
  for (const name of ["PrvVehicleMovementComponent", "BPC_TurretBaseUnit_C"])
    groups.declare("/Script/Tyr." + name, 1, 1);
  groups.declare("/Script/Tyr.TurretUnit_ClassNetCache", 2, 1);
  assert.equal(find("VehicleMovementComponent"), "PrvVehicleMovementComponent");
  assert.equal(find("TurretUnit"), "BPC_TurretBaseUnit_C");
  assert.equal(find("Default__BP_Nothing_C_2147433254"), undefined);
});
