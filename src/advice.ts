import { alone, flanked } from "./alone.ts";
import { position } from "./analysis.ts";
import { choice, extra, localOdds, standing } from "./odds.ts";
import { between, shared as both } from "./pincer.ts";
import { ourSide } from "./data.ts";
import { gaveAway } from "./hiding.ts";
import { expected } from "./known.ts";
import type { Report } from "./report.ts";
import { shellsAt, turn, type Shell } from "./received.ts";
import { scored, shotView } from "./shots.ts";
import { healedBy, spottingOf } from "./squad.ts";
import { model, type Tank } from "./tanks.ts";
import { tracked } from "./tracked.ts";

export const findingKinds = [
  "flank",
  "tracked",
  "between",
  "outnumbered",
  "crossfire",
  "alone",
  "side",
  "unseen",
  "revealed",
  "apart",
  "front",
  "turned",
  "hidden",
  "focus",
  "pincer",
  "trade",
  "spotting",
] as const;
export type FindingKind = (typeof findingKinds)[number];
export type Finding = {
  kind: FindingKind;
  good: boolean;
  // The moment to look at, when there is one.
  t: number | null;
  // Damage for most kinds. A number of shells, hits or tanks for the others.
  amount: number;
  of: number;
  weight: number;
  // Opponents to point out at that moment, and the last loss it is about.
  guns?: string[];
  until?: number;
};

// Player advice v8. Reasons, evidence and rejected ideas: docs/replays.md.
const window = 10;
export const apart = 60;
// Two shells are only one crossfire if the tank had not moved on in between.
const together = 6;
const moved = 40;
const share = 0.3;

// Most of the front of these tanks resists 75 mm, most of the side does not.
export const armored: readonly Tank[] = [
  "Atlas",
  "Fortis",
  "Helio",
  "Maul",
  "Pyre",
  "Rook",
  "Tricera",
];
type Loss = { t: number; amount: number };

/** The start of the ten seconds that weigh most, a little earlier for context. */
function peak(list: Loss[]) {
  let best = { t: 0, sum: -1 };
  for (const first of list) {
    const sum = list
      .filter((h) => h.t >= first.t && h.t - first.t <= window)
      .reduce((n, h) => n + h.amount, 0);
    if (sum > best.sum) best = { t: first.t, sum };
  }
  return Math.max(0, best.t - 2);
}

const most = <T extends Loss>(list: T[]) =>
  list.reduce((best, x) => (x.amount > best.amount ? x : best));

/** Shells that reached one place while another came from a different direction. */
export function crossfire(m: Report, id: string, list: Shell[]) {
  const track = m.players.find((p) => p.id === id)!.positions;
  return list.filter((a) =>
    list.some((b) => {
      if (Math.abs(a.t - b.t) > together || turn(a.heading, b.heading) < apart)
        return false;
      const from = position(track, a.t),
        to = position(track, b.t);
      return from && to && Math.hypot(from.x - to.x, from.y - to.y) < moved;
    }),
  );
}

/** Losses that seen opponents in greater numbers announced seconds before. */
export function outnumbered(m: Report, id: string) {
  const rows = [];
  for (const h of m.hits ?? []) {
    if (h.victim !== id || standing(m, id, h.t).ours < 4) continue;
    // Early enough to act on, and close enough to still matter.
    for (const before of [9, 7, 5]) {
      const odds = localOdds(m, id, h.t - before);
      if (!odds || odds.theirs - odds.ours < extra) continue;
      rows.push({ t: h.t, amount: h.amount, warned: h.t - before, ...odds });
      break;
    }
  }
  return rows;
}

/** Exchanges in which no teammate hit the same opponent around that time. */
export function unshared(m: Report, id: string) {
  const mine = (m.hits ?? []).flatMap((h) => {
    const rival =
      h.shooter === id ? h.victim : h.victim === id ? h.shooter : null;
    return rival ? [{ t: h.t, amount: h.amount, rival }] : [];
  });
  return {
    all: mine.length,
    list: mine.filter(
      (h) =>
        !m.hits!.some(
          (o) =>
            o.victim === h.rival &&
            o.shooter &&
            o.shooter !== id &&
            Math.abs(o.t - h.t) <= 20,
        ),
    ),
  };
}

/** Shells that met the front after a first one hit elsewhere from there. */
export function turned(list: Shell[]) {
  const known = list.filter((h) => h.side !== null);
  for (const [i, first] of known.entries()) {
    if (Math.abs(first.side!) <= 45) continue;
    const same = (h: Shell) => turn(h.heading, first.heading) <= 45;
    if (known.slice(0, i).some((h) => first.t - h.t < 20 && same(h))) continue;
    const later = known.filter(
      (h) => h.t - first.t > 1.5 && h.t - first.t <= 25 && same(h),
    );
    if (later.length >= 2 && later.every((h) => Math.abs(h.side!) <= 45))
      return { t: Math.max(0, first.t - 2), shells: later.length };
  }
}

// Only shells that followed an earlier one from the same direction count, so
// there was time to turn. A tank with a broken track or engine could not.
export function sideShown(m: Report, id: string, list: Shell[]) {
  const pairs = crossfire(m, id, list);
  const stuck = (t: number) =>
    m.modules?.some(
      (b) =>
        b.player === id &&
        (b.module === "track" || b.module === "engine") &&
        b.t < t - 0.3 &&
        b.end > t - 2,
    );
  return list.filter(
    (a) =>
      a.side !== null &&
      Math.abs(a.side) > apart &&
      !pairs.includes(a) &&
      !stuck(a.t) &&
      list.some(
        (b) =>
          a.t - b.t >= 1.5 &&
          a.t - b.t <= 15 &&
          turn(a.heading, b.heading) < 45,
      ),
  );
}

/** Everything one finished match supports about one player, clearest first. */
export function findings(m: Report, id: string): Finding[] {
  const health = Math.max(
    0,
    ...(m.health ?? []).filter((h) => h.player === id).map((h) => h.hp),
  );
  if (!m.hits || !health) return [];
  const tank = model(m, id);
  const heavy = tank !== undefined && armored.includes(tank);
  const ours = m.players.find((p) => p.id === id)!.team === ourSide(m);
  const shells = shellsAt(m, id);
  const dealt = m.hits.filter((h) => h.shooter === id);
  const sum = (list: Loss[]) => list.reduce((n, h) => n + h.amount, 0);
  const found: Finding[] = [];
  const cost = (kind: FindingKind, list: Loss[]) => {
    const amount = sum(list);
    if (list.length < 2 || amount < share * health) return;
    const weight = amount / health;
    found.push({ kind, good: false, t: peak(list), amount, of: 0, weight });
  };
  cost(
    "crossfire",
    crossfire(m, id, shells).filter((h) => choice(m, id, h.t)),
  );
  cost("alone", alone(m, id));
  if (heavy) cost("side", sideShown(m, id, shells));
  // Our side is always recorded. Opponents only while we see them.
  if (ours) {
    cost(
      "unseen",
      shells.filter(
        (h) =>
          !h.shooter && !h.blocked && choice(m, id, h.t) && !expected(m, id, h),
      ),
    );
    const assist = m.players.find((p) => p.id === id)!.assist ?? 0;
    const shot = gaveAway(m, id, share * health);
    if (shot)
      found.push({
        kind: "revealed",
        good: false,
        t: Math.max(0, shot.t - 2),
        amount: shot.amount,
        of: health,
        weight: 1 + shot.amount / health,
      });
    // Goes first. Everything after it began with this decision.
    const way = flanked(m, id);
    if (
      way &&
      way.shells > 1 &&
      way.amount >= share * health &&
      assist < health
    )
      found.push({
        kind: "flank",
        good: false,
        t: Math.max(0, way.t - 2),
        amount: way.amount,
        of: Math.round(way.gap),
        weight: 4 + way.amount / health,
        until: way.until,
      });
    // Goes next. What two sides did to a tank that drove on in plain sight
    // began with driving on.
    const stop = tracked(m, id, share * health);
    if (stop)
      found.push({
        kind: "tracked",
        good: false,
        t: Math.max(0, stop.t - 2),
        amount: stop.amount,
        of: 0,
        weight: 3 + stop.amount / health,
        until: stop.until,
      });
    // Also names a decision, and what was known at that moment.
    const caught = between(m, id, share * health);
    if (caught.length) {
      const { t, amount, guns, end: until } = most(caught);
      const weight = 2 + amount / health;
      const of = guns.length;
      const kind = "between";
      found.push({ kind, good: false, t, amount, of, weight, guns, until });
    }
    const late = outnumbered(m, id);
    const amount = sum(late);
    if (late.length > 1 && amount >= share * health)
      found.push({
        kind: "outnumbered",
        good: false,
        t: late[0].warned,
        amount,
        of: late[0].theirs,
        // The best supported warning, and the one with most time to act.
        weight: 1 + amount / health,
      });
    // Only when little came of it. It never outranks a costlier mistake.
    const { all, list } = unshared(m, id);
    if (
      all >= 5 &&
      list.length >= 0.75 * all &&
      sum(dealt) < health &&
      assist < health
    )
      found.push({
        kind: "apart",
        good: false,
        t: peak(list),
        amount: list.length,
        of: all,
        weight: 0,
      });
  }

  const praise = (
    kind: FindingKind,
    ok: boolean,
    amount: number,
    of: number,
    weight: number,
    t: number | null = null,
  ) => ok && found.push({ kind, good: true, t, amount, of, weight });
  const known = shells.filter((h) => h.side !== null);
  const facingIt = known.filter((h) => Math.abs(h.side!) <= apart);
  const front = facingIt.length;
  praise(
    "front",
    heavy && known.length >= 4 && front / known.length >= 0.75,
    front,
    known.length,
    front / known.length,
    front ? peak(facingIt.map((h) => ({ t: h.t, amount: 1 }))) : null,
  );
  const facing = heavy && turned(known);
  if (facing) praise("turned", true, facing.shells, 0, 1.05, facing.t);
  const unseen = dealt.filter((h) => shotView(m, id, h.fired) === "hidden");
  praise(
    "hidden",
    sum(unseen) >= share * health,
    sum(unseen),
    sum(dealt),
    1 + sum(unseen) / health,
    unseen.length ? peak(unseen) : null,
  );
  const shared = dealt.filter((h) =>
    m.hits!.some(
      (o) =>
        o.victim === h.victim &&
        o.shooter &&
        o.shooter !== id &&
        Math.abs(o.t - h.t) <= window,
    ),
  );
  praise(
    "focus",
    dealt.length >= 5 && shared.length / dealt.length >= 2 / 3,
    shared.length,
    dealt.length,
    shared.length / dealt.length,
    shared.length ? peak(shared) : null,
  );
  // Without a fallen target there is little to celebrate.
  const pairs = both(m, id);
  const won = pairs.filter((x) => x.fell);
  praise(
    "pincer",
    pairs.length >= 2 && won.length > 0,
    pairs.length,
    won.length,
    1 + sum(pairs) / health,
    won.length ? Math.max(0, most(won).t - 2) : null,
  );
  const spotting =
    spottingOf({
      assist: m.players.find((p) => p.id === id)!.assist ?? null,
      healed: healedBy(m, id),
      tank: model(m, id) ?? null,
    }) ?? 0;
  praise(
    "spotting",
    spotting >= health,
    spotting,
    health,
    1 + spotting / health,
  );
  // Recorded hits decide, so matches with and without a scoreboard compare.
  praise(
    "trade",
    sum(dealt) >= health,
    scored(m, id, sum(dealt)) ?? sum(dealt),
    health,
    sum(dealt) / health,
    dealt.length ? peak(dealt) : null,
  );
  return found.sort((a, b) => b.weight - a.weight);
}

/** One thing to repeat and one to try, never a list. */
export function advice(m: Report, id: string) {
  const all = findings(m, id);
  return [all.find((f) => f.good), all.find((f) => !f.good)].filter(
    (f) => f !== undefined,
  );
}
