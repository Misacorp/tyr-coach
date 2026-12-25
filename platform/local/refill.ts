// Make the briefs of all matches again, after a change of what is in them.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { parseReports } from "../../src/report.ts";
import { refill } from "../cloudflare/refill.ts";
import { recordings, stop } from "./ask.ts";
import { serverAddress } from "./uploader.ts";

const usage = "Usage: npm run refill -- <folder> <https://server>";
const folder = recordings(process.argv[2], usage);
const server = serverAddress(process.argv[3] ?? "") ?? stop(usage);
const key = readFileSync(join(folder, ".owner-key"), "utf8").trim();
const ask = async (path: string) => {
  const answer = await fetch(server + path, {
    headers: { authorization: "Bearer " + key },
    redirect: "error",
  });
  if (!answer.ok) stop("The server answered " + answer.status);
  return answer;
};
type Row = { person: string; hash: string; state: string; at: number };
const all: Row[] = [];
for (;;) {
  const page = await ask("/reports?after=" + (all.at(-1)?.at ?? 0));
  const rows = (await page.json()) as Row[];
  if (!rows.length) break;
  all.push(...rows);
}
const lines: string[] = [];
for (const { person, hash, state } of all) {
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
