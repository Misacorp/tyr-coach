// Who played, in which team and tank, and who queued together.
import { addTo, casefold, strip } from "./exact.ts";
import { type Row } from "./scoreboard.ts";
import { type Link, PLAYER_RECORD, PLAYER_STATE, type State } from "./state.ts";
import type { DecodedMatch, Squad } from "./types.ts";

const MAX_PLAYERS = 64; // Sixteen in a real match.

/** A usable name, or an error. */
export function label(value: string): string {
  if (!strip(value) || [...value].length > 512) throw new Error("Invalid name");
  return value;
}

/** Channels that name a player. */
export const players = (state: State) =>
  [...state.identities.values()].filter(
    (row) => row.kind === PLAYER_STATE || row.kind === PLAYER_RECORD,
  );

/** Avatar updates without shells, which briefly reference the tank they hit. */
export function vehicleLinks(state: State): Link[] {
  const shells = new Set(
    state.opened
      .filter((row) => row.archetype?.startsWith("Default__BP_Ammunition_"))
      .map((row) => row.actor),
  );
  return state.links.filter((link) => !shells.has(link.actor));
}

/** Scoreboard order first, then players that only the match itself names. */
export function readRoster(state: State, scoreboard: Row[]) {
  const rows = [...scoreboard];
  const names = new Set(rows.map((row) => label(row.name)));
  if (names.size !== rows.length) throw new Error("Ambiguous scoreboard");
  const teams = new Map<string, Set<number>>();
  for (const { name, team } of players(state))
    if (name && team !== undefined) addTo(teams, label(name), team);
  for (const [name, known] of teams) {
    if (known.size !== 1) throw new Error("Conflicting team assignments");
    const [team] = known;
    if (names.has(name)) continue;
    rows.push({
      name,
      team,
      tank: null,
      damage: null,
      blocked: null,
      assist: null,
    });
  }
  if (!rows.length) throw new Error("No reliable roster");
  if (rows.length > MAX_PLAYERS) throw new Error("Too many players");
  if (rows.some((row) => teams.get(row.name)?.has(row.team) === false))
    throw new Error("Conflicting scoreboard team");
  const partial =
    names.size < rows.length || rows.some((row) => row.damage === null);
  const status: DecodedMatch["scoreboard"] = !names.size
    ? "missing"
    : partial
      ? "partial"
      : "present";
  return { rows, status };
}

const NO_PARTY = /^[0-]+$/;
const partyOf = (row: Row) => {
  const id = row.party?.toLowerCase();
  // A line break at the end is damage, and all zeros means no party.
  return !id || id.endsWith("\n") || NO_PARTY.test(id) ? undefined : id;
};
const brackets = /[ [\]]/;

/** Who probably played together with the host. Uses only the host's team. */
export function suggestSquad(
  state: State,
  rows: Row[],
  account: string,
): Squad | undefined {
  const accounts = new Map<string, Set<string>>();
  const clans = new Map<string, Set<string>>();
  for (const row of players(state)) {
    if (!row.name) continue;
    if (row.account) addTo(accounts, row.name, row.account);
    const clan = strip(row.clan ?? "", brackets);
    if (clan) addTo(clans, row.name, casefold(clan));
  }
  const hosts = [...accounts].filter(([, ids]) => ids.has(account));
  if (hosts.length !== 1 || hosts[0][1].size !== 1) return undefined;
  const [[host]] = hosts;
  const anchor = rows.find((row) => row.name === host);
  if (!anchor) return undefined;

  const allies = rows.filter((row) => row.team === anchor.team);
  const partyId = partyOf(anchor);
  const party = partyId ? allies.filter((row) => partyOf(row) === partyId) : [];
  const own = clans.get(host);
  const tag = own?.size === 1 ? [...own][0] : undefined;
  const clan = allies.filter((row) => {
    const other = clans.get(row.name);
    return tag !== undefined && other?.size === 1 && other.has(tag);
  });
  const [selected, source]: [Row[], Squad["source"]] = partyId
    ? [party, "party"]
    : clan.length > 1
      ? [clan, "clan"]
      : [[anchor], "self"];
  const same =
    clan.length === party.length && clan.every((row) => party.includes(row));
  const id = (row: Row) => "p" + (rows.indexOf(row) + 1);
  return {
    host: id(anchor),
    members: selected.map(id),
    source,
    needsReview: !partyId || (clan.length > 0 && !same),
  };
}

// Only checked for this game build. Other builds use other tag numbers.
const BUILD = 43444;
const TANKS: [code: string, tag: number | undefined, name: string][] = [
  ["Blink", 15427, "Alecto"],
  ["Brawler_Proxy", 15431, "Fortis"],
  ["Burn_Lowpoly", 15435, "Pyre"],
  ["Bush", 15439, "Ark"],
  ["CanOpener", 15443, "Arbalest"],
  ["Deadeye", 15447, "Parallax"],
  ["Drone_Lowpoly", undefined, "Kestrel"],
  ["Healer", 15455, "Valor"],
  ["Ram", 15459, "Maul"],
  ["Ranger_Proxy", 15463, "Ranger"],
  ["Recall", 15467, "Tempest"],
  ["Seeker_Proxy", 15471, "Seeker"],
  ["SentinelTank", 15475, "Tricera"],
  ["SlowZone", 15479, "Helio"],
  ["Sonar_Proxy", 15483, "Atlas"],
  ["Stealth", 15487, "Phantom"],
  // Never seen with its class. The tags go up by 4 in alphabetical order.
  ["Terrapin_Proxy", 15491, "Terrapin"],
  ["Vanguard_Proxy", 15495, "Fuse"],
  ["Vtol_Proxy", 15499, "Ikarus"],
  ["Wall_Proxy", 15503, "Rook"],
];
/** Every tank that a recording can name. */
export const tankNames = TANKS.map(([, , name]) => name);
const byClass = new Map(
  TANKS.map(([code, , name]) => [`Default__BP_${code}_C`, name]),
);
const byTag = new Map(TANKS.map(([, tag, name]) => [tag, name]));

/** A name without characters that hide or turn text around. A game name can
 * hold them, and the report check refuses them. */
const visible = (name: string) =>
  name
    .replace(/[\p{Cc}\p{Bidi_Control}]/gu, "")
    .trim()
    .slice(0, 128) || "?";

/** The account behind each player, where the recording names one. For the
 * server that joins matches of one person. Never a part of a report. */
export function accountsOf(state: State, rows: Row[]) {
  const accounts = new Map<string, Set<string>>();
  for (const row of players(state))
    if (row.name && row.account) addTo(accounts, row.name, row.account);
  const result: Record<string, string> = {};
  for (const [i, { name }] of rows.entries()) {
    const known = accounts.get(name);
    if (known?.size === 1) result["p" + (i + 1)] = [...known][0];
  }
  return result;
}

/** Names and tanks for display. Never holds account or party ids. */
export function displayRoster(
  state: State,
  rows: Row[],
  build: number,
): DecodedMatch["roster"] {
  const owners = new Map<number, string>();
  // Every tank that some source names. Null stands for an unknown one.
  const tanks = new Map<string, Set<string | null>>();
  const accounts = new Map<string, Set<string>>();
  for (const row of players(state)) {
    if (!row.name) continue;
    if (row.kind === PLAYER_STATE && row.actor) owners.set(row.actor, row.name);
    if (row.account) addTo(accounts, row.name, row.account);
    if (row.vehicle !== undefined)
      addTo(tanks, row.name, byTag.get(row.vehicle) ?? null);
  }
  const drivers = new Map<number, Set<number>>();
  for (const { actor, pawn } of vehicleLinks(state))
    if (pawn && actor) addTo(drivers, pawn, actor);
  for (const { actor, archetype } of state.opened) {
    const known = drivers.get(actor);
    if (known?.size !== 1 || !archetype) continue;
    const name = owners.get([...known][0]);
    if (name) addTo(tanks, name, byClass.get(archetype) ?? null);
  }
  const result: DecodedMatch["roster"] = {};
  for (const [i, { name }] of rows.entries()) {
    if ((accounts.get(name)?.size ?? 0) > 1)
      throw new Error("Ambiguous display name");
    // A class or tag that we do not know says nothing against one that we do.
    // Two names for one player stay unknown.
    const found = [...(tanks.get(name) ?? [])].filter((x) => x !== null);
    const tank = build === BUILD && found.length === 1 ? found[0] : null;
    result["p" + (i + 1)] = { name: visible(name), tank };
  }
  return result;
}
