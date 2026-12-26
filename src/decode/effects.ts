// Status effects of tanks: the tags that every player carries, and the full
// effect list that only the recording player has.
import { pushTo, spend } from "./exact.ts";
import { ABILITIES } from "./properties.ts";
import { type BitReader, fail, recover } from "./reader.ts";
import { playerStates, type State } from "./state.ts";

const LISTS = ["ActiveGameplayEffects", "field7"];
const LIMIT = 200;

/** How the update of a list begins: how many entries went and how many changed. */
export function listHead(bits: BitReader) {
  bits.skip(65);
  const removed = bits.bits(32);
  const changed = bits.bits(32);
  if (removed > LIMIT || changed > LIMIT) fail();
  return { removed, changed };
}
/** Every field of one entry, with its number. */
export function eachField(
  bits: BitReader,
  use: (field: number, value: BitReader) => void,
) {
  for (let field = bits.packed(); field; field = bits.packed())
    use(field, bits.take(bits.packed()));
}

/** One update of the tag list of one player. */
export function readTags(payload: BitReader): Set<number> {
  const bits = payload.copy();
  const result = new Set<number>();
  for (let n = bits.bits(5); n > 0; n--) {
    bits.skip(1);
    result.add(bits.packed());
  }
  if (!bits.done) fail();
  return result;
}

/** One update of the effect list. An effect is undefined when only its details changed. */
export function readEffects(payload: BitReader) {
  const bits = payload.copy();
  const { removed, changed } = listHead(bits);
  const gone: number[] = [];
  for (let i = 0; i < removed; i++) gone.push(bits.bits(32));
  const added = new Map<number, number | undefined>();
  for (let i = 0; i < changed; i++) {
    const key = bits.bits(32);
    let effect: number | undefined;
    eachField(bits, (field, value) => {
      if (field === 27) effect = value.packed();
    });
    added.set(key, effect);
  }
  if (!bits.done) fail();
  return { gone, added };
}

/** Tag updates per player actor, in stream order. */
export function* tagUpdates(state: State) {
  const owners = playerStates(state);
  for (const { rows } of state.tags.values())
    for (const { t, actor, payload } of rows)
      if (owners.has(actor)) yield { t, player: owners.get(actor), payload };
}

/**
 * Follow the effect list of each player that has one. `keep` turns the last part
 * of an effect's path into what the caller needs. A lost update makes the rest
 * unreliable, so such a player is left out.
 */
export function followEffects<T, U>(
  state: State,
  keep: (name: string) => T,
  summary: (live: T[]) => U,
): Map<string | undefined, { t: number; status: U }[]> {
  const owners = playerStates(state);
  const updates = new Map<
    string | undefined,
    { t: number; payload: BitReader }[]
  >();
  for (const { t, actor, group, payload } of LISTS.flatMap(
    (name) => state.calls.get(name) ?? [],
  ))
    if (group.endsWith(ABILITIES) && owners.has(actor) && payload.left > 128)
      pushTo(updates, owners.get(actor), { t, payload });

  const nameOf = (id: number | undefined) => {
    const path = (id !== undefined && state.objects.get(id)?.path) || "";
    return path.slice(path.lastIndexOf("/") + 1);
  };
  const result = new Map<string | undefined, { t: number; status: U }[]>();
  for (const [player, rows] of updates) {
    const live = new Map<number, T>();
    try {
      const timeline = rows
        .sort((a, b) => a.t - b.t)
        .map(({ t, payload }) => {
          const { gone, added } = readEffects(payload);
          for (const key of gone) live.delete(key);
          for (const [key, effect] of added)
            if (effect !== undefined || !live.has(key))
              live.set(key, keep(nameOf(effect)));
          spend(live.size * 20);
          return { t, status: summary([...live.values()]) };
        });
      result.set(player, timeline);
    } catch (error) {
      recover(error);
    }
  }
  return result;
}
