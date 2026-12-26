import type { Brief } from "./brief.ts";
import { pushTo } from "./decode/exact.ts";
import { newest } from "./history.ts";
import type { Burst, Mate, Squad } from "./squad.ts";

// Session v3. Matches that follow each other without a long break. Friends come
// and go, so everything is an average over the matches that each one played.
const longestBreak = 20 * 60;
const enough = 3;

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

/** Whether the next match would begin a new session. `now` is in milliseconds. */
export function isOver([last]: Brief[], now: number) {
  // Without a time zone, so it is the clock of this computer.
  const end = Date.parse(last.played ?? "") + 1000 * last.durationS;
  return now - end > 1000 * longestBreak;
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
  | "focus";
export type Highlight = {
  kind: Kind;
  // Nobody when it is about all of them.
  who: Pick<Mate, "name" | "you"> | null;
  whom?: Pick<Mate, "name" | "you">;
  amount: number;
  of: number;
  more?: number;
};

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

  // How far each one stands out: 1 is what an even split would give.
  const found: (Highlight & { lift: number })[] = [];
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
  /** The highest sum, and the highest average for whoever joined late, both
   * against the others. Only matches where it is known count. */
  const highest = (
    kind: Kind,
    least: number,
    key: "damage" | "assist" | "blocked" | "followed",
  ) => {
    const rows = regulars
      .map(({ who, own }) => {
        const values = known(own.map((x) => x[key]));
        const amount = values.reduce((a, b) => a + b, 0);
        return { who, amount, of: values.length };
      })
      .filter((x) => x.of >= enough);
    const best = (
      value: (x: (typeof rows)[number]) => number,
      floor: number,
    ) => {
      const [first, ...others] = [...rows].sort((a, b) => value(b) - value(a));
      if (!others.length || first.amount < least) return [];
      const rest = Math.max(mean(others.map(value))!, floor);
      return [{ kind, ...first, lift: value(first) / rest }];
    };
    const [sum] = best((x) => x.amount, least / 2);
    const [average] = best((x) => x.amount / x.of, least / 2 / enough);
    if (!sum || !average) return sum ? [sum] : [];
    return average.who === sum.who ? [sum] : [sum, average];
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
    ...highest("eyes", 1000, "assist"),
    ...highest("wall", 500, "blocked"),
    ...highest("damage", 3000, "damage"),
    ...highest("followed", 300, "followed"),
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
  const highlights: Highlight[] = found
    .filter((x) => x.lift >= 1.25)
    .sort((a, b) => b.lift - a.lift)
    .map(({ lift: _, ...rest }) => rest);
  return { matches: squads.length, scores, highlights };
}

/** One thing to celebrate for each friend, and what is left. Falling first is
 * no reason for a card. */
export function awardsOf(highlights: Highlight[]) {
  const reasons = new Map<string, Highlight[]>();
  for (const h of highlights)
    if (h.who && h.kind !== "first") pushTo(reasons, h.who.name, h);
  const given: Highlight[] = [];
  const free = (h: Highlight) => !given.some((x) => x.kind === h.kind);
  // Whoever has the fewest reasons chooses first, so that more get a card.
  for (const list of [...reasons.values()].sort((a, b) => a.length - b.length))
    given.push(...list.filter(free).slice(0, 1));
  given.sort((a, b) => highlights.indexOf(a) - highlights.indexOf(b));
  // The scores beside it show already who dealt the most.
  const others = highlights.filter(
    (h, i) =>
      h.kind !== "damage" &&
      free(h) &&
      highlights.findIndex((x) => x.kind === h.kind) === i,
  );
  return { given, others };
}

export type Proof = { map: string; tank: Mate["tank"] };
/** The matches where somebody did most of what they are known for, the newest
 * first. More than one when they are the same. */
function peaks(matches: Brief[], { kind, who, whom }: Highlight): Proof[] {
  const inMatch = (q: Squad, x: Mate): number => {
    const once = (name?: string | null) => Number(name === x.name);
    switch (kind) {
      case "first":
        return once(ends(q).first);
      case "last":
        return once(ends(q).last) && 1 + (x.alone ?? 0);
      case "opened":
        return once(q.opened);
      case "finish":
        return x.finished.filter((name) => name === whom?.name).length;
      case "followed":
        return x.followed;
      case "eyes":
        return x.assist ?? 0;
      case "wall":
        return x.blocked ?? 0;
      case "damage":
        return x.damage ?? 0;
      case "back":
        return q.mates.find((y) => y.name === whom?.name)?.backed[x.name] ?? 0;
      case "focus":
        return 0;
    }
  };
  const found = newest(matches).flatMap(({ map, squad }) => {
    const mate = squad?.mates.find((x) => x.name === who?.name);
    const amount = squad && mate ? inMatch(squad, mate) : 0;
    return mate && amount > 0 ? [{ map, tank: mate.tank, amount }] : [];
  });
  const most = Math.max(...found.map((x) => x.amount));
  return found
    .filter((x) => x.amount === most)
    .map(({ map, tank }) => ({ map, tank }));
}
/** One match for each card. Where several are the same, it takes a map that no
 * other card shows. */
export function proofsOf(matches: Brief[], given: Highlight[]) {
  const proofs = new Map<Kind, Proof>();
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
