import type { Report } from "./report.ts";

// One shell that reached a tank, whether it cost health or not.
export type Shell = {
  t: number;
  amount: number;
  heading: number;
  side: number | null;
  shooter: string | null;
  blocked: boolean;
};

/** Every shell with a known direction that reached one tank, in time order. */
export function shellsAt(m: Report, id: string): Shell[] {
  const list: Shell[] = [];
  for (const h of m.hits ?? [])
    if (h.victim === id && typeof h.heading === "number")
      list.push({
        t: h.t,
        amount: h.amount,
        heading: h.heading,
        side: h.side ?? null,
        shooter: h.shooter,
        blocked: false,
      });
  for (const b of m.blocked ?? [])
    if (b.victim === id)
      list.push({
        t: b.t,
        amount: 0,
        heading: b.heading,
        side: b.side,
        shooter: b.shooter,
        blocked: true,
      });
  return list.sort((a, b) => a.t - b.t);
}

export const turn = (a: number, b: number) =>
  Math.abs(((((a - b + 180) % 360) + 360) % 360) - 180);

/** The middle one, or the higher of two. */
export const median = (list: number[]) =>
  [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];

// The scoreboard total when the recording has one. Otherwise each blocked shell
// counts as the shooter's typical shell in this match, which runs about a
// quarter low. See docs/replays.md#blocked-shells.
export function blockedDamage(m: Report, id: string) {
  const official = m.players.find((p) => p.id === id)?.blocked;
  if (typeof official === "number") return { amount: official, exact: true };
  if (!m.blocked) return;
  const shells = (m.hits ?? []).filter((h) => h.source === "shell");
  const typical = (from: typeof shells) => median(from.map((h) => h.amount));
  const amount = m.blocked
    .filter((b) => b.victim === id)
    .reduce((n, b) => {
      const own = shells.filter((h) => h.shooter && h.shooter === b.shooter);
      return n + (typical(own) ?? typical(shells) ?? 0);
    }, 0);
  return { amount, exact: false };
}
