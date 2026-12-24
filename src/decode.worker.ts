// A replay is untrusted. It is read here, without access to the page, and the
// page can stop this at any time.
import { decodeReplay, HostUnknown } from "./decode/index.ts";
export type Job = { bytes: ArrayBuffer; host?: string };
export type Answer = { match: unknown } | { names: string[] } | { bad: true };
addEventListener("message", ({ data }: MessageEvent<Job>) => {
  let answer: Answer;
  try {
    const match = decodeReplay(new Uint8Array(data.bytes), {
      host: data.host,
      number: 1,
    });
    answer = { match };
  } catch (error) {
    answer =
      error instanceof HostUnknown ? { names: error.names } : { bad: true };
  }
  postMessage(answer);
});
