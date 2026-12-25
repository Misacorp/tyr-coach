// Bring replays from the hosted receiver to this computer.
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { parseArgs } from "node:util";
import { recordings, stop } from "./ask.ts";
import { collector } from "./collector.ts";
import { folderStore } from "./receiver.ts";
import { KeyRefused, serverAddress } from "./uploader.ts";

const minute = 60_000;
const usage = "Usage: npm run collect -- <folder> <https://server> [--once]";
const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: { once: { type: "boolean", default: false } },
});
const folder = recordings(positionals[0], usage);
const server = serverAddress(positionals[1] ?? "") ?? stop(usage);
const key = await readFile(join(folder, ".owner-key"), "utf8").catch(() =>
  stop("No owner key here. Run: npm run people -- <folder> add owner"),
);
const look = collector(
  { server, key: key.trim() },
  await folderStore(folder),
  console.log,
);
if (!values.once) console.log("Looking every minute. Press Ctrl+C to stop.");
for (let pause = minute; ;) {
  try {
    await look();
    pause = minute;
  } catch (error) {
    if (error instanceof KeyRefused) stop("The server refused the owner key");
    if (values.once) stop("The server could not be reached");
    pause = Math.min(2 * pause, 15 * minute);
    console.log("The server could not be reached. Trying again later.");
  }
  if (values.once) break;
  await wait(pause);
}
