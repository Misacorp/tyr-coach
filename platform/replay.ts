// Read just enough of a recording to know it is one, and that it is complete.
const magic = 0x1ca2e27f;
export const replayByteLimit = 64 * 1024 * 1024;

/** "live" while the game still writes it, "other" when it is no recording. */
export function replayState(bytes: Uint8Array): "done" | "live" | "other" {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const u32 = (at: number) => view.getUint32(at, true);
  try {
    // Version 7 added the time of the match and the fields around it.
    if (u32(0) !== magic || u32(4) < 7) return "other";
    const versions = u32(8);
    if (versions > 1000) return "other";
    // Length, network version and changelist come before the name.
    let at = 12 + 20 * versions + 12;
    // The name is text with its length first. Negative means two bytes each.
    const length = view.getInt32(at, true);
    if (Math.abs(length) > 4096) return "other";
    at += 4 + (length < 0 ? -2 * length : length);
    const live = u32(at);
    return live === 0 ? "done" : live === 1 ? "live" : "other";
  } catch {
    return "other";
  }
}

export async function sha256(bytes: Uint8Array<ArrayBuffer>) {
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(hash)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}
