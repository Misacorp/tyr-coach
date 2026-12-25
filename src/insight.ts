// What players write about their own matches: whether a tip fits, and what they
// know about a tank or a map. The app and the server share these rules.

/** Everything that is not one of these is the kind of a tip. */
export const subjects = ["tank", "map", "match"] as const;
export type Subject = (typeof subjects)[number];
/** Characters. About a hundred and fifty words. */
export const longest = 1000;
/** Bytes of such a text as JSON, also when each letter needs six of them. */
export const insightBytes = 8000;

/** One for each subject in each match. Writing again replaces it. */
export type Words = {
  text: string;
  /** Only about a tip: whether it is right. */
  fits: boolean | null;
  /** The second in the replay that this is about. */
  t: number | null;
};
export type Insight = Words & {
  game: string;
  /** When the match began. */
  played: string;
  about: string;
  tank: string | null;
  map: string;
  /** When it was written, in milliseconds. */
  at: number;
};
/** With nothing in it, the server forgets what was there. */
export const isEmpty = ({ text, fits }: Words) => !text && fits === null;

/** What a browser sent, or nothing if any part is not as it should be. */
export function readWords(value: unknown): (Words & { played: string }) | void {
  const { text, fits, t, played } = Object(value) as Record<string, unknown>;
  const second = (n: unknown): n is number =>
    Number.isInteger(n) && (n as number) >= 0 && (n as number) < 7200;
  const good =
    typeof text === "string" &&
    text.length <= longest &&
    (fits === null || typeof fits === "boolean") &&
    (t === null || second(t)) &&
    typeof played === "string" &&
    /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d$/.test(played);
  if (good) return { text: text.trim(), fits, t, played };
}
