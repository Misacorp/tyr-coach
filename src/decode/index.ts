import { readContainer } from "./container.ts";
import { normalize } from "./normalize.ts";
import { casefold, compareText, refill, strip } from "./exact.ts";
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

type Options = { host?: string; number?: number };

/** The match, the account behind the name, and those of all players. A report
 * must never hold an account. Only the server learns them, so that everybody
 * finds the matches they were in. */
export function decodeWithAccount(bytes: Uint8Array, options: Options) {
  refill();
  const container = readContainer(bytes);
  const state = readStream(container);
  const account = findHost(state, options.host);
  const { match, accounts } = normalize(
    container,
    state,
    account,
    options.number ?? 1,
  );
  return { account, accounts, match };
}

/**
 * Read one finished .replay file. `host` is the display name of the player to
 * review. Errors never hold names, ids or paths, except HostUnknown.names.
 */
export const decodeReplay = (
  bytes: Uint8Array,
  options: Options,
): DecodedMatch => decodeWithAccount(bytes, options).match;
