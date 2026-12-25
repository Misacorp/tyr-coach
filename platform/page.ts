import { execFileSync, spawn } from "node:child_process";
import { renameSync, rmSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { repo } from "./ask.ts";
import { type Library, save } from "./library.ts";

/** Write the private page and return its path. */
export function publish(home: string, library: Library) {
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

export function show(page: string) {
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
