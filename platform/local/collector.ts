import { gunzipSync } from "node:zlib";
import {
  parseReports,
  type Report,
  reportByteLimit,
} from "../../src/report.ts";
import { limits } from "../shared/limits.ts";
import { KeyRefused } from "./uploader.ts";

type Settings = { server: string; key: string; person: string };
type Shelf = {
  has(source: string): boolean;
  add(match: Report, source: string): void;
};
type Row = { person: string; hash: string; state: string; at: number };

/** Brings new reports of one person here. Returns how many there were. */
export function collector(
  { server, key, person }: Settings,
  shelf: Shelf,
  say: (text: string) => void,
  send: typeof fetch = fetch,
) {
  let after = 0;
  async function get(path: string) {
    const answer = await send(server + "/reports" + path, {
      headers: { authorization: "Bearer " + key },
      // The key must never follow a redirect to somewhere else.
      redirect: "error",
      signal: AbortSignal.timeout(60_000),
    });
    if (answer.status === 401) throw new KeyRefused();
    if (!answer.ok) throw Error("Server " + answer.status);
    return answer;
  }
  async function one({ hash, state }: Row) {
    if (state !== "read") {
      say("One replay could not be read (" + state + ").");
      return 0;
    }
    const source = "hosted " + hash;
    if (shelf.has(source)) return 0;
    const answer = await get("/" + person + "/" + hash);
    const packed = new Uint8Array(await answer.arrayBuffer());
    try {
      // The server is not trusted either.
      if (packed.length > limits.report) throw Error("Too large");
      const text = gunzipSync(packed, { maxOutputLength: reportByteLimit });
      for (const match of parseReports(text.toString()))
        shelf.add(match, source);
      return 1;
    } catch {
      say("Skipped a report that is not valid.");
      return 0;
    }
  }
  return async function look() {
    let added = 0;
    for (;;) {
      const rows = (await (await get("?after=" + after)).json()) as Row[];
      if (!rows.length) return added;
      for (const row of rows) {
        if (row.person === person) added += await one(row);
        after = row.at;
      }
    }
  };
}
