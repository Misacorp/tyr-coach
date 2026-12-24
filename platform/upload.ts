// The program a player runs on the Windows computer they play on.
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline/promises";
import { setTimeout as wait } from "node:timers/promises";
import { parseArgs } from "node:util";
import { KeyRefused, serverAddress, uploader } from "./uploader.ts";

const local = process.env.LOCALAPPDATA ?? join(homedir(), "AppData", "Local");
const home = join(local, "Tyr Coach");
const file = join(home, "uploader.json");
const pause = 5_000,
  longest = 5 * 60_000;
type Saved = { server: string; key: string };

async function ask(question: string) {
  const lines = createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  try {
    return (await lines.question(question)).trim();
  } finally {
    lines.close();
  }
}

async function saved(): Promise<Saved | undefined> {
  try {
    const { server, key } = JSON.parse(await readFile(file, "utf8"));
    const address = serverAddress(String(server));
    if (address && key) return { server: address, key: String(key) };
  } catch {
    // Not set up yet.
  }
}

async function setUp(folder: string): Promise<Saved> {
  console.log("This uploads every replay in " + folder);
  console.log("A replay holds the names and account numbers of all players.\n");
  let server: string | undefined;
  while (!server) {
    server = serverAddress(await ask("Server address: "));
    if (!server) console.log("Use an address that starts with https://");
  }
  const key = await ask("Your key: ");
  await mkdir(home, { recursive: true });
  await writeFile(file, JSON.stringify({ server, key }), { mode: 0o600 });
  return { server, key };
}

async function main() {
  const { values } = parseArgs({ options: { folder: { type: "string" } } });
  const folder = values.folder ?? join(local, "Tyr", "Saved", "Demos");
  let settings = (await saved()) ?? (await setUp(folder));
  if (!existsSync(folder)) {
    console.log("No replay folder yet. In Tyr, turn on Settings > Game >");
    console.log("Enable Replays and play a match. Waiting for " + folder);
    while (!existsSync(folder)) await wait(pause);
  }
  let look = uploader({ ...settings, folder }, console.log);
  console.log("Watching for new replays. Keep this window open.");
  let delay = pause;
  for (;;) {
    try {
      await look();
      delay = pause;
    } catch (error) {
      if (error instanceof KeyRefused) {
        console.log("The server does not know this key.\n");
        settings = await setUp(folder);
        look = uploader({ ...settings, folder }, console.log);
      } else {
        delay = Math.min(longest, delay * 2);
        console.log("No upload now. Next try in " + delay / 1000 + " s.");
      }
    }
    await wait(delay);
  }
}
main().catch(async (error) => {
  console.error("Stopped (" + (error as Error).name + ").");
  // A window opened by a double click would close before anyone reads this.
  await ask("Press Enter to close.").catch(() => {});
  process.exitCode = 1;
});
