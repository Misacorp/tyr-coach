import { test } from "node:test";
import assert from "node:assert/strict";
import { decodeReplay } from "../src/decode/index.ts";
import { labelSources } from "../src/decode/sources.ts";
import { outcomeOf, readTracks, wrecks } from "../src/decode/normalize.ts";
import { suggestSquad } from "../src/decode/roster.ts";
import { readWinner } from "../src/decode/scoreboard.ts";
import { Groups, State, Track } from "../src/decode/state.ts";
import type { Hit } from "../src/decode/types.ts";
import { Bits, match } from "./recording.ts";

const kind = "BP_TyrPlayerState_C";
/** Ada drives tank 99 from the start. */
function state() {
  const s = new State(new Groups());
  s.identities.set(1, { kind, actor: 33, name: "ada", account: "1" });
  s.links.push({ t: 0, actor: 33, pawn: 99 });
  move(s, 99, [1, 100, 0], [10, 200, -30]);
  return s;
}
function move(s: State, pawn: number, ...rows: [number, number, number][]) {
  const track = new Track();
  for (const [t, x, y] of rows) track.add({ t, x, y, z: 1234, yaw: 0 });
  s.movement.set(pawn, track);
}
const ada = (s: State) => readTracks(s).get("ada");

test("a track is in metres and belongs to one driver", () => {
  const s = state();
  const whole = [
    { t: 1, x: 1, y: 0, z: 12.3 },
    { t: 10, x: 2, y: -0.3, z: 12.3 },
  ];
  assert.deepEqual(ada(s), whole);
  // A shell that refers to the tank it hits does not drive it.
  s.links.push({ t: 8, actor: 44, pawn: 99 });
  s.opened.push({
    t: 8,
    channel: 5,
    actor: 44,
    archetype: "Default__BP_Ammunition_Leech_C",
  });
  assert.deepEqual(ada(s), whole);
  // Another player might, and then nobody knows whose positions these are.
  s.links.push({ t: 9, actor: 45, pawn: 99 });
  assert.deepEqual(ada(s), []);
});
test("a tank that comes back is another actor", () => {
  const s = state();
  s.links.push({ t: 5, actor: 33, pawn: 0 }, { t: 12, actor: 33, pawn: 98 });
  move(s, 98, [11, 0, 0], [13, 300, 200]);
  assert.deepEqual(ada(s), [
    { t: 1, x: 1, y: 0, z: 12.3 },
    { t: 13, x: 3, y: 2, z: 12.3 },
  ]);
});
test("two players in one actor stop the import", () => {
  const s = state();
  s.identities.set(2, { kind, actor: 33, name: "bo" });
  assert.throws(() => readTracks(s), /Ambiguous/);
});
test("one matching wreck locates a death", () => {
  const place = (...found: [number, string][]) => {
    const s = state();
    const open = (actor: number, t: number, name: string) =>
      s.opened.push({
        t,
        channel: actor,
        actor,
        archetype: "Default__BP_" + name + "_C",
        location: [700, 100, 0],
      });
    open(99, 0, "Vanguard_Proxy");
    found.forEach(([t, code], i) => open(200 + i, t, code + "_Destroyed"));
    const death = { t: 20, victim: "ada" };
    return wrecks(s, [death]).get(death);
  };
  assert.deepEqual(place([19.6, "Vanguard"]), [700, 100, 0]);
  assert.equal(place([19.6, "Bush"]), undefined);
  assert.equal(place([25, "Vanguard"]), undefined);
  assert.equal(place([19.6, "Vanguard"], [20, "Vanguard"]), undefined);
});
test("without the word of the game, one team without health decides", () => {
  const end = (scoreboard: string, team: number, ...hp: number[]) =>
    outcomeOf(
      undefined,
      scoreboard,
      [
        { t: 1, team: 0, hp: 150 },
        ...hp.map((value, i) => ({ t: 5 + i, team: i, hp: value })),
      ],
      team,
    );
  assert.equal(end("present", 0, 90, 0), "win");
  assert.equal(end("present", 1, 90, 0), "loss");
  assert.equal(end("missing", 0, 90, 0), null);
  // Even a scoreboard with a name missing comes only at the end.
  assert.equal(end("partial", 0, 90, 0), "win");
  assert.equal(end("present", 0, 90, 20), null);
  assert.equal(end("present", 0, 0, 0), null);
  assert.equal(end("present", 0, 90), null);
});
test("the game says who won, also with both teams alive", () => {
  const health = [
    { t: 1, team: 0, hp: 6795 },
    { t: 1, team: 1, hp: 7326 },
  ];
  assert.equal(outcomeOf(0, "present", health, 1), "loss");
  assert.equal(outcomeOf(0, "partial", health, 0), "win");
  assert.equal(outcomeOf(undefined, "present", health, 1), null);
  // Who left early has seen no end.
  assert.equal(outcomeOf(0, "missing", health, 0), null);
});
test("the winner is read by name out of the last message of the game", () => {
  const END = "Multicast_SendEndGameStats";
  const said = (team: Bits, name = "WinningTeamIndex_24_09A0") => {
    const s = new State(new Groups());
    const group = s.groups.declare("/Game/G.BP_TyrGameState_C:" + END, 5, 9);
    s.groups.setField(group, 1, name);
    const payload = new Bits().bit(0).packed(2).sized(team).packed(0).reader();
    s.calls.set(END, [{ t: 9, actor: 1, group: "G", payload }]);
    return readWinner(s);
  };
  assert.equal(said(new Bits().bits(0, 32)), 0);
  assert.equal(said(new Bits().bits(1, 32)), 1);
  // A draw, a cut message or another field is no winner.
  assert.equal(said(new Bits().bits(0xffffffff, 32)), undefined);
  assert.equal(said(new Bits().bits(1, 3)), undefined);
  assert.equal(said(new Bits().bits(1, 32), "MatchLength_4"), undefined);
  assert.equal(readWinner(new State(new Groups())), undefined);
});
test("a shell explains a loss before a crash, and only for its own tank", () => {
  const hit = (): Hit => ({
    t: 5,
    victim: "p1",
    amount: 300,
    shooter: null,
    x: null,
    y: null,
    fired: null,
    source: null,
    heading: null,
    side: null,
  });
  const cause = (shells: [string, number][], crashes: [string, number][]) => {
    const map = (rows: [string, number][]) =>
      new Map(rows.map(([id, t]) => [id, [t]]));
    return labelSources([hit()], map(shells), map(crashes))[0].source;
  };
  assert.equal(cause([["p1", 4.8]], [["p1", 5]]), "shell");
  assert.equal(cause([["p2", 5]], [["p2", 5]]), null);
});
test("a squad needs one clear host and never groups strangers", () => {
  const rows = ["a", "b", "c"].map((name, i) => ({
    name,
    team: i === 2 ? 1 : 0,
    tank: null,
    damage: i * 1000,
    blocked: null,
    assist: null,
    party: "00000000-0000-0000-0000-000000000000",
  }));
  const s = new State(new Groups());
  for (const [i, { name }] of rows.entries())
    s.identities.set(i, { kind, name, account: String(i), clan: "" });
  assert.deepEqual(suggestSquad(s, rows, "0")?.members, ["p1"]);
  // The opponent with the same tag is no squadmate.
  for (const row of s.identities.values()) row.clan = "[Demo]";
  assert.deepEqual(suggestSquad(s, rows, "0")?.members, ["p1", "p2"]);
  s.identities.get(1)!.account = "0";
  assert.equal(suggestSquad(s, rows, "0"), undefined);
});
test("a report holds no account, party or clan", () => {
  const text = JSON.stringify(decodeReplay(match(), { host: "Bea" }));
  assert.doesNotMatch(text, /7656119|account|party(?!")|clan(?!")/i);
});
