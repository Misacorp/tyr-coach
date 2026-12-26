// How the server hands out matches. It and the app share this.

/** One recording of a match, and which player in it is the one who looks. */
export type Row = {
  game: string;
  hash: string;
  seat: string;
  at: number;
  own: number;
  played: string;
  brief: string;
};
/** Matches in one answer. The database counts the rows it reads, and those are
 * as many for one match as for all of them. So this is not small. */
export const pageSize = 60;
/** The most that a browser may ask for at once. */
export const everything = 2000;
