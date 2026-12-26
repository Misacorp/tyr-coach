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
/** Some matches, newest first. */
export type Page = {
  matches: Row[];
  // The next page begins before this.
  down: string;
  more: boolean;
};
/** Recordings in one answer. The database counts each row that it reads. */
export const pageSize = 60;
/** The most that a browser may ask for at once. */
export const everything = 2000;
