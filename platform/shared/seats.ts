import { type Brief, readBrief } from "../../src/brief.ts";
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
    /** The match for this player, as JSON. */
    brief: string;
  }[];
};
export const header = "x-seats";

// Sixteen briefs are ten kilobytes, and two after this.
const pass = (data: BodyInit, through: ReadableWritablePair) =>
  new Response(new Response(data).body!.pipeThrough(through));
export async function pack(value: Seats) {
  const text = JSON.stringify(value);
  const small = await pass(text, new CompressionStream("gzip")).arrayBuffer();
  return btoa(String.fromCharCode(...new Uint8Array(small)));
}
/** Nothing when any part of it is not as it should be. */
export async function unpack(text: string | null): Promise<Seats | undefined> {
  try {
    const bytes = Uint8Array.from(atob(text!), (c) => c.charCodeAt(0));
    const whole = pass(bytes, new DecompressionStream("gzip"));
    const { game, seats } = await whole.json();
    const good =
      (game === undefined || isGame(game)) &&
      Array.isArray(seats) &&
      seats.length > 0 &&
      seats.length <= 16 &&
      seats.every(
        ({ account, name, id, own, brief }) =>
          /^7656119\d{10}$/.test(account) &&
          typeof name === "string" &&
          name.length > 0 &&
          name.length <= 128 &&
          /^p\d{1,2}$/.test(id) &&
          (own === 0 || own === 1) &&
          typeof brief === "string" &&
          brief.length <= 4000 &&
          !!readBrief(brief),
      );
    return good ? { game, seats } : undefined;
  } catch {
    return;
  }
}
/** What a list needs to find a brief. */
export const indexOf = (brief: string) => {
  const { played, tank } = JSON.parse(brief) as Brief;
  return { played: played!, tank };
};
