import { statSync } from "node:fs";
import { Worker } from "node:worker_threads";
import type { DecodedMatch } from "../../src/decode/index.ts";
import { parseReports, type Report } from "../../src/report.ts";
import { replayByteLimit } from "../shared/replay.ts";

/** A match and the account of its host, which is never written anywhere. */
export type Read = { account: string; match: DecodedMatch };
export type Reader = (
  path: string,
  host: string,
) => Promise<{ account: string; match: Report }>;

/** Nobody in the recording has the given name. */
export class NameUnknown extends Error {}

const patience = 60_000;
/** Read one recording. It cannot take more than a minute or half a gigabyte. */
export const readRecording: Reader = async (path, host) => {
  if (statSync(path).size > replayByteLimit) throw Error("Too large");
  const worker = new Worker(new URL("./decode.worker.ts", import.meta.url), {
    workerData: { path, host },
    resourceLimits: { maxOldGenerationSizeMb: 512 },
  });
  let timer: NodeJS.Timeout | undefined;
  try {
    const answer = await new Promise<
      Read | { unknown: true } | { bad: string }
    >((resolve, reject) => {
      worker.once("message", resolve);
      worker.once("error", () => reject(Error("Stopped")));
      worker.once("exit", () => reject(Error("Stopped")));
      timer = setTimeout(() => reject(Error("Too slow")), patience);
    });
    if ("unknown" in answer) throw new NameUnknown("Name not found");
    if ("bad" in answer) throw Error(answer.bad);
    // The same checks as when the app opens it.
    const text = JSON.stringify({ version: 2, matches: [answer.match] });
    return { account: answer.account, match: parseReports(text)[0] };
  } finally {
    clearTimeout(timer);
    await worker.terminate();
  }
};

/** Run `work` on every item, a few at a time. Results keep their order. */
export async function several<T, R>(items: T[], work: (item: T) => Promise<R>) {
  const results: R[] = [];
  const waiting = items.entries();
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      for (const [i, item] of waiting) results[i] = await work(item);
    }),
  );
  return results;
}

/** Two players can share a name. Then the matches are about different people. */
export function samePlayer(accounts: string[]) {
  if (new Set(accounts).size > 1)
    throw Error("This name belongs to different accounts");
}
