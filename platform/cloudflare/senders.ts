// Players who made an upload link for themselves in the app. The first time
// they need the join link of the owner. See docs/hosting.md.
import type { Brief } from "../../src/brief.ts";
import { visible } from "../../src/insight.ts";
import type { Sending } from "../../src/uploads.ts";
import { hashOf, newKey } from "../shared/key.ts";
import { limits } from "../shared/limits.ts";
import type { Seats } from "../shared/seats.ts";
import { count, dayOf, takes } from "./count.ts";
import type { Env } from "./hosted.ts";
import { fold, forget } from "./pool.ts";

type DB = Env["DB"];
/** Stands where a name from people.ts stands, such as in `replays`. */
export const senderOfAccount = (discord: string) => "d-" + discord;

/** Whose key this is, unless the owner blocked them. */
export async function senderWith(db: DB, hash: string, now: number) {
  const found = await db
    .prepare(
      `SELECT person AS name, name AS player, used FROM senders
       WHERE key = ? AND blocked = 0`,
    )
    .bind(hash)
    .first<{ name: string; player: string; used: number | null }>();
  // Once for each link, so that the player sees that it is connected.
  if (found && !found.used)
    await db
      .prepare("UPDATE senders SET used = ? WHERE key = ?")
      .bind(now, hash)
      .all();
  return found;
}

/** The name in the game that a sender's replays are read for. */
export const nameOfSender = async (db: DB, person: string) =>
  (
    await db
      .prepare("SELECT name FROM senders WHERE person = ? AND blocked = 0")
      .bind(person)
      .first<{ name: string }>()
  )?.name;

type Row = {
  name: string;
  made: number;
  used: number | null;
  blocked: 0 | 1;
};
const rowOf = (db: DB, person: string) =>
  db
    .prepare("SELECT name, made, used, blocked FROM senders WHERE person = ?")
    .bind(person)
    .first<Row>();

/** Whether the link of this account works, for the light in the settings. */
export async function sendingOf(
  db: DB,
  discord: string,
  now = Date.now(),
): Promise<Sending> {
  const person = senderOfAccount(discord);
  const row = await rowOf(db, person);
  if (!row) return {};
  const { name, made, used } = row;
  if (row.blocked) return { link: { name, state: "off" } };
  if (!(await takes(db, person, now)))
    return { link: { name, state: "closed" } };
  // What came before this link says nothing about it.
  const last = await db
    .prepare(
      `SELECT state, at FROM replays WHERE person = ? AND at >= ?
       AND state NOT IN ('asked', 'removed') ORDER BY at DESC LIMIT 1`,
    )
    .bind(person, made)
    .first<{ state: string; at: number }>();
  if (!last) return { link: { name, state: used ? "works" : "waiting" } };
  const state =
    last.state === "read"
      ? "works"
      : last.state === "no-name"
        ? "name"
        : "unread";
  return { link: { name, state, at: last.at } };
}

/** A new upload link in place of the one before, or a status that says why
 * not. The key is in this answer and nowhere else. */
export async function makeLink(
  db: DB,
  discord: string,
  request: Request,
  now = Date.now(),
) {
  const size = Number(request.headers.get("content-length"));
  if (!(size > 0 && size <= 1000)) return 400;
  const { name: said, code } = Object(await request.json().catch(() => {}));
  const name = typeof said === "string" ? visible(said) : "";
  if (!name || name.length > 64 || /[\n\t]/.test(name)) return 400;
  const person = senderOfAccount(discord);
  const row = await rowOf(db, person);
  if (row?.blocked) return 403;
  // Whoever joined once does not need the code again.
  if (!row) {
    if (typeof code !== "string") return 403;
    const open = await db
      .prepare("SELECT code FROM joining WHERE code = ?")
      .bind(await hashOf(code))
      .first();
    if (!open) return 403;
  }
  const room = { each: limits.links, all: limits.allLinks };
  if (!(await count(db, ["links " + discord, "links"], dayOf(now), room)))
    return 429;
  const key = newKey();
  const { results } = await db
    .prepare(
      `INSERT INTO senders (person, name, key, made) VALUES (?, ?, ?, ?)
       ON CONFLICT DO UPDATE SET name = excluded.name, key = excluded.key,
         made = excluded.made, used = NULL WHERE blocked = 0
       RETURNING person`,
    )
    .bind(person, name, await hashOf(key), now)
    .all();
  // Blocked a moment ago.
  if (!results.length) return 403;
  // Others may have played with them already. Then nobody need ask who this is,
  // unless two players have that name.
  await db
    .prepare(
      `INSERT INTO links (discord, player) SELECT ?, min(id) FROM players
       WHERE fold = ? GROUP BY fold HAVING count(*) = 1 ON CONFLICT DO NOTHING`,
    )
    .bind(discord, fold(name))
    .all();
  return new URL(request.url).origin + "/#" + key;
}

/** The first replay of a sender says which player the account is, unless the
 * player has chosen one. */
export async function recognize(db: DB, person: string, { seats }: Seats) {
  const discord = /^d-(\d+)$/.exec(person)?.[1];
  const own = seats.find(({ brief }) => (JSON.parse(brief) as Brief).own);
  if (!discord || !own) return;
  await db
    .prepare(
      `INSERT INTO links (discord, player) SELECT ?, id FROM players
       WHERE account = ? ON CONFLICT DO NOTHING`,
    )
    .bind(discord, own.account)
    .all();
}

/** Takes a replay back that this account sent. It does not come again. */
export async function takeBack(env: Env, discord: string, hash: string) {
  const person = senderOfAccount(discord);
  const row = await env.DB.prepare(
    `SELECT hash FROM replays WHERE person = ? AND hash = ?
     AND state NOT IN ('asked', 'removed')`,
  )
    .bind(person, hash)
    .first();
  if (!row) return 404;
  await env.REPORTS.delete(person + "/" + hash);
  await forget(env.DB, person, hash, true);
  return 204;
}

/** For the owner: the code of the join link, and who used it. Nothing if this
 * is another address. */
export async function manageSenders(request: Request, db: DB, path: string) {
  const { method } = request;
  if (path === "/joining") {
    if (method !== "PUT" && method !== "DELETE") return 405;
    const code = method === "PUT" ? await request.text() : undefined;
    if (code !== undefined && !/^[0-9a-f]{64}$/.test(code)) return 400;
    await db.batch([
      db.prepare("DELETE FROM joining"),
      ...(code
        ? [db.prepare("INSERT INTO joining (code) VALUES (?)").bind(code)]
        : []),
    ]);
    return 204;
  }
  if (path === "/senders") {
    if (method !== "GET") return 405;
    const { results } = await db
      .prepare(
        `SELECT person, name, made, blocked, coalesce(rooms.used, 0) AS used
         FROM senders LEFT JOIN rooms USING (person) ORDER BY person LIMIT 1000`,
      )
      .all();
    return results;
  }
  const person = /^\/senders\/(d-\d{1,20})\/blocked$/.exec(path)?.[1];
  if (!person) return;
  if (method !== "PUT" && method !== "DELETE") return 405;
  const { results } = await db
    .prepare("UPDATE senders SET blocked = ? WHERE person = ? RETURNING person")
    .bind(method === "PUT" ? 1 : 0, person)
    .all();
  return results.length ? 204 : 404;
}
