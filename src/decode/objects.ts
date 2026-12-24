// Ported from tyr_replay, MIT License. Copyright (c) 2026 legomaster188,
// Copyright (c) 2019 Shiqan. The full notice is at the top of stream.ts.
import { fail, type Source } from "./reader.ts";
import { type State } from "./state.ts";

/** Read an object reference. Exports also carry the path of the object. */
export function loadObject(
  r: Source,
  state: State,
  exporting = false,
  depth = 0,
): number {
  if (depth > 16) fail();
  const id = r.packed();
  if (id === 0 || (id !== 1 && !exporting)) return id;
  const flags = r.u8();
  if (flags & 1) {
    loadObject(r, state, true, depth + 1); // Outer object.
    const path = r.string();
    if (flags & 4) r.u32(); // Checksum.
    state.setPath(id, path);
  }
  return id;
}
