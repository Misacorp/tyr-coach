// Everybody's matches together: who played in which one, and which player
// belongs to a Discord account. Players know each other from the game, so none
// of this is a secret. See docs/hosting.md.
import type { Env } from "./hosted.ts";
import type { Seats } from "../shared/seats.ts";

type DB = Env["DB"];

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
    seats.map((seat) => ({ ...seat, fold: fold(seat.name) })),
  );
  return db.batch([
    // Most players are known already. Only a change costs a write.
    db
      .prepare(
        `INSERT INTO players (account, name, fold, seen)
         SELECT value ->> 'account', value ->> 'name', value ->> 'fold',
           value ->> 'own' FROM json_each(?1) WHERE true
         ON CONFLICT (account) DO UPDATE SET name = excluded.name,
           fold = excluded.fold, seen = seen + excluded.seen
         WHERE excluded.seen > 0 OR name <> excluded.name`,
      )
      .bind(rows),
    db
      .prepare(
        `INSERT INTO seats (player, at, person, hash, game, seat, own)
         SELECT players.id, ?2, ?3, ?4, ?5, value ->> 'id', value ->> 'own'
         FROM json_each(?1) JOIN players ON account = value ->> 'account'`,
      )
      .bind(rows, at, person, hash, game ?? hash),
    db
      .prepare(
        `UPDATE replays SET state = 'read', at = ?, size = ?
         WHERE person = ? AND hash = ?`,
      )
      .bind(at, size, person, hash),
  ]);
}

/** Every recording of the matches in which this player was on the team of
 * somebody who recorded, if there is a new one among them. */
export async function matchesOf(db: DB, player: number, after: number) {
  // Browsers ask each minute. This finds out with one row that nothing is new.
  const fresh = await db
    .prepare("SELECT 1 FROM seats WHERE player = ? AND at > ? LIMIT 1")
    .bind(player, after)
    .first();
  if (!fresh) return [];
  const { results } = await db
    .prepare(
      `WITH mine AS (SELECT game, hash, seat, own, at FROM seats
         WHERE player = ?1 ORDER BY at DESC LIMIT 300)
       SELECT game, hash, seat, at FROM mine WHERE game IN (
         SELECT game FROM mine GROUP BY game
         HAVING max(own) = 1 AND max(at) > ?2)
       ORDER BY at DESC`,
    )
    .bind(player, after)
    .all();
  return results;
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
