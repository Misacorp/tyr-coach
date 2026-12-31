// Who may use the hosted part. Only hashes of keys leave this folder.
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { ask, askName, recordings, stop } from "./ask.ts";
import { owner, type Person, reader } from "../cloudflare/hosted.ts";
import { save } from "./library.ts";
import { ownerOf } from "./owner.ts";
import { hashOf, newKey } from "../shared/key.ts";
import { serverAddress } from "./uploader.ts";

const usage = `Usage: npm run people -- <folder> add owner
       npm run people -- <folder> add reader
       npm run people -- <folder> add <name> <https://server>
       npm run people -- <folder> remove <name>
       npm run people -- <folder> list
       npm run people -- <folder> storage <address> <region> < key.json
       npm run people -- <folder> discord <application id>
       npm run people -- <folder> stop <https://server>    no more uploads
       npm run people -- <folder> start <https://server>
       npm run people -- <folder> join <https://server>    the join link
       npm run people -- <folder> join <https://server> new    another one
       npm run people -- <folder> join <https://server> off    no more joining
       npm run people -- <folder> joined <https://server>    who used it
       npm run people -- <folder> block <d-number> <https://server>
       npm run people -- <folder> unblock <d-number> <https://server>`;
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
  const { ask } = ownerOf(folder, name, usage);
  await ask("/stopped", action === "stop" ? "PUT" : "DELETE");
  console.log(action === "stop" ? "Uploads are off." : "Uploads are on.");
} else if (action === "join") {
  if (address && address !== "new" && address !== "off") stop(usage);
  const { server, ask } = ownerOf(folder, name, usage);
  // Kept here, because the server knows only the hash.
  const file = join(folder, ".join-key");
  if (address === "off") {
    await ask("/joining", "DELETE");
    rmSync(file, { force: true });
    console.log("Nobody can join now. Links that were made keep working.");
  } else {
    const old = existsSync(file) && readFileSync(file, "utf8").trim();
    const code = address === "new" || !old ? newKey() : old;
    await ask("/joining", "PUT", await hashOf(code));
    save(file, code + "\n");
    console.log("Join link, for everybody:  " + server + "/#join=" + code);
  }
} else if (action === "joined") {
  type Sender = Record<"person" | "name", string> &
    Record<"made" | "blocked" | "used", number>;
  const answer = await ownerOf(folder, name, usage).ask("/senders");
  for (const one of (await answer.json()) as Sender[])
    console.log(
      [
        one.person,
        one.name,
        "link of " + new Date(one.made).toISOString().slice(0, 10),
        (one.used / 1e6).toFixed(1) + " MB",
        ...(one.blocked ? ["blocked"] : []),
      ].join("  "),
    );
} else if (action === "block" || action === "unblock") {
  if (!/^d-\d{1,20}$/.test(name ?? "")) stop(usage);
  const { ask } = ownerOf(folder, address, usage);
  const method = action === "block" ? "PUT" : "DELETE";
  await ask("/senders/" + name + "/blocked", method);
  console.log(action === "block" ? "Blocked, from now on." : "Unblocked.");
} else if (!/^[a-z0-9-]{1,32}$/.test(name ?? ""))
  stop(usage + "\nA name has small letters, digits and dashes.");
else if (action === "remove") {
  if (!Object.hasOwn(people, name)) stop("Nobody has that name");
  delete people[name];
  write();
  console.log("Removed. Deploy again, or the key keeps working.");
} else if (action === "add") {
  if (Object.hasOwn(people, name)) stop("That name has a key already");
  const tool = name === owner || name === reader;
  const server = serverAddress(address ?? "");
  if (!tool && !server) stop(usage);
  const player = tool ? undefined : await askName("Their");
  const key = newKey();
  if (tool) save(join(folder, "." + name + "-key"), key + "\n");
  people[name] = { key: await hashOf(key), player };
  write();
  if (!tool) console.log("Invite, shown only now:  " + server + "/#" + key);
  console.log("Deploy again, or the key does not work yet.");
} else stop(usage);
