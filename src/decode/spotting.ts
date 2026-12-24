// Spotted status for every player, hidden opponents included.
import { followEffects, readTags, tagUpdates } from "./effects.ts";
import { pushTo } from "./python.ts";
import { recover } from "./reader.ts";
import { tagNames } from "./sources.ts";
import { type State } from "./state.ts";

const SEEN = "Gameplay.Vision.Spotted";
const HIDDEN = "Gameplay.Vision.UnSpotted";

type Status = { t: number; status: boolean | null };
const clear = (seen: boolean, hidden: boolean) =>
  seen === hidden ? null : seen;

function fromTags(state: State): Map<string | undefined, Status[]> {
  const numbers = new Map(
    [...tagNames(state)].map(([number, name]) => [name, number]),
  );
  const has = (tags: Set<number>, name: string) => {
    const number = numbers.get(name);
    return number !== undefined && tags.has(number);
  };
  const result = new Map<string | undefined, Status[]>();
  try {
    for (const { t, player, payload } of tagUpdates(state)) {
      const tags = readTags(payload);
      const status = clear(has(tags, SEEN), has(tags, HIDDEN));
      pushTo(result, player, { t, status });
    }
    return result;
  } catch (error) {
    recover(error);
    return new Map();
  }
}

/** Status changes by player name. Null means the recording is unclear. */
export function readSpotting(state: State) {
  const status = followEffects(
    state,
    (name) => name,
    (live) =>
      clear(
        live.some((name) => name.includes("GE_Spotted")),
        live.some((name) => name.includes("GE_UnSpotted")),
      ),
  );
  // Tags win. Only the recording player lacks them.
  for (const [player, rows] of fromTags(state)) status.set(player, rows);
  const result: { t: number; player?: string; seen: boolean | null }[] = [];
  for (const [player, rows] of status) {
    let last: boolean | null = null;
    for (const row of rows.sort((a, b) => a.t - b.t)) {
      if (row.status !== last)
        result.push({ t: row.t, player, seen: row.status });
      last = row.status;
    }
  }
  return result.sort((a, b) => a.t - b.t);
}
