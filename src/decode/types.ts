/** A moment of a tank. Seconds since the start, metres on the map. `z` is the
 * height, on a scale of the map. */
export type Position = { t: number; x: number; y: number; z?: number };
/** World directions of hull and gun in whole degrees, after a clear turn. */
export type Heading = { t: number; hull: number; gun: number };
export type Player = {
  id: string;
  team: number;
  tank: string | null;
  damage: number | null;
  blocked: number | null;
  assist: number | null;
  positions: Position[];
  headings: Heading[];
};
export type Loss = {
  t: number;
  victim: string;
  killer: string | null;
  x: number | null;
  y: number | null;
};
export type Reading = { t: number; player: string; hp: number };
export type Hit = {
  t: number;
  victim: string;
  amount: number;
  shooter: string | null;
  x: number | null;
  y: number | null;
  fired: number | null;
  source: "shell" | "fire" | "crash" | "ram" | "glom" | null;
  heading: number | null;
  side: number | null;
};
export type Blocked = {
  t: number;
  victim: string;
  shooter: string | null;
  x: number | null;
  y: number | null;
  fired: number | null;
  heading: number;
  side: number | null;
};
/** A shell that ended in the ground or a wall and did nothing. `x` and `y` are
 * where it was fired, `endX` and `endY` where it ended. */
/** Health that a shell of a teammate gave back. */
export type Heal = {
  t: number;
  player: string;
  healer: string;
  amount: number;
};
export type Miss = {
  t: number;
  shooter: string;
  x: number;
  y: number;
  fired: number;
  endX: number;
  endY: number;
};
export type Module =
  "ability" | "bonus" | "engine" | "fire" | "gun" | "track" | "turret";
export type Broken = {
  t: number;
  end: number;
  player: string;
  module: Module;
  shooter: string | null;
  x: number | null;
  y: number | null;
};
export type Stat = "damage" | "assist" | "taken" | "blocked" | "kills";
/** A running total of the game. It arrives up to two seconds after the hit. */
export type Count = { t: number; player: string; stat: Stat; total: number };
/** From `t` to `end` the main gun was loading. */
export type Reload = { t: number; end: number; player: string };
/** From here on the tank hides this well, in percent. */
export type Camo = { t: number; player: string; value: number };
/** Points and tanks on the base of `team`, from here on. Attackers are the
 * other team. */
export type Base = {
  t: number;
  team: number;
  points: number;
  attackers: number;
  defenders: number;
};
/** A place that gives something, and when it was closed after that. `end` can
 * be later than the recording. */
export type Zone = {
  kind: "health" | "ammo" | "energy";
  x: number;
  y: number;
  taken: { t: number; end: number }[];
};
export type Squad = {
  host: string;
  members: string[];
  source: "party" | "clan" | "self";
  needsReview: boolean;
};

/** One match of a private report. */
export type DecodedMatch = {
  version: 1;
  scoreboard: "missing" | "present" | "partial";
  build: number;
  map: string;
  durationS: number;
  players: Player[];
  deaths: Loss[];
  teamHealth: { t: number; team: number; hp: number }[];
  health: Reading[];
  hits: Hit[];
  spotted: { t: number; player: string; seen: boolean | null }[];
  modules: Broken[];
  blocked: Blocked[];
  missed: Miss[];
  heals: Heal[];
  counts: Count[];
  reloads: Reload[];
  camo: Camo[];
  bases: Base[];
  zones: Zone[];
  /** The second at which the clock of the match runs out. */
  clockEnd?: number;
  squadSuggestion: Squad;
  number: number;
  outcome: "win" | "loss" | null;
  roster: Record<string, { name: string; tank: string | null }>;
  played?: string;
  /** Which match this is, for everybody who recorded it, and how many seconds
   * the server's clock was ahead of this recording. */
  game?: { id: string; ahead: number };
};

/** A fired shell: launch point, direction and metres a second. */
export type Shot = Position & {
  player: string;
  dx: number;
  dy: number;
  speed: number;
};
/** A shell that reached a tank, and where it was going in degrees. */
export type Impact = { t: number; heading: number };
/** Where a shell ended. `world` is ground, a wall or water. A drone or a wreck
 * is neither that nor a tank. */
export type Landing = {
  t: number;
  x: number;
  y: number;
  world: boolean;
  tank: boolean;
};
/** Where the hull of a tank pointed, in degrees. */
export type Turn = { t: number; yaw: number };
