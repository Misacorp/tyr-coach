// What caused a health loss when no shooter is known. Unclear losses stay null.
import { callFields } from "./combat.ts";
import { pushTo, spend } from "./python.ts";
import { ABILITIES } from "./properties.ts";
import { type BitReader, recover } from "./reader.ts";
import { type State } from "./state.ts";
import type { Hit } from "./types.ts";

const CUES = ["NetMulticast_InvokeGameplayCueExecuted_WithParams", "field25"];
const SHELL = "GameplayCue.Vehicle.ShellImpact.";
const CRASH = "GameplayCue.Vehicle.Impact";
// Bits between the hit's vectors and the struck actor, by optional fields.
const ACTOR_OFFSETS = [48, 43, 50, 52, 8, 37];
// The impact is logged up to half a second before the health change.
const BEFORE = 0.5;
const AFTER = 0.15;
const BURN = 20;
const BURN_GAP = 1.6;

export const degrees = (y: number, x: number) =>
  Math.atan2(y, x) * (180 / Math.PI);

/** The tank named in a shell impact, and the direction of the shell. */
function struck(bits: BitReader, pawns: Set<number>) {
  bits.skip(23);
  // Needs an instigator, a causer and a hit result.
  if ((bits.bits(7) & 0b0100011) !== 0b0100011) return undefined;
  bits.packed();
  bits.packed();
  const flags = bits.bits(8);
  bits.skip(32);
  bits.vector(1);
  bits.skip(48);
  if (!(flags & 4)) bits.vector(1);
  if (!(flags & 8)) bits.skip(48);
  const [ax, ay] = bits.vector(1);
  const [bx, by] = bits.vector(1);
  const heading = degrees(by - ay, bx - ax);
  if (!(flags & 64)) bits.skip(32);
  const start = bits.pos;
  for (const offset of ACTOR_OFFSETS) {
    bits.pos = start + offset;
    const pawn = bits.packed();
    if (pawns.has(pawn)) return { pawn, heading };
  }
  return undefined;
}

/** Tag names by number, as this recording lists them. */
export function tagNames(state: State): Map<number, string> {
  for (const [path, group] of state.groups.byPath)
    if (path.endsWith("NetworkGameplayTagNodeIndex")) return group.fields;
  return new Map();
}

/** Shell impacts on known tanks, and the player states that crashed, by time. */
export function readCues(state: State, pawns: Set<number>) {
  const names = tagNames(state);
  const impacts: { t: number; pawn: number; heading: number }[] = [];
  const crashes: { t: number; actor: number }[] = [];
  for (const { t, actor, group, payload } of CUES.flatMap(
    (name) => state.calls.get(name) ?? [],
  )) {
    if (!group.endsWith(ABILITIES)) continue;
    try {
      const fields = callFields(payload);
      const tag = fields.get(0);
      if (!tag) continue;
      tag.skip(1);
      const cue = names.get(tag.packed()) ?? "";
      const context = fields.get(2);
      if (cue === CRASH) crashes.push({ t, actor });
      else if (cue.startsWith(SHELL) && context) {
        const found = struck(context, pawns);
        if (found) impacts.push({ t, ...found });
      }
    } catch (error) {
      recover(error);
    }
  }
  impacts.sort((a, b) => a.t - b.t || a.pawn - b.pawn || a.heading - b.heading);
  crashes.sort((a, b) => a.t - b.t || a.actor - b.actor);
  return { impacts, crashes };
}

/** True when one of the sorted times is close before or after t. */
export function near(
  times: number[] | undefined,
  t: number,
  before = BEFORE,
  after = AFTER,
): boolean {
  if (!times) return false;
  let low = 0;
  let high = times.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (times[middle] < t - before) low = middle + 1;
    else high = middle;
  }
  return low < times.length && times[low] <= t + after;
}

/** Add a source to each hit. The maps hold sorted times by player. */
export function labelSources(
  hits: Hit[],
  impacts: Map<string, number[]>,
  crashes: Map<string, number[]>,
): Hit[] {
  const burns = new Map<string, number[]>();
  for (const hit of hits)
    if (hit.amount === BURN && !hit.shooter) pushTo(burns, hit.victim, hit.t);
  for (const hit of hits) {
    const { t, victim } = hit;
    const ticks = burns.get(victim) ?? [];
    spend(ticks.length);
    if (hit.shooter) hit.source = "shell";
    else if (
      ticks.includes(t) &&
      ticks.some((other) => other !== t && Math.abs(t - other) < BURN_GAP)
    )
      hit.source = "fire";
    else if (near(impacts.get(victim), t)) hit.source = "shell";
    else if (near(crashes.get(victim), t, AFTER)) hit.source = "crash";
    else hit.source = null;
  }
  return hits;
}
