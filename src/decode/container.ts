// Ported from tyr_replay, MIT License. Copyright (c) 2026 legomaster188,
// Copyright (c) 2019 Shiqan. The full notice is at the top of stream.ts.
import { ByteReader, padded, recover } from "./reader.ts";

const FILE_MAGIC = 0x1ca2e27f;
const HEADER_MAGIC = 0x2cf5a13d;
/** Far above any real match. Also keeps bit positions below 2 ** 31. */
const MAX_FILE = 128 * 1024 * 1024;

export type Container = {
  data: Uint8Array;
  build: number;
  map: string;
  /** Start on the clock of the recording computer, without a time zone. */
  played?: string;
  /** Byte ranges of the match stream. */
  chunks: { start: number; end: number }[];
};

function skipVersions(r: ByteReader) {
  const count = r.i32();
  if (count < 0 || count > 10_000) throw new Error("Unknown file layout");
  r.skip(count * 20);
}

function moment(low: number, high: number): string | undefined {
  // .NET ticks of 100 ns since year 1. The top two bits hold the clock kind.
  const ticks = ((BigInt(high) << 32n) | BigInt(low)) & 0x3fffffffffffffffn;
  // The reference divided to a double here, which is coarser than a microsecond and
  // can reach the next second. The extra bits round this division just once.
  const scaled = (ticks << 10n) / 10n;
  const exact = scaled * 10n === ticks << 10n;
  const micros = BigInt(
    Math.round(Number(exact ? scaled : scaled | 1n) / 1024),
  );
  const seconds = Number(micros / 1_000_000n) - 62_135_596_800;
  const stamp = new Date(seconds * 1000);
  if (Number.isNaN(stamp.getTime())) return undefined;
  const iso = stamp.toISOString().slice(0, 19);
  return /^20\d\d-/.test(iso) ? iso : undefined;
}

function readMap(r: ByteReader): string {
  if (r.u32() !== HEADER_MAGIC) throw new Error("Unknown file layout");
  const version = r.u32();
  if (version >= 19) skipVersions(r);
  r.skip(12); // Checksum, engine and game protocol versions.
  if (version >= 12) r.skip(16); // Recording id.
  if (version >= 11) {
    r.skip(10);
    r.string(); // Engine branch.
  } else r.skip(4);
  if (version >= 18) r.skip(12);
  const levels = r.i32();
  if (levels < 1 || levels > 1000) throw new Error("Recording has no map");
  return r.string();
}

function read(bytes: Uint8Array): Container {
  const data = padded(bytes);
  const r = new ByteReader(data, 0, bytes.length);
  if (r.u32() !== FILE_MAGIC) throw new Error("Not a Tyr recording");
  const version = r.u32();
  if (version >= 7) skipVersions(r);
  r.skip(8); // Length and network version.
  const build = r.u32();
  r.string(); // Display name, always blank.
  r.skip(4); // Live flag, unreliable.
  let played: string | undefined;
  if (version >= 3) {
    const low = r.u32();
    played = moment(low, r.u32());
  }
  // The game writes plain files. Unpacking would need a limit on the output.
  if (version >= 2 && r.u32()) throw new Error("Compressed recording");
  if (version >= 6) {
    if (r.u32()) throw new Error("Encrypted recording");
    r.skip(r.u32());
  }

  let map: string | undefined;
  const chunks: Container["chunks"] = [];
  while (r.left >= 8) {
    const kind = r.u32();
    const size = r.i32();
    // A file that is still being written ends inside a chunk.
    if (size < 0 || size > r.left) break;
    const start = r.skip(size);
    if (kind === 0) map ??= readMap(new ByteReader(data, start, r.pos));
    else if (kind === 1) chunks.push({ start, end: r.pos });
  }
  if (map === undefined) throw new Error("Recording has no map");
  return { data, build, map, played, chunks };
}

export function readContainer(bytes: Uint8Array): Container {
  if (bytes.length > MAX_FILE) throw new Error("Recording is too large");
  try {
    return read(bytes);
  } catch (error) {
    recover(error);
    throw new Error("Incomplete recording");
  }
}
