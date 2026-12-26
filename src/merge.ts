import type { Report } from "./report.ts";

// Two recordings of one match show the same hit up to this many seconds apart.
const blur = 1;

/** The same match with another player in the middle. */
export function seenBy(m: Report, id: string): Report {
  const { host, members, source } = m.squadSuggestion;
  if (id === host) return m;
  const team = (who: string) => m.players.find((p) => p.id === who)!.team;
  const flip = { win: "loss", loss: "win" } as const;
  return {
    ...m,
    outcome: m.outcome && team(id) !== team(host) ? flip[m.outcome] : m.outcome,
    // The recording only says who queued together with its own player.
    squadSuggestion:
      members.includes(id) && source !== "self"
        ? { ...m.squadSuggestion, host: id }
        : { host: id, members: [id], source: "self", needsReview: true },
  };
}

/** The ids of `other` in terms of `m`, or nothing when names do not fit. */
function translate(m: Report, other: Report) {
  const key = (r: Report, id: string) =>
    r.players.find((p) => p.id === id)!.team + " " + r.roster?.[id].name;
  const ids = new Map(m.players.map((p) => [key(m, p.id), p.id]));
  const pairs = other.players.map((p) => [p.id, ids.get(key(other, p.id))]);
  const found = new Set(pairs.map(([, id]) => id));
  if (ids.size < m.players.length || found.size < pairs.length) return;
  return found.has(undefined)
    ? undefined
    : new Map(pairs as [string, string][]);
}

/**
 * Merge v1. Complete one recording with another one of the same match.
 *
 * The scoreboard and the result may come from anybody. What happened after the
 * first recording stopped comes only from the same team: the other team saw
 * tanks that this player could not know about, and tips must not use that.
 * Before that moment nothing is added, because a hit that both show slightly
 * differently would count twice.
 */
export function complete(m: Report, other: Report): Report {
  if (!m.game || !other.game || m.game.id !== other.game.id) return m;
  const ids = translate(m, other);
  if (!ids) return m;
  const team = (r: Report) =>
    r.players.find((p) => p.id === r.squadSuggestion.host)!.team;
  const result = { ...m };
  if (m.scoreboard !== "present" && other.scoreboard === "present") {
    const back = new Map([...ids].map(([theirs, ours]) => [ours, theirs]));
    result.players = m.players.map((p) => {
      const row = other.players.find((x) => x.id === back.get(p.id));
      if (!row) return p;
      const { tank, damage, blocked, assist } = row;
      return { ...p, tank: tank ?? p.tank, damage, blocked, assist };
    });
    // Somebody whom the other recording does not know has no total.
    result.scoreboard = back.size < m.players.length ? "partial" : "present";
    const host = [...ids].find(([, id]) => id === m.squadSuggestion.host);
    if (host && result.scoreboard === "present")
      result.outcome = seenBy(other, host[0]).outcome;
  }

  // From the clock of the other recording to this one, by way of the server.
  const shift = other.game.ahead - m.game.ahead;
  const cut = m.durationS,
    end = other.durationS + shift;
  if (team(m) !== team(other) || end <= cut + blur) return result;
  const id = (theirs: string) => ids.get(theirs)!;
  const who = (theirs: string | null) => (theirs === null ? null : id(theirs));
  const when = (t: number) => Math.round((t + shift) * 1000) / 1000;
  const later = <T extends { t: number }>(rows: T[] = []) =>
    rows
      .map((row) => ({ ...row, t: when(row.t) }))
      .filter((row) => row.t > cut);

  result.durationS = when(other.durationS);
  result.players = result.players.map((p) => {
    const row = other.players.find((x) => ids.get(x.id) === p.id);
    if (!row) return p;
    return {
      ...p,
      positions: [...p.positions, ...later(row.positions)],
      headings: p.headings && [...p.headings, ...later(row.headings)],
    };
  });
  const dead = new Set(m.deaths.map((d) => d.victim));
  result.deaths = [
    ...m.deaths,
    ...later(other.deaths)
      .map((d) => ({ ...d, victim: id(d.victim), killer: who(d.killer) }))
      .filter((d) => !dead.has(d.victim)),
  ];
  result.teamHealth = [...m.teamHealth, ...later(other.teamHealth)];
  const named = <T extends { t: number; player: string }>(rows?: T[]) =>
    later(rows).map((row) => ({ ...row, player: id(row.player) }));
  if (m.health) result.health = [...m.health, ...named(other.health)];
  if (m.spotted) result.spotted = [...m.spotted, ...named(other.spotted)];
  if (m.heals)
    result.heals = [
      ...m.heals,
      ...named(other.heals).map((h) => ({ ...h, healer: id(h.healer) })),
    ];
  // Running totals of the game, so nothing counts twice.
  if (m.counts) result.counts = [...m.counts, ...named(other.counts)];
  if (m.camo) result.camo = [...m.camo, ...named(other.camo)];
  if (m.bases) result.bases = [...m.bases, ...later(other.bases)];
  if (m.zones)
    result.zones = m.zones.map((zone) => {
      const same = other.zones?.find(
        (z) =>
          z.kind === zone.kind && Math.hypot(z.x - zone.x, z.y - zone.y) < 5,
      );
      const more = later(same?.taken)
        .map((row) => ({ ...row, end: when(row.end) }))
        // Both recordings can show the one at the seam.
        .filter(
          (row) =>
            !zone.taken.some((x) => Math.abs(row.end - x.end) <= 2 * blur),
        );
      return { ...zone, taken: [...zone.taken, ...more] };
    });
  if (m.reloads) {
    const theirs = (other.reloads ?? []).map((r) => ({
      t: when(r.t),
      end: when(r.end),
      player: id(r.player),
    }));
    result.reloads = [
      // The end of the first recording cut a reload short. The other one knows
      // how long it took.
      ...m.reloads.map((r) => {
        const same = theirs.find(
          (x) => x.player === r.player && x.t <= cut && x.end > cut,
        );
        return r.end >= cut && same ? { ...r, end: same.end } : r;
      }),
      ...theirs.filter((x) => x.t > cut),
    ];
  }
  type Shot = {
    t: number;
    victim: string;
    shooter: string | null;
    fired?: number | null;
  };
  const paired = <T extends Shot>(rows?: T[]) =>
    later(rows).map((row) => ({
      ...row,
      victim: id(row.victim),
      shooter: who(row.shooter),
      ...(typeof row.fired === "number" && { fired: when(row.fired) }),
    }));
  if (m.blocked) result.blocked = [...m.blocked, ...paired(other.blocked)];
  if (m.missed)
    result.missed = [
      ...m.missed,
      ...later(other.missed).map((row) => ({
        ...row,
        shooter: id(row.shooter),
        fired: when(row.fired),
      })),
    ];
  if (m.hits)
    result.hits = [
      ...m.hits,
      ...paired(other.hits).filter(
        (h) =>
          h.t > cut + blur ||
          !m.hits!.some(
            (x) =>
              x.victim === h.victim &&
              x.amount === h.amount &&
              h.t - x.t <= 2 * blur,
          ),
      ),
    ];
  if (m.modules) {
    const theirs = (other.modules ?? []).map((b) => ({
      ...b,
      t: when(b.t),
      end: when(b.end),
      player: id(b.player),
      shooter: who(b.shooter),
    }));
    result.modules = [
      // What was broken at the end of the first recording stays broken for as
      // long as the other one says.
      ...m.modules.map((b) => {
        const same = theirs.find(
          (x) =>
            x.player === b.player &&
            x.module === b.module &&
            x.t <= cut + blur &&
            x.end > cut,
        );
        return b.end >= cut && same ? { ...b, end: same.end } : b;
      }),
      ...theirs.filter(
        (x) =>
          x.t > cut &&
          !m.modules!.some(
            (b) =>
              b.end >= cut &&
              b.player === x.player &&
              b.module === x.module &&
              x.t <= cut + blur,
          ),
      ),
    ];
  }
  return result;
}

/** One recording, and which of its players is the one who looks. */
export type Part = { m: Report; seat: string };
/** One match out of every recording of it. */
export function join(parts: Part[]) {
  const side = ({ m, seat }: Part) => {
    const team = (id: string) => m.players.find((p) => p.id === id)?.team;
    return team(seat) === team(m.squadSuggestion.host);
  };
  // One's own recording first, then the longest. Never one of the other team.
  const own = parts
    .filter(side)
    .sort(
      (a, b) =>
        Number(b.m.squadSuggestion.host === b.seat) -
          Number(a.m.squadSuggestion.host === a.seat) ||
        b.m.durationS - a.m.durationS,
    );
  if (!own.length) return;
  const [first, ...more] = own;
  return [...more, ...parts.filter((part) => !own.includes(part))].reduce(
    (m, part) => complete(m, part.m),
    seenBy(first.m, first.seat),
  );
}
