// What players write about their matches. Only the writer and the owner of the
// app can read it.
import {
  type Insight,
  insightBytes,
  isEmpty,
  isSubject,
  readWords,
} from "../../src/insight.ts";
import { limits } from "../shared/limits.ts";
import { count, dayOf } from "./count.ts";
import type { Env } from "./hosted.ts";

type DB = Env["DB"];
type Row = Omit<Insight, "fits"> & { fits: 0 | 1 | null };
const columns = "game, played, about, tank, map, text, fits, t, insights.at";
const plain = (row: Row) => ({
  ...row,
  fits: row.fits === null ? null : row.fits === 1,
});

/** Everything that somebody wrote, newest first. */
export async function insightsOf(db: DB, discord: string) {
  const { results } = await db
    .prepare(
      `SELECT ${columns} FROM insights WHERE discord = ?
       ORDER BY at DESC LIMIT 1000`,
    )
    .bind(discord)
    .all<Row>();
  return results.map(plain);
}

/** Keeps what somebody wrote about one of their matches. Gives a status. */
export async function tell(
  db: DB,
  discord: string,
  player: number,
  about: string,
  request: Request,
  now = Date.now(),
) {
  if (!isSubject(about)) return 404;
  const size = Number(request.headers.get("content-length"));
  if (!(size > 0)) return 411;
  if (size > insightBytes) return 413;
  const words = readWords(await request.json().catch(() => {}));
  if (!words) return 400;
  const match = await db
    .prepare(
      `SELECT game, tank, brief ->> 'map' AS map, brief ->> 'version' AS rules
       FROM briefs WHERE player = ? AND played = ? LIMIT 1`,
    )
    .bind(player, words.played)
    .first<{ game: string; tank: string; map: string; rules: number }>();
  if (!match) return 404;
  // Removing counts too. Each of them writes to the database.
  const room = { each: limits.insights, all: limits.allInsights };
  const names: [string, string] = ["insights " + discord, "insights"];
  if (!(await count(db, names, dayOf(now), room))) return 429;
  const { text, fits, t, played } = words;
  if (isEmpty(words))
    await db
      .prepare(
        "DELETE FROM insights WHERE discord = ? AND game = ? AND about = ?",
      )
      .bind(discord, match.game, about)
      .all();
  else
    await db
      .prepare(
        `INSERT OR REPLACE INTO insights
           (discord, game, about, player, played, tank, map, rules, text, fits, t, at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        discord,
        match.game,
        about,
        player,
        played,
        match.tank,
        match.map,
        match.rules,
        text,
        fits === null ? null : Number(fits),
        t,
        now,
      )
      .all();
  return 204;
}

/** For the owner: what everybody wrote after a moment, oldest first. */
export async function allInsights(db: DB, after: number) {
  const { results } = await db
    .prepare(
      `SELECT ${columns}, name, rules FROM insights
       LEFT JOIN players ON players.id = player
       WHERE insights.at > ? ORDER BY insights.at LIMIT 500`,
    )
    .bind(after)
    .all<Row & { name: string; rules: number }>();
  return results.map(plain);
}
