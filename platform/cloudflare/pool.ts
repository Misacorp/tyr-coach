// Everybody's matches together: who played in which one, and which player
// belongs to a Discord account. Players know each other from the game, so none
// of this is a secret. See docs/hosting.md.
import type { Row } from "../../src/rows.ts";
import type { Env } from "./hosted.ts";
import { indexOf, type Seats } from "../shared/seats.ts";

type DB = Env["DB"];
const day = 24 * 3600 * 1000;

/** One spelling for capitals, wide letters and letters in fancy styles. */
export const fold = (name: string) =>
  name.normalize("NFKC").toLowerCase().trim();

/** Puts a read replay in the pool, and marks it as read. All or nothing. */
export function remember(
  db: DB,
  { game, seats }: Seats,
  {
    person,
    hash,
    at,
    size,
  }: Record<"person" | "hash", string> & Record<"at" | "size", number>,
) {
  const rows = JSON.stringify(
    seats.map((seat) => ({
      ...seat,
      ...indexOf(seat.brief),
      fold: fold(seat.name),
    })),
  );
  return db.batch([
    // Most players are known already. Only a change costs a write, and a name
    // costs two more, for its index.
    db
      .prepare(
        `INSERT INTO players (account, name, fold, seen)
         SELECT value ->> 'account', value ->> 'name', value ->> 'fold',
           value ->> 'own' FROM json_each(?1) WHERE true
         ON CONFLICT (account) DO UPDATE SET seen = seen + excluded.seen
         WHERE excluded.seen > 0`,
      )
      .bind(rows),
    db
      .prepare(
        `UPDATE players SET name = value ->> 'name', fold = value ->> 'fold'
         FROM json_each(?1)
         WHERE account = value ->> 'account' AND name <> value ->> 'name'`,
      )
      .bind(rows),
    db
      .prepare(
        `INSERT INTO seats (player, at, person, hash, game, seat, own, name)
         SELECT players.id, ?2, ?3, ?4, ?5, value ->> 'id', value ->> 'own',
           value ->> 'name'
         FROM json_each(?1) JOIN players ON account = value ->> 'account'`,
      )
      .bind(rows, at, person, hash, game ?? hash),
    db
      .prepare(
        `INSERT OR REPLACE INTO briefs
           (player, at, person, hash, game, seat, own, played, tank, brief)
         SELECT players.id, ?2, ?3, ?4, ?5, value ->> 'id', value ->> 'own',
           value ->> 'played', value ->> 'tank', value ->> 'brief'
         FROM json_each(?1) JOIN players ON account = value ->> 'account'`,
      )
      .bind(rows, at, person, hash, game ?? hash),
    // Before the next one, which changes what this subtracts.
    db
      .prepare(
        `INSERT INTO rooms (person, used) SELECT person, ?1 - size FROM replays
         WHERE person = ?2 AND hash = ?3
         ON CONFLICT DO UPDATE SET used = used + excluded.used`,
      )
      .bind(size, person, hash),
    db
      .prepare(
        `UPDATE replays SET state = 'read', at = ?, size = ?
         WHERE person = ? AND hash = ?`,
      )
      .bind(at, size, person, hash),
  ]);
}

/** Takes one recording out again, and what it said about its players. A made-up
 * replay may have given them other names. With `keep`, the replay stays known,
 * so that no uploader sends it again. */
export async function forget(
  db: DB,
  person: string,
  hash: string,
  keep = false,
) {
  const one = "person = ?1 AND hash = ?2";
  const { results } = await db
    .prepare(
      `SELECT player, sum(own) AS own, (
         SELECT name FROM seats WHERE player = gone.player AND name IS NOT NULL
         AND NOT (${one}) ORDER BY at DESC LIMIT 1) AS name
       FROM seats AS gone WHERE ${one} GROUP BY player`,
    )
    .bind(person, hash)
    .all<{ player: number; own: number; name: string | null }>();
  const rows = JSON.stringify(
    results.map((row) => ({ ...row, fold: row.name && fold(row.name) })),
  );
  await db.batch([
    // The row of a player stays, because an account may be linked to it.
    db
      .prepare(
        `UPDATE players SET seen = max(0, seen - (value ->> 'own')),
           name = coalesce(value ->> 'name', name),
           fold = coalesce(value ->> 'fold', fold)
         FROM json_each(?1) WHERE players.id = value ->> 'player'`,
      )
      .bind(rows),
    db
      .prepare(
        `DELETE FROM briefs WHERE ${one} AND player IN (
           SELECT value ->> 'player' FROM json_each(?3))`,
      )
      .bind(person, hash, rows),
    db.prepare(`DELETE FROM seats WHERE ${one}`).bind(person, hash),
    db
      .prepare(
        `UPDATE rooms SET used = used - (SELECT size FROM replays WHERE ${one})
         WHERE person = ?1 AND EXISTS (SELECT 1 FROM replays WHERE ${one})`,
      )
      .bind(person, hash),
    db
      .prepare(
        keep
          ? `UPDATE replays SET state = 'removed', size = 0 WHERE ${one}`
          : `DELETE FROM replays WHERE ${one}`,
      )
      .bind(person, hash),
  ]);
}

const columns = "game, hash, seat, at, own, played, brief";
/** Every recording of the matches that became ready after a moment. */
export async function matchesAfter(db: DB, player: number, after: number) {
  // Browsers ask each minute. Mostly this reads one row and finds nothing.
  const { results: fresh } = await db
    .prepare("SELECT hash, game FROM seats WHERE player = ? AND at > ?")
    .bind(player, after)
    .all<{ hash: string; game: string }>();
  if (!fresh.length) return [];
  const games = JSON.stringify(fresh.map((row) => row.game));
  const since = async (from: string) => {
    const { results } = await db
      .prepare(
        `SELECT ${columns} FROM briefs WHERE player = ?1 AND played >= ?2
           AND game IN (SELECT value FROM json_each(?3)) ORDER BY played DESC`,
      )
      .bind(player, from, games)
      .all<Row>();
    return results;
  };
  // Nearly always it was played just now. Only a replay that was sent much
  // later needs a look at the whole history.
  const late = await since(new Date(after - 2 * day).toISOString());
  const found = new Set(late.map((row) => row.hash));
  return fresh.every((row) => found.has(row.hash)) ? late : since("");
}

export type Page = {
  /** Only matches that began before this one. */
  before: string;
  /** And not before this one. */
  from: string;
  tank: string;
  most: number;
};
/** The newest matches in which this player was on the team of somebody who
 * recorded, with every recording of them. Reads about as many rows as it gives
 * back, however long the history is. */
export async function matchesOf(
  db: DB,
  player: number,
  { before, from, tank, most }: Page,
) {
  const { results } = await db
    .prepare(
      `WITH page AS MATERIALIZED (
         SELECT game, played FROM briefs
         WHERE player = ?1 AND own = 1 AND played < ?2 AND played >= ?3
           AND (?4 = '' OR tank = ?4)
         ORDER BY played DESC LIMIT ?5),
       -- Clocks of two players can be in different parts of the world.
       ends AS MATERIALIZED (
         SELECT min(played) AS down, count(*) AS size,
           strftime('%Y-%m-%dT%H:%M:%S', min(played), '-26 hours') AS first,
           strftime('%Y-%m-%dT%H:%M:%S', max(played), '+26 hours') AS last
         FROM page)
       SELECT ${columns}, down, size FROM ends CROSS JOIN briefs
       WHERE player = ?1 AND played BETWEEN coalesce(first, '')
         AND coalesce(last, '9') AND game IN (SELECT game FROM page)
       ORDER BY played DESC`,
    )
    .bind(player, before, from, tank, most)
    .all<Row & { down: string; size: number }>();
  const [{ down, size } = { down: before, size: 0 }] = results;
  return {
    matches: results.map(({ down: _, size: __, ...row }): Row => row),
    // Where the next page begins, and whether there may be one.
    down,
    more: size === most,
  };
}

const week = 7 * day;
/** When replays arrived that nobody could read, for whoever sent them. */
export async function unreadOf(db: DB, people: string[], now: number) {
  const { results } = await db
    .prepare(
      `SELECT replays.at FROM json_each(?1) JOIN replays ON person = value
       WHERE state NOT IN ('asked', 'read') AND state <> 'removed'
         AND replays.at > ?2
       ORDER BY replays.at DESC LIMIT 20`,
    )
    .bind(JSON.stringify(people), now - week)
    .all<{ at: number }>();
  return results.map((row) => row.at);
}

/** Who sent the replay behind a report that this player may read. */
export const senderOf = async (
  db: DB,
  player: number,
  hash: string,
  at: number,
) =>
  (
    await db
      .prepare(
        "SELECT person FROM seats WHERE player = ? AND at = ? AND hash = ?",
      )
      .bind(player, at, hash)
      .first<{ person: string }>()
  )?.person;

/** Players whose name begins like this, or those with the most matches. */
export async function find(db: DB, name: string) {
  const from = fold(name);
  const { results } = await db
    .prepare(
      `SELECT id, name, seen FROM players
       ${from ? "WHERE fold >= ?1 AND fold < ?1 || char(0x10ffff)" : ""}
       ORDER BY seen DESC, id LIMIT 8`,
    )
    .bind(...(from ? [from] : []))
    .all();
  return results;
}

/** The player of a Discord account. */
export const playerOf = (db: DB, discord: string) =>
  db
    .prepare(
      `SELECT players.id, name FROM links JOIN players ON players.id = player
       WHERE discord = ?`,
    )
    .bind(discord)
    .first<{ id: number; name: string }>();
/** From now on the account is no player. */
export const unlink = (db: DB, discord: string) =>
  db.prepare("DELETE FROM links WHERE discord = ?").bind(discord).all();
/** False when there is no such player. */
export async function link(db: DB, discord: string, player: number) {
  const { results } = await db
    .prepare(
      `INSERT INTO links (discord, player) SELECT ?1, id FROM players
       WHERE id = ?2 ON CONFLICT DO UPDATE SET player = excluded.player
       RETURNING player`,
    )
    .bind(discord, player)
    .all();
  return results.length === 1;
}
