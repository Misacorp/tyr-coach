// From a decoded stream to the match report.
import { aim, findBlocked } from "./aim.ts";
import { distance, findHits, readHealth, readShots } from "./combat.ts";
import { readCamo } from "./camo.ts";
import { findHeals, HEALER } from "./heals.ts";
import { findContacts, FUSE, readCharges } from "./contact.ts";
import { type Container } from "./container.ts";
import { readCounts } from "./counts.ts";
import { headings } from "./headings.ts";
import { findMisses } from "./misses.ts";
import { attribute, readModules } from "./modules.ts";
import { addTo, after, pushTo, round, spend } from "./exact.ts";
import {
  accountsOf,
  displayRoster,
  label,
  players,
  readRoster,
  suggestSquad,
  vehicleLinks,
} from "./roster.ts";
import {
  type Death,
  readDeaths,
  readScoreboard,
  readWinner,
} from "./scoreboard.ts";
import { readBases, readZones } from "./places.ts";
import { readReloads } from "./reloads.ts";
import { labelSources, readCues } from "./sources.ts";
import { readSpotting } from "./spotting.ts";
import { type Vector } from "./reader.ts";
import { PLAYER_STATE, type State } from "./state.ts";
import type {
  DecodedMatch,
  Impact,
  Loss,
  Player,
  Position,
  Turn,
} from "./types.ts";

const STEP = 0.9; // Seconds between filled samples. Readers accept one second.

function metres(value: number): number {
  if (!(Math.abs(value) <= Number.MAX_SAFE_INTEGER))
    throw new Error("Invalid measurement");
  return value / 100;
}

export function vehicleCode(path: string | undefined) {
  const match = /^Default__BP_(\w+?)(?:_Proxy|_Lowpoly)?(_Destroyed)?_C$/.exec(
    path ?? "",
  );
  return { code: match?.[1], wreck: match?.[2] !== undefined };
}

/** Locate deaths from the wreck left behind, only with one clear pair. */
export function wrecks(state: State, deaths: Death[]) {
  const owners = new Map<number, string | undefined>();
  for (const row of players(state))
    if (row.kind === PLAYER_STATE && row.actor) owners.set(row.actor, row.name);
  const codes = new Map<number, string | undefined>();
  const found: { t: number; code?: string; location: Vector }[] = [];
  for (const { actor, archetype, t, location } of state.opened) {
    const { code, wreck } = vehicleCode(archetype);
    codes.set(actor, code);
    if (wreck && location) found.push({ t, code, location });
  }
  const driven = new Map<string | undefined, Set<string>>();
  for (const { actor, pawn } of vehicleLinks(state)) {
    const code = codes.get(pawn);
    if (owners.has(actor) && code) addTo(driven, owners.get(actor), code);
  }
  spend(deaths.length * found.length);
  const pairs = deaths.flatMap((death) => {
    const tanks = driven.get(death.victim);
    return found
      .filter(
        (wreck) =>
          Math.abs(wreck.t - death.t) <= 1 &&
          tanks?.size === 1 &&
          tanks.has(wreck.code!),
      )
      .map((wreck) => ({ death, wreck }));
  });
  spend(pairs.length ** 2);
  return new Map(
    pairs
      .filter(
        ({ death, wreck }) =>
          pairs.filter((p) => p.death === death).length === 1 &&
          pairs.filter((p) => p.wreck === wreck).length === 1,
      )
      .map(({ death, wreck }) => [death, wreck.location]),
  );
}

/** Positions by player name, joined on actors because channels are reused. */
export function readTracks(state: State) {
  const owners = new Map<number, string>();
  const seen = new Set<string>();
  for (const { kind, actor, name } of state.identities.values()) {
    if (kind !== PLAYER_STATE || !actor || !name) continue;
    if (owners.has(actor) || seen.has(name))
      throw new Error("Ambiguous player identity");
    owners.set(actor, name);
    seen.add(name);
  }
  const drivers = new Map<number, Set<number>>();
  const tanks = new Map<number, Set<number>>();
  const links = new Map<number, { t: number; pawn: number }[]>();
  for (const { t, actor, pawn } of vehicleLinks(state)) {
    if (!actor) continue;
    pushTo(links, actor, { t, pawn });
    if (!pawn) continue;
    addTo(drivers, pawn, actor);
    addTo(tanks, actor, pawn);
  }
  const result = new Map<string, Position[]>();
  for (const [actor, name] of owners) {
    // A tank can disappear and be spotted again as another actor. Use the
    // last ownership update at the time of each sample.
    const timeline = (links.get(actor) ?? []).sort((a, b) => a.t - b.t);
    const samples: Position[] = [];
    for (const pawn of tanks.get(actor) ?? []) {
      if (drivers.get(pawn)!.size !== 1) continue;
      for (const { t, x, y, z } of state.movement.get(pawn)?.steps ?? []) {
        const link = timeline[after(timeline, t, (row) => row.t) - 1];
        if (link?.pawn === pawn)
          samples.push({
            t,
            x: metres(x),
            y: metres(y),
            z: round(metres(z), 1) + 0, // Never negative zero.
          });
      }
    }
    result.set(name, samples);
  }
  return result;
}

/**
 * Fill the pauses of a tank that stood still. The game sends no updates then.
 * Only for the recording team, which is always in the recording.
 */
export function hold(track: Position[], end: number): Position[] {
  const result: Position[] = [];
  for (const [i, sample] of track.entries()) {
    result.push(sample);
    const next = track[i + 1];
    if (next && distance(sample, next) > 1) continue;
    const until = next ? next.t : end;
    for (let t = sample.t + STEP; t < until; t += STEP) {
      spend(100);
      result.push({ ...sample, t: round(t, 3) });
    }
  }
  return result;
}

/** Sort by time and refuse samples from after the match. */
function ordered<T extends { t: number }>(rows: T[], duration: number): T[] {
  rows.sort((a, b) => a.t - b.t);
  if (rows.length && rows[rows.length - 1].t > duration + 0.001)
    throw new Error("Sample after the end");
  return rows;
}

/** The game says who won. A match can end with both teams alive, because one
 * took the base of the other. Without that word, health has to decide. */
export function outcomeOf(
  winner: number | undefined,
  scoreboard: string,
  health: DecodedMatch["teamHealth"],
  team: number,
): DecodedMatch["outcome"] {
  if (scoreboard === "missing") return null;
  if (winner !== undefined) return winner === team ? "win" : "loss";
  const final = new Map(health.map((row) => [row.team, row.hp]));
  const [own, other] = [final.get(team), final.get(1 - team)];
  if (final.size !== 2 || own === undefined || other === undefined) return null;
  if ((own === 0) === (other === 0)) return null;
  return own === 0 ? "loss" : "win";
}

export function normalize(
  { build, map, played }: Container,
  state: State,
  account: string,
  number: number,
): { match: DecodedMatch; accounts: Record<string, string> } {
  const { rows, status } = readRoster(state, readScoreboard(state));
  const events = readDeaths(state);
  const ids = new Map(rows.map((row, i) => [row.name, "p" + (i + 1)]));
  const durationS = state.time;
  const positions = readTracks(state);
  const squadSuggestion = suggestSquad(state, rows, account);
  if (!squadSuggestion) throw new Error("Ambiguous squad host");
  const host = rows.find((row) => ids.get(row.name) === squadSuggestion.host)!;
  const lost = new Map(events.map((event) => [event.victim, event.t]));
  const list = rows.map((row): Player => {
    let track = ordered(positions.get(row.name) ?? [], Infinity);
    if (track.length && row.team === host.team)
      track = hold(track, lost.get(row.name) ?? durationS);
    return {
      id: ids.get(row.name)!,
      team: row.team,
      tank: row.tank,
      damage: row.damage,
      blocked: row.blocked,
      assist: row.assist,
      positions: ordered(track, durationS),
      headings: [],
    };
  });

  const owners = new Map<number, string | undefined>();
  for (const { kind, actor, name } of state.identities.values())
    if (kind === PLAYER_STATE && actor)
      owners.set(actor, name === undefined ? undefined : ids.get(name));
  const links = vehicleLinks(state).filter((link) => link.pawn);
  const pawns = new Map<number, string>();
  for (const { actor, pawn } of links) {
    const player = owners.get(actor);
    if (player) pawns.set(pawn, player);
  }

  const located = wrecks(state, events);
  const deaths = events.flatMap((event): Loss[] => {
    const victim = ids.get(event.victim ?? "");
    if (!victim) return [];
    const place = event.location ?? located.get(event);
    return [
      {
        t: event.t,
        victim,
        killer: ids.get(event.killer ?? "") ?? null,
        x: place ? metres(place[0]) : null,
        y: place ? metres(place[1]) : null,
      },
    ];
  });
  const spotted = readSpotting(state).flatMap(({ t, player, seen }) => {
    const id = ids.get(player ?? "");
    return id ? [{ t, player: id, seen }] : [];
  });
  const teams = new Set(rows.map((row) => row.team));
  const teamHealth = [...state.pools.values()].flatMap(({ team, health }) =>
    team !== undefined && teams.has(team)
      ? health.map(({ t, hp }) => ({ t, team, hp }))
      : [],
  );
  const readings = readHealth(state, ids);
  for (const series of [teamHealth, readings, deaths, spotted])
    ordered<{ t: number }>(series, durationS);

  // Shell impacts, crashes and hull directions by player.
  const cues = readCues(state, new Set(links.map((link) => link.pawn)));
  const shells = new Map<string, Impact[]>();
  const impacts = new Map<string, number[]>();
  for (const { t, pawn, heading } of cues.impacts) {
    const player = pawns.get(pawn);
    if (!player) continue;
    pushTo(shells, player, { t, heading });
    pushTo(impacts, player, t);
  }
  const crashes = new Map<string, number[]>();
  for (const { t, actor } of cues.crashes) {
    const player = owners.get(actor);
    if (player) pushTo(crashes, player, t);
  }
  const turns = new Map<string, Turn[]>();
  for (const [pawn, player] of pawns)
    for (const { t, yaw } of state.movement.get(pawn)?.steps ?? [])
      pushTo(turns, player, { t, yaw });
  for (const rows of turns.values())
    rows.sort((a, b) => a.t - b.t || a.yaw - b.yaw);
  for (const player of list) {
    for (const [pawn, owner] of pawns)
      if (owner === player.id)
        for (const row of headings(
          state.movement.get(pawn)?.steps ?? [],
          state.turrets.get(pawn)?.steps ?? [],
        ))
          player.headings.push(row);
    ordered(player.headings, durationS);
  }
  const driversOf = (code: string) =>
    new Set(
      state.opened.flatMap(({ actor, archetype }) =>
        vehicleCode(archetype).code === code ? (pawns.get(actor) ?? []) : [],
      ),
    );

  const shots = readShots(state, pawns);
  const hits = labelSources(findHits(list, readings, shots), impacts, crashes);
  findContacts(hits, list, readCharges(state), driversOf(FUSE), deaths);
  aim(hits, shells, turns, list);
  const broken = readModules(state).flatMap(({ name, ...span }) => {
    const player = ids.get(name);
    return player ? [{ ...span, player }] : [];
  });
  const modules = attribute(broken, hits, impacts, deaths, list, shots);
  const blocked = findBlocked(
    shells,
    turns,
    hits,
    modules,
    readings,
    deaths,
    list,
    shots,
  );
  const match: DecodedMatch = {
    version: 1,
    scoreboard: status,
    build,
    map: label(map),
    durationS,
    players: list,
    deaths,
    teamHealth,
    health: readings,
    hits,
    spotted,
    modules,
    blocked,
    missed: ordered(
      findMisses(shots, cues.landings, { hits, blocked, modules }, list),
      durationS,
    ),
    heals: ordered(
      findHeals(shots, readings, driversOf(HEALER), list),
      durationS,
    ),
    counts: ordered(readCounts(state, ids), durationS),
    camo: ordered(readCamo(state, owners), durationS),
    bases: ordered(readBases(state), durationS),
    zones: readZones(state),
    ...(state.clockEnd !== undefined && {
      clockEnd: round(state.clockEnd, 1),
    }),
    reloads: ordered(readReloads(state, pawns), durationS),
    squadSuggestion,
    number,
    outcome: outcomeOf(readWinner(state), status, teamHealth, host.team),
    roster: displayRoster(state, rows, build),
    ...(played && { played }),
    ...(state.game &&
      state.ahead !== undefined && {
        game: { id: state.game, ahead: round(state.ahead, 2) },
      }),
  };
  return { match, accounts: accountsOf(state, rows) };
}
