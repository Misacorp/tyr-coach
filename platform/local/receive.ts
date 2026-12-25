// Take replays from the uploader into a folder on this computer.
import { realpath } from "node:fs/promises";
import { networkInterfaces } from "node:os";
import { relative, resolve } from "node:path";
import { parseArgs } from "node:util";
import { folderKey, folderStore, receiver } from "./receiver.ts";

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    network: { type: "boolean", default: false },
    port: { type: "string", default: "8787" },
  },
});
if (positionals.length !== 1) {
  console.error("Usage: npm run receive -- <folder> [--network] [--port 8787]");
  process.exit(1);
}
const folder = await realpath(positionals[0]);
if (!relative(resolve(import.meta.dirname, "../.."), folder).startsWith("..")) {
  console.error("Keep recordings outside this checkout");
  process.exit(1);
}
const key = await folderKey(folder);
const server = receiver(key, await folderStore(folder), console.log);
server.listen(
  Number(values.port),
  values.network ? "0.0.0.0" : "127.0.0.1",
  () => {
    const hosts = values.network
      ? Object.values(networkInterfaces())
          .flatMap((list) => list ?? [])
          .filter((a) => a.family === "IPv4" && !a.internal)
          .map((a) => a.address)
      : ["127.0.0.1"];
    for (const host of hosts)
      console.log("Invite  http://" + host + ":" + values.port + "/#" + key);
    console.log("Waiting for replays. Press Ctrl+C to stop.");
  },
);
