// Who may use the hosted part. Only hashes of keys leave this folder.
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { ask, askName, recordings, stop } from "./ask.ts";
import { owner, type Person, reader } from "../cloudflare/hosted.ts";
import { save } from "./library.ts";
import { sha256 } from "../shared/replay.ts";
import { serverAddress } from "./uploader.ts";

const usage = `Usage: npm run people -- <folder> add owner
       npm run people -- <folder> add reader
       npm run people -- <folder> add <name> <https://server>
       npm run people -- <folder> remove <name>
       npm run people -- <folder> list
       npm run people -- <folder> storage <address> <region> < key.json
       npm run people -- <folder> discord <application id>
       npm run people -- <folder> link <name> <number of a Discord account>
       npm run people -- <folder> stop <https://server>    no more uploads
       npm run people -- <folder> start <https://server>`;
const [place, action, name, address] = process.argv.slice(2);
const folder = recordings(place, usage);
// In the shape that Wrangler sends to Cloudflare as a secret.
const file = join(folder, ".hosted.json");
const secrets: Record<string, string> = existsSync(file)
  ? JSON.parse(readFileSync(file, "utf8"))
  : {};
const people: Record<string, Person> = JSON.parse(secrets.PEOPLE ?? "{}");
const write = (more = {}) =>
  save(
    file,
    JSON.stringify({ ...secrets, ...more, PEOPLE: JSON.stringify(people) }) +
      "\n",
  );

if (action === "list") console.log(Object.keys(people).join("\n") || "Nobody");
else if (action === "storage") {
  // The answer of `aws iam create-access-key`, so that nobody has to see it.
  const { AccessKey: made } = JSON.parse(readFileSync(0, "utf8"));
  if (!serverAddress(name ?? "") || !address || !made?.SecretAccessKey)
    stop(usage);
  write({
    STORAGE: name,
    STORAGE_REGION: address,
    STORAGE_KEY: made.AccessKeyId,
    STORAGE_SECRET: made.SecretAccessKey,
  });
  console.log("Saved. Deploy again to use it.");
} else if (action === "discord") {
  if (!/^\d{17,20}$/.test(name ?? "")) stop(usage);
  write({
    DISCORD_ID: name,
    DISCORD_SECRET:
      (await ask("Client secret")).trim() || stop("A secret is required"),
    // A new one would sign everybody out.
    SESSION: secrets.SESSION ?? randomBytes(32).toString("hex"),
  });
  console.log("Saved. Deploy again to use it.");
} else if (action === "stop" || action === "start") {
  const server = serverAddress(name ?? "") ?? stop(usage);
  const key = readFileSync(join(folder, ".owner-key"), "utf8").trim();
  const { status } = await fetch(server + "/stopped", {
    method: action === "stop" ? "PUT" : "DELETE",
    headers: { authorization: "Bearer " + key },
    redirect: "error",
  });
  if (status !== 204) stop("The server answered " + status);
  console.log(action === "stop" ? "Uploads are off." : "Uploads are on.");
} else if (!/^[a-z0-9-]{1,32}$/.test(name ?? ""))
  stop(usage + "\nA name has small letters, digits and dashes.");
else if (action === "remove") {
  if (!Object.hasOwn(people, name)) stop("Nobody has that name");
  delete people[name];
  write();
  console.log("Removed. Deploy again, or the key keeps working.");
} else if (action === "link") {
  if (!people[name]?.player) stop("No player has that name here");
  if (!/^\d{17,20}$/.test(address ?? "")) stop(usage);
  if (Object.values(people).some((other) => other.discord === address))
    stop("That account belongs to somebody already");
  people[name].discord = address;
  write();
  console.log("Linked. Deploy again to use it.");
} else if (action === "add") {
  if (Object.hasOwn(people, name)) stop("That name has a key already");
  const tool = name === owner || name === reader;
  const server = serverAddress(address ?? "");
  if (!tool && !server) stop(usage);
  const player = tool ? undefined : await askName("Their");
  const key = randomBytes(16).toString("hex").match(/.{4}/g)!.join("-");
  if (tool) save(join(folder, "." + name + "-key"), key + "\n");
  const hash = await sha256(new TextEncoder().encode(key));
  people[name] = { key: hash, player };
  write();
  if (!tool) console.log("Invite, shown only now:  " + server + "/#" + key);
  console.log("Deploy again, or the key does not work yet.");
} else stop(usage);
