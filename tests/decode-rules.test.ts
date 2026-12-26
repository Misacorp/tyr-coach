import { test } from "node:test";
import assert from "node:assert/strict";
import { aim, facing, findBlocked, side } from "../src/decode/aim.ts";
import { findHits, readHealth, shooter } from "../src/decode/combat.ts";
import {
  type Charge,
  findContacts,
  readCharges,
} from "../src/decode/contact.ts";
import { findHeals, rises } from "../src/decode/heals.ts";
import { findMisses } from "../src/decode/misses.ts";
import { attribute, readModules, spans } from "../src/decode/modules.ts";
import { hold, vehicleCode } from "../src/decode/normalize.ts";
import {
  casefold,
  compareText,
  mod,
  refill,
  round,
  roundInt,
  spend,
  strip,
} from "../src/decode/exact.ts";
import { BitReader, padded } from "../src/decode/reader.ts";
import {
  displayRoster,
  tankNames,
  readRoster,
  suggestSquad,
} from "../src/decode/roster.ts";
import type { Row } from "../src/decode/scoreboard.ts";
import { labelSources } from "../src/decode/sources.ts";
import { readSpotting } from "../src/decode/spotting.ts";
import { Groups, State, TagUpdates, Track } from "../src/decode/state.ts";
import type {
  Broken,
  Hit,
  Landing,
  Player,
  Position,
  Shot,
} from "../src/decode/types.ts";
import { tanks as known } from "../src/tanks.ts";

// Expected values in the first tests come from Python, where the rules began.
test("rounding goes to the even neighbour on a tie", () => {
  for (const [x, y] of [
    [0.0625, 0.062],
    [0.1875, 0.188],
    [100.4375, 100.438],
    [-0.0625, -0.062],
    [123456.7885, 123456.788],
    [0.0005, 0.001],
    [99999.0625, 99999.062],
    [1e15 + 0.5, 1e15 + 0.5],
  ])
    assert.equal(round(x, 3), y);
  for (const [x, y] of [
    [0.25, 0.2],
    [0.75, 0.8],
    [1234.55, 1234.5],
    [0.05, 0.1],
    [1e16, 1e16],
  ])
    assert.equal(round(x, 1), y);
  for (const [x, y] of [
    [0.5, 0],
    [1.5, 2],
    [2.5, 2],
    [-0.5, 0],
    [-1.5, -2],
    [-2.5, -2],
    [0.49999999999999994, 0],
  ])
    assert.equal(roundInt(x), y);
  assert.throws(() => roundInt(NaN), /Invalid measurement/);
  assert.deepEqual(
    [mod(-10, 360), mod(370, 360), mod(-360, 360)],
    [350, 10, 0],
  );
});
test("names compare without case and outer spaces", () => {
  assert.equal(strip("\x1c \u3000a b\x85\n"), "a b");
  assert.equal(strip("\ufeffa"), "\ufeffa");
  assert.equal(strip(" [TAG] ", /[ [\]]/), "TAG");
  assert.equal(casefold("STRAẞE"), casefold("straße"));
  assert.equal(casefold("ΟΔΟΣ"), casefold("οδος"));
  assert.notEqual(casefold("ı"), casefold("i"));
  const sorted = ["\u{1f600}", "\uffee", "b", "ab", "a"].sort(compareText);
  assert.deepEqual(sorted, ["a", "ab", "b", "\uffee", "\u{1f600}"]);
});
test("work has a limit until the next recording", () => {
  assert.throws(() => spend(1e12), /too complex/);
  refill();
  spend(1);
});

const PLAYERS: Player[] = [
  ["p1", 0],
  ["p2", 0],
  ["p3", 1],
].map(([id, team]) => ({
  id: id as string,
  team: team as number,
  tank: null,
  damage: null,
  blocked: null,
  assist: null,
  positions: Array.from({ length: 80 }, (_, i) => ({ t: i / 2, x: 100, y: 0 })),
  headings: [],
}));
const tanks = (...tracks: Position[][]) =>
  tracks.map((positions, i) => ({
    ...PLAYERS[i ? 2 : 0],
    id: "p" + (i + 1),
    positions,
  }));
const loss = (t: number, more: Partial<Hit> = {}): Hit => ({
  t,
  victim: "p1",
  amount: 90,
  shooter: null,
  x: null,
  y: null,
  fired: null,
  source: null,
  heading: null,
  side: null,
  ...more,
});
// Travels 100 m along the x axis at 200 m/s and arrives at t = 10.
const shell = (more: Partial<Shot> = {}): Shot => ({
  t: 9.5,
  player: "p3",
  x: 0,
  y: 0,
  dx: 1,
  dy: 0,
  speed: 200,
  ...more,
});
const TURNS = new Map([
  ["p1", Array.from({ length: 80 }, (_, i) => ({ t: i / 2, yaw: 180 }))],
]);

test("a side is seen from the driver", () => {
  const turns = TURNS.get("p1");
  assert.equal(side(turns, 10, 0), 0);
  assert.equal(Math.abs(side(turns, 10, 180)!), 180);
  assert.equal(side(turns, 10, 90), 90);
  assert.equal(side(turns, 10, -90), -90);
  assert.equal(side(undefined, 1, 0), null);
  const turning = [
    { t: 1, yaw: 350 },
    { t: 2, yaw: 10 },
  ];
  assert.equal(facing(turning, 1.5)! % 360, 0);
  assert.equal(facing(turning, 9), undefined);
});
test("a loss takes the direction of its impact, then of its launch", () => {
  const at = (hit: Hit, impacts: [number, number][] = []) => {
    const rows = impacts.map(([t, heading]) => ({ t, heading }));
    const [row] = aim([hit], new Map([["p1", rows]]), TURNS, PLAYERS);
    return [row.heading, row.side];
  };
  const hit = { source: "shell" } as const;
  const known = { ...hit, shooter: "p3", x: 0, y: 0 };
  assert.deepEqual(
    at(loss(10.15, hit), [
      [3, 45],
      [10, 90],
    ]),
    [90, 90],
  );
  assert.deepEqual(at(loss(10.15, known)), [0, 0]);
  assert.deepEqual(at(loss(10.15, hit)), [null, null]);
  assert.deepEqual(at(loss(10, { source: "fire" }), [[10, 90]]), [null, null]);
});
test("only an impact without any effect is blocked", () => {
  const stopped = ({
    hits = [] as Hit[],
    broken = false,
    hp = [] as number[],
    died = false,
    shots = [] as Shot[],
    impacts = [10],
  }) =>
    findBlocked(
      new Map([["p1", impacts.map((t) => ({ t, heading: 0 }))]]),
      TURNS,
      hits,
      broken
        ? [
            {
              t: 10,
              end: 12,
              player: "p1",
              module: "gun",
              shooter: null,
              x: null,
              y: null,
            },
          ]
        : [],
      hp.map((value, i) => ({ t: 9.9 + i / 10, player: "p1", hp: value })),
      died ? [{ t: 10, victim: "p1", killer: null, x: null, y: null }] : [],
      PLAYERS,
      shots,
    );
  const [row] = stopped({ shots: [shell()] });
  assert.deepEqual([row.shooter, row.side, row.fired], ["p3", 0, 9.5]);
  assert.equal(stopped({ impacts: [10, 10.02] }).length, 1);
  assert.equal(stopped({})[0].shooter, null);
  assert.equal(stopped({ hits: [loss(10.15)] }).length, 0);
  assert.equal(stopped({ hits: [loss(11)] }).length, 1);
  assert.equal(stopped({ broken: true }).length, 0);
  assert.equal(stopped({ hp: [50, 150] }).length, 0);
  assert.equal(stopped({ hp: [50, 53, 56] }).length, 1);
  assert.equal(stopped({ died: true }).length, 0);
  assert.equal(stopped({ shots: [shell({ player: "p2" })] }).length, 0);
});
test("only a shell of a healer in the team explains a heal", () => {
  const readings = (...hp: number[]) =>
    hp.map((value, i) => ({ t: 8 + i, player: "p1", hp: value }));
  const heals = ({
    shots = [shell({ player: "p2" })],
    healers = ["p2", "p3"],
  } = {}) =>
    // At 8, 9 and 10 seconds.
    findHeals(shots, readings(700, 400, 650), new Set(healers), PLAYERS);
  assert.deepEqual(heals(), [
    { t: 10, player: "p1", healer: "p2", amount: 250 },
  ]);
  // Another tank, an opponent, another moment, another way, and no shell.
  assert.deepEqual(heals({ healers: ["p3"] }), []);
  assert.deepEqual(heals({ shots: [shell()] }), []);
  assert.deepEqual(heals({ shots: [shell({ player: "p2", t: 8 })] }), []);
  assert.deepEqual(
    heals({ shots: [shell({ player: "p2", dx: 0, dy: 1 })] }),
    [],
  );
  assert.deepEqual(heals({ shots: [] }), []);
  // Nobody heals themself with a shell that flies away.
  assert.deepEqual(
    heals({ shots: [shell({ player: "p1" })], healers: ["p1"] }),
    [],
  );
  // The first value, a higher maximum and a new tank are no healing.
  const amounts = (...hp: number[]) =>
    rises(readings(...hp)).map((x) => x.amount);
  assert.deepEqual(amounts(400, 1000, 1200), []);
  assert.deepEqual(amounts(1000, 900, 1100, 1050, 1100), [100, 50]);
  assert.deepEqual(amounts(1000, 0, 1000), []);
});
test("a miss needs a shell that ended in the world and did nothing", () => {
  const land = (change: Partial<Landing> = {}): Landing => ({
    t: 10,
    x: 200,
    y: 0,
    world: true,
    tank: false,
    ...change,
  });
  const missed = ({
    shots = [shell({ speed: 400 })],
    landings = [land()],
    hits = [] as Hit[],
    modules = [] as Broken[],
  } = {}) =>
    findMisses(shots, landings, { hits, blocked: [], modules }, PLAYERS);
  const [row, ...others] = missed();
  assert.equal(others.length, 0);
  assert.deepEqual(
    [row.shooter, row.fired, row.t, row.endX, row.endY],
    ["p3", 9.5, 10, 200, 0],
  );
  // Nothing is said without a place where this very shell ended.
  assert.equal(missed({ landings: [] }).length, 0);
  assert.equal(missed({ landings: [land({ y: 20 })] }).length, 0);
  assert.equal(missed({ landings: [land({ t: 12 })] }).length, 0);
  assert.equal(missed({ landings: [land({ x: -200 })] }).length, 0);
  // It struck a tank first, or a drone or a wreck.
  const through = land({ x: 190, world: false, tank: true });
  assert.equal(missed({ landings: [land(), through] }).length, 0);
  assert.equal(missed({ landings: [land({ world: false })] }).length, 0);
  // A hit of this shell, or a loss that could be from it.
  const hit = loss(10.1, { shooter: "p3", fired: 9.5 });
  assert.equal(missed({ hits: [hit] }).length, 0);
  assert.equal(missed({ hits: [loss(10.1)] }).length, 0);
  assert.equal(missed({ hits: [loss(12)] }).length, 1);
  const { x, y } = shell();
  const track = { t: 10, end: 14, player: "p1", module: "track" as const };
  assert.equal(
    missed({ modules: [{ ...track, shooter: "p3", x, y }] }).length,
    0,
  );
  // Several shells of one trigger pull are one miss.
  const volley = [0, 0.1].map((d) => shell({ speed: 400, t: 9.5 + d }));
  assert.equal(missed({ shots: volley }).length, 1);
});
test("a loss names a shooter only for one clear flight path", () => {
  const readings = [100, 100, 40].map((hp, i) => ({
    t: 8 + i * 1.05,
    player: "p1",
    hp,
  }));
  const named = (...shots: Shot[]) => {
    const [hit, ...others] = findHits(PLAYERS, readings, shots);
    assert.equal(others.length, 0);
    assert.equal(hit.amount, 60);
    return hit.shooter;
  };
  assert.equal(named(shell()), "p3");
  assert.equal(named(), null);
  assert.equal(named(shell({ t: 8.5 })), null);
  assert.equal(named(shell({ dx: -1 })), null);
  assert.equal(named(shell({ y: 10 })), null);
  assert.equal(named(shell({ player: "p2" })), null);
  const both = [shell(), shell({ player: "p4", y: 1 })];
  assert.equal(shooter(both, { t: 10, x: 100, y: 0 }, 10.1), undefined);
});
test("sources need evidence at the right moment", () => {
  const source = (
    hits: Hit[],
    impacts: number[] = [],
    crashes: number[] = [],
  ) =>
    labelSources(
      hits,
      new Map([["p1", impacts]]),
      new Map([["p1", crashes]]),
    ).map((hit) => hit.source);
  assert.deepEqual(source([loss(5, { shooter: "p3" })]), ["shell"]);
  assert.deepEqual(source([loss(5)], [4.8]), ["shell"]);
  assert.deepEqual(source([loss(5)], [4.2, 5.4]), [null]);
  assert.deepEqual(source([loss(5)], [], [5]), ["crash"]);
  assert.deepEqual(source([loss(5)], [], [4.6]), [null]);
  const burn = { amount: 20 };
  assert.deepEqual(source([loss(5, burn), loss(6, burn)]), ["fire", "fire"]);
  assert.deepEqual(source([loss(5, burn), loss(8, burn)]), [null, null]);
});

const track = (at: (i: number) => number) =>
  Array.from({ length: 40 }, (_, i) => ({
    t: round(i * 0.15, 2),
    x: at(i),
    y: 0,
  }));
test("a ram needs one fast tank in contact", () => {
  const name = (hit: Hit, rivals: Position[][], dead: string[] = []) => {
    const deaths = dead.map((victim) => ({
      t: 1,
      victim,
      killer: null,
      x: null,
      y: null,
    }));
    const list = tanks(
      track(() => 0),
      ...rivals,
    );
    const [row] = findContacts([hit], list, [], new Set(), deaths);
    return [row.source, row.shooter];
  };
  const fast = track((i) => Math.max(8, 38 - 1.5 * i));
  const slow = track(() => 8);
  const crash = { source: "crash" } as const;
  assert.deepEqual(name(loss(3), [fast]), ["ram", "p2"]);
  assert.deepEqual(name(loss(3, crash), [fast]), ["ram", "p2"]);
  assert.deepEqual(name(loss(3), [slow]), [null, null]);
  assert.deepEqual(name(loss(1, crash), [fast]), ["crash", null]);
  assert.deepEqual(name(loss(3), [[]]), [null, null]);
  assert.deepEqual(name(loss(3), [fast, slow]), [null, null]);
  assert.deepEqual(name(loss(3, { source: "shell" }), [fast]), ["shell", null]);
  assert.deepEqual(name(loss(3), [fast], ["p2"]), [null, null]);
  // In contact only 0.45 s before the loss, then apart again.
  const brief = track((i) => (i === 17 ? 10 : 80 - 3 * Math.min(i, 17)));
  assert.equal(name(loss(3), [brief])[0], "ram");
});
test("a Glom charge needs its full damage and a certain Fuse", () => {
  const charge: Charge = { t: 3, fired: 1, x: 100, y: 0 };
  const unseen: Charge = { t: 3, fired: null, x: null, y: null };
  const name = (
    hit: Hit,
    charges: Charge[] = [charge],
    fuses = ["p2"],
    rivals = [track(() => 100)],
  ) => {
    const list = tanks(
      track(() => 0),
      ...rivals,
    );
    const [row] = findContacts([hit], list, charges, new Set(fuses), []);
    return [row.source, row.shooter, row.fired];
  };
  const none = [null, null, null];
  assert.deepEqual(name(loss(3.3, { amount: 150 })), ["glom", "p2", 1]);
  const two = loss(3.3, { amount: 300 });
  assert.deepEqual(name(two, [charge, charge]), ["glom", "p2", 1]);
  assert.deepEqual(name(loss(3.3, { amount: 300 })), none);
  assert.deepEqual(name(loss(3.3, { amount: 10 })), none);
  assert.deepEqual(name(loss(4, { amount: 150 })), none);
  assert.deepEqual(name(loss(3.3, { amount: 150 }), [charge], []), none);
  const pair = (x: number) => [track(() => 100), track(() => x)];
  const both = ["p2", "p3"];
  const full = () => loss(3.3, { amount: 150 });
  assert.equal(name(full(), [charge], both, pair(104))[1], null);
  assert.equal(name(full(), [charge], both, pair(300))[1], "p2");
  // Nobody saw this launch, so there is no place to name.
  const chance = {
    shooter: "p2",
    x: 1,
    y: 1,
    fired: 2,
    source: "shell",
  } as const;
  const hit = loss(3.3, { amount: 150, ...chance });
  assert.deepEqual(name(hit, [unseen]), none);
  assert.deepEqual([hit.x, hit.y], [null, null]);
  assert.deepEqual(name(two, [charge, unseen]), ["glom", "p2", 1]);
});

const state = () => new State(new Groups());
test("charges join their launch by time", () => {
  const s = state();
  for (const [actor, kind, t] of [
    [1, "AttachMissile", 1],
    [2, "MissileAttached", 2],
    [3, "AttachMissile", 5],
    [4, "MissileAttached", 9],
  ] as const)
    s.opened.push({
      t,
      actor,
      channel: actor,
      archetype: `Default__BP_${kind}_C`,
      location: [500, 100, 0],
    });
  s.closed.set(1, 2).set(2, 4).set(3, 6);
  assert.deepEqual(readCharges(s), [
    { t: 4, fired: 1, x: 5, y: 1 },
    { t: 6, fired: 5, x: 5, y: 1 },
  ]);
});
test("health follows the actor, not the reused channel", () => {
  const s = state();
  s.identities.set(1, { kind: "BP_TyrPlayerState_C", actor: 7, name: "a" });
  s.opened.push({ t: 0, channel: 3, actor: 7 }, { t: 5, channel: 3, actor: 8 });
  for (const t of [1, 6]) s.health.push({ t, channel: 3, value: 900.5 });
  const ids = new Map([["a", "p1"]]);
  assert.deepEqual(readHealth(s, ids), [{ t: 1, player: "p1", hp: 900 }]);
});
test("a parked tank keeps its place and a real gap stays open", () => {
  const held = hold(
    [0, 3].map((t) => ({ t, x: 5, y: 5 })),
    5,
  );
  assert.deepEqual(
    held.map((p) => p.t),
    [0, 0.9, 1.8, 2.7, 3, 3.9, 4.8],
  );
  const moved = [
    { t: 0, x: 0, y: 0 },
    { t: 3, x: 20, y: 0 },
  ];
  assert.deepEqual(hold(moved, 3), moved);
});
test("a long track reaches the end with less detail", () => {
  const long = new Track();
  for (let i = 0; i < 60_000; i++)
    long.add({ t: i / 30, x: i, y: 0, z: 0, yaw: 0 });
  assert.ok(long.steps.length < 5000);
  assert.equal(long.steps[0].t, 0);
  assert.ok(long.steps.at(-1)!.t > 1999);
});
test("a tank class has a code, and a wreck is recognised", () => {
  const code = (name: string) => vehicleCode(`Default__BP_${name}_C`);
  assert.deepEqual(code("Vanguard_Proxy"), { code: "Vanguard", wreck: false });
  assert.deepEqual(code("Bush_Destroyed"), { code: "Bush", wreck: true });
  assert.equal(vehicleCode("Bush").code, undefined);
});

/** Bits as text, lowest first. */
const bits = (value: number, size: number) =>
  Array.from({ length: size }, (_, i) => Math.floor(value / 2 ** i) % 2).join(
    "",
  );
const packed = (value: number): string =>
  bits((value % 128) * 2 + (value > 127 ? 1 : 0), 8) +
  (value > 127 ? packed(Math.floor(value / 128)) : "");
const reader = (text: string) => {
  const data = new Uint8Array(Math.ceil(text.length / 8));
  for (let i = 0; i < text.length; i++) data[i >> 3] |= +text[i] << (i & 7);
  return new BitReader(padded(data), 0, text.length);
};
const tags = (...list: number[]) =>
  bits(list.length, 5) + list.map((tag) => "1" + packed(tag)).join("");
const effects = (removed: number[], added: [number, number][]) =>
  "0" +
  [2, 1, removed.length, added.length, ...removed]
    .map((value) => bits(value, 32))
    .join("") +
  added
    .map(([key, effect]) => {
      const body = packed(effect);
      return (
        bits(key, 32) + packed(27) + packed(body.length) + body + packed(0)
      );
    })
    .join("");

/** "a" shows tags. "host" has the effect list of the recording player. */
function status(tagRows: [number, string][], lists: [number, string][] = []) {
  const s = state();
  const group = s.groups.declare("/Net/NetworkGameplayTagNodeIndex", 1, 1);
  for (const [tag, name] of [
    [5, "Gameplay.Module.Track.Damaged"],
    [6, "Gameplay.Module.Gun.Damaged"],
    [7, "Gameplay.Module.Track.Cooldown"],
    [66, "Gameplay.Vision.Spotted"],
    [69, "Gameplay.Vision.UnSpotted"],
  ] as const)
    s.groups.setField(group, tag, name);
  s.setPath(300, "/a/GE_Spotted");
  s.setPath(301, "/a/GE_UnSpotted");
  s.setPath(302, "/a/Default__GE_Module_Engine_Damaged_C");
  const kind = "BP_TyrPlayerState_C";
  s.identities.set(1, { kind, actor: 7, name: "a" });
  s.identities.set(2, { kind, actor: 8, name: "host" });
  const updates = new TagUpdates();
  for (const [t, text] of tagRows)
    updates.add({ t, actor: 7, payload: reader(text) });
  s.tags.set("tags", updates);
  s.calls.set(
    "field7",
    lists.map(([t, text]) => ({
      t,
      actor: 8,
      group: "AbilitySystemComponent",
      payload: reader(text),
    })),
  );
  s.setTime(60);
  return s;
}
test("spotted status comes from tags, or from the effects of the host", () => {
  const seen = (s: State) =>
    readSpotting(s).map((row) => [row.t, row.player, row.seen]);
  assert.deepEqual(
    seen(
      status([
        [0, tags(69, 12)],
        [3, tags(12, 69)],
        [5, tags(66)],
        [9, tags(12)],
      ]),
    ),
    [
      [0, "a", false],
      [5, "a", true],
      [9, "a", null],
    ],
  );
  const lists: [number, string][] = [
    [
      1,
      effects(
        [],
        [
          [4, 301],
          [5, 999],
        ],
      ),
    ],
    [6, effects([4], [[9, 300]])],
    [8, effects([9], [[10, 301]])],
  ];
  assert.deepEqual(seen(status([], lists)), [
    [1, "host", false],
    [6, "host", true],
    [8, "host", false],
  ]);
  assert.deepEqual(seen(status([[0, tags(69) + "0"]])), []);
  lists[1][1] = lists[1][1].slice(0, -9);
  assert.deepEqual(seen(status([], lists)), []);
});
test("modules break and work again", () => {
  const rows = (s: State) =>
    readModules(s).map((row) => [row.start, row.end, row.name, row.module]);
  const list: [number, string][] = [
    [3, tags(5, 7)],
    [8, tags(7)],
    [20, tags(5, 6)],
  ];
  assert.deepEqual(rows(status(list)), [
    [3, 8, "a", "track"],
    [20, 60, "a", "gun"],
    [20, 60, "a", "track"],
  ]);
  assert.deepEqual(
    rows(
      status([
        [3, tags(5)],
        [4, "111"],
      ]),
    ),
    [],
  );
  const engine: [number, string][] = [
    [2, effects([], [[1, 302]])],
    [4, effects([1], [])],
  ];
  assert.deepEqual(rows(status([], engine)), [[2, 4, "host", "engine"]]);
  const twice = [1, 2].map((t) => ({ t, status: new Set(["gun"] as const) }));
  assert.deepEqual(spans(twice, 9), [{ start: 1, end: 9, module: "gun" }]);
});
test("a broken module needs a hit to name its shooter", () => {
  const join = (
    module: "gun" | "track",
    hits: Hit[],
    impacts: number[] = [],
    dead?: number,
  ) =>
    attribute(
      [{ start: 10, end: 15, player: "p1", module }],
      hits,
      new Map([["p1", impacts]]),
      dead === undefined
        ? []
        : [{ t: dead, victim: "p1", killer: null, x: null, y: null }],
      PLAYERS,
      [shell()],
    );
  const known = loss(10.05, { shooter: "p3", x: 0, y: 0 });
  assert.deepEqual(join("track", [known])[0], {
    t: 10,
    end: 15,
    player: "p1",
    module: "track",
    shooter: "p3",
    x: 0,
    y: 0,
  });
  assert.equal(join("track", [loss(10)])[0].shooter, null);
  assert.equal(join("track", [], [9.9])[0].shooter, "p3");
  assert.equal(join("track", [])[0].shooter, null);
  assert.equal(join("track", [], [], 12)[0].end, 12);
  assert.deepEqual(join("gun", [loss(13)]), []);
  assert.equal(join("gun", [loss(10)]).length, 1);
});

const row = (name: string, team: number, more: Partial<Row> = {}): Row => ({
  name,
  team,
  tank: null,
  damage: 1,
  blocked: null,
  assist: null,
  ...more,
});
test("a roster joins the scoreboard and the match", () => {
  const s = state();
  const kind = "BP_PlayerRecord_C";
  s.identities.set(1, { kind, name: "a", team: 0 });
  s.identities.set(2, { kind, name: "b", team: 1 });
  assert.equal(readRoster(s, []).status, "missing");
  assert.equal(readRoster(s, [row("b", 1)]).status, "partial");
  const full = readRoster(s, [row("b", 1), row("a", 0)]);
  assert.equal(full.status, "present");
  assert.deepEqual(
    full.rows.map((r) => r.name),
    ["b", "a"],
  );
  assert.throws(() => readRoster(s, [row("a", 1)]), /Conflicting/);
  assert.throws(() => readRoster(s, [row("a", 0), row("a", 0)]), /Ambiguous/);
  s.identities.set(3, { kind, name: "a", team: 1 });
  assert.throws(() => readRoster(s, []), /Conflicting/);
  assert.throws(() => readRoster(state(), []), /No reliable roster/);
});
test("a squad comes from the party, then the clan", () => {
  const s = state();
  const kind = "BP_TyrPlayerState_C";
  s.identities.set(1, { kind, name: "a", account: "1", clan: "[Tag]" });
  s.identities.set(2, { kind, name: "b", clan: "TAG" });
  const id = "0000000a-0000-0000-0000-000000000000";
  const rows = (party?: string) => [
    row("a", 0, { party }),
    row("b", 0),
    row("c", 0, { party: party?.toUpperCase() }),
    row("d", 1, { party }),
  ];
  assert.deepEqual(suggestSquad(s, rows(), "1"), {
    host: "p1",
    members: ["p1", "p2"],
    source: "clan",
    needsReview: true,
  });
  assert.deepEqual(suggestSquad(s, rows(id), "1"), {
    host: "p1",
    members: ["p1", "p3"],
    source: "party",
    needsReview: true,
  });
  const nobody = id.replace("a", "0");
  assert.equal(suggestSquad(s, rows(nobody), "1")?.source, "clan");
  assert.equal(suggestSquad(s, rows(), "2"), undefined);
});
test("a name loses the characters that nobody can see", () => {
  const name = (text: string) =>
    displayRoster(state(), [row(text, 0)], 43444).p1.name;
  assert.equal(name("Bea"), "Bea");
  assert.equal(name("B\u202ee\u0007a "), "Bea");
  assert.equal(name("\u0007"), "?");
  assert.equal(name("ä".repeat(200)).length, 128);
});
test("a tank name needs the known build and agreeing sources", () => {
  const s = state();
  const kind = "BP_TyrPlayerState_C";
  const me = { kind, name: "a", actor: 1, vehicle: 15443 };
  s.identities.set(1, me);
  const tank = (build: number) =>
    displayRoster(s, [row("a", 0)], build).p1.tank;
  assert.equal(tank(1), null);
  assert.equal(tank(43444), "Arbalest");
  s.links.push({ t: 0, actor: 1, pawn: 5 });
  s.opened.push({
    t: 0,
    channel: 2,
    actor: 5,
    archetype: "Default__BP_Bush_C",
  });
  assert.equal(tank(43444), null);
  s.identities.set(1, { ...me, vehicle: 15439 });
  assert.equal(tank(43444), "Ark");
});
test("every tank of the app has a name in a recording", () => {
  assert.deepEqual([...tankNames].sort(), Object.keys(known).sort());
  // One without a class that we know is still named by its tag.
  const s = state();
  const kind = "BP_TyrPlayerState_C";
  const tank = () => displayRoster(s, [row("a", 0)], 43444).p1.tank;
  s.identities.set(1, { kind, name: "a", actor: 1, vehicle: 15491 });
  assert.equal(tank(), "Terrapin");
  s.links.push({ t: 0, actor: 1, pawn: 5 });
  const archetype = "Default__BP_Something_C";
  s.opened.push({ t: 0, channel: 2, actor: 5, archetype });
  assert.equal(tank(), "Terrapin");
  s.identities.set(1, { kind, name: "a", actor: 1, vehicle: 9 });
  assert.equal(tank(), null);
});
