// Reads one recording in a thread of its own, which the main thread limits.
import { readFileSync } from "node:fs";
import { parentPort, workerData } from "node:worker_threads";
import { decodeWithAccount, HostUnknown } from "../../src/decode/index.ts";
import type { Read } from "./read.ts";

type Answer = Read | { unknown: true } | { bad: string };
let answer: Answer;
try {
  const { path, host } = workerData as { path: string; host: string };
  answer = decodeWithAccount(readFileSync(path), { host });
} catch (error) {
  // Messages of the decoder hold no names or paths. Those of the system do,
  // and only they have a code.
  const { message, code } = error as NodeJS.ErrnoException;
  answer =
    error instanceof HostUnknown ? { unknown: true } : { bad: code ?? message };
}
parentPort!.postMessage(answer);
