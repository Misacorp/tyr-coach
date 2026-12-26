// Take replays from the uploader into a folder on this computer.
import { networkInterfaces } from "node:os";
import { parseArgs } from "node:util";
import { recordings } from "./ask.ts";
import { folderKey, folderStore, receiver } from "./receiver.ts";

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    network: { type: "boolean", default: false },
    port: { type: "string", default: "8787" },
  },
});
const folder = recordings(
  positionals.length === 1 ? positionals[0] : undefined,
  "Usage: npm run receive -- <folder> [--network] [--port 8787]",
);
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
