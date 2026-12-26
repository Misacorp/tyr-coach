// Stand-ins for Cloudflare and S3, for tests on this computer.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { Env } from "../cloudflare/hosted.ts";
import { sha256 } from "./replay.ts";
import { type Keys, presign } from "./sign.ts";

export function fakeDatabase() {
  const base = new DatabaseSync(":memory:");
  base.exec(
    readFileSync(join(import.meta.dirname, "../cloudflare/schema.sql"), "utf8"),
  );
  /** What reads a table to its end. The free plan counts every row. */
  const scans = new Set<string>();
  /** What reads everything about one player, so that it costs more with every
   * match. A limit helps only if nothing has to be sorted before it. */
  const histories = new Set<string>();
  const prepare = (
    sql: string,
    values: (string | number | null)[] = [],
  ): ReturnType<Env["DB"]["prepare"]> => ({
    bind: (...next) => prepare(sql, next),
    first: async <T>() =>
      ((await prepare(sql, values).all<T>()).results[0] ?? null) as T,
    all: async <T>() => {
      const plan = base.prepare("EXPLAIN QUERY PLAN " + sql).all(...values);
      const whole = /SCAN (replays|seats|briefs|days|players|insights)\b/;
      if (
        !/LIMIT \d/.test(sql) &&
        plan.some((row) => whole.test(`${row.detail}`))
      )
        scans.add(sql);
      const all = /SEARCH (briefs|seats|insights) USING .*\(player=\?\)/;
      if (plan.some((row) => all.test(`${row.detail}`))) histories.add(sql);
      return { results: base.prepare(sql).all(...values) as T[] };
    },
  });
  // One after the other, and all of them or none.
  const batch: Env["DB"]["batch"] = async (statements) => {
    base.exec("BEGIN");
    try {
      for (const statement of statements) await statement.all();
      base.exec("COMMIT");
    } catch (error) {
      base.exec("ROLLBACK");
      throw error;
    }
  };
  return { base, scans, histories, DB: { prepare, batch } as Env["DB"] };
}

/** Answers like S3 with the rules in aws/stack.ts. It signs each request again,
 * with the headers it really has, and compares. */
export function fakeStorage(keys: Keys[]) {
  const files = new Map<string, Uint8Array<ArrayBuffer>>();
  const refuse = (status: number) => new Response(null, { status });
  const answer = async (request: Request, now = Date.now()) => {
    const url = new URL(request.url);
    const asked = (name: string) => url.searchParams.get("X-Amz-" + name) ?? "";
    const names = asked("SignedHeaders").split(";");
    if (names.includes("host") && !asked("Signature")) return refuse(403);
    const time = asked("Date").replace(
      /^(....)(..)(..T..)(..)(..Z)$/,
      "$1-$2-$3:$4:$5",
    );
    const signed = names.filter((name) => name !== "host");
    const key = keys.find((k) => asked("Credential").startsWith(k.id + "/"));
    if (!key || !Date.parse(time)) return refuse(403);
    const method = request.method as "GET" | "PUT" | "DELETE";
    const again = await presign(
      {
        method,
        address: url.origin + url.pathname,
        headers: Object.fromEntries(
          signed.map((name) => [name, request.headers.get(name) ?? ""]),
        ),
        seconds: Number(asked("Expires")),
        now: new Date(time),
      },
      key,
    );
    if (again !== request.url) return refuse(403);
    if (now > Date.parse(time) + Number(asked("Expires")) * 1000)
      return refuse(403);
    const path = url.pathname.slice(1);
    const file = files.get(path);
    if (method === "DELETE") {
      files.delete(path);
      return refuse(204);
    }
    if (method === "GET")
      return file
        ? new Response(file, {
            headers: { "content-length": String(file.length) },
          })
        : refuse(404);
    if (request.headers.get("if-none-match") !== "*") return refuse(403);
    if (file) return refuse(412);
    const bytes = new Uint8Array(await request.arrayBuffer());
    if (bytes.length !== Number(request.headers.get("content-length")))
      return refuse(400);
    const sum = Buffer.from(await sha256(bytes), "hex").toString("base64");
    if (sum !== request.headers.get("x-amz-checksum-sha256"))
      return refuse(400);
    files.set(path, bytes);
    return refuse(200);
  };
  return { files, answer };
}
