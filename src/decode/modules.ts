// Broken modules: when they break, when they work again, who broke them.
import { nearest, rivalShots, shooter, teamsOf, tracksOf } from "./combat.ts";
import { followEffects, readTags, tagUpdates } from "./effects.ts";
import { compareText, least, pushTo, spend } from "./python.ts";
import { recover } from "./reader.ts";
import { near, tagNames } from "./sources.ts";
import { type State } from "./state.ts";
import type { Broken, Hit, Loss, Module, Player, Shot } from "./types.ts";

const KINDS: readonly string[] = [
  "ability",
  "bonus",
  "engine",
  "fire",
  "gun",
  "track",
  "turret",
] satisfies Module[];
const TAG = /^Gameplay\.Module\.(\w+)\.Damaged$/;
const EFFECT = /^Default__GE_Module_(\w+?)_Damaged_C$/;
const TOGETHER = 0.15; // Seconds between a health change and the module it broke.

function kind(pattern: RegExp, name: string | undefined): Module | undefined {
  const found = pattern.exec(name ?? "")?.[1].toLowerCase();
  return found && KINDS.includes(found) ? (found as Module) : undefined;
}

type Update = { t: number; status: Set<Module> };
/** One broken module of one player, from break to repair. */
type Span = { start: number; end: number; module: Module };

export function spans(timeline: Update[], end: number): Span[] {
  const live = new Map<Module, number>();
  const result: Span[] = [];
  for (const { t, status } of timeline.toSorted((a, b) => a.t - b.t)) {
    for (const [module, start] of live)
      if (!status.has(module)) {
        result.push({ start, end: t, module });
        live.delete(module);
      }
    for (const module of status) if (!live.has(module)) live.set(module, t);
  }
  for (const [module, start] of live) result.push({ start, end, module });
  return result;
}

const known = (modules: (Module | undefined)[]) =>
  new Set(modules.filter((module) => module !== undefined));

/** Broken modules by player name. Skips a player whose data is unclear. */
export function readModules(state: State) {
  const names = tagNames(state);
  const tagged = new Map<string | undefined, Update[]>();
  const unclear = new Set<string | undefined>();
  for (const { t, player, payload } of tagUpdates(state))
    try {
      const tags = [...readTags(payload)];
      const status = known(tags.map((tag) => kind(TAG, names.get(tag))));
      pushTo(tagged, player, { t, status });
    } catch (error) {
      recover(error);
      unclear.add(player);
    }
  // The recording player has a full effect list instead of tags.
  const effects = followEffects(state, (name) => kind(EFFECT, name), known);
  for (const [player, rows] of effects)
    if (!tagged.has(player) && !unclear.has(player)) tagged.set(player, rows);

  const result: (Span & { name: string })[] = [];
  for (const [name, timeline] of tagged)
    if (name !== undefined && !unclear.has(name))
      for (const span of spans(timeline, state.time))
        result.push({ ...span, name });
  return result.sort(
    (a, b) =>
      a.start - b.start ||
      a.end - b.end ||
      compareText(a.name, b.name) ||
      compareText(a.module, b.module),
  );
}

/** Join each broken module to the hit that broke it. */
export function attribute(
  rows: (Span & { player: string })[],
  hits: Hit[],
  impacts: Map<string, number[]>,
  deaths: Loss[],
  players: Player[],
  shots: Shot[],
): Broken[] {
  const teams = teamsOf(players);
  const tracks = tracksOf(players);
  const died = new Map(deaths.map((d) => [d.victim, d.t]));
  const result: Broken[] = [];
  for (const { start, end, player, module } of rows) {
    spend(hits.length);
    const hit = least(
      hits.filter(
        (h) => h.victim === player && Math.abs(h.t - start) <= TOGETHER,
      ),
      (h) => Math.abs(h.t - start),
    );
    const struck = near(impacts.get(player), start);
    // Some tanks switch their own gun off for a moment. That is not damage.
    if (module === "gun" && !hit && !struck) continue;
    let by: { shooter: string; x: number | null; y: number | null } | undefined;
    if (hit) {
      if (hit.shooter) by = { shooter: hit.shooter, x: hit.x, y: hit.y };
    } else if (struck) {
      const target = nearest(tracks.get(player)!, start);
      const shot =
        target &&
        shooter(rivalShots(shots, teams, player, start), target, start);
      if (shot) by = { shooter: shot.player, x: shot.x, y: shot.y };
    }
    result.push({
      t: start,
      end: Math.min(end, Math.max(start, died.get(player) ?? end)),
      player,
      module,
      shooter: by?.shooter ?? null,
      x: by?.x ?? null,
      y: by?.y ?? null,
    });
  }
  return result.sort((a, b) => a.t - b.t);
}
