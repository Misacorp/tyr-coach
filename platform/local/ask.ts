import { realpathSync } from "node:fs";
import { relative, resolve } from "node:path";
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { plain } from "./library.ts";

export const repo = resolve(import.meta.dirname, "../..");

export function stop(text: string): never {
  console.error(text);
  process.exit(1);
}

/** A folder of recordings, which must never be inside this checkout. */
export function recordings(folder: string | undefined, usage: string) {
  if (!folder) stop(usage);
  let path: string;
  try {
    path = realpathSync(folder);
  } catch {
    stop("Folder not found");
  }
  if (!relative(repo, path).startsWith(".."))
    stop("Keep recordings outside this checkout");
  return path;
}

/** Ask for the in-game name without showing it. */
export async function askName(whose = "Your") {
  const silent = new Writable({ write: (_, __, done) => done() });
  const input = createInterface({
    input: process.stdin,
    output: silent,
    terminal: process.stdin.isTTY,
  });
  process.stdout.write(whose + " in-game name (typing stays hidden): ");
  const closed = new Promise<string>((r) => input.once("close", () => r("")));
  input.once("SIGINT", () => input.close());
  const name = await Promise.race([input.question(""), closed]);
  input.close();
  console.log();
  return plain(name) || stop("A confirmed display name is required");
}
