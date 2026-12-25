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

/** Ask for something without showing it. */
export async function ask(what: string) {
  const silent = new Writable({ write: (_, __, done) => done() });
  const input = createInterface({
    input: process.stdin,
    output: silent,
    terminal: process.stdin.isTTY,
  });
  process.stdout.write(what + " (typing stays hidden): ");
  const closed = new Promise<string>((r) => input.once("close", () => r("")));
  input.once("SIGINT", () => input.close());
  const text = await Promise.race([input.question(""), closed]);
  input.close();
  console.log();
  return text;
}

export const askName = async (whose = "Your") =>
  plain(await ask(whose + " in-game name")) ||
  stop("A confirmed display name is required");
