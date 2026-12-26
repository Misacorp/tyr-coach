import type { Brief } from "./brief.ts";
import { newest } from "./history.ts";
import type { Burst, Mate, Squad } from "./squad.ts";

// Session v5. Matches that follow each other without a long break. Friends come
// and go, so everything is an average over the matches that each one played.
const longestBreak = 20 * 60;
const enough = 3;
// Below this, chance or a small lead can explain it.
const clear = 1.25;

const began = (b: Brief) => Date.parse(b.played + "Z") / 1000;
/** The matches around this one without a long break, newest first. */
export function sessionOf(list: Brief[], b: Brief): Brief[] {
  if (!b.played) return [b];
  const all = newest(list.filter((x) => x.played));
  const at = all.findIndex((x) => x.number === b.number);
  if (at < 0) return [b];
  const joins = (later: number) =>
    began(all[later]) - began(all[later + 1]) - all[later + 1].durationS <=
    longestBreak;
  let from = at,
    to = at;
  while (from > 0 && joins(from - 1)) from--;
  while (to + 1 < all.length && joins(to)) to++;
  return all.slice(from, to + 1);
}

/** The match with the best moment of a squad in it. */
export function bestOf(session: Brief[]) {
  let best: { b: Brief; burst: Burst } | undefined;
  for (const b of session) {
    const burst = b.squad?.burst;
    if (burst && burst.amount > (best?.burst.amount ?? 0)) best = { b, burst };
  }
  return best;
}

export type Score = {
  name: string;
  you: boolean;
  matches: number;
  // An average, or nothing while no match has a scoreboard.
  damage: number | null;
  assist: number | null;
  blocked: number | null;
  // Out of the matches where everybody's end is known.
  survived: number;
  ends: number;
};
export type Kind =
  | "first"
  | "last"
  | "opened"
  | "finish"
  | "followed"
  | "eyes"
  | "wall"
  | "damage"
  | "back"
  | "medic"
  | "driven"
  | "regained"
  | "focus";
/** What a friend can be celebrated for with a card. */
export type CardKind = Exclude<Kind, "first" | "regained" | "focus">;
export type Highlight = {
  kind: Kind;
  // Nobody when it is about all of them.
  who: Pick<Mate, "name" | "you"> | null;
  whom?: Pick<Mate, "name" | "you">;
  // A number of times, or an average.
  amount: number;
  of: number;
  more?: number;
  // The highest one of those behind the average.
  best?: number;
  // How far it stands out: 1 is what an even split would give.
  lift: number;
};
export type Award = Highlight & { kind: CardKind };

const mean = (list: number[]) =>
  list.length ? list.reduce((a, b) => a + b, 0) / list.length : null;
const known = (list: (number | null)[]) =>
  list.filter((x): x is number => x !== null);

/** Who fell first, or was the only one left. Nobody when it is not certain. */
function ends({ mates, whole }: Squad) {
  const fallen = mates
    .filter((x) => x.fell !== null)
    .sort((a, b) => a.fell! - b.fell!);
  const standing = mates.filter((x) => x.fell === null);
  return {
    first: fallen[0]?.name,
    last: !whole
      ? undefined
      : standing.length === 1
        ? standing[0].name
        : standing.length
          ? undefined
          : fallen.at(-1)!.name,
  };
}

/** Everybody who was in the squad during a session, and what stood out. */
export function scoresOf(session: Brief[]) {
  const squads = session.flatMap((b) => b.squad ?? []);
  const names = new Map<string, Pick<Mate, "name" | "you">>();
  for (const { mates } of squads)
    for (const { name, you } of mates) names.set(name, { name, you });
  const people = [...names.values()].map((who) => {
    const played = squads.filter((q) =>
      q.mates.some((x) => x.name === who.name),
    );
    const own = played.map((q) => q.mates.find((x) => x.name === who.name)!);
    return { who, played, own };
  });
  const scores = people.map(({ who, played, own }): Score => {
    const whole = own.filter((_, i) => played[i].whole);
    return {
      ...who,
      matches: played.length,
      damage: mean(known(own.map((x) => x.damage))),
      assist: mean(known(own.map((x) => x.assist))),
      blocked: mean(known(own.map((x) => x.blocked))),
      survived: whole.filter((x) => x.fell === null).length,
      ends: whole.length,
    };
  });
  scores.sort(
    (a, b) => (b.damage ?? -1) - (a.damage ?? -1) || b.matches - a.matches,
  );

  const found: Highlight[] = [];
  const regulars = people.filter((p) => p.played.length >= enough);
  const top = <T extends { lift: number }>(list: T[]) =>
    list.sort((a, b) => b.lift - a.lift).slice(0, 1);
  /** How often something happened to one of them, against pure chance. */
  const often = (
    kind: Kind,
    name: (q: Squad) => string | null | undefined,
    more?: (own: Mate[]) => number | undefined,
  ) =>
    top(
      regulars.flatMap(({ who, played, own }) => {
        const certain = played.filter((q) => name(q));
        const times = certain.filter((q) => name(q) === who.name).length;
        if (times < enough) return [];
        const chance = mean(certain.map((q) => 1 / q.mates.length))!;
        return {
          kind,
          who,
          amount: times,
          of: certain.length,
          more: more?.(own),
          lift: times / certain.length / chance,
        };
      }),
    );
  /** The highest average, against that of the others. So whoever joined late
   * is not behind. Only matches where it is known count. */
  const highest = (
    kind: Kind,
    least: number,
    key:
      | "damage"
      | "assist"
      | "blocked"
      | "followed"
      | "healed"
      | "regained"
      | "driven",
  ): Highlight[] => {
    const [first, ...others] = regulars
      .map(({ who, own }) => {
        const values = known(own.map((x) => x[key] ?? null));
        const amount = mean(values) ?? 0;
        return { who, amount, of: values.length, best: Math.max(...values) };
      })
      .filter((x) => x.of >= enough)
      .sort((a, b) => b.amount - a.amount);
    if (!others.length || first.amount < least) return [];
    const rest = Math.max(mean(others.map((x) => x.amount))!, least / 2);
    return [{ ...first, kind, lift: first.amount / rest }];
  };
  found.push(
    ...often("first", (q) => ends(q).first),
    ...often(
      "last",
      (q) => ends(q).last,
      (own) => {
        const alone = own.map((x) => x.alone).filter(Boolean);
        return alone.length > 1 ? Math.round(mean(alone)!) : undefined;
      },
    ),
    ...often("opened", (q) => q.opened),
    ...highest("eyes", 300, "assist"),
    ...highest("wall", 200, "blocked"),
    ...highest("damage", 1000, "damage"),
    ...highest("followed", 50, "followed"),
    ...highest("medic", 100, "healed"),
    ...highest("regained", 100, "regained"),
    ...highest("driven", 1000, "driven"),
    ...top(
      regulars.flatMap(({ who, own }) =>
        regulars.flatMap(({ who: whom, played }) => {
          const amount = own
            .flatMap((x) => x.finished)
            .filter((name) => name === whom.name).length;
          const of = played.filter((q) =>
            q.mates.some((x) => x.name === who.name),
          ).length;
          if (amount < 3 || of < enough) return [];
          const kind = "finish" as const;
          return { kind, who, whom, amount, of, lift: amount / of / 0.2 };
        }),
      ),
    ),
  );
  // Somebody nearby hits back in 2 to 5 of 100 cases without meaning to.
  const backing = regulars.flatMap(({ who: whom, own }) => {
    const of = own.reduce((n, x) => n + x.struck, 0);
    return regulars.flatMap(({ who }) => {
      const amount = own.reduce((n, x) => n + (x.backed[who.name] ?? 0), 0);
      if (amount < 5) return [];
      const kind = "back" as const;
      return { kind, who, whom, amount, of, lift: amount / of / 0.12 };
    });
  });
  found.push(...top(backing));
  const all = squads.flatMap((q) => q.mates);
  const dealt = all.reduce((n, x) => n + x.dealt, 0);
  const shared = all.reduce((n, x) => n + x.shared, 0);
  if (squads.length >= enough && dealt && shared / dealt >= 0.25)
    found.push({
      kind: "focus",
      who: null,
      amount: Math.round((100 * shared) / dealt),
      of: squads.length,
      lift: shared / dealt / 0.2,
    });
  const highlights = found
    .filter((x) => x.lift >= clear || (x.best !== undefined && x.lift > 1))
    .sort((a, b) => b.lift - a.lift);
  return { matches: squads.length, scores, highlights };
}

const isAward = (h: Highlight): h is Award =>
  h.kind !== "first" && h.kind !== "regained" && h.kind !== "focus";
/** One thing to celebrate for each friend, and what else is clear. Falling
 * first and being healed are no reasons for a card. */
export function awardsOf(highlights: Highlight[]) {
  const awards = new Map<string, Award>();
  for (const h of highlights)
    if (h.who && isAward(h) && !awards.has(h.who.name))
      awards.set(h.who.name, h);
  const given = [...awards.values()];
  // The scores beside it show already who dealt the most.
  const others = highlights.filter(
    (h) =>
      h.kind !== "damage" && h.lift >= clear && !given.some((x) => x === h),
  );
  return { given, others };
}

/** The match that shows best what somebody is known for. */
export type Proof = {
  number: number;
  map: string;
  tank: Mate["tank"];
  // What they did in it, and out of how many.
  amount: number;
  of?: number;
  // Where to begin watching.
  at: number;
};
/** The best matches for this, the newest first. More than one when they are
 * the same. */
function peaks(matches: Brief[], { kind, who, whom }: Award): Proof[] {
  type Best = Pick<Proof, "amount" | "of"> & { rank?: number; at?: number };
  const inMatch = (q: Squad, x: Mate): Best | undefined => {
    const some = (amount?: number | null) => (amount ? { amount } : undefined);
    switch (kind) {
      case "last":
        return ends(q).last === x.name ? { amount: x.alone } : undefined;
      case "opened":
        // The earliest one is the best one.
        return q.opened === x.name && q.openedAt !== null
          ? { amount: q.openedAt, rank: -q.openedAt, at: q.openedAt - 3 }
          : undefined;
      case "finish":
        return some(x.finished.filter((name) => name === whom?.name).length);
      case "followed":
        return some(x.followed);
      case "eyes":
        return some(x.assist);
      case "wall":
        return some(x.blocked);
      case "damage":
        return some(x.damage);
      case "medic":
        return some(x.healed);
      case "driven":
        return some(x.driven);
      case "back": {
        const other = q.mates.find((y) => y.name === whom?.name);
        const amount = other?.backed[x.name];
        return amount ? { amount, of: other.struck } : undefined;
      }
    }
  };
  const found = newest(matches).flatMap(({ number, map, squad }) => {
    const mate = squad?.mates.find((x) => x.name === who?.name);
    const best = squad && mate && inMatch(squad, mate);
    if (!best) return [];
    const { amount, of, rank = amount, at = 0 } = best;
    const proof = { number, map, tank: mate.tank, amount, at: Math.max(0, at) };
    return [{ rank, proof: of === undefined ? proof : { ...proof, of } }];
  });
  const most = Math.max(...found.map((x) => x.rank));
  return found.filter((x) => x.rank === most).map((x) => x.proof);
}
/** One match for each card. Where several are the same, it takes a map that no
 * other card shows. */
export function proofsOf(matches: Brief[], given: Award[]) {
  const proofs = new Map<CardKind, Proof>();
  const choices = given.map((h) => ({ h, all: peaks(matches, h) }));
  // First those that have no choice.
  for (const { h, all } of choices.sort(
    (a, b) => a.all.length - b.all.length,
  )) {
    const shown = [...proofs.values()].map((x) => x.map);
    const proof = all.find((x) => !shown.includes(x.map)) ?? all[0];
    if (proof) proofs.set(h.kind, proof);
  }
  return proofs;
}

/** Cards v2. What each friend did in one match that the others did much less of.
 * Whoever did nothing like that has no card. */
export function cardsOf(b: Brief): { award: Award; proof: Proof }[] {
  const { squad, map, number } = b;
  if (!squad) return [];
  const { mates } = squad;
  type Found = { who: Mate; amount: number; whom?: Mate; of?: number };
  const finished = (x: Mate): Found => {
    const times = mates.map((whom) => ({
      whom,
      amount: x.finished.filter((name) => name === whom.name).length,
    }));
    return { who: x, ...times.sort((a, b) => b.amount - a.amount)[0] };
  };
  const backed = (x: Mate): Found => {
    const times = mates.map((whom) => ({
      whom,
      amount: whom.backed[x.name] ?? 0,
      of: whom.struck,
    }));
    return { who: x, ...times.sort((a, b) => b.amount - a.amount)[0] };
  };
  const plain =
    (
      key:
        | "damage"
        | "assist"
        | "blocked"
        | "followed"
        | "healed"
        | "driven"
        | "alone",
    ) =>
    (who: Mate): Found => ({ who, amount: who[key] ?? 0 });
  // Below these numbers nothing is worth a card.
  const kinds: [CardKind, number, (x: Mate) => Found][] = [
    ["damage", 1000, plain("damage")],
    ["eyes", 300, plain("assist")],
    ["wall", 200, plain("blocked")],
    ["medic", 100, plain("healed")],
    ["followed", 50, plain("followed")],
    ["last", 150, plain("alone")],
    ["driven", 1000, plain("driven")],
    ["finish", 2, finished],
    ["back", 2, backed],
    [
      "opened",
      1,
      (who) => ({ who, amount: squad.opened === who.name ? 1 : 0 }),
    ],
  ];
  const all = kinds.flatMap(([kind, least, look]) => {
    const [first, ...rest] = mates
      .map(look)
      .sort((a, b) => b.amount - a.amount);
    if (first.amount < least || !(first.amount > rest[0]?.amount)) return [];
    const usual = Math.max(mean(rest.map((x) => x.amount))!, least / 2);
    const above = first.amount / usual;
    if (above < clear) return [];
    // Somebody always lands the first hit, so anything else says more.
    const lift = kind === "opened" ? 1 : above;
    const { who, whom, of } = first;
    const amount = kind === "opened" ? (squad.openedAt ?? 0) : first.amount;
    const award: Award = { kind, who, whom, amount, of: of ?? 1, lift };
    const proof = { number, map, tank: who.tank, amount, of, at: 0 };
    return [{ award, proof }];
  });
  const names = new Set<string>();
  return all
    .sort((a, b) => b.award.lift - a.award.lift)
    .filter(({ award }) => {
      const { name } = award.who!;
      return !names.has(name) && names.add(name);
    });
}
