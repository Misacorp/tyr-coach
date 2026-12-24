import type { Report } from "./report";
import { ourSide } from "./data";
import s from "./board.module.css";
type Hit = { victim: string; shooter: string | null };
export function sideOf(m: Report, id: string) {
  if (id === m.squadSuggestion.host) return "you";
  return m.players.find((p) => p.id === id)?.team === ourSide(m)
    ? "friendly"
    : "opponent";
}
export function roleOf(m: Report, id: string) {
  return s[sideOf(m, id)];
}
// Friendly fire is left out of hits, so a shell always comes from the other side.
export function dealerOf(m: Report, hit: Hit) {
  if (sideOf(m, hit.victim) !== "opponent") return s.opponent;
  return hit.shooter === m.squadSuggestion.host ? s.you : s.friendly;
}
/** Paint of a damage number: who dealt it on opponents, who took it on us. */
export function damageOf(m: Report, hit: Hit) {
  const side = sideOf(m, hit.victim);
  if (side !== "opponent") return side === "you" ? s.hurt : s.mateHurt;
  return hit.shooter === m.squadSuggestion.host ? s.scored : s.mateScored;
}
