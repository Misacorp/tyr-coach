// Bring reports from the hosted part here, and make the private page.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { parseArgs } from "node:util";
import { recordings, stop } from "./ask.ts";
import { collector } from "./collector.ts";
import { converter, Library } from "./library.ts";
import { publish, show } from "./page.ts";
import { KeyRefused, serverAddress } from "./uploader.ts";

const minute = 60_000;
const usage =
  "Usage: npm run collect -- <folder> <https://server> <person> [--once] [--quiet]";
const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    once: { type: "boolean", default: false },
    quiet: { type: "boolean", default: false },
  },
});
const folder = recordings(positionals[0], usage);
const server = serverAddress(positionals[1] ?? "") ?? stop(usage);
const person = positionals[2] ?? stop(usage);
let key: string;
try {
  key = readFileSync(join(folder, ".owner-key"), "utf8").trim();
} catch {
  stop("No owner key here. Run: npm run people -- <folder> add owner");
}
const home = join(folder, "Feedback");
const library = new Library(join(home, "matches"), converter());
const look = collector({ server, key, person }, library, console.log);
if (!values.once) console.log("Looking every minute. Press Ctrl+C to stop.");
for (let pause = minute; ;) {
  try {
    const added = await look();
    pause = minute;
    if (added) {
      console.log("Added " + added + (added === 1 ? " match." : " matches."));
      const page = publish(home, library);
      if (!values.quiet) show(page);
    }
  } catch (error) {
    if (error instanceof KeyRefused) stop("The server refused the owner key");
    if (values.once) stop("The server could not be reached");
    pause = Math.min(2 * pause, 15 * minute);
    console.log("The server could not be reached. Trying again later.");
  }
  if (values.once) break;
  await wait(pause);
}
