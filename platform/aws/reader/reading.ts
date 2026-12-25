// What the Lambda does with one uploaded replay. Everything in it may be made
// up by the sender, except its address.
import { gzipSync } from "node:zlib";
import { decodeWithAccount, HostUnknown } from "../../../src/decode/index.ts";
import { parseReports } from "../../../src/report.ts";
import { limits } from "../../shared/limits.ts";
import { replayState, sha256 } from "../../shared/replay.ts";
import { type Keys, presign } from "../../shared/sign.ts";

export type Settings = {
  /** The Worker, and the key it knows this reader by. */
  server: string;
  key: string;
  /** The bucket with the replays. */
  storage: string;
  keys: Keys;
};

/** The report as compressed text, or the reason why there is none. */
async function reportOf(
  bytes: Uint8Array<ArrayBuffer>,
  hash: string,
  player: string,
) {
  if ((await sha256(bytes)) !== hash) return "different";
  if (replayState(bytes) !== "done") return "no-replay";
  try {
    const { match } = decodeWithAccount(bytes, { host: player });
    const text = JSON.stringify({ version: 2, matches: [match] });
    // The same checks as when the app opens it.
    parseReports(text);
    const packed = gzipSync(text, { level: 9 });
    return packed.length > limits.report ? "unreadable" : packed;
  } catch (error) {
    return error instanceof HostUnknown ? "no-name" : "unreadable";
  }
}

/** Returns one word for the log. Throws when another try can help. */
export async function readUpload(
  path: string,
  { server, key, storage, keys }: Settings,
  send: typeof fetch = fetch,
) {
  const [, place, hash] =
    /^([a-z0-9-]{1,32}\/([0-9a-f]{64}))\/\d+$/.exec(path) ?? [];
  if (!place) return "strange";
  const file = async (method: "GET" | "DELETE") => {
    const address = storage + "/" + path;
    const url = await presign({ method, address, seconds: 60 }, keys);
    const answer = await send(url, { method, redirect: "error" });
    if (!answer.ok && answer.status !== 404)
      throw Error("Storage " + answer.status);
    return answer;
  };
  const ask = async (init: RequestInit = {}, type = "text/plain") => {
    const answer = await send(server + "/reports/" + place, {
      ...init,
      headers: { authorization: "Bearer " + key, "content-type": type },
      redirect: "error",
    });
    if (!answer.ok && answer.status !== 404)
      throw Error("Server " + answer.status);
    return answer;
  };

  const wanted = await ask();
  if (wanted.status === 404) {
    await file("DELETE");
    return "unwanted";
  }
  const { player } = (await wanted.json()) as { player: string };
  const found = await file("GET");
  // S3 can report one upload twice.
  if (found.status === 404) return "gone";
  // The address allowed one exact size. Look again before reading it all.
  if (!(Number(found.headers.get("content-length")) <= limits.replay)) {
    await found.body?.cancel();
    await ask({ method: "PUT", body: "no-replay" });
    await file("DELETE");
    return "no-replay";
  }
  const bytes = new Uint8Array(await found.arrayBuffer());
  const report = await reportOf(bytes, hash, player);
  if (typeof report === "string") {
    await ask({ method: "PUT", body: report });
    // A later decoder or another name may still read these. S3 deletes them
    // after some days.
    if (report !== "no-name" && report !== "unreadable") await file("DELETE");
    return report;
  }
  await ask({ method: "PUT", body: report }, "application/gzip");
  await file("DELETE");
  return "read";
}
