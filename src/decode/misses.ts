// Shells that hit nothing. Says so only when the game logged where one ended.
import { rivalLoss } from "./combat.ts";
import { round, spend } from "./exact.ts";
import type {
  Blocked,
  Broken,
  Hit,
  Landing,
  Miss,
  Player,
  Shot,
} from "./types.ts";

const LONGEST = 4; // Seconds in the air.
const OFF = 5; // Metres between the flight path and where a shell ended.
const LATE = 0.5; // Seconds between the expected and the logged landing.
const VOLLEY = 0.3; // Shells of one trigger pull.

/** Where this shell can have ended. */
const endsOf = (shot: Shot, landings: Landing[]) =>
  landings.flatMap((landing) => {
    const flight = landing.t - shot.t;
    if (flight < -LATE || flight > LONGEST) return [];
    const x = landing.x - shot.x;
    const y = landing.y - shot.y;
    const along = x * shot.dx + y * shot.dy;
    const off = Math.abs(x * shot.dy - y * shot.dx);
    const late = Math.abs(flight - along / shot.speed);
    if (along < 0 || off > OFF || late > LATE) return [];
    return [{ landing, score: off / OFF + late }];
  });

/**
 * Leaves out every shell that may have done something: it can have struck a
 * tank, a drone or a wreck, another shell of the same volley did, or somebody
 * lost health to an unknown shooter at that moment.
 */
export function findMisses(
  shots: Shot[],
  landings: Landing[],
  {
    hits,
    blocked,
    modules,
  }: { hits: Hit[]; blocked: Blocked[]; modules: Broken[] },
  players: Player[],
): Miss[] {
  const result: Miss[] = [];
  // A broken module has no time of firing, but the same launch point.
  const worked = [...hits, ...blocked, ...modules].filter((row) => row.shooter);
  for (const shot of shots) {
    spend(landings.length + worked.length + hits.length);
    const { player: shooter, t: fired, x, y } = shot;
    const ends = endsOf(shot, landings);
    if (
      !ends.length ||
      ends.some(({ landing }) => !landing.world || landing.tank)
    )
      continue;
    const { landing } = ends.reduce((a, b) => (b.score < a.score ? b : a));
    const did = worked.some(
      (row) =>
        row.shooter === shooter &&
        ("fired" in row && row.fired !== null
          ? Math.abs(row.fired - fired) <= VOLLEY
          : row.x === x && row.y === y && Math.abs(row.t - landing.t) <= LATE),
    );
    if (did || rivalLoss(hits, players, shooter, landing.t)) continue;
    // One word for one trigger pull.
    if (result.some((m) => m.shooter === shooter && fired - m.fired <= VOLLEY))
      continue;
    const [endX, endY] = [round(landing.x, 2), round(landing.y, 2)];
    result.push({ t: landing.t, shooter, x, y, fired, endX, endY });
  }
  return result.sort((a, b) => a.t - b.t);
}
