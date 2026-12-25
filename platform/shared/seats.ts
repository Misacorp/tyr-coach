import { isGame } from "../../src/report.ts";

/** Who sat where in one recording. The Lambda sends it with a report, in a
 * header, because the report itself must not hold accounts. */
export type Seats = {
  /** The same for every recording of a match. Replays may lack it. */
  game?: string;
  seats: {
    account: string;
    name: string;
    /** The player's id in the report, such as p3. */
    id: string;
    /** On the team of whoever recorded. */
    own: 0 | 1;
  }[];
};
export const header = "x-seats";

export const pack = (value: Seats) =>
  btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(value))));
/** Nothing when any part of it is not as it should be. */
export function unpack(text: string | null): Seats | undefined {
  try {
    const bytes = Uint8Array.from(atob(text!), (c) => c.charCodeAt(0));
    const { game, seats } = JSON.parse(new TextDecoder().decode(bytes));
    const good =
      (game === undefined || isGame(game)) &&
      Array.isArray(seats) &&
      seats.length > 0 &&
      seats.length <= 16 &&
      seats.every(
        ({ account, name, id, own }) =>
          /^7656119\d{10}$/.test(account) &&
          typeof name === "string" &&
          name.length > 0 &&
          name.length <= 128 &&
          /^p\d{1,2}$/.test(id) &&
          (own === 0 || own === 1),
      );
    return good ? { game, seats } : undefined;
  } catch {
    return;
  }
}
