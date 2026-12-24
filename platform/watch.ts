// Turn every new recording in a folder into feedback, seconds after it lands.
import { execFileSync, spawn } from "node:child_process";
import { renameSync, rmSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { askName, recordings, repo } from "./ask.ts";
import {
  converter,
  known,
  landed,
  Library,
  plain,
  save,
  type Seen,
  take,
} from "./library.ts";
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

/** Write the private page and return its path. */
function publish() {
  const data = join(home, "Roster.tyr.json");
  save(data, JSON.stringify({ version: 2, matches: library.newest() }));
  const next = join(home, "Next.html");
  rmSync(next, { force: true });
  const run = (...args: string[]) =>
    execFileSync(process.execPath, args, { cwd: repo, stdio: "inherit" });
  run("scripts/standalone.mjs", data, "Next.html");
  const page = join(home, "Tyr Coach.html");
  renameSync(next, page);
  // What all matches so far say about each tip. For whoever tunes the rules.
  run("scripts/evidence.mjs", data, "--save");
  return page;
}
function show(page: string) {
  const [command, ...first] =
    process.platform === "darwin"
      ? ["open"]
      : process.platform === "win32"
        ? ["explorer"]
        : ["xdg-open"];
  spawn(command, [...first, pathToFileURL(page).href], { stdio: "ignore" })
    .on("error", () => console.log("Open " + page))
    .unref();
}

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
    const page = publish();
    if (!values.quiet) show(page);
  }
} while (!values.once);
