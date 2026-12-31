// Limits for each day. They stand in the way of a bill and of a full database.
import { limits } from "../shared/limits.ts";
import type { Env } from "./hosted.ts";

export const dayOf = (now: number) => new Date(now).toISOString().slice(0, 10);
/** Count one more, or refuse. One statement, so that two requests at the same
 * moment cannot both take the last one. */
export async function count(
  db: Env["DB"],
  // Whom to count, and the name for everybody together.
  [who, all]: [string, string],
  day: string,
  most: { each: number; all: number },
) {
  const { results } = await db
    .prepare(
      `INSERT INTO days (who, day, used)
       SELECT value, ?2, 1 FROM json_each(json_array(?1, ?5))
       WHERE NOT EXISTS (SELECT 1 FROM stopped) AND NOT EXISTS (
         SELECT 1 FROM days WHERE who IN (?1, ?5) AND day = ?2
         AND used >= CASE who WHEN ?1 THEN ?3 WHEN ?5 THEN ?4 END)
       ON CONFLICT DO UPDATE SET used = used + 1
       RETURNING who`,
    )
    .bind(who, day, most.each, most.all, all)
    .all();
  return results.length === 2;
}

/** Whether there is storage for another report of this person. */
export async function room(db: Env["DB"], person: string) {
  const used = await db
    .prepare(
      `SELECT coalesce(sum(used), 0) AS ours,
       coalesce(sum(CASE person WHEN ?1 THEN used END), 0) AS mine FROM rooms`,
    )
    .bind(person)
    .first<{ ours: number; mine: number }>();
  return used!.ours < limits.ours && used!.mine < limits.mine;
}

/** Whether somebody would get an address for a replay now. */
export async function takes(db: Env["DB"], person: string, now: number) {
  const shut = await db
    .prepare(
      `SELECT 1 WHERE EXISTS (SELECT 1 FROM stopped) OR EXISTS (
         SELECT 1 FROM days WHERE who IN (?1, '*') AND day = ?2
         AND used >= CASE who WHEN '*' THEN ?4 ELSE ?3 END)`,
    )
    .bind(person, dayOf(now), limits.each, limits.all)
    .first();
  return !shut && (await room(db, person));
}
