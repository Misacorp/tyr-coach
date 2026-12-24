import { readContainer } from "./container.ts";
import { normalize } from "./normalize.ts";
import { casefold, compareText, refill, strip } from "./python.ts";
import { players } from "./roster.ts";
import { type State } from "./state.ts";
import { readStream } from "./stream.ts";
import type { DecodedMatch } from "./types.ts";

export type { DecodedMatch } from "./types.ts";

/** Nobody in the recording has the given name. `names` lists who does. */
export class HostUnknown extends Error {
  readonly names: string[];

  constructor(names: string[]) {
    super("Unknown host");
    this.name = "HostUnknown";
    this.names = names;
  }
}

/** Account of the player with this display name. */
function findHost(state: State, host: string | undefined): string {
  const wanted = casefold(strip(host ?? ""));
  const known = players(state).filter((row) => row.account && row.name);
  const accounts = new Set(
    known
      .filter((row) => wanted && casefold(strip(row.name!)) === wanted)
      .map((row) => row.account!),
  );
  if (accounts.size > 1) throw new Error("Ambiguous host");
  if (!accounts.size) {
    const names = new Set(known.map((row) => row.name!));
    if (!names.size) throw new Error("Recording names no players");
    throw new HostUnknown([...names].sort(compareText));
  }
  return [...accounts][0];
}

/**
 * Read one finished .replay file. `host` is the display name of the player to
 * review. Errors never hold names, ids or paths, except HostUnknown.names.
 */
export function decodeReplay(
  bytes: Uint8Array,
  options: { host?: string; number?: number },
): DecodedMatch {
  refill();
  const container = readContainer(bytes);
  const state = readStream(container);
  const account = findHost(state, options.host);
  return normalize(container, state, account, options.number ?? 1);
}
