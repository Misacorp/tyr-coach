// Create one private report from numbered recordings, or compare with one.
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { isDeepStrictEqual, parseArgs } from "node:util";
import { parseReports, type Report } from "../../src/report.ts";
import { askName, recordings, stop } from "./ask.ts";
import { numberOf, plain } from "./library.ts";
import { readRecording, samePlayer, several } from "./read.ts";

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    host: { type: "string" },
    "private-roster": { type: "boolean", default: false },
    compare: { type: "string" },
  },
});
const folder = recordings(
  positionals[0],
  "Usage: npm run convert -- <folder> [--host <name>] [--private-roster] [--compare <report>]",
);
const files = readdirSync(folder, { withFileTypes: true })
  .filter((entry) => entry.isFile() && numberOf(entry.name))
  .map(({ name }) => ({ number: numberOf(name)!, path: join(folder, name) }))
  .sort((a, b) => a.number - b.number);
if (!files.length || files.length > 50)
  stop("Expected 1 to 50 numbered recordings");
if (new Set(files.map((file) => file.number)).size < files.length)
  stop("Two recordings have the same number");
const named = values["private-roster"];
const target = join(folder, named ? "Roster.tyr.json" : "Review.tyr.json");
if (!values.compare && existsSync(target))
  stop("Move the prior report before exporting another one");
const host = plain(values.host ?? "") || (await askName());

const results = await several(files, async ({ number, path }) => {
  const { account, match } = await readRecording(path, host);
  return { account, match: { ...match, number } };
}).catch((error: Error) => stop("Cannot create the report: " + error.message));
samePlayer(results.map((result) => result.account));
const matches = results.map((result) => result.match);

if (values.compare) {
  // After a change of the decoder: what is different from an earlier report?
  const old = new Map(
    parseReports(readFileSync(values.compare, "utf8")).map((m) => [
      m.number,
      m,
    ]),
  );
  let same = 0;
  for (const m of matches) {
    const before = old.get(m.number);
    const keys = Object.keys({ ...before, ...m }) as (keyof Report)[];
    const changed = keys.filter((k) => !isDeepStrictEqual(m[k], before?.[k]));
    if (changed.length)
      console.log("Match " + m.number + " differs in " + changed.join(", "));
    else same++;
  }
  console.log(same + " of " + matches.length + " matches are the same.");
  if (same < matches.length) process.exitCode = 1;
} else {
  // Names and dates can identify people, so they only go out when asked for.
  const aliases = matches.map(({ roster: _, played: __, ...rest }) => rest);
  const text = JSON.stringify(
    named ? { version: 2, matches } : { version: 1, matches: aliases },
  );
  parseReports(text);
  writeFileSync(target, text, { mode: 0o600, flag: "wx" });
  console.log("Saved " + matches.length + " matches to " + target);
}
