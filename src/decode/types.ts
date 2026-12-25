/** A moment of a tank. Seconds since the start, metres on the map. */
export type Position = { t: number; x: number; y: number };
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
/** Where the hull of a tank pointed, in degrees. */
export type Turn = { t: number; yaw: number };
