import { position, type Match } from "./analysis.ts";
import { knownTo, metres } from "./known.ts";
import { choice } from "./odds.ts";
import { shotView } from "./shots.ts";

// Hiding v1. What a shot from hiding cost. Evidence: docs/replays.md.
const near = 200;
const after = 10;

/** The shot from hiding that cost most: it got the tank spotted, with a known
 * opponent within 200 m. The cost is the health lost in the next ten seconds.
 * Nothing when the tank dealt as much in that time. */
export function gaveAway(m: Match, id: string, least: number) {
  const { positions } = m.players.find((p) => p.id === id)!;
  const sum = (list: { amount: number }[]) =>
    list.reduce((n, h) => n + h.amount, 0);
  const dealt = (m.hits ?? []).filter(
    (h) => h.shooter === id && h.source === "shell",
  );
  // A shell that did nothing gives a tank away as well.
  const shots = [...dealt, ...(m.missed ?? []), ...(m.blocked ?? [])]
    .flatMap((h) => (h.shooter === id ? (h.fired ?? []) : []))
    .sort((a, b) => a - b);
  let worst: { t: number; amount: number; until: number } | undefined;
  for (const t of shots) {
    if (shotView(m, id, t) !== "revealed" || !choice(m, id, t)) continue;
    const me = position(positions, t);
    if (!me || !knownTo(m, id, t, 5).some((at) => metres(at, me) <= near))
      continue;
    const lost = m.hits!.filter(
      (h) => h.victim === id && h.t > t && h.t <= t + after,
    );
    const back = dealt.filter((h) => h.fired! >= t && h.fired! <= t + after);
    const amount = sum(lost);
    if (lost.length < 2 || amount < least || amount <= sum(back)) continue;
    if (amount > (worst?.amount ?? 0))
      worst = { t, amount, until: lost.at(-1)!.t };
  }
  return worst;
}
