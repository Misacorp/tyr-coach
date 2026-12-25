// The hosted part on Cloudflare's free plan. It never sees a replay: it gives
// out addresses in S3 for one file each, and keeps the reports made from them.
import { sha256 } from "../shared/replay.ts";
import { limits, reasons } from "../shared/limits.ts";
import { type Keys, presign } from "../shared/sign.ts";
import { header, unpack } from "../shared/seats.ts";
import { remember } from "./pool.ts";
import { viewer } from "./viewer.ts";

// Only what is used here of the runtime's own types.
type Pace = {
  limit(options: { key: string }): Promise<{ success: boolean }>;
};
type Statement = {
  bind(...values: (string | number)[]): Statement;
  first<T>(): Promise<T | null>;
  all<T>(): Promise<{ results: T[] }>;
};
export type Env = {
  DB: {
    prepare(sql: string): Statement;
    batch(statements: Statement[]): Promise<unknown>;
  };
  REPORTS: {
    get(key: string, type: "stream"): Promise<ReadableStream | null>;
    put(key: string, value: ArrayBuffer): Promise<void>;
    delete(key: string): Promise<void>;
  };
  PACE: Pace;
  // Reading is many small requests at once.
  BROWSE: Pace;
  // Name to person, as JSON. See people.ts.
  PEOPLE: string;
  // The bucket, such as https://name.s3.region.amazonaws.com
  STORAGE: string;
  STORAGE_REGION: string;
  // Of a user who can add files to that bucket and nothing else.
  STORAGE_KEY: string;
  STORAGE_SECRET: string;
  // Of the app at Discord that people sign in with.
  DISCORD_ID: string;
  DISCORD_SECRET: string;
  // Signs what a browser keeps after that.
  SESSION: string;
};
/** The SHA-256 of a key, and the name in the game of whoever has it. */
export type Person = { key: string; player?: string };

/** Reads every report. Sends no replays. */
export const owner = "owner";
/** The Lambda that reads replays. Can only answer what somebody asked for. */
export const reader = "reader";

const fresh = { "cache-control": "no-store" };
const reply = (status: number) =>
  new Response(null, { status, headers: fresh });

/** Whose key this is. The key itself is stored nowhere. */
async function personOf(request: Request, people: string) {
  const key = /^Bearer (\S{8,200})$/.exec(
    request.headers.get("authorization") ?? "",
  )?.[1];
  if (!key) return;
  // Hashes of long random keys. How long the search takes tells nothing useful.
  const hash = await sha256(new TextEncoder().encode(key));
  const found = Object.entries(
    JSON.parse(people) as Record<string, Person>,
  ).find(([, person]) => person.key === hash);
  return found && { name: found[0], player: found[1].player };
}

/** Count one more address, or refuse. One statement, so that two requests at
 * the same moment cannot both take the last one. */
async function count(db: Env["DB"], person: string, day: string) {
  const { results } = await db
    .prepare(
      `INSERT INTO days (who, day, used)
       SELECT value, ?2, 1 FROM json_each(json_array(?1, '*'))
       WHERE NOT EXISTS (SELECT 1 FROM stopped) AND NOT EXISTS (
         SELECT 1 FROM days WHERE day = ?2
         AND used >= CASE who WHEN ?1 THEN ?3 WHEN '*' THEN ?4 END)
       ON CONFLICT DO UPDATE SET used = used + 1
       RETURNING who`,
    )
    .bind(person, day, limits.each, limits.all)
    .all();
  return results.length === 2;
}
async function room(db: Env["DB"], person: string) {
  const used = await db
    .prepare(
      `SELECT coalesce(sum(size), 0) AS ours,
       coalesce(sum(CASE person WHEN ?1 THEN size END), 0) AS mine FROM replays`,
    )
    .bind(person)
    .first<{ ours: number; mine: number }>();
  return used!.ours < limits.ours && used!.mine < limits.mine;
}

/** May this person send a replay with this content and size, and where to? */
async function grant(env: Env, person: string, hash: string, size: number) {
  const known = await env.DB.prepare(
    "SELECT state FROM replays WHERE person = ? AND hash = ?",
  )
    .bind(person, hash)
    .first<{ state: string }>();
  if (known && known.state !== "asked") return reply(204);
  if (!Number.isSafeInteger(size) || size <= 0) return reply(400);
  if (size > limits.replay) return reply(413);
  const now = Date.now();
  const day = new Date(now).toISOString().slice(0, 10);
  // Neither is the fault of the file, so the uploader asks again later.
  if (!(await count(env.DB, person, day))) return reply(429);
  if (!(await room(env.DB, person))) return reply(507);
  const row = await env.DB.prepare(
    `INSERT INTO replays (person, hash, at) VALUES (?, ?, ?)
     ON CONFLICT DO UPDATE SET tries = tries + 1, at = excluded.at
     RETURNING tries`,
  )
    .bind(person, hash, now)
    .first<{ tries: number }>();
  const headers = {
    // S3 compares the content with this, and refuses a file that exists. So
    // each address works once.
    "x-amz-checksum-sha256": btoa(
      String.fromCharCode(
        ...hash.match(/../g)!.map((pair) => parseInt(pair, 16)),
      ),
    ),
    "if-none-match": "*",
  };
  const keys: Keys = {
    id: env.STORAGE_KEY,
    secret: env.STORAGE_SECRET,
    region: env.STORAGE_REGION,
  };
  const url = await presign(
    {
      method: "PUT",
      address: [env.STORAGE, person, hash, row!.tries].join("/"),
      headers: { ...headers, "content-length": String(size) },
      seconds: limits.seconds,
    },
    keys,
  );
  return Response.json({ url, headers }, { headers: fresh });
}

/** For the reader: whose replay this is, and the place for its report. */
async function answer(
  request: Request,
  env: Env,
  person: string,
  hash: string,
) {
  const row = await env.DB.prepare(
    "SELECT state FROM replays WHERE person = ? AND hash = ?",
  )
    .bind(person, hash)
    .first<{ state: string }>();
  const { player } =
    (JSON.parse(env.PEOPLE) as Record<string, Person>)[person] ?? {};
  // Never asked for, read already, or the person is gone.
  if (!row || row.state === "read" || !player) return reply(404);
  if (request.method === "GET")
    return Response.json({ player }, { headers: fresh });
  if (request.method !== "PUT") return reply(405);
  const size = Number(request.headers.get("content-length"));
  if (!(size > 0)) return reply(411);
  if (size > limits.report) return reply(413);
  const at = Date.now();
  if (request.headers.get("content-type") === "application/gzip") {
    const seats = await unpack(request.headers.get(header));
    if (!seats) return reply(400);
    const body = await request.arrayBuffer();
    // First the report, so that nobody finds a match without one.
    await env.REPORTS.put(person + "/" + hash, body);
    const size = body.byteLength;
    await remember(env.DB, seats, { person, hash, at, size });
    return reply(201);
  }
  const state = await request.text();
  if (!reasons.includes(state)) return reply(400);
  await env.DB.prepare(
    "UPDATE replays SET state = ?, at = ? WHERE person = ? AND hash = ?",
  )
    .bind(state, at, person, hash)
    .all();
  return reply(201);
}

/** For the owner: what there is, one report, and the switch. */
async function manage(request: Request, env: Env, url: URL) {
  const { method } = request;
  if (url.pathname === "/stopped") {
    if (method !== "PUT" && method !== "DELETE") return reply(405);
    const sql =
      method === "PUT"
        ? "INSERT INTO stopped (at) VALUES (unixepoch())"
        : "DELETE FROM stopped";
    await env.DB.prepare(sql).all();
    return reply(204);
  }
  if (url.pathname === "/reports" && method === "GET") {
    const { results } = await env.DB.prepare(
      `SELECT person, hash, state, at FROM replays
       WHERE at > ? AND state <> 'asked' ORDER BY at LIMIT 500`,
    )
      .bind(Number(url.searchParams.get("after")) || 0)
      .all();
    return Response.json(results, { headers: fresh });
  }
  const [, person, hash] = place.exec(url.pathname) ?? [];
  if (!person) return reply(404);
  if (method === "DELETE") {
    await env.REPORTS.delete(person + "/" + hash);
    // Without the row, the uploader sends the replay again if it still has it.
    await env.DB.batch(
      ["replays", "seats", "briefs"].map((table) =>
        env.DB.prepare(
          `DELETE FROM ${table} WHERE person = ? AND hash = ?`,
        ).bind(person, hash),
      ),
    );
    return reply(204);
  }
  if (method !== "GET") return reply(405);
  const report = await env.REPORTS.get(person + "/" + hash, "stream");
  if (!report) return reply(404);
  return new Response(report, {
    headers: {
      ...fresh,
      "content-type": "application/gzip",
      "x-content-type-options": "nosniff",
    },
  });
}
const place = /^\/reports\/([a-z0-9-]{1,32})\/([0-9a-f]{64})$/;

export async function hosted(request: Request, env: Env, send = fetch) {
  const url = new URL(request.url);
  // Cloudflare answers here too. A key must never travel in the open.
  if (url.protocol !== "https:" && url.hostname !== "localhost")
    return reply(403);
  const page = await viewer(request, env, send);
  if (page) return page;
  const person = await personOf(request, env.PEOPLE);
  if (!person) return reply(401);
  if (person.name === owner) return manage(request, env, url);
  if (person.name === reader) {
    const [, name, hash] = place.exec(url.pathname) ?? [];
    return name ? answer(request, env, name, hash) : reply(404);
  }
  if (!(await env.PACE.limit({ key: person.name })).success) return reply(429);
  const hash = /^\/replays\/([0-9a-f]{64})$/.exec(url.pathname)?.[1];
  if (!hash) return reply(404);
  // Uploaders before 0.2 want to send the file to this server.
  if (request.method === "HEAD" || request.method === "PUT") return reply(426);
  if (request.method !== "POST") return reply(405);
  return grant(env, person.name, hash, Number(url.searchParams.get("size")));
}
