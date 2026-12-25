// Turn every new recording in a folder into feedback, seconds after it lands.
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { parseArgs } from "node:util";
import { askName, recordings } from "./ask.ts";
import {
  converter,
  known,
  landed,
  Library,
  plain,
  type Seen,
  take,
} from "./library.ts";
import { publish, show } from "./page.ts";
import { readRecording } from "./read.ts";

const pause = 2000;
const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    host: { type: "string" },
    once: { type: "boolean", default: false },
    quiet: { type: "boolean", default: false },
  },
});
const usage =
  "Usage: npm run watch -- <folder> [--host <name>] [--once] [--quiet]";
const folder = recordings(positionals[0], usage);
const home = join(folder, "Feedback");
const library = new Library(join(home, "matches"), converter());

const host =
  plain(values.host ?? "") ||
  library.host() ||
  known(folder) ||
  (await askName());
const failed: Seen = new Map();
let before = landed(folder, new Map()).now;
if (!library.size)
  console.log("Converting what is already here. This can take some seconds.");
if (!values.once) console.log("Waiting for recordings. Press Ctrl+C to stop.");
do {
  await wait(pause);
  const { ready, now } = landed(folder, before);
  before = now;
  const tools = { read: readRecording, say: console.log };
  const added = await take(library, ready, host, failed, tools);
  if (added || (values.once && library.size)) {
    const page = publish(home, library);
    if (!values.quiet) show(page);
  }
} while (!values.once);
