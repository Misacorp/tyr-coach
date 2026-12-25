import { test } from "node:test";
import assert from "node:assert/strict";
import { readBases, readZones } from "../src/decode/places.ts";
import { receiveProperties } from "../src/decode/properties.ts";
import { Groups, State } from "../src/decode/state.ts";
import { Bits } from "./recording.ts";

const BASE = "BP_CaptureZone_C";
const HEAL = "BP_HealZone_C";
const GAME = "BP_TyrGameState_C";
const whole = (value: number) => new Bits().bits(value, 32);

/** A recording in which the server's clock is 50 seconds ahead. */
function begin() {
  const s = new State(new Groups());
  send(s, 1, GAME, 1, {
    ReplicatedWorldTimeSecondsDouble: new Bits().f64(51),
  });
  return s;
}
/** Send values to one actor at a second of the recording. */
function send(
  s: State,
  t: number,
  kind: string,
  actor: number,
  values: Record<string, Bits>,
) {
  s.setTime(t);
  const names = Object.keys(values);
  const group = s.groups.declare("/Script/" + kind, 1, 20);
  const bits = new Bits().bit(0);
  for (const name of names) {
    let handle = [...group.fields].find(([, n]) => n === name)?.[0];
    if (handle === undefined)
      s.groups.setField(group, (handle = group.fields.size), name);
    bits.packed(handle + 1).sized(values[name]);
  }
  receiveProperties(bits.packed(0).reader(), group, s, actor, actor);
}
/** Put a zone on the map, in metres. */
function place(s: State, kind: string, actor: number, x: number, y: number) {
  const bits = new Bits().bits(0, 4).bits(24, 6).bit(1);
  for (const n of [x * 100, y * 100, 0])
    bits.bits(BigInt.asUintN(24, BigInt(n)), 24);
  bits.bits(0, 3).bits(1, 6).bit(0).bits(0, 3).bit(0);
  send(s, 1, kind, actor, { ReplicatedMovement: bits });
}
const closed = (s: State, t: number, actor: number, end: number) =>
  send(s, t, HEAL, actor, {
    CooldownEndNetworkTime: new Bits().f32(end + 50),
  });

test("points and tanks on a base belong to the team that owns it", () => {
  const s = begin();
  send(s, 1, BASE, 7, { NumAllies: whole(8) });
  send(s, 1, BASE, 8, { PubTeamID: whole(1) });
  send(s, 60, BASE, 8, { CapturePoints: whole(1), NumEnemies: whole(2) });
  send(s, 61, BASE, 8, { CapturePoints: whole(3) });
  send(s, 62, BASE, 8, { NumEnemies: whole(0) });
  // Damage is left out, and what was known stays.
  send(s, 63, BASE, 8, { NumEnemies: whole(4e9) });
  assert.deepEqual(readBases(s), [
    { t: 1, team: 0, points: 0, attackers: 0, defenders: 8 },
    { t: 60, team: 1, points: 1, attackers: 2, defenders: 0 },
    { t: 61, team: 1, points: 3, attackers: 2, defenders: 0 },
    { t: 62, team: 1, points: 3, attackers: 0, defenders: 0 },
  ]);
});
test("a base where nothing happened may be missing", () => {
  const s = begin();
  send(s, 60, BASE, 8, { CapturePoints: whole(5), PubTeamID: whole(1) });
  assert.deepEqual(readBases(s), [
    { t: 60, team: 1, points: 5, attackers: 0, defenders: 0 },
  ]);
});
test("without a clear owner there are no points", () => {
  assert.deepEqual(readBases(begin()), []);
  const one = begin();
  send(one, 60, BASE, 8, { CapturePoints: whole(5) });
  assert.deepEqual(readBases(one), []);
  // Both of the same team, or a team that does not exist.
  for (const team of [0, 1, 2]) {
    const s = begin();
    send(s, 60, BASE, 7, { CapturePoints: whole(5), PubTeamID: whole(team) });
    send(s, 60, BASE, 8, { CapturePoints: whole(5), PubTeamID: whole(team) });
    assert.deepEqual(readBases(s), []);
  }
});
test("a zone is closed from when somebody took it", () => {
  const s = begin();
  place(s, HEAL, 7, -20, 30.5);
  place(s, "BP_AmmunitionZone_C", 8, 5, 0);
  closed(s, 100, 7, 280);
  closed(s, 300, 7, 480);
  assert.deepEqual(readZones(s), [
    {
      kind: "health",
      x: -20,
      y: 30.5,
      taken: [
        { t: 100, end: 280 },
        { t: 300, end: 480 },
      ],
    },
    // Nobody took it, and it still counts.
    { kind: "ammo", x: 5, y: 0, taken: [] },
  ]);
  send(s, 301, "BP_AmmunitionZone_C", 8, {
    CooldownEndNetworkTime: new Bits().f32(50),
  });
  // Over long ago, so it is open.
  assert.deepEqual(readZones(s)[1], { kind: "ammo", x: 5, y: 0, taken: [] });
});
test("a zone that comes back as another actor stays one zone", () => {
  const s = begin();
  place(s, HEAL, 7, 10, 10);
  place(s, HEAL, 9, 10, 10);
  closed(s, 100, 7, 280);
  closed(s, 150, 9, 280.4);
  const [zone, ...more] = readZones(s);
  assert.deepEqual(zone.taken, [{ t: 100, end: 280 }]);
  assert.equal(more.length, 0);
});
test("a zone without a place or a sensible time is left out", () => {
  const s = begin();
  closed(s, 100, 7, 280);
  assert.deepEqual(readZones(s), []);
  place(s, HEAL, 7, 10, 10);
  closed(s, 100, 7, 1e9);
  closed(s, 100, 7, NaN);
  assert.deepEqual(
    readZones(s).map((z) => z.taken),
    [[{ t: 100, end: 280 }]],
  );
  // Without the server's clock nobody knows when that is.
  const early = new State(new Groups());
  place(early, HEAL, 7, 10, 10);
  closed(early, 100, 7, 280);
  assert.deepEqual(
    readZones(early).flatMap((z) => z.taken),
    [],
  );
});
test("the clock of the match counts from its start, not from the warm-up", () => {
  const s = begin();
  const clock = (t: number, left: number) =>
    send(s, t, GAME, 1, { MatchTime: new Bits().f64(left) });
  clock(7, 9);
  assert.equal(s.clockEnd, undefined);
  clock(16, 600);
  assert.equal(s.clockEnd, 616);
  // The latest one counts, also in the last seconds.
  clock(600.2, 16);
  assert.equal(s.clockEnd, 616.2);
  for (const wrong of [NaN, -1, 1e9]) clock(601, wrong);
  assert.equal(s.clockEnd, 616.2);
});
