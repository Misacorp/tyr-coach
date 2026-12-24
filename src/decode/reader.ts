// Ported from tyr_replay, MIT License. Copyright (c) 2026 legomaster188,
// Copyright (c) 2019 Shiqan. The full notice is at the top of stream.ts.

/** Damaged bytes. Costs one packet or property at most, so callers go on. */
class DecodeError extends Error {}
// One shared instance: a stack trace per damaged packet would be slow.
const damaged = new DecodeError("Damaged recording");
export function fail(): never {
  throw damaged;
}
/** Let everything except damaged bytes through. */
export function recover(error: unknown) {
  if (error !== damaged) throw error;
}

// Readers look a few bytes past a value instead of testing every byte.
const PADDING = 8;
const MAX_TEXT = 100_000;

export function padded(bytes: Uint8Array): Uint8Array {
  const data = new Uint8Array(bytes.length + PADDING);
  data.set(bytes);
  return data;
}

const utf8 = new TextDecoder("utf-8", { ignoreBOM: true });
const utf16 = new TextDecoder("utf-16le", { ignoreBOM: true });
function text(bytes: Uint8Array, wide: boolean): string {
  const value = (wide ? utf16 : utf8).decode(bytes);
  let end = value.length;
  while (end > 0 && value.charCodeAt(end - 1) === 0) end--;
  return value.slice(0, end);
}

const scratch = new DataView(new ArrayBuffer(8));

// The engine names that decide how a bunch is read. Others only need a name.
const ENGINE_NAMES = new Map([
  [255, "Control"],
  [256, "Voice"],
]);
const engineName = (index: number) => ENGINE_NAMES.get(index) ?? "Engine";

export type Vector = [number, number, number];

/** What an object reference needs, from either kind of stream. */
export type Source = {
  packed(): number;
  u8(): number;
  u32(): number;
  string(): string;
};

/** Little-endian, byte-aligned part of the file. */
export class ByteReader implements Source {
  readonly data: Uint8Array;
  pos: number;
  readonly end: number;

  /** `data` needs padding after `end`. See padded(). */
  constructor(data: Uint8Array, pos: number, end: number) {
    this.data = data;
    this.pos = pos;
    this.end = end;
  }

  get left(): number {
    return this.end - this.pos;
  }

  /** Step over n bytes and return where they start. */
  skip(n: number): number {
    if (n < 0 || n > this.end - this.pos) fail();
    const start = this.pos;
    this.pos += n;
    return start;
  }

  u8(): number {
    return this.data[this.skip(1)];
  }

  u16(): number {
    const p = this.skip(2);
    return this.data[p] | (this.data[p + 1] << 8);
  }

  i32(): number {
    const p = this.skip(4);
    const d = this.data;
    return d[p] | (d[p + 1] << 8) | (d[p + 2] << 16) | (d[p + 3] << 24);
  }

  u32(): number {
    return this.i32() >>> 0;
  }

  f32(): number {
    scratch.setInt32(0, this.i32(), true);
    return scratch.getFloat32(0, true);
  }

  packed(): number {
    let value = 0;
    let unit = 1;
    for (let count = 0; count < 6; count++) {
      const byte = this.u8();
      value += (byte >> 1) * unit;
      if (!(byte & 1)) return value;
      unit *= 128;
    }
    return fail();
  }

  string(): string {
    const size = this.i32();
    if (Math.abs(size) > MAX_TEXT) fail();
    const length = size < 0 ? -size * 2 : size;
    const start = this.skip(length);
    return text(this.data.subarray(start, start + length), size < 0);
  }

  name(): string {
    if (this.u8()) return engineName(this.packed());
    const value = this.string();
    this.skip(4); // Instance number.
    return value;
  }
}

/**
 * Bit stream, least significant bit first. A nested payload is a view with its
 * own end, not a copy. Positions count bits from the start of `data`.
 */
export class BitReader implements Source {
  readonly data: Uint8Array;
  pos: number;
  readonly end: number;

  /** `data` needs padding after `end`. See padded(). */
  constructor(data: Uint8Array, pos: number, end: number) {
    this.data = data;
    this.pos = pos;
    this.end = end;
  }

  get left(): number {
    return this.end - this.pos;
  }

  get done(): boolean {
    return this.pos >= this.end;
  }

  /** A second reader at the same place. */
  copy(): BitReader {
    return new BitReader(this.data, this.pos, this.end);
  }

  /** The next n bits as their own stream. */
  take(n: number): BitReader {
    const start = this.pos;
    this.skip(n);
    return new BitReader(this.data, start, start + n);
  }

  skip(n: number) {
    if (n < 0 || n > this.end - this.pos) fail();
    this.pos += n;
  }

  bit(): boolean {
    const pos = this.pos;
    if (pos >= this.end) fail();
    this.pos = pos + 1;
    return ((this.data[pos >>> 3] >> (pos & 7)) & 1) === 1;
  }

  /** Up to 32 bits as an unsigned number. */
  bits(n: number): number {
    const pos = this.pos;
    if (n > this.end - pos) fail();
    if (n === 0) return 0;
    this.pos = pos + n;
    const d = this.data;
    const p = pos >>> 3;
    const shift = pos & 7;
    let value =
      (d[p] | (d[p + 1] << 8) | (d[p + 2] << 16) | (d[p + 3] << 24)) >>> shift;
    if (shift + n > 32) value |= d[p + 4] << (32 - shift);
    return (value & (0xffffffff >>> (32 - n))) >>> 0;
  }

  u8(): number {
    const pos = this.pos;
    if (8 > this.end - pos) fail();
    this.pos = pos + 8;
    const p = pos >>> 3;
    return ((this.data[p] | (this.data[p + 1] << 8)) >> (pos & 7)) & 255;
  }

  u32(): number {
    return this.bits(32);
  }

  /** The next n bits as bytes. Missing high bits are zero. */
  bytes(n: number): Uint8Array {
    if (n > this.end - this.pos) fail();
    const result = new Uint8Array(Math.ceil(n / 8));
    this.copyTo(result, 0, n);
    return result;
  }

  copyTo(target: Uint8Array, at: number, n: number) {
    if (n > this.end - this.pos) fail();
    for (; n >= 8; n -= 8) target[at++] = this.u8();
    if (n) target[at] = this.bits(n);
  }

  f32(): number {
    scratch.setUint32(0, this.bits(32), true);
    return scratch.getFloat32(0, true);
  }

  f64(): number {
    scratch.setUint32(0, this.bits(32), true);
    scratch.setUint32(4, this.bits(32), true);
    return scratch.getFloat64(0, true);
  }

  /** Groups of seven bits. Up to 35 bits, so no bitwise operators. */
  packed(): number {
    let value = 0;
    let unit = 1;
    for (let count = 0; count < 5; count++) {
      const byte = this.u8();
      value += (byte >> 1) * unit;
      if (!(byte & 1)) break;
      unit *= 128;
    }
    return value;
  }

  /** A number below max, in only as many bits as that needs. */
  below(max: number): number {
    let value = 0;
    for (let mask = 1; value + mask < max; mask *= 2)
      if (this.bit()) value += mask;
    return value;
  }

  string(): string {
    const size = this.bits(32) | 0;
    if (Math.abs(size) > MAX_TEXT) fail();
    return text(this.bytes(size < 0 ? -size * 16 : size * 8), size < 0);
  }

  name(): string {
    if (this.bit()) return engineName(this.packed());
    const value = this.string();
    this.skip(32); // Instance number.
    return value;
  }

  private component(size: number): number {
    const low = this.bits(Math.min(size, 32));
    if (size <= 32) return low >= 2 ** (size - 1) ? low - 2 ** size : low;
    const high = this.bits(size - 32);
    const signed = high >= 2 ** (size - 33) ? high - 2 ** (size - 32) : high;
    return signed * 2 ** 32 + low;
  }

  /** Vector with its own component size, as movement and shots use. */
  vector(scale: number): Vector {
    const head = this.bits(7);
    const size = head & 63;
    const scaled = head > 63;
    if (size) {
      const unit = scaled ? scale : 1;
      return [
        this.component(size) / unit,
        this.component(size) / unit,
        this.component(size) / unit,
      ];
    }
    return scaled
      ? [this.f64(), this.f64(), this.f64()]
      : [this.f32(), this.f32(), this.f32()];
  }

  /** Older vector layout, still used where an actor appears. */
  packedVector(scale: number, maxBits: number): Vector {
    const size = this.below(maxBits);
    const bias = 2 ** (size + 1);
    const max = 2 ** (size + 2);
    return [
      (this.below(max) - bias) / scale,
      (this.below(max) - bias) / scale,
      (this.below(max) - bias) / scale,
    ];
  }

  /** Pitch, yaw and roll in degrees, each of 8 or 16 bits. */
  rotation(size: 8 | 16): Vector {
    const angle = () => (this.bit() ? (this.bits(size) * 360) / 2 ** size : 0);
    return [angle(), angle(), angle()];
  }
}
