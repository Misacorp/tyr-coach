// Bring what players wrote to a private file, for the owner to read.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { recordings } from "./ask.ts";
import { digest, type Said } from "./digest.ts";
import { ownerOf } from "./owner.ts";

const usage = "Usage: npm run insights -- <folder> <https://server>";
const folder = recordings(process.argv[2], usage);
const { server, all } = ownerOf(folder, process.argv[3], usage);
const said = await all<Said>("/insights/all");
const home = join(folder, "Feedback");
mkdirSync(home, { recursive: true, mode: 0o700 });
const path = join(home, "Insights.md");
writeFileSync(path, digest(said, server), { mode: 0o600 });
console.log(said.length + " insights in " + path);
