import { createHash } from "node:crypto";
import {
  existsSync,
  globSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { basename, dirname, join } from "node:path";
import { casefold, strip } from "../../src/decode/exact.ts";
import { reportByteLimit, type Report } from "../../src/report.ts";
import { NameUnknown, type Reader, samePlayer, several } from "./read.ts";

const limit = 50;
type Item = { code: string; source: string; match: Report };
const read = (path: string) => JSON.parse(readFileSync(path, "utf8"));
export const plain = (name: string) => casefold(strip(name));
const hostOf = (m: Report) => plain(m.roster![m.squadSuggestion.host].name);

/** Changes with the decoder, so that older results are converted again. */
export function converter() {
  const code = createHash("sha256");
  const folder = join(import.meta.dirname, "../../src/decode");
  for (const file of readdirSync(folder).sort())
    code.update(readFileSync(join(folder, file)));
  return code.digest("hex").slice(0, 12);
}

/** Tells whether a file is still the same without reading it. */
export function signature(path: string) {
  const { size, mtimeNs } = statSync(path, { bigint: true });
  return [basename(path), size, mtimeNs].join(" ");
}

/** Replace a private file in one step, so no reader ever sees half of it. */
export function save(path: string, text: string) {
  const part = join(dirname(path), "." + basename(path));
  rmSync(part, { force: true });
  writeFileSync(part, text, { mode: 0o600, flag: "wx" });
  renameSync(part, path);
}

export type Seen = Map<string, string>;
/** Recordings that did not change since the last look, and all as seen now. */
export function landed(folder: string, before: Seen) {
  const now: Seen = new Map();
  for (const name of readdirSync(folder).sort()) {
    const path = join(folder, name);
    if (/\.replay$/i.test(name) && lstatSync(path).isFile())
      now.set(path, signature(path));
  }
  const ready = [...now].filter(([path, seen]) => before.get(path) === seen);
  return { ready: ready.map(([path]) => path), now };
}

/** The name in the latest private export here, if all its matches agree. */
export function known(folder: string) {
  const exports = globSync("Roster*.tyr.json", { cwd: folder })
    .map((name) => join(folder, name))
    .sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs);
  for (const path of exports)
    try {
      const names = new Set(read(path).matches.map(hostOf));
      if (names.size === 1) return [...names][0] as string;
    } catch {
      // Not an export of this kind.
    }
}

/** One private file per match. A match is known by the moment it began. */
export class Library {
  private readonly items = new Map<string, Item>();
  private readonly folder: string;
  private readonly code: string;

  constructor(folder: string, code: string) {
    this.folder = folder;
    this.code = code;
    mkdirSync(folder, { mode: 0o700, recursive: true });
    for (const name of globSync("*.match.json", { cwd: folder }).sort())
      this.items.set(join(folder, name), read(join(folder, name)));
  }

  get size() {
    return this.items.size;
  }

  /** The player of the newest match, so the name is only asked once. */
  host() {
    const last = [...this.items.values()].at(-1);
    return last && hostOf(last.match);
  }

  knows(seen: string) {
    return [...this.items.values()].some(
      (item) => item.source === seen && item.code === this.code,
    );
  }

  /** Whether a match came from there, whatever decoder read it. */
  has(source: string) {
    return [...this.items.values()].some((item) => item.source === source);
  }

  /** Save one match. A recording copied again replaces its earlier half. */
  add(match: Report, source: string, wanted?: number) {
    if (!match.played) throw Error("Recording has no date");
    const name = match.played.replace(/\D/g, "") + ".match.json";
    const path = join(this.folder, name);
    const taken = [...this.items]
      .filter(([other]) => other !== path)
      .map(([, item]) => item.match.number);
    // The game reuses its file names, and an upload has no number at all.
    const free = wanted && !taken.includes(wanted) ? wanted : undefined;
    const number =
      this.items.get(path)?.match.number ?? free ?? Math.max(0, ...taken) + 1;
    const item = { code: this.code, source, match: { ...match, number } };
    this.items.set(path, item);
    save(path, JSON.stringify(item));
  }

  /** The newest matches, as many as fit into one report. */
  newest() {
    const order = [...this.items.values()]
      .map((item) => item.match)
      .sort((a, b) => (a.played! < b.played! ? 1 : -1))
      .slice(0, limit);
    let size = 100;
    return order
      .filter((m) => (size += JSON.stringify(m).length + 1) < reportByteLimit)
      .reverse();
  }
}

/** The number at the end of a file name. Uploads end in a word instead. */
export function numberOf(path: string) {
  const digits = /(\d{1,9})\.replay$/i.exec(basename(path))?.[1];
  return Number(digits) || undefined;
}

type Tools = { read: Reader; say: (text: string) => void };
/** Add recordings that are new or changed. Returns whether anything did. */
export async function take(
  library: Library,
  paths: string[],
  host: string,
  failed: Seen,
  { read, say }: Tools,
) {
  const fresh = paths
    .filter((path) => existsSync(path))
    .map((path) => ({ path, seen: signature(path) }))
    .filter(
      ({ path, seen }) => !library.knows(seen) && failed.get(path) !== seen,
    );
  if (!fresh.length) return false;
  const results = await several(fresh, async (file) => {
    try {
      return { ...file, ...(await read(file.path, host)) };
    } catch (error) {
      return { ...file, error: error as Error };
    }
  });
  samePlayer(results.flatMap((r) => ("account" in r ? [r.account] : [])));
  let added = 0;
  for (const result of results)
    try {
      if ("error" in result) throw result.error;
      library.add(result.match, result.seen, numberOf(result.path));
      added++;
    } catch (error) {
      // Try again only once the file changes, for example after a slow copy.
      failed.set(result.path, result.seen);
      say("Skipped one recording (" + (error as Error).message + ").");
    }
  if (
    !added &&
    results.some((r) => "error" in r && r.error instanceof NameUnknown)
  )
    say("Nobody has that name. Check it, or pass it with --host.");
  if (added) say("Added " + added + (added === 1 ? " match." : " matches."));
  return added > 0;
}
