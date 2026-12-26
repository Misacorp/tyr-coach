import type { Match } from "./analysis.ts";

export type Share = {
  // The other tank, or what did it when that is not known.
  other: string | null;
  cause: NonNullable<NonNullable<Match["hits"]>[number]["source"]> | "unknown";
  amount: number;
};
/** Who one tank hit, or who hit it, with the largest amount first. The amounts
 * add up to what the recording holds. */
export function sharesOf(m: Match, id: string, kind: "dealt" | "taken") {
  const found = new Map<string, Share>();
  for (const h of m.hits ?? []) {
    if ((kind === "dealt" ? h.shooter : h.victim) !== id) continue;
    const other = kind === "dealt" ? h.victim : h.shooter;
    const cause = h.source ?? "unknown";
    const key = other ?? "?" + cause;
    const share = found.get(key) ?? { other, cause, amount: 0 };
    share.amount += h.amount;
    found.set(key, share);
  }
  return [...found.values()].sort((a, b) => b.amount - a.amount);
}
