import { BitReader, padded } from "../src/decode/reader.ts";

/** Writes the layouts that the decoder reads. All data here is made up. */
export class Bits {
  data: number[] = [];
  bits(value: number | bigint, size: number) {
    for (let i = 0n; i < size; i++)
      this.data.push(Number((BigInt(value) >> i) & 1n));
    return this;
  }
  bit(value: 0 | 1) {
    return this.bits(value, 1);
  }
  packed(value: number) {
    for (;;) {
      this.bits(((value & 127) << 1) | (value > 127 ? 1 : 0), 8);
      value = Math.floor(value / 128);
      if (!value) return this;
    }
  }
  text(value: string) {
    const bytes = new TextEncoder().encode(value + "\0");
    this.bits(bytes.length, 32);
    for (const byte of bytes) this.bits(byte, 8);
    return this;
  }
  f64(value: number) {
    return this.bytes(new Uint8Array(new Float64Array([value]).buffer));
  }
  f32(value: number) {
    return this.bytes(new Uint8Array(new Float32Array([value]).buffer));
  }
  add(other: Bits) {
    for (const bit of other.data) this.data.push(bit);
    return this;
  }
  bytes(values: Uint8Array) {
    for (const byte of values) this.bits(byte, 8);
    return this;
  }
  /** The size in bits, then the content. */
  sized(other: Bits) {
    return this.packed(other.data.length).add(other);
  }
  done() {
    const result = new Uint8Array(Math.ceil(this.data.length / 8));
    this.data.forEach((bit, i) => (result[i >> 3] |= bit << (i & 7)));
    return result;
  }
  reader() {
    return new BitReader(padded(this.done()), 0, this.data.length);
  }
}

const chunk = (kind: number, content: Bits) => {
  const bytes = content.done();
  return new Bits().bits(kind, 32).bits(bytes.length, 32).bytes(bytes);
};
type Class = { path: string; fields: string[] };
/** One moment of a recording. Objects are pairs of number and path. */
export function frame(
  t: number,
  packets: Bits[] = [],
  classes: Class[] = [],
  objects: [number, string][] = [],
) {
  const out = new Bits().bits(0, 32).f32(t);
  out.packed(classes.reduce((sum, c) => sum + c.fields.length, 0));
  classes.forEach(({ path, fields }, index) =>
    fields.forEach((name, handle) => {
      out
        .packed(index + 1)
        .packed(1)
        .text(path)
        .packed(fields.length);
      out.bits(1, 8).packed(handle).bits(0, 32);
      out.bits(0, 8).text(name).bits(0, 32);
    }),
  );
  out.packed(objects.length);
  for (const [id, path] of objects) {
    const blob = new Bits().packed(id).bits(1, 8).packed(0).text(path).done();
    out.bits(blob.length, 32).bytes(blob);
  }
  out.packed(0).packed(0);
  for (const packet of packets) {
    const bytes = new Bits().add(packet).bit(1).done();
    out.bits(bytes.length, 32).bytes(bytes);
  }
  return out.bits(0, 32);
}
// 100 ns ticks since year 1.
const ticks = (iso: string) =>
  (BigInt(Date.parse(iso)) + 62_135_596_800_000n) * 10_000n;
export function recording(frames: Bits[], flags = { packed: 0, started: 0n }) {
  const head = new Bits().bits(0x1ca2e27f, 32).bits(7, 32).bits(0, 32);
  head.bits(0, 64).bits(43444, 32).text(" ").bits(1, 32);
  head.bits(flags.started, 64).bits(flags.packed, 32).bits(0, 64);
  const map = new Bits().bits(0x2cf5a13d, 32).bits(19, 32).bits(0, 32);
  map.bits(0, 96).bits(0, 128).bits(0, 80).text("branch").bits(0, 96);
  map.bits(1, 32).text("Demo").bits(0, 32);
  const stream = frames.reduce((all, one) => all.add(one), new Bits());
  const data = new Bits().bits(0, 64).bits(stream.data.length / 8, 32);
  data.bits(0, 32).add(stream);
  return head.add(chunk(0, map)).add(chunk(1, data)).done();
}

export const bunch = (
  channel: number,
  payload: Bits,
  { open = false, partial = "" } = {},
) => {
  const out = new Bits();
  if (open) out.bit(1).bit(1).bit(0);
  else out.bit(0);
  out.bit(0).bit(0).packed(channel).bit(0).bit(0);
  if (partial)
    out
      .bit(1)
      .bit(partial === "first" ? 1 : 0)
      .bit(0)
      .bit(partial === "last" ? 1 : 0);
  else out.bit(0);
  if (open) out.bit(1).packed(102); // The engine's own name for actors.
  return out.bits(payload.data.length, 14).add(payload);
};
export const properties = (values: [number, Bits][]) => {
  const list = new Bits().bit(0);
  for (const [handle, value] of values) list.packed(handle + 1).sized(value);
  return new Bits().bit(1).bit(1).sized(list.packed(0));
};
export const account = (last: number) =>
  "7656119" + String(last).padStart(10, "0");
export const accountBits = (digits: string) => {
  const pairs = ("0" + digits).match(/../g)!.map((pair) => parseInt(pair, 16));
  return new Bits().bytes(new Uint8Array([1, pairs.length, ...pairs]));
};

export const PLAYER = {
  path: "/Game/BP_TyrPlayerState.BP_TyrPlayerState_C",
  fields: ["PlayerNamePrivate", "TeamId", "UniqueID"],
};
export const player = (name: string, team: number) =>
  properties([
    [0, new Bits().text(name)],
    [1, new Bits().bits(team, 8)],
    [2, accountBits(account(team + 1))],
  ]);
export const opening = (actor: number, archetype = 3) =>
  new Bits().packed(actor).packed(archetype).packed(0).bits(0, 4);
export const objects: [number, string][] = [
  [3, "Default__BP_TyrPlayerState_C"],
];
export const start = (partial: boolean) => {
  const all = opening(100).add(player("Straße 1", 0));
  const cut = 8 * 20;
  const [a, b] = [new Bits(), new Bits()];
  a.data = all.data.slice(0, cut);
  b.data = all.data.slice(cut);
  const ada = partial
    ? bunch(4, a, { open: true, partial: "first" }).add(
        bunch(4, b, { partial: "last" }),
      )
    : bunch(4, all, { open: true });
  return [ada, bunch(5, opening(102).add(player("Bea", 1)), { open: true })];
};
export const match = (partial = false) =>
  recording([frame(0.5, start(partial), [PLAYER], objects), frame(61.0625)], {
    packed: 0,
    started: ticks("2026-01-02T10:00:00.999Z"),
  });
