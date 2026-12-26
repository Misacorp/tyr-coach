// Ported from tyr_replay, MIT License. Copyright (c) 2026 legomaster188,
// Copyright (c) 2019 Shiqan. The full notice is at the top of stream.ts.
import { callFields } from "./combat.ts";
import { least, pushTo, round, spend } from "./exact.ts";
import { type BitReader, recover, type Vector } from "./reader.ts";
import { PLAYER_STATE, type State } from "./state.ts";

/** One line of the final scoreboard. Null means unreadable. */
export type Row = {
  name: string;
  team: number;
  party?: string;
  tank: string | null;
  damage: number | null;
  blocked: number | null;
  assist: number | null;
};

// Tank numbers in the scoreboard, by internal code name.
const TANKS = new Map([
  [5, "Blink"],
  [6, "Brawler"],
  [7, "Bush"],
  [8, "CanOpener"],
  [9, "Deadeye"],
  [10, "Drone"],
  [11, "Healer"],
  [12, "Ram"],
  [13, "Ranger"],
  [14, "Tempest"],
  [15, "SentinelTank"],
  [16, "Helio"],
  [17, "Sonar"],
  [19, "Stealth"],
  [20, "Vanguard"],
  [21, "Vtol"],
  [22, "Rook"],
]);

// Bits from the end of a player's name to each value. The fields have no
// names in the stream, so these were found by comparing complete matches.
const TANK = 18;
const TEAM = 49;
const DAMAGE = 97;
const BLOCKED = 145;
const ASSIST = 193;
const KILLS = 241;

const PARTY =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\n?$/i;
const MAX_NAME = 256;
const strict = { fatal: true, ignoreBOM: true };
const utf8 = new TextDecoder("utf-8", strict);
const utf16 = new TextDecoder("utf-16le", strict);

/** Teams by player name. The first one seen counts. */
function teamsByName(state: State): Map<string, number> {
  const teams = new Map<string, number>();
  for (const { name, team } of state.identities.values())
    if (name && team !== undefined && !teams.has(name)) teams.set(name, team);
  return teams;
}

type Text = { text: string; start: number; end: number };

/** A complete text at exactly this place, or nothing. */
function textAt(block: BitReader, start: number): Text | undefined {
  const bits = block.copy();
  bits.pos = start;
  const size = bits.bits(32) | 0;
  if (size === 0 || Math.abs(size) > MAX_NAME) return undefined;
  const unit = size < 0 ? 2 : 1;
  const length = Math.abs(size) * unit;
  if (length * 8 > bits.left) return undefined;
  spend(length);
  const bytes = bits.bytes(length * 8);
  if (bytes.subarray(-unit).some((byte) => byte !== 0)) return undefined;
  try {
    const text = (unit === 2 ? utf16 : utf8).decode(bytes.subarray(0, -unit));
    return { text, start, end: bits.pos };
  } catch {
    return undefined;
  }
}

/** The final scoreboard, or no rows when the recording ends before it. */
export function readScoreboard(state: State): Row[] {
  const block = least(state.scoreboards, (bits) => -bits.left);
  const teams = teamsByName(state);
  if (!block || !teams.size) return [];

  // The list has no known start. Names from the match itself mark each row.
  const names = new Map<string, Text[]>();
  const parties: Text[] = [];
  spend(block.left);
  for (let at = block.pos; at < block.end - 32; at++) {
    const found = textAt(block, at);
    if (!found) continue;
    if (teams.has(found.text)) pushTo(names, found.text, found);
    else if (PARTY.test(found.text)) parties.push(found);
  }
  const read = (from: number, offset: number, size: number) => {
    const bits = block.copy();
    bits.pos = from + offset;
    return bits.bits(size);
  };

  // A short name can appear by chance. Prefer the place with the right team.
  const places: Text[] = [];
  for (const [name, team] of teams) {
    const found = names.get(name);
    if (!found) continue;
    const right = found.find(
      ({ end }) => end + TEAM < block.end && read(end, TEAM, 1) === team,
    );
    places.push(right ?? found[0]);
  }
  places.sort((a, b) => a.start - b.start);

  spend(places.length * parties.length);
  return places.map(({ text: name, end }, i) => {
    const next = places[i + 1]?.start ?? block.end;
    const row: Row = {
      name,
      team: teams.get(name)!,
      party: parties.find((p) => end <= p.start && p.start < next)?.text,
      tank: null,
      damage: null,
      blocked: null,
      assist: null,
    };
    try {
      // A cut row keeps the values read before the cut.
      row.team = read(end, TEAM, 1);
      row.damage = read(end, DAMAGE, 32);
      row.blocked = read(end, BLOCKED, 32);
      row.assist = read(end, ASSIST, 32);
      read(end, KILLS, 32);
      row.tank = TANKS.get(read(end, TANK, 5)) ?? null;
    } catch (error) {
      recover(error);
    }
    return row;
  });
}

const END = "Multicast_SendEndGameStats";
/** The team that the game names as the winner, when the match has ended. */
export function readWinner(state: State): number | undefined {
  const end = state.calls.get(END)?.at(-1);
  const names = state.groups.find({ path: END, key: END })?.fields ?? [];
  // The name ends in letters and digits that say nothing.
  const [handle] =
    [...names].find(([, name]) => name.startsWith("WinningTeamIndex_")) ?? [];
  if (!end || handle === undefined) return undefined;
  try {
    const team = callFields(end.payload).get(handle)?.bits(32);
    return team === 0 || team === 1 ? team : undefined;
  } catch (error) {
    recover(error);
    return undefined;
  }
}

export type Death = {
  t: number;
  victim?: string;
  killer?: string;
  location?: Vector;
};

// Places of the killer and of the position in their messages, found the same
// way as the scoreboard fields.
const KILLER = 83;
const POSITION = 25;

/** The row closest in time. */
const closest = <T extends { t: number }>(rows: T[], t: number) =>
  least(rows, (row) => Math.abs(row.t - t));

export function readDeaths(state: State): Death[] {
  const names = new Map<number, string>();
  for (const { kind, name, actor } of state.identities.values())
    if (kind === PLAYER_STATE && name && actor !== undefined)
      names.set(actor, name);
  const first = new Map<number, number>();
  for (const { t, actor, kind } of state.deaths)
    if (kind === PLAYER_STATE && !(first.get(actor)! <= t)) first.set(actor, t);

  const messages = state.calls.get("NetMulticastBroadcastMessage") ?? [];
  const effects = state.calls.get("Multicast_OnDeathEffects") ?? [];
  spend(
    first.size * (messages.length + effects.length + 2 * state.links.length),
  );
  const result = [...first].map(([actor, t]): Death => {
    const killers = messages.flatMap((message) => {
      if (message.actor !== actor || message.payload.left <= KILLER) return [];
      const bits = message.payload.copy();
      bits.pos += KILLER;
      try {
        const pawn = bits.packed();
        return pawn ? [{ t: message.t, pawn }] : [];
      } catch (error) {
        recover(error);
        return [];
      }
    });
    const pawn = closest(killers, t)?.pawn;
    const link =
      pawn &&
      closest(
        state.links.filter((row) => row.pawn === pawn),
        t,
      );
    const death: Death = { t, victim: names.get(actor) };
    if (link) death.killer = names.get(link.actor);

    const own = least(
      state.links.filter(
        (row) => row.actor === actor && row.pawn && row.t <= t + 1,
      ),
      (row) => t - row.t,
    )?.pawn;
    const effect = closest(
      effects.filter(
        (row) => row.actor === own && row.payload.left > POSITION + 192,
      ),
      t,
    );
    if (effect) {
      const bits = effect.payload.copy();
      bits.pos += POSITION;
      death.location = [
        round(bits.f64(), 1),
        round(bits.f64(), 1),
        round(bits.f64(), 1),
      ];
    }
    return death;
  });
  return result.sort((a, b) => a.t - b.t);
}
