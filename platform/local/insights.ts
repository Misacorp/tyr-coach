// Bring what players wrote to a private file, for the owner to read.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { recordings, stop } from "./ask.ts";
import { digest, type Said } from "./digest.ts";
import { serverAddress } from "./uploader.ts";

const usage = "Usage: npm run insights -- <folder> <https://server>";
const folder = recordings(process.argv[2], usage);
const server = serverAddress(process.argv[3] ?? "") ?? stop(usage);
const key = readFileSync(join(folder, ".owner-key"), "utf8").trim();
const all: Said[] = [];
for (;;) {
  const answer = await fetch(
    server + "/insights/all?after=" + (all.at(-1)?.at ?? 0),
    {
      headers: { authorization: "Bearer " + key },
      redirect: "error",
      signal: AbortSignal.timeout(20_000),
    },
  );
  if (!answer.ok) stop("The server answered " + answer.status);
  const rows = (await answer.json()) as Said[];
  if (!rows.length) break;
  all.push(...rows);
}
const home = join(folder, "Feedback");
mkdirSync(home, { recursive: true, mode: 0o700 });
const path = join(home, "Insights.md");
writeFileSync(path, digest(all, server), { mode: 0o600 });
console.log(all.length + " insights in " + path);
