import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { chmod, readdir, readFile, rename, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { join } from "node:path";
import { Readable } from "node:stream";
import { intake, type Store } from "./intake.ts";
import { sha256 } from "../shared/replay.ts";

/** Recordings in one private folder, with those copied by hand included. */
export async function folderStore(folder: string): Promise<Store> {
  const known = new Map<string, string>();
  for (const entry of await readdir(folder, { withFileTypes: true })) {
    if (!entry.isFile() || !/\.replay$/i.test(entry.name)) continue;
    const path = join(folder, entry.name);
    known.set(await sha256(await readFile(path)), path);
  }
  return {
    has: async (hash) => existsSync(known.get(hash) ?? ""),
    async save(hash, bytes) {
      // The sender never chooses the name. Rename last, so none is ever half.
      const path = join(folder, hash + "-upload.replay");
      const part = join(folder, "." + randomBytes(8).toString("hex") + ".part");
      await writeFile(part, bytes, { mode: 0o600, flag: "wx" });
      await rename(part, path);
      known.set(hash, path);
    },
  };
}

/** The key of this folder. Made once and readable by its owner only. */
export async function folderKey(folder: string) {
  const path = join(folder, ".uploader-key");
  if (!existsSync(path)) {
    const key = randomBytes(12).toString("hex").match(/.{4}/g)!.join("-");
    await writeFile(path, key + "\n", { mode: 0o600, flag: "wx" });
  }
  await chmod(path, 0o600);
  return (await readFile(path, "utf8")).trim();
}

export function receiver(key: string, store: Store, say = (_: string) => {}) {
  return createServer(async (from, to) => {
    let status = 500;
    try {
      const body = from.method === "PUT" ? Readable.toWeb(from) : undefined;
      const request = new Request("http://receiver" + from.url, {
        method: from.method,
        headers: {
          authorization: from.headers.authorization ?? "",
          "content-length": from.headers["content-length"] ?? "",
        },
        body: body as BodyInit | undefined,
        duplex: "half",
      } as RequestInit);
      status = (await intake(request, key, store)).status;
    } catch (error) {
      // No paths, names or keys in the output.
      say("Failed (" + (error as Error).name + ")");
    }
    if (status === 201) say("Received a new replay.");
    // An answer before the end of an upload also ends the connection.
    to.writeHead(status, { connection: "close" }).end();
  });
}
