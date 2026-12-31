import {
  advice,
  apart,
  armored,
  findings,
  type Finding,
  type FindingKind,
} from "./advice.ts";
import { type Hide, hidesOf } from "./hides.ts";
import { interactions } from "./interactions.ts";
import { shellsAt } from "./received.ts";
import type { Report } from "./report.ts";
import { scored, shotSummary } from "./shots.ts";
import { standingOf, type Standing } from "./standing.ts";
import { type Work, workOf } from "./stats.ts";
import { type Spawn, spawnOf } from "./spawn.ts";
import { type Squad, squadOf } from "./squad.ts";
import { model, type Tank } from "./tanks.ts";

// Everything that lists and graphs say about one match, for one player. About
// a kilobyte, where the report has a quarter of a megabyte. The server keeps
// one for each player, so after any change of what is in here or of a rule
// behind it, raise the version and fill them again. See docs/hosting.md.
export const briefVersion = 8;
export type Pair = [number, number];
export type Brief = {
  version: typeof briefVersion;
  number: number;
  played?: string;
  map: string;
  durationS: number;
  // Seconds that the server's clock was ahead of this recording.
  ahead: number | null;
  outcome: Report["outcome"];
  standing: Standing | null;
  tank: Tank | null;
  // Where the team began. Missing in summaries from before 29 December 2026.
  from?: Spawn | null;
  // Where the own team stood in bushes at the start. Missing on a map whose
  // bushes nobody knows, and in summaries from before 30 December 2026.
  hides?: Hide[];
  // This player made the recording.
  own: boolean;
  // What to try first, then what to keep.
  tips: Omit<Finding, "weight">[];
  // Every rule that fits, also those that are no tip.
  kinds: FindingKind[];
  // Missing in reports from before damage was read.
  sums: { dealt: number; taken: number } | null;
  // Damage dealt on the scoreboard.
  total: number | null;
  // What the game counted for this player, also when they left after they
  // fell. Missing in summaries from before 31 December 2026.
  work?: Work;
  // The place in the order the own team fell. Eighth is last, or alive.
  place: number | null;
  // For each distance: dealt, taken, hits.
  ranges: [number, number, number][];
  unseen: number;
  // For each opposing tank: dealt, taken, hits.
  rivals: [Tank, number, number, number][];
  // Shells that did damage and shells that were stopped.
  // Who played together, or nothing for a player alone.
  squad: Squad | null;
  armor: { heavy: boolean; sides: Pair[]; front: Pair; rest: Pair } | null;
};

export const edges = [0, 50, 100, 150, 200, Infinity];
// Nine slices of 40 degrees, so that three of them are exactly the front.
const slices = 9;

function placeOf(m: Report, host: string) {
  const team = m.players.find((p) => p.id === host)!.team;
  const mates = new Set(
    m.players.filter((p) => p.team === team).map((p) => p.id),
  );
  if (mates.size !== 8) return null;
  const death = m.deaths.find((d) => d.victim === host);
  // Without a scoreboard the recording may have stopped before the end.
  if (!death) return m.scoreboard === "present" ? 8 : null;
  return (
    1 + m.deaths.filter((d) => mates.has(d.victim) && d.t < death.t).length
  );
}

function armorOf(m: Report, host: string, tank?: Tank): Brief["armor"] {
  if (!m.blocked || !m.hits) return null;
  const sides = Array.from({ length: slices }, (): Pair => [0, 0]);
  const front: Pair = [0, 0],
    rest: Pair = [0, 0];
  for (const shell of shellsAt(m, host)) {
    if (shell.side === null) continue;
    const key = shell.blocked ? 1 : 0;
    const turn = (shell.side + 360) % 360;
    sides[Math.round(turn / (360 / slices)) % slices][key]++;
    (Math.abs(shell.side) <= apart ? front : rest)[key]++;
  }
  return { heavy: !!tank && armored.includes(tank), sides, front, rest };
}

function make(m: Report): Brief {
  const host = m.squadSuggestion.host;
  const tank = model(m, host);
  const ranges = edges.slice(1).map((): Brief["ranges"][number] => [0, 0, 0]);
  const rivals = new Map<Tank, [number, number, number]>();
  let unseen = 0;
  for (const row of interactions(m, host)) {
    if (!row.amount) continue;
    if (row.kind === "taken" && !row.other && row.source === "shell")
      unseen += row.amount;
    if (!row.other) continue;
    const key = row.kind === "dealt" ? 0 : 1;
    const sums = [];
    if (row.range !== undefined)
      sums.push(ranges[edges.slice(1).findIndex((to) => row.range! < to)]);
    const rival = model(m, row.other);
    if (rival) {
      if (!rivals.has(rival)) rivals.set(rival, [0, 0, 0]);
      sums.push(rivals.get(rival)!);
    }
    for (const sum of sums) {
      sum[key] += row.amount;
      sum[2]++;
    }
  }
  const { dealt, taken } = shotSummary(m, host);
  const from = spawnOf(m, host);
  // Without its start, most of the way of a team is not in the recording.
  const hides = from ? hidesOf(m) : undefined;
  return {
    version: briefVersion,
    number: m.number,
    ...(m.played && { played: m.played }),
    map: m.map,
    durationS: m.durationS,
    ahead: m.game?.ahead ?? null,
    outcome: m.outcome,
    standing: standingOf(m),
    tank: tank ?? null,
    from,
    ...(hides && { hides }),
    own: true,
    tips: advice(m, host)
      .sort((a, b) => Number(a.good) - Number(b.good))
      .map(({ kind, good, t, amount, of }) => ({ kind, good, t, amount, of })),
    kinds: findings(m, host).map((f) => f.kind),
    sums: m.hits ? { dealt, taken } : null,
    total: scored(m, host, dealt),
    work: workOf(m, host),
    place: placeOf(m, host),
    ranges,
    unseen,
    rivals: [...rivals].map(([name, sum]) => [name, ...sum]),
    squad: squadOf(m),
    armor: armorOf(m, host, tank),
  };
}

const made = new WeakMap<Report, Brief>();
/** The same report always gives the same object. */
export function briefOf(m: Report): Brief {
  if (!made.has(m)) made.set(m, make(m));
  return made.get(m)!;
}

/** What the server sent, if this version of the app can use it. */
export function readBrief(text: string): Brief | undefined {
  try {
    const b = JSON.parse(text) as Brief;
    return b.version === briefVersion && b.played ? b : undefined;
  } catch {
    return;
  }
}

/** What another recording says about the squad, on the clock of this one. */
function onClock({ squad, ahead }: Brief, first: Brief): Squad | null {
  if (!squad || ahead === first.ahead) return squad;
  const known = ahead !== null && first.ahead !== null;
  const shift = known ? ahead - first.ahead! : 0;
  const { burst, openedAt } = squad;
  return {
    ...squad,
    burst: known && burst ? { ...burst, t: burst.t + shift } : null,
    openedAt: known && openedAt !== null ? openedAt + shift : null,
  };
}

/** One match out of the briefs of every recording of it. Only recordings of
 * the own team count, but the result and the scoreboard may come from anybody.
 */
export function joinBriefs(parts: { b: Brief; team: boolean }[]) {
  const [first, ...more] = parts
    .filter((part) => part.team)
    .map((part) => part.b)
    // The same order as for whole reports in merge.ts.
    .sort((a, b) => Number(b.own) - Number(a.own) || b.durationS - a.durationS);
  if (!first) return;
  const all = [
    first,
    ...more,
    ...parts.filter((part) => !part.team).map((part) => part.b),
  ];
  const outcome = all.find((b) => b.outcome)?.outcome ?? null;
  const total = all.find((b) => b.total !== null)?.total ?? null;
  // Each number from the first recording that knows it.
  const counted = (of: keyof Work) =>
    all.find((b) => typeof b.work?.[of] === "number")?.work![of] ?? null;
  const mates = [first, ...more].filter((b) => b.squad);
  // The one that knows how everybody ended. The other team never sees it.
  const told = mates.find((b) => b.squad!.whole) ?? mates[0];
  return {
    ...first,
    outcome,
    standing: outcome ? null : first.standing,
    total: total && Math.max(total, first.sums?.dealt ?? 0),
    ...(all.some((b) => b.work) && {
      work: {
        dealt: counted("dealt"),
        assist: counted("assist"),
        blocked: counted("blocked"),
        lived: counted("lived"),
      },
    }),
    squad: told ? onClock(told, first) : null,
    place: first.place ?? more.find((b) => b.place !== null)?.place ?? null,
  };
}
