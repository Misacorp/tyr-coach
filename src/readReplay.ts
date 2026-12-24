import DecodeWorker from "./decode.worker?worker&inline";
import type { Answer, Job } from "./decode.worker";
import { parseReports, type Report } from "./report";

const byteLimit = 64 * 1024 * 1024;
const patience = 60_000;
/** The match in a replay, or the players to choose from when nobody fits. */
export async function readReplay(
  file: File,
  host?: string,
): Promise<{ match: Report } | { names: string[] }> {
  if (file.size > byteLimit) throw Error("Too large");
  const bytes = await file.arrayBuffer();
  const worker = new DecodeWorker();
  try {
    const answer = await new Promise<Answer>((resolve, reject) => {
      worker.onmessage = ({ data }: MessageEvent<Answer>) => resolve(data);
      worker.onerror = () => reject(Error("Stopped"));
      setTimeout(() => reject(Error("Too slow")), patience);
      worker.postMessage({ bytes, host } satisfies Job, [bytes]);
    });
    if ("names" in answer) return answer;
    if ("bad" in answer) throw Error("Unreadable");
    // The same checks as for a saved report.
    const text = JSON.stringify({ version: 2, matches: [answer.match] });
    return { match: parseReports(text)[0] };
  } finally {
    worker.terminate();
  }
}
