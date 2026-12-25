// The game's own running totals of every player, as the match goes on.
import { spend } from "./exact.ts";
import { type BitReader, fail, recover } from "./reader.ts";
import { tagNames } from "./sources.ts";
import { PLAYER_RECORD, type State } from "./state.ts";
import type { Count, Stat } from "./types.ts";

const STATS = new Map<string | undefined, Stat>([
  ["Gameplay.Stats.Damage", "damage"],
  ["Gameplay.Stats.AssistDamage", "assist"],
  ["Gameplay.Stats.DamageTaken", "taken"],
  ["Gameplay.Stats.Blocked", "blocked"],
  ["Gameplay.Stats.Destroyed", "kills"],
]);
const LIMIT = 200;
const TAG = 1;
const TOTAL = 2;

/** One update: the totals that changed, by the number of their tag. */
export function readTotals(payload: BitReader): Map<number, number> {
  const bits = payload.copy();
  bits.skip(65);
  const removed = bits.bits(32);
  const changed = bits.bits(32);
  if (removed > LIMIT || changed > LIMIT) fail();
  bits.skip(removed * 32);
  const result = new Map<number, number>();
  for (let i = 0; i < changed; i++) {
    bits.skip(33); // Key, and a checksum mark.
    let tag: number | undefined;
    let total: number | undefined;
    for (let field = bits.packed(); field; field = bits.packed()) {
      const value = bits.take(bits.packed());
      if (field === TAG) {
        value.skip(1);
        tag = value.packed();
      } else if (field === TOTAL) total = value.bits(32);
    }
    if (tag !== undefined && total !== undefined) result.set(tag, total);
  }
  if (!bits.done) fail();
  return result;
}

/** Every change of a total, by time. `ids` turns names into players. */
export function readCounts(state: State, ids: Map<string, string>): Count[] {
  const names = tagNames(state);
  const owners = new Map<number, string>();
  for (const { kind, actor, name } of state.identities.values()) {
    const player = ids.get(name ?? "");
    if (kind === PLAYER_RECORD && actor && player) owners.set(actor, player);
  }
  const last = new Map<string, number>();
  const result: Count[] = [];
  for (const { t, actor, payload } of state.calls.get("StatTags") ?? []) {
    const player = owners.get(actor);
    if (!player) continue;
    spend(10);
    try {
      for (const [tag, total] of readTotals(payload)) {
        const stat = STATS.get(names.get(tag));
        if (!stat) continue;
        const key = player + " " + stat;
        if (last.get(key) === total) continue;
        last.set(key, total);
        result.push({ t, player, stat, total });
      }
    } catch (error) {
      recover(error); // The next update of this total repairs the gap.
    }
  }
  return result.sort((a, b) => a.t - b.t);
}
