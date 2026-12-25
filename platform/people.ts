// Who may send replays to the hosted receiver. Only hashes leave this folder.
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { recordings, stop } from "./ask.ts";
import { owner } from "./hosted.ts";
import { save } from "./library.ts";
import { sha256 } from "./replay.ts";
import { serverAddress } from "./uploader.ts";

const usage = `Usage: npm run people -- <folder> add owner
       npm run people -- <folder> add <name> <https://server>
       npm run people -- <folder> remove <name>
       npm run people -- <folder> list`;
const [place, action, name, address] = process.argv.slice(2);
const folder = recordings(place, usage);
// In the shape that Wrangler sends to Cloudflare as a secret.
const file = join(folder, ".people.json");
const people: Record<string, string> = existsSync(file)
  ? JSON.parse(JSON.parse(readFileSync(file, "utf8")).PEOPLE)
  : {};
const write = () =>
  save(file, JSON.stringify({ PEOPLE: JSON.stringify(people) }) + "\n");

if (action === "list") console.log(Object.keys(people).join("\n") || "Nobody");
else if (!/^[a-z0-9-]{1,32}$/.test(name ?? ""))
  stop(usage + "\nA name has small letters, digits and dashes.");
else if (action === "remove") {
  if (!Object.hasOwn(people, name)) stop("Nobody has that name");
  delete people[name];
  write();
  console.log("Removed. Deploy again, or the key keeps working.");
} else if (action === "add") {
  if (Object.hasOwn(people, name)) stop("That name has a key already");
  const server = serverAddress(address ?? "");
  if (name !== owner && !server) stop(usage);
  const key = randomBytes(16).toString("hex").match(/.{4}/g)!.join("-");
  if (name === owner) save(join(folder, ".owner-key"), key + "\n");
  people[name] = await sha256(new TextEncoder().encode(key));
  write();
  if (name !== owner)
    console.log("Invite, shown only now:  " + server + "/#" + key);
  console.log("Deploy again, or the key does not work yet.");
} else stop(usage);
