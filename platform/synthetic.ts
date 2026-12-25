/** A made-up header in the shape the game writes, with some content after it. */
export function fakeReplay(content: string, live = 0, name = "Match") {
  const wide = Buffer.from(name + "\0", "utf16le");
  const head = Buffer.alloc(12 + 20 + 12 + 4);
  head.writeUInt32LE(0x1ca2e27f, 0);
  head.writeUInt32LE(7, 4);
  head.writeUInt32LE(1, 8);
  head.writeInt32LE(-wide.length / 2, 44);
  const flag = Buffer.alloc(4);
  flag.writeUInt32LE(live);
  return new Uint8Array(
    Buffer.concat([head, wide, flag, Buffer.from(content)]),
  );
}
