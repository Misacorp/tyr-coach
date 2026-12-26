// Make the briefs of all matches again, after a change of what is in them.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { parseReports } from "../../src/report.ts";
import { refill } from "../cloudflare/refill.ts";
import { recordings } from "./ask.ts";
import { ownerOf } from "./owner.ts";

const usage = "Usage: npm run refill -- <folder> <https://server>";
const folder = recordings(process.argv[2], usage);
const { ask, all } = ownerOf(folder, process.argv[3], usage);
type Row = { person: string; hash: string; state: string; at: number };
const lines: string[] = [];
for (const { person, hash, state } of await all<Row>("/reports")) {
  if (state !== "read") continue;
  const answer = await ask("/reports/" + person + "/" + hash);
  const [m] = parseReports(
    gunzipSync(Buffer.from(await answer.arrayBuffer())).toString(),
  );
  lines.push(refill(m, person, hash));
}
const path = join(folder, "Refill.sql");
writeFileSync(path, lines.join(""), { mode: 0o600 });
console.log(lines.length + " matches in " + path);
