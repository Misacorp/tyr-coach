/*!
Match stream reader, ported from tyr_replay (legomaster188), which ports parts
of FortniteReplayDecompressor (Shiqan).

MIT License
Copyright (c) 2026 legomaster188
Copyright (c) 2019 Shiqan

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/
import { type Container } from "./container.ts";
import { loadObject } from "./objects.ts";
import { receiveProperties } from "./properties.ts";
import { pushTo } from "./exact.ts";
import { BitReader, ByteReader, fail, recover, type Vector } from "./reader.ts";
import { GAME_STATE, type Group, Groups, State } from "./state.ts";

// Layout of this game's engine version: UE 5.6, network version 42.
const MAX_EXPORTS = 100_000;
const MAX_BUNCH_IDS = 2048;
const MAX_PACKET = 2048;
const BUNCH_SIZE_BITS = 14;
const MAX_CHANNEL = 32_767;
const CLOSE_REASONS = 15;

/** The remote calls that the match report reads. */
const CALLS = new Set([
  "Multicast_OnDeathEffects",
  "NetMulticastBroadcastMessage",
  "MulticastStartVisualTrail",
  "ActiveGameplayEffects",
  "field7",
  "NetMulticast_InvokeGameplayCueExecuted_WithParams",
  "field25",
  "StatTags",
  "Multicast_SendEndGameStats",
]);
const MAX_CALLS = 20_000; // Per name.
const MAX_SCOREBOARDS = 50;

type Channel = {
  index: number;
  /** Control and voice channels hold no actors. */
  control: boolean;
  actor?: number;
  archetype?: number;
  /** A bunch that arrives in parts. */
  partial?: { data: Uint8Array; bits: number; open: boolean };
};

function readGroups(r: ByteReader, groups: Groups) {
  const count = r.packed();
  if (count > MAX_EXPORTS) fail();
  for (let i = 0; i < count; i++) {
    const index = r.packed();
    let group;
    if (r.packed() === 1) {
      const path = r.string();
      const size = r.packed();
      if (size > MAX_EXPORTS) fail();
      group = groups.declare(path, index, size);
    } else group = groups.byIndex.get(index);
    if (!r.u8()) continue;
    const handle = r.packed();
    r.skip(4); // Checksum.
    const name = r.name();
    if (group) groups.setField(group, handle, name);
  }
}

function readObjects(r: ByteReader, state: State) {
  const count = r.packed();
  if (count > MAX_EXPORTS) fail();
  for (let i = 0; i < count; i++) {
    const size = r.i32();
    const start = r.skip(size);
    loadObject(new ByteReader(r.data, start, start + size), state, true);
  }
}

function openedVector(bits: BitReader): Vector | undefined {
  if (!bits.bit()) return undefined;
  if (bits.bit()) return bits.packedVector(10, 24);
  return [bits.f64(), bits.f64(), bits.f64()];
}

function openActor(bits: BitReader, channel: Channel, state: State) {
  const actor = loadObject(bits, state);
  channel.actor = actor;
  const row = { t: state.now, channel: channel.index, actor };
  const dynamic = actor > 1 && actor % 2 === 0;
  if (dynamic && !bits.done) {
    channel.archetype = loadObject(bits, state);
    loadObject(bits, state); // Level.
    const location = openedVector(bits) ?? [0, 0, 0];
    if (bits.bit()) bits.rotation(16);
    openedVector(bits); // Scale.
    openedVector(bits); // Velocity.
    const archetype = state.objects.get(channel.archetype)?.path;
    state.opened.push({ ...row, archetype, location });
  } else state.opened.push(row);
  const key = state.object(channel.archetype)?.key ?? "";
  // The recording player's controller adds its player index.
  if (key.startsWith("PC_") || key.includes("PlayerController"))
    if (!bits.done) bits.skip(8);
}

/** Read whose properties follow. Undefined when the object was deleted. */
function readTarget(
  bits: BitReader,
  channel: Channel,
  state: State,
): number | undefined {
  if (bits.bit()) return channel.archetype || channel.actor;
  const object = loadObject(bits, state);
  if (bits.bit()) return object; // Has a stable name.
  if (bits.bit()) {
    bits.skip(8); // Reason for its removal.
    return undefined;
  }
  const kind = loadObject(bits, state);
  if (kind === 0) return undefined;
  if (!bits.done && !bits.bit()) loadObject(bits, state); // Outer object.
  return kind;
}

function readCalls(
  sub: BitReader,
  group: Group,
  replicated: boolean,
  channel: Channel,
  state: State,
) {
  const calls = state.groups.calls(group);
  if (!calls) return;
  if (group.key === GAME_STATE && !replicated)
    if (state.scoreboards.length < MAX_SCOREBOARDS)
      state.scoreboards.push(sub.copy());
  // The numbers of the calls of the match itself take one bit less.
  const extra = group.key === GAME_STATE ? 0 : 1;
  const size = Math.max(calls.num + extra, 2);
  try {
    while (!sub.done) {
      const handle = sub.below(size);
      const payload = sub.take(sub.packed());
      const name = calls.fields.get(handle) ?? "field" + handle;
      if (!CALLS.has(name)) continue;
      if ((state.calls.get(name)?.length ?? 0) < MAX_CALLS)
        pushTo(state.calls, name, {
          t: state.now,
          actor: channel.actor!,
          group: group.key,
          payload,
        });
    }
  } catch (error) {
    recover(error);
  }
}

function readActor(
  bits: BitReader,
  channel: Channel,
  open: boolean,
  mapped: boolean,
  state: State,
) {
  if (mapped) for (let n = bits.bits(16); n > 0; n--) bits.packed();
  if (channel.actor === undefined) {
    if (!open) return;
    openActor(bits, channel, state);
  }
  while (!bits.done) {
    const replicated = bits.bit();
    const target = readTarget(bits, channel, state);
    if (target === undefined) continue;
    const sub = bits.take(bits.packed());
    const object = state.object(target);
    const group = object && state.groups.find(object);
    if (sub.done || !group) continue;
    if (replicated)
      try {
        receiveProperties(sub, group, state, channel.index, channel.actor!);
      } catch (error) {
        recover(error);
        continue;
      }
    if (!sub.done) readCalls(sub, group, replicated, channel, state);
  }
}

/** Collect the parts of a bunch. Returns the whole one after the last part. */
function joinParts(
  payload: BitReader,
  channel: Channel,
  first: boolean,
  last: boolean,
  open: boolean,
): { bits: BitReader; open: boolean } | undefined {
  const size = payload.left;
  if (first) {
    const data = new Uint8Array(Math.ceil(size / 8) + 8);
    payload.copyTo(data, 0, size);
    channel.partial = { data, bits: Math.ceil(size / 8) * 8, open };
    return undefined;
  }
  const { partial } = channel;
  if (!partial) return undefined;
  if (size) {
    if (partial.bits % 8) {
      channel.partial = undefined;
      return undefined;
    }
    const used = partial.bits / 8;
    const needed = used + Math.ceil(size / 8) + 8;
    if (needed > partial.data.length) {
      const larger = new Uint8Array(needed * 2);
      larger.set(partial.data);
      partial.data = larger;
    }
    payload.copyTo(partial.data, used, size);
    partial.bits += size;
  }
  if (!last) return undefined;
  channel.partial = undefined;
  return {
    bits: new BitReader(partial.data, 0, partial.bits),
    open: partial.open,
  };
}

function readBunch(
  bits: BitReader,
  state: State,
  channels: Map<number, Channel>,
) {
  const control = bits.bit();
  const open = control && bits.bit();
  const close = control && bits.bit();
  if (close) bits.below(CLOSE_REASONS);
  bits.skip(1); // Replication paused.
  const reliable = bits.bit();
  const index = bits.packed();
  if (index > MAX_CHANNEL) fail();
  const exports = bits.bit();
  const mapped = bits.bit();
  const partial = bits.bit();
  const first = partial && bits.bit();
  if (partial) bits.skip(1); // Custom exports are complete.
  const last = partial && bits.bit();
  const name = reliable || open ? bits.name() : "";
  const payload = bits.take(bits.bits(BUNCH_SIZE_BITS));

  let channel = channels.get(index);
  if (!channel) channels.set(index, (channel = { index, control: false }));
  if (name) channel.control = name === "Control" || name === "Voice";

  try {
    if (exports) {
      if (payload.bit()) fail(); // Old layout, never used by this game.
      const count = payload.bits(32);
      if (count > MAX_BUNCH_IDS) fail();
      for (let i = 0; i < count; i++) loadObject(payload, state, true);
    }
    if (channel.control) return;
    if (partial) {
      const whole = joinParts(payload, channel, first, last, open);
      if (!whole) return;
      readActor(whole.bits, channel, whole.open, mapped, state);
    } else readActor(payload, channel, open, mapped, state);
    if (!close) return;
    if (channel.actor !== undefined) state.closed.set(channel.actor, state.now);
    channels.delete(index);
  } catch (error) {
    recover(error);
  }
}

function readPacket(
  r: ByteReader,
  size: number,
  state: State,
  channels: Map<number, Channel>,
) {
  const start = r.skip(size);
  // The highest set bit of the last byte marks the end of the packet.
  const last = r.data[start + size - 1];
  if (last === 0) return;
  const end = (start + size) * 8 - 1 - (Math.clz32(last) - 24);
  const bits = new BitReader(r.data, start * 8, end);
  try {
    while (!bits.done) readBunch(bits, state, channels);
  } catch (error) {
    recover(error);
  }
}

function readFrame(
  r: ByteReader,
  state: State,
  channels: Map<number, Channel> | undefined,
) {
  r.skip(4); // Level index.
  const t = r.f32();
  if (!(t >= 0 && t < 100_000)) fail();
  state.setTime(t);
  readGroups(r, state.groups);
  readObjects(r, state);
  for (let n = r.packed(); n > 0; n--) {
    r.string(); // Streamed level, twice, then its transform.
    r.string();
    r.skip(80);
  }
  for (let size = r.packed(); size > 0; size = r.packed()) {
    r.packed();
    r.skip(Math.ceil(size / 8));
  }
  for (let size = r.i32(); size !== 0; size = r.i32()) {
    if (size < 0 || size > MAX_PACKET) fail();
    if (channels) readPacket(r, size, state, channels);
    else r.skip(size);
  }
}

function readChunks(
  { data, chunks }: Container,
  state: State,
  channels?: Map<number, Channel>,
) {
  for (const { start, end } of chunks) {
    const r = new ByteReader(data, start, end);
    r.skip(8); // Start and end time.
    const length = r.i32();
    r.skip(4); // Size in memory.
    if (length < 0) fail();
    const frames = new ByteReader(
      data,
      r.pos,
      r.pos + Math.min(length, r.left),
    );
    try {
      while (frames.left > 0) readFrame(frames, state, channels);
    } catch (error) {
      recover(error); // Goes on with the next chunk.
    }
  }
}

export function readStream(container: Container): State {
  const groups = new Groups();
  // Objects can appear long before the names of their fields. A quick first
  // pass collects those names, so the second pass understands every object.
  try {
    readChunks(container, new State(groups));
    const state = new State(groups);
    readChunks(container, state, new Map());
    return state;
  } catch (error) {
    recover(error);
    throw new Error("Incomplete recording");
  }
}
