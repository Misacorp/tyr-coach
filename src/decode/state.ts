// Ported from tyr_replay, MIT License. Copyright (c) 2026 legomaster188,
// Copyright (c) 2019 Shiqan. The full notice is at the top of stream.ts.
import { round, spend } from "./exact.ts";
import { type BitReader, type Vector } from "./reader.ts";
import type { Turn } from "./types.ts";

/** Which decoder a property goes to. Undefined means nothing needs it. */
export type Action =
  | "movement"
  | "name"
  | "clan"
  | "team"
  | "ping"
  | "vehicle"
  | "loadout"
  | "account"
  | "reference"
  | "avatar"
  | "alive"
  | "pool"
  | "attribute"
  | "tags"
  | "turret"
  | "game"
  | "clock"
  | "reload"
  | "left"
  | "place";

/** Names of the replicated fields of one class. */
export type Group = {
  path: string;
  key: string;
  num: number;
  fields: Map<number, string>;
  /** Decoder per field, filled on first use. Null means none. */
  actions: Map<number, Action | null>;
};

/** An object path and the class found for it. */
export type ObjectPath = {
  path: string;
  key: string;
  group?: Group;
  missed?: number;
};

const CACHE = "_ClassNetCache";
const MAX_GROUPS = 10_000; // About 140 in a real match.

/** Bare class name of an object path or an instance name. */
export function classKey(path: string): string {
  let name = path.slice(path.lastIndexOf("/") + 1);
  name = name.slice(name.lastIndexOf(".") + 1);
  name = name.slice(name.lastIndexOf(":") + 1);
  if (name.startsWith("Default__")) name = name.slice(9);
  const unique = name.indexOf("_UAID_");
  if (unique > 0) name = name.slice(0, unique);
  if (name.endsWith("_GEN_VARIABLE")) name = name.slice(0, -13);
  const last = name.lastIndexOf("_");
  if (last > 0 && /^\d{2,}$/.test(name.slice(last + 1)))
    name = name.slice(0, last);
  return name;
}

const plain = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, "");
function words(name: string): Set<string> {
  const found =
    name.match(/[A-Z]+(?=[A-Z][a-z])|[A-Z]?[a-z0-9]+|[A-Z]+/g) ?? [];
  const result = new Set(found.map((word) => word.toLowerCase()));
  result.delete("c"); // Suffix of nearly every class.
  return result;
}

type Candidate = {
  key: string;
  group: Group;
  plain: string;
  words: Set<string>;
};
const longest = (rows: Candidate[]) =>
  rows.reduce<Candidate | undefined>(
    (best, row) => (best && best.key.length >= row.key.length ? best : row),
    undefined,
  )?.group;
const only = (rows: Candidate[]) =>
  rows.length === 1 ? rows[0].group : undefined;

export class Groups {
  readonly byPath = new Map<string, Group>();
  readonly byIndex = new Map<number, Group>();
  private readonly byClass = new Map<string, Group>();
  private candidates: Candidate[] | undefined;
  private version = 0;

  declare(path: string, index: number, num: number): Group {
    let group = this.byPath.get(path);
    if (!group) {
      if (this.byPath.size >= MAX_GROUPS)
        throw new Error("Recording is too complex");
      const key = classKey(path);
      group = { path, key, num, fields: new Map(), actions: new Map() };
      this.byPath.set(path, group);
      this.byClass.set(key, group);
      this.candidates = undefined;
      this.version++;
    }
    group.num = Math.max(group.num, num);
    this.byIndex.set(index, group);
    return group;
  }

  setField(group: Group, handle: number, name: string) {
    if (group.fields.get(handle) === name) return;
    group.fields.set(handle, name);
    group.actions.clear();
  }

  /** Table of remote calls, separate from the properties of a class. */
  calls(group: Group): Group | undefined {
    return this.byClass.get(group.key + CACHE);
  }

  /** Class of an object. Instance names often only resemble the class name. */
  find(object: ObjectPath): Group | undefined {
    if (object.group || object.missed === this.version) return object.group;
    object.group = this.search(object);
    // A class can be declared later, so a miss holds only until then.
    object.missed = this.version;
    return object.group;
  }

  private search({ key, path }: ObjectPath): Group | undefined {
    if (!key.endsWith(CACHE)) {
      const exact = this.byClass.get(key);
      if (exact) return exact;
    }
    this.candidates ??= [...this.byClass]
      .filter(([name]) => !name.endsWith(CACHE))
      .map(([name, group]) => ({
        key: name,
        group,
        plain: plain(name),
        words: words(name),
      }));
    const rows = this.candidates;
    spend(rows.length * 20 + path.length);
    const long = rows.filter((row) => row.key.length >= 4);
    const mine = plain(key);
    const tokens = [...words(key)];
    return (
      (key.length >= 6
        ? longest(rows.filter((row) => row.key.endsWith(key)))
        : undefined) ??
      (key.length >= 4
        ? (longest(
            long.filter(
              (row) => path.includes(row.key) || row.key.includes(path),
            ),
          ) ??
          only(
            long.filter(
              (row) => row.plain.includes(mine) || mine.includes(row.plain),
            ),
          ))
        : undefined) ??
      (tokens.length
        ? only(rows.filter((row) => tokens.every((w) => row.words.has(w))))
        : undefined)
    );
  }
}

export const GAME_STATE = "BP_TyrGameState_C";
export const PLAYER_STATE = "BP_TyrPlayerState_C";
export const PLAYER_RECORD = "BP_PlayerRecord_C";

/** What one channel revealed about a player. Each player uses two channels. */
export type Identity = {
  kind?: string;
  name?: string;
  actor?: number;
  team?: number;
  account?: string;
  clan?: string;
  vehicle?: number;
};
export type Step = { t: number; x: number; y: number; z: number; yaw: number };
export type Call = {
  t: number;
  actor: number;
  group: string;
  payload: BitReader;
};
export type Opened = {
  t: number;
  channel: number;
  actor: number;
  archetype?: string;
  location?: Vector;
};
export type Link = { t: number; actor: number; pawn: number };
export type Pool = { team?: number; health: { t: number; hp: number }[] };
export type ReloadUpdate = { t: number; start?: number; length?: number };
export type TagUpdate = { t: number; actor: number; payload: BitReader };

/** Updates of one tank, at about eight samples a second. */
export class Track<T extends { t: number } = Step> {
  steps: T[] = [];
  private gap = 0.12;

  /** True when a sample this soon after the last one would be dropped. */
  skips(t: number): boolean {
    const last = this.steps.at(-1);
    return last !== undefined && t >= last.t && t - last.t < this.gap;
  }

  add(step: T) {
    if (this.skips(step.t)) return;
    this.steps.push(step);
    if (this.steps.length < 4990) return;
    // Halve the detail instead of cutting a long match short.
    this.steps = this.steps.filter((_, i) => i % 2 === 0);
    this.gap *= 2;
  }
}

const TAG_ROWS = 20_000;
/** Every tag update up to a limit, then an even sample of the rest. */
export class TagUpdates {
  readonly rows: TagUpdate[] = [];
  private seen = 0;

  add(row: TagUpdate) {
    this.seen++;
    if (this.rows.length < TAG_ROWS || this.seen % 37 === 0)
      this.rows.push(row);
  }
}

/** Everything the match report needs from the stream. */
export class State {
  readonly groups: Groups;
  readonly objects = new Map<number, ObjectPath>();
  readonly identities = new Map<number, Identity>();
  readonly movement = new Map<number, Track>();
  /** Direction of each turret in degrees from its hull. */
  readonly turrets = new Map<number, Track<Turn>>();
  readonly tags = new Map<string, TagUpdates>();
  readonly calls = new Map<string, Call[]>();
  readonly scoreboards: BitReader[] = [];
  readonly links: Link[] = [];
  readonly opened: Opened[] = [];
  /** Last time each actor went away. */
  readonly closed = new Map<number, number>();
  readonly deaths: { t: number; actor: number; kind: string }[] = [];
  readonly pools = new Map<number, Pool>();
  readonly health: { t: number; channel: number; value: number }[] = [];
  /** Camouflage in percent, by the actor of the player. */
  readonly camo: { t: number; actor: number; value: number }[] = [];
  /** Second of this recording at which the clock of the match runs out. */
  clockEnd?: number;
  /** Bases and zones by actor. Times of the server are already in seconds of
   * this recording. */
  readonly places = new Map<
    number,
    { kind: string; rows: { t: number; name: string; value: number }[] }
  >();
  placeUpdates = 0;
  /** The game's own name for this match, the same in every recording of it. */
  game?: string;
  /** Seconds that the server's clock is ahead of this recording's. An update
   * can only arrive late, so the largest difference is the closest. */
  ahead?: number;
  /** The same by the latest update. It drifts by up to a second in a match. */
  drift?: number;
  /** Start and length of reloads by tank, in seconds of this recording. */
  readonly reloads = new Map<number, ReloadUpdate[]>();
  reloadUpdates = 0;
  attributes = 0;
  aliveUpdates = 0;
  /** Exact time of the current frame, and the same time to the millisecond. */
  time = 0;
  now = 0;
  private readonly paths = new Map<string, ObjectPath>();

  constructor(groups: Groups) {
    this.groups = groups;
  }

  setTime(t: number) {
    this.time = t;
    this.now = round(t, 3);
  }

  setPath(id: number, path: string) {
    let object = this.paths.get(path);
    if (!object) {
      object = { path, key: classKey(path) };
      this.paths.set(path, object);
    }
    this.objects.set(id, object);
  }

  /** Undefined for an unknown object and for an empty path. */
  object(id: number | undefined): ObjectPath | undefined {
    const object = id === undefined ? undefined : this.objects.get(id);
    return object?.path ? object : undefined;
  }

  identity(channel: number): Identity {
    let identity = this.identities.get(channel);
    if (!identity) this.identities.set(channel, (identity = {}));
    return identity;
  }
}

/** Player state actors by id. */
export function playerStates(state: State): Map<number, string | undefined> {
  const result = new Map<number, string | undefined>();
  for (const row of state.identities.values())
    if (row.kind === PLAYER_STATE && row.actor) result.set(row.actor, row.name);
  return result;
}
