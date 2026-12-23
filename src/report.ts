import type { Match } from "./analysis.ts";

export type Report = Match & {
  number: number;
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
    /^(?:[A-Za-z]+|\/TyrMap[A-Za-z]+\/(?:Maps\/)?Map_[A-Za-z]+)$/.test(value)
  );
}
function location(x: unknown, y: unknown) {
  return bounded(x, 100000, -100000) && bounded(y, 100000, -100000);
}

function series(
  value: unknown,
  keys: string,
  limit: number,
  duration: number,
  validate: (v: Record<string, unknown>) => void,
) {
  list(value, limit);
  let previous = 0;
  for (const sample of value) {
    fields(sample, keys);
    check(bounded(sample.t, duration + 0.001, previous));
    previous = sample.t;
    validate(sample);
  }
}

function validateMatch(m: unknown): asserts m is Report {
  fields(
    m,
    "version number build map durationS scoreboard outcome squadSuggestion players deaths teamHealth",
  );
  check(
    m.version === 1 && natural(m.number) && natural(m.build) && mapLabel(m.map),
  );
  check(bounded(m.durationS, 3600, 0.001));
  check(
    m.scoreboard === "missing" ||
      m.scoreboard === "partial" ||
      m.scoreboard === "present",
  );
  check(m.outcome === null || m.outcome === "win" || m.outcome === "loss");

  const roster = new Map<unknown, number>();
  list(m.players, 16, 2);
  for (const player of m.players) {
    fields(player, "id team tank damage positions");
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
    series(player.positions, "t x y", 10000, m.durationS, (p) =>
      check(location(p.x, p.y)),
    );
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
  check(bundle.version === 1);
  list(bundle.matches, 50, 1);
  const matches: Report[] = [];
  const numbers = new Set<number>();
  for (const match of bundle.matches) {
    validateMatch(match);
    check(!numbers.has(match.number));
    numbers.add(match.number);
    matches.push(match);
  }
  return matches;
}
