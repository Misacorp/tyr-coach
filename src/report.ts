import { moduleNames, statNames, type Match, zoneNames } from "./analysis.ts";

import { isTank } from "./tanks.ts";
export type Report = Match & {
  roster?: Record<string, { name: string; tank: string | null }>;
  number: number;
  // The clock of the recording computer when the match began. No time zone.
  played?: string;
  // The same id in every recording of a match, and how many seconds the clock
  // of the server was ahead of this recording.
  game?: { id: string; ahead: number };
  scoreboard: "missing" | "present" | "partial";
  outcome: "win" | "loss" | null;
  squadSuggestion: {
    host: string;
    members: string[];
    source: "self" | "clan" | "party";
    needsReview: boolean;
  };
};

export const reportByteLimit = 59_999_999;

function check(ok: unknown): asserts ok {
  if (!ok) throw new Error("INVALID_REPORT");
}

// No pass-through fields, even in nested samples. Never include input in errors.
function fields(
  value: unknown,
  keys: string,
): asserts value is Record<string, unknown> {
  const names = keys.split(" ");
  check(value && typeof value === "object" && !Array.isArray(value));
  check(
    Object.keys(value).length === names.length &&
      names.every((k) => Object.hasOwn(value, k)),
  );
}
function list(
  value: unknown,
  max: number,
  min = 0,
): asserts value is unknown[] {
  check(Array.isArray(value) && value.length >= min && value.length <= max);
}
function bounded(x: unknown, max: number, min = 0): x is number {
  return typeof x === "number" && x >= min && x <= max;
}
function natural(value: unknown): value is number {
  return bounded(value, Number.MAX_SAFE_INTEGER) && Number.isSafeInteger(value);
}
function mapLabel(value: unknown) {
  return (
    typeof value === "string" &&
    value.length <= 128 &&
    /^(?:[A-Za-z]+|\/TyrMap[A-Za-z]+\/(?:Maps\/)?Map_[A-Za-z]+(?:_V\d{1,3})?)$/.test(
      value,
    )
  );
}
function location(x: unknown, y: unknown) {
  return bounded(x, 100000, -100000) && bounded(y, 100000, -100000);
}

const angle = (x: unknown) => bounded(x, 180, -180);
const moment = (value: unknown) =>
  typeof value === "string" &&
  /^20\d\d-\d\d-\d\dT\d\d:\d\d:\d\d$/.test(value) &&
  !Number.isNaN(Date.parse(value));
export const isGame = (value: unknown): value is string =>
  typeof value === "string" &&
  /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(value);
// Impacts and shots are logged separately, so allow a small overlap.
const launched = (fired: unknown, t: unknown) =>
  bounded(fired, (t as number) + 1);

function series(
  value: unknown,
  keys: string | ((sample: object) => string),
  limit: number,
  duration: number,
  validate: (v: Record<string, unknown>) => void,
) {
  list(value, limit);
  let previous = 0;
  for (const sample of value) {
    fields(sample, typeof keys === "string" ? keys : keys(Object(sample)));
    check(bounded(sample.t, duration + 0.001, previous));
    previous = sample.t;
    validate(sample);
  }
}

function validateMatch(
  m: unknown,
  privateRoster: boolean,
): asserts m is Report {
  fields(
    m,
    "version number build map durationS scoreboard outcome squadSuggestion players deaths teamHealth" +
      (privateRoster ? " roster" : "") +
      // A date can identify a match, so only the private bundle may hold one.
      (privateRoster && Object.hasOwn(Object(m), "played") ? " played" : "") +
      (privateRoster && Object.hasOwn(Object(m), "game") ? " game" : "") +
      (Object.hasOwn(Object(m), "hits") ? " health hits" : "") +
      (Object.hasOwn(Object(m), "spotted") ? " spotted" : "") +
      (Object.hasOwn(Object(m), "modules") ? " modules" : "") +
      (Object.hasOwn(Object(m), "blocked") ? " blocked" : "") +
      (Object.hasOwn(Object(m), "missed") ? " missed" : "") +
      (Object.hasOwn(Object(m), "heals") ? " heals" : "") +
      (Object.hasOwn(Object(m), "counts") ? " counts" : "") +
      (Object.hasOwn(Object(m), "reloads") ? " reloads" : "") +
      (Object.hasOwn(Object(m), "camo") ? " camo" : "") +
      (Object.hasOwn(Object(m), "bases") ? " bases" : "") +
      (Object.hasOwn(Object(m), "zones") ? " zones" : "") +
      (Object.hasOwn(Object(m), "clockEnd") ? " clockEnd" : ""),
  );
  check(
    m.version === 1 && natural(m.number) && natural(m.build) && mapLabel(m.map),
  );
  check(bounded(m.durationS, 3600, 0.001));
  check(m.played === undefined || moment(m.played));
  if (m.game !== undefined) {
    fields(m.game, "id ahead");
    check(isGame(m.game.id) && bounded(m.game.ahead, 1e6));
  }
  check(
    m.scoreboard === "missing" ||
      m.scoreboard === "partial" ||
      m.scoreboard === "present",
  );
  check(m.outcome === null || m.outcome === "win" || m.outcome === "loss");

  const roster = new Map<unknown, number>();
  list(m.players, 16, 2);
  for (const player of m.players) {
    fields(
      player,
      "id team tank damage positions" +
        (Object.hasOwn(Object(player), "blocked") ? " blocked assist" : "") +
        (Object.hasOwn(Object(player), "headings") ? " headings" : ""),
    );
    for (const total of [player.blocked, player.assist])
      check(
        total === undefined ||
          total === null ||
          (natural(total) && m.scoreboard !== "missing"),
      );
    check(
      player.id === "p" + (roster.size + 1) &&
        (player.team === 0 || player.team === 1),
    );
    roster.set(player.id, player.team);
    check(
      player.tank === null ||
        (typeof player.tank === "string" &&
          /^[A-Za-z]{1,64}$/.test(player.tank)),
    );
    check(
      player.damage === null
        ? m.scoreboard !== "present"
        : natural(player.damage) && m.scoreboard !== "missing",
    );
    // Reports from before 25 December 2026 have no height.
    const place = (p: object) => "t x y" + (Object.hasOwn(p, "z") ? " z" : "");
    series(player.positions, place, 10000, m.durationS, (p) =>
      check(
        location(p.x, p.y) &&
          (p.z === undefined || bounded(p.z, 100000, -100000)),
      ),
    );
    if (player.headings !== undefined)
      series(player.headings, "t hull gun", 10000, m.durationS, (h) =>
        check(angle(h.hull) && angle(h.gun)),
      );
  }
  if (privateRoster) {
    fields(m.roster, [...roster.keys()].join(" "));
    for (const entry of Object.values(m.roster)) {
      fields(entry, "name tank");
      check(
        typeof entry.name === "string" &&
          entry.name.trim().length > 0 &&
          entry.name.length <= 128 &&
          !/[\p{Cc}\p{Bidi_Control}]/u.test(entry.name),
      );
      check(entry.tank === null || isTank(entry.tank));
    }
  }
  const teams = new Set(roster.values());
  check(teams.size === 2);
  const squad = m.squadSuggestion;
  fields(squad, "host members source needsReview");
  check(roster.has(squad.host) && typeof squad.needsReview === "boolean");
  list(squad.members, 8, 1);
  check(
    squad.members.includes(squad.host) &&
      new Set(squad.members).size === squad.members.length,
  );
  check(squad.members.every((id) => roster.get(id) === roster.get(squad.host)));
  check(
    squad.source === "party" ||
      (squad.needsReview &&
        (squad.source === "clan"
          ? squad.members.length > 1
          : squad.source === "self" && squad.members.length === 1)),
  );

  series(m.deaths, "t victim killer x y", 64, m.durationS, (d) => {
    check(roster.has(d.victim) && (d.killer === null || roster.has(d.killer)));
    check((d.x === null && d.y === null) || location(d.x, d.y));
  });
  const final = new Map<number, number>();
  series(m.teamHealth, "t team hp", 4096, m.durationS, (h) => {
    check(
      typeof h.team === "number" && teams.has(h.team) && bounded(h.hp, 1000000),
    );
    final.set(h.team, h.hp);
  });
  if (m.hits !== undefined) {
    series(m.health, "t player hp", 10000, m.durationS, (h) =>
      check(roster.has(h.player) && bounded(h.hp, 100000)),
    );
    list(m.hits, 10000);
    const sourced = m.hits.some((h) => Object.hasOwn(Object(h), "source"));
    const aimed = m.hits.some((h) => Object.hasOwn(Object(h), "side"));
    const keys =
      "t victim amount shooter x y" +
      (sourced ? " source" : "") +
      (aimed ? " fired heading side" : "");
    series(m.hits, keys, 10000, m.durationS, (h) => {
      check(roster.has(h.victim) && natural(h.amount) && h.amount > 0);
      check(
        h.shooter === null
          ? h.x === null && h.y === null
          : roster.has(h.shooter) &&
              roster.get(h.shooter) !== roster.get(h.victim) &&
              location(h.x, h.y),
      );
      if (sourced)
        check(
          h.source === "shell" ||
            ((h.source === "ram" || h.source === "glom") &&
              h.shooter !== null) ||
            (h.shooter === null &&
              (h.source === null ||
                h.source === "fire" ||
                h.source === "crash")),
        );
      if (aimed) {
        // A ram has no launch, and the launch of a Glom charge can be unseen.
        check(
          h.shooter === null || h.source === "ram"
            ? h.fired === null
            : (h.source === "glom" && h.fired === null) ||
                launched(h.fired, h.t),
        );
        check(h.heading === null ? h.side === null : angle(h.heading));
        check(h.side === null || angle(h.side));
      }
    });
  }
  if (m.blocked !== undefined)
    series(
      m.blocked,
      "t victim shooter x y fired heading side",
      10000,
      m.durationS,
      (b) => {
        check(roster.has(b.victim) && angle(b.heading));
        check(b.side === null || angle(b.side));
        check(
          b.shooter === null
            ? b.x === null && b.y === null && b.fired === null
            : roster.has(b.shooter) &&
                roster.get(b.shooter) !== roster.get(b.victim) &&
                location(b.x, b.y) &&
                launched(b.fired, b.t),
        );
      },
    );
  if (m.missed !== undefined)
    series(m.missed, "t shooter x y fired endX endY", 10000, m.durationS, (b) =>
      check(
        roster.has(b.shooter) &&
          location(b.x, b.y) &&
          location(b.endX, b.endY) &&
          launched(b.fired, b.t),
      ),
    );
  if (m.heals !== undefined)
    series(m.heals, "t player healer amount", 10000, m.durationS, (h) =>
      check(
        roster.has(h.player) &&
          h.healer !== h.player &&
          roster.has(h.healer) &&
          roster.get(h.healer) === roster.get(h.player) &&
          natural(h.amount) &&
          h.amount > 0,
      ),
    );
  if (m.spotted !== undefined)
    series(m.spotted, "t player seen", 10000, m.durationS, (s) =>
      check(
        roster.has(s.player) &&
          (s.seen === null || typeof s.seen === "boolean"),
      ),
    );
  if (m.modules !== undefined) {
    const known: readonly unknown[] = moduleNames;
    const keys = "t end player module shooter x y";
    series(m.modules, keys, 10000, m.durationS, (b) =>
      check(
        roster.has(b.player) &&
          known.includes(b.module) &&
          bounded(b.end, m.durationS as number, b.t as number) &&
          (b.shooter === null
            ? b.x === null && b.y === null
            : roster.has(b.shooter) &&
              roster.get(b.shooter) !== roster.get(b.player) &&
              location(b.x, b.y)),
      ),
    );
  }
  if (m.counts !== undefined) {
    const known: readonly unknown[] = statNames;
    series(m.counts, "t player stat total", 10000, m.durationS, (c) =>
      check(roster.has(c.player) && known.includes(c.stat) && natural(c.total)),
    );
  }
  if (m.camo !== undefined)
    series(m.camo, "t player value", 10000, m.durationS, (c) =>
      check(roster.has(c.player) && bounded(c.value, 100)),
    );
  if (m.bases !== undefined)
    series(
      m.bases,
      "t team points attackers defenders",
      10000,
      m.durationS,
      (b) =>
        check(
          (b.team === 0 || b.team === 1) &&
            natural(b.points) &&
            bounded(b.points, 1000) &&
            [b.attackers, b.defenders].every(
              (n) => natural(n) && bounded(n, 16),
            ),
        ),
    );
  if (m.zones !== undefined) {
    const known: readonly unknown[] = zoneNames;
    list(m.zones, 50);
    for (const zone of m.zones) {
      fields(zone, "kind x y taken");
      check(known.includes(zone.kind) && location(zone.x, zone.y));
      // A zone can open again after the recording stopped.
      series(zone.taken, "t end", 1000, m.durationS, (row) =>
        check(bounded(row.end, (row.t as number) + 600, row.t as number)),
      );
    }
  }
  check(m.clockEnd === undefined || bounded(m.clockEnd, 7200));
  if (m.reloads !== undefined)
    series(m.reloads, "t end player", 10000, m.durationS, (r) =>
      check(
        roster.has(r.player) &&
          bounded(r.end, m.durationS as number, r.t as number),
      ),
    );
  if (m.outcome !== null) {
    const hostTeam = roster.get(squad.host)!;
    check(m.scoreboard === "present" && final.size === 2);
    check(final.get(m.outcome === "loss" ? hostTeam : 1 - hostTeam) === 0);
    check(final.get(m.outcome === "win" ? hostTeam : 1 - hostTeam)! > 0);
  }
}

export function parseReports(text: string): Report[] {
  check(
    text.length <= reportByteLimit &&
      new TextEncoder().encode(text).byteLength <= reportByteLimit,
  );
  let bundle: unknown;
  try {
    bundle = JSON.parse(text);
  } catch {
    throw new Error("INVALID_REPORT");
  }
  fields(bundle, "version matches");
  check(bundle.version === 1 || bundle.version === 2);
  list(bundle.matches, 50, 1);
  const matches: Report[] = [];
  const numbers = new Set<number>();
  for (const match of bundle.matches) {
    validateMatch(match, bundle.version === 2);
    check(!numbers.has(match.number));
    numbers.add(match.number);
    matches.push(match);
  }
  return matches;
}
