import { readFileSync } from "node:fs";
import { join } from "node:path";
import { stop } from "./ask.ts";
import { serverAddress } from "./uploader.ts";

/** The hosted part, asked by its owner. Ends the program when that fails. */
export function ownerOf(
  folder: string,
  address: string | undefined,
  usage: string,
) {
  const server = serverAddress(address ?? "") ?? stop(usage);
  let key: string;
  try {
    key = readFileSync(join(folder, ".owner-key"), "utf8").trim();
  } catch {
    stop("No owner key here. Run: npm run people -- <folder> add owner");
  }
  async function ask(path: string, method = "GET", body?: string) {
    const answer = await fetch(server + path, {
      method,
      body,
      headers: { authorization: "Bearer " + key },
      // The key must never follow a redirect to somewhere else.
      redirect: "error",
      signal: AbortSignal.timeout(60_000),
    });
    if (!answer.ok) stop("The server answered " + answer.status);
    return answer;
  }
  /** A list that comes in pages, by the time in each row. */
  async function all<T extends { at: number }>(path: string) {
    const list: T[] = [];
    for (;;) {
      const page = await ask(path + "?after=" + (list.at(-1)?.at ?? 0));
      const rows = (await page.json()) as T[];
      if (!rows.length) return list;
      list.push(...rows);
    }
  }
  return { server, key, ask, all };
}
