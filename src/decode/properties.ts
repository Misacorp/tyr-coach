// Ported from tyr_replay, MIT License. Copyright (c) 2026 legomaster188,
// Copyright (c) 2019 Shiqan. The full notice is at the top of stream.ts.
import { loadObject } from "./objects.ts";
import { pushTo, round } from "./exact.ts";
import { isPlace, isZone } from "./places.ts";
import { type BitReader, fail, recover } from "./reader.ts";
import {
  type Action,
  GAME_STATE,
  type Group,
  PLAYER_RECORD,
  PLAYER_STATE,
  type State,
  type Step,
  TagUpdates,
  Track,
} from "./state.ts";

export const ABILITIES = "AbilitySystemComponent";
const AMMUNITION = "TyrAmmunitionComponent";
const TURRET = "BPC_TurretBaseComponent_C";
const TAG_FIELDS = new Set(["handle66", "MinimalReplicationTags"]);
const MATCH_ID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const MAX_LINKS = 20_000;
const MAX_DEATHS = 5000;
const MAX_ATTRIBUTES = 200_000;
const MAX_RELOADS = 50_000;
const MAX_PLACES = 9000;
// Before the match, the same clock counts down from ten.
const WARM_UP = 30;
/** Positions arrive as hundredths of a centimetre. */
const LOCATION_SCALE = 100;

const PLAYER_FIELDS = new Map<string, Action>([
  ["PlayerName", "name"],
  ["PlayerNamePrivate", "name"],
  ["PlayerClan", "clan"],
  ["TeamId", "team"],
  ["CompressedPing", "ping"],
  ["VehicleTag", "vehicle"],
  ["SkinTag", "loadout"],
  ["Keystonetalenttag", "loadout"],
  ["UniqueID", "account"],
  ["UniqueId", "account"],
  ["bIsAlive", "alive"],
]);

function actionFor(kind: string, name: string): Action | null {
  if (name === "ReplicatedMovement") return "movement";
  if (kind === TURRET && name === "ReplicatedPitchAndYaw") return "turret";
  if (kind === PLAYER_STATE || kind === PLAYER_RECORD) {
    if (name === "KillerRef" && kind === PLAYER_STATE) return "reference";
    return PLAYER_FIELDS.get(name) ?? null;
  }
  if (kind === AMMUNITION && /^(StartServerTime|Duration)$/.test(name))
    return "reload";
  if (kind === GAME_STATE)
    return name === "Matchdetailsid"
      ? "game"
      : name === "ReplicatedWorldTimeSecondsDouble"
        ? "clock"
        : name === "MatchTime"
          ? "left"
          : null;
  if (isPlace(kind, name)) return "place";
  if (kind === ABILITIES && name === "AvatarActor") return "avatar";
  if (kind.endsWith(ABILITIES) && TAG_FIELDS.has(name)) return "tags";
  if (kind.startsWith("BP_Ammunition_") && name === "Instigator")
    return "reference";
  if (
    kind === "TyrTeamPublicInfo" &&
    /^(TeamId|CurrentTeamHealth|MaxTeamHealth)$/.test(name)
  )
    return "pool";
  if (
    kind.startsWith("TyrAttributeSet") &&
    (name === "CurrentValue" || name === "BaseValue")
  )
    return "attribute";
  return null;
}

/** Movement does not say how wide its angles are. Only one width fits. */
function movement(value: BitReader, t: number): Step | undefined {
  for (const width of [8, 16] as const) {
    const bits = value.copy();
    try {
      bits.skip(1); // Asleep.
      const spinning = bits.bit();
      const frame = bits.bit();
      const handle = bits.bit();
      const [x, y, z] = bits.vector(LOCATION_SCALE);
      const [, yaw] = bits.rotation(width);
      bits.vector(1); // Velocity.
      if (spinning) bits.vector(1);
      if (frame) bits.packed();
      if (handle) bits.packed();
      if (bits.bit()) bits.vector(1); // Acceleration.
      if (bits.done) return { t, x, y, z, yaw };
    } catch (error) {
      recover(error);
    }
  }
  return undefined;
}

/** A Steam account number, stored as pairs of decimal digits. */
export function accountNumber(payload: Uint8Array): string | undefined {
  if (payload.length < 2 || !(payload[0] & 1)) return undefined;
  const size = payload[1];
  if (size === 0 || payload.length < 2 + size) return undefined;
  let digits = "";
  for (const byte of payload.subarray(2, 2 + size)) {
    if (byte >> 4 > 9 || (byte & 15) > 9) return undefined;
    digits += (byte >> 4) + "" + (byte & 15);
  }
  digits = digits.replace(/^0+/, "");
  return digits.length === 17 && digits.startsWith("7656119")
    ? digits
    : undefined;
}

type Property = {
  action: Action;
  kind: string;
  name: string;
  handle: number;
  size: number;
  value: BitReader;
  channel: number;
  actor: number;
};

function player(state: State, p: Property) {
  const { size, value } = p;
  const row = () => {
    const identity = state.identity(p.channel);
    identity.kind = p.kind;
    return identity;
  };
  switch (p.action) {
    case "name":
    case "clan": {
      if (size < 40) return;
      const text = value.string();
      if (!value.done || !text) return;
      if (p.action === "clan") state.identity(p.channel).clan = text;
      else Object.assign(row(), { name: text, actor: p.actor });
      return;
    }
    case "team":
      if (size > 0 && size <= 32)
        Object.assign(row(), { team: value.bits(size), actor: p.actor });
      return;
    case "ping":
      // Unused, but the first update of a channel decides the player order.
      if (size === 8) state.identity(p.channel);
      return;
    case "vehicle":
      if (size > 0 && size <= 32) row().vehicle = value.bits(size);
      return;
    case "loadout":
      if (size > 0 && size <= 32) row();
      return;
    case "account": {
      const account = size >= 16 && accountNumber(value.bytes(size));
      if (account) Object.assign(row(), { account, actor: p.actor });
      return;
    }
    case "alive":
      if (size === 0 || size > 8 || state.aliveUpdates >= MAX_DEATHS) return;
      state.aliveUpdates++;
      if (!value.bit())
        state.deaths.push({ t: state.now, actor: p.actor, kind: p.kind });
  }
}

function placeOf(state: State, { actor, kind }: Property) {
  let place = state.places.get(actor);
  if (!place) state.places.set(actor, (place = { kind, rows: [] }));
  return place;
}

function store(state: State, p: Property) {
  const { size, value, actor } = p;
  const t = state.now;
  switch (p.action) {
    case "movement": {
      // A zone that nobody ever takes says no more than where it is.
      if (isZone(p.kind)) placeOf(state, p);
      const track = state.movement.get(actor);
      if (size === 0 || track?.skips(t)) return;
      const step = movement(value, t);
      if (!step) return;
      if (track) track.add(step);
      else {
        const added = new Track();
        added.add(step);
        state.movement.set(actor, added);
      }
      return;
    }
    case "turret": {
      let track = state.turrets.get(actor);
      if (!track) state.turrets.set(actor, (track = new Track()));
      if (size !== 24 || track.skips(t)) return;
      // Twelve bits of direction, then twelve of elevation. The middle is ahead.
      track.add({ t, yaw: (value.bits(12) * 360) / 4096 - 180 });
      return;
    }
    case "tags": {
      const key = p.kind + " " + p.name;
      let updates = state.tags.get(key);
      if (!updates) state.tags.set(key, (updates = new TagUpdates()));
      updates.add({ t, actor, payload: value });
      return;
    }
    case "reference":
    case "avatar": {
      if (size === 0 || size > 64) return;
      // Reading a reference can also teach the path of a default object.
      const pawn = loadObject(value, state);
      if (p.action === "avatar" && value.done && state.links.length < MAX_LINKS)
        state.links.push({ t, actor, pawn });
      return;
    }
    case "pool": {
      if (size !== 32) return;
      let pool = state.pools.get(actor);
      if (!pool) state.pools.set(actor, (pool = { health: [] }));
      const amount = value.bits(32);
      if (p.name === "TeamId") pool.team = amount;
      else if (p.name === "CurrentTeamHealth")
        pool.health.push({ t, hp: amount });
      return;
    }
    case "game": {
      const id = size >= 40 ? value.string() : "";
      if (MATCH_ID.test(id)) state.game ??= id.toLowerCase();
      return;
    }
    case "clock": {
      const ahead = size === 64 ? value.f64() - state.time : NaN;
      if (!(ahead > 0 && ahead < 1e6)) return;
      state.drift = ahead;
      if (ahead > (state.ahead ?? 0)) state.ahead = ahead;
      return;
    }
    case "reload": {
      if (size !== 32 || state.reloadUpdates >= MAX_RELOADS) return;
      state.reloadUpdates++;
      const seconds = value.f32();
      if (!Number.isFinite(seconds)) return;
      if (p.name === "Duration")
        pushTo(state.reloads, actor, { t, length: seconds });
      else if (state.drift !== undefined)
        pushTo(state.reloads, actor, { t, start: seconds - state.drift });
      return;
    }
    case "left": {
      const left = size === 64 ? value.f64() : NaN;
      if (!(left >= 0 && left < 3600)) return;
      if (left > WARM_UP || state.clockEnd !== undefined)
        state.clockEnd = t + left;
      return;
    }
    case "place": {
      if (size !== 32 || state.placeUpdates >= MAX_PLACES) return;
      const until = p.name === "CooldownEndNetworkTime";
      if (until && state.drift === undefined) return;
      state.placeUpdates++;
      placeOf(state, p).rows.push({
        t,
        name: p.name,
        value: until ? value.f32() - state.drift! : value.bits(32),
      });
      return;
    }
    case "attribute":
      if (size !== 32 || state.attributes >= MAX_ATTRIBUTES) return;
      state.attributes++;
      if (
        p.kind === "TyrAttributeSetHealth" &&
        p.handle === 3 &&
        p.name === "CurrentValue"
      )
        state.health.push({
          t,
          channel: p.channel,
          value: round(value.f32(), 3),
        });
      // The recording does not name this one. It equals the camouflage in the
      // game's own data for every tank. See docs/replays.md#sight.
      else if (
        p.kind === "TyrAttributeSetVehicleStats" &&
        p.handle === 65 &&
        p.name === "CurrentValue"
      )
        state.camo.push({ t, actor, value: value.f32() });
      return;
    default:
      player(state, p);
  }
}

/** Read every changed property of one object. */
export function receiveProperties(
  bits: BitReader,
  group: Group,
  state: State,
  channel: number,
  actor: number,
) {
  bits.skip(1); // Checksums.
  for (let next = bits.packed(); next !== 0; next = bits.packed()) {
    const handle = next - 1;
    if (handle > group.num) fail();
    const size = bits.packed();
    if (size > bits.left) fail();
    let action = group.actions.get(handle);
    if (action === undefined) {
      const name = group.fields.get(handle) ?? "handle" + handle;
      action = actionFor(group.key, name);
      group.actions.set(handle, action);
    }
    if (action === null) {
      bits.skip(size);
      continue;
    }
    const property: Property = {
      action,
      kind: group.key,
      name: group.fields.get(handle) ?? "handle" + handle,
      handle,
      size,
      value: bits.take(size),
      channel,
      actor,
    };
    try {
      store(state, property);
    } catch (error) {
      recover(error); // Costs this property only.
    }
  }
}
