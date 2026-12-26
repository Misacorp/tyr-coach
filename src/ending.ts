import type { Brief } from "./brief.ts";
import { msg } from "./messages.ts";

export type Ending = {
  // As large as it gets, and in a line of text.
  title: string;
  word: string;
  look?: "won" | "lost";
  // The player left before the end.
  left?: boolean;
  // Only when nobody saw the end, and it is likely enough to say.
  guess?: string;
};
/** One short name for it, such as "Win" or "Likely loss". */
export function endingName(b: Parameters<typeof endingOf>[0]) {
  const { guess, word } = endingOf(b);
  return guess ?? word;
}
/** How a match ended, in the words that every screen uses. */
export function endingOf(b: Pick<Brief, "outcome" | "standing">): Ending {
  if (b.outcome === "win")
    return { title: msg.victory, word: msg.win, look: "won" };
  if (b.outcome === "loss")
    return { title: msg.defeat, word: msg.loss, look: "lost" };
  if (!b.standing) return { title: msg.noOutcome, word: msg.noOutcome };
  return {
    title: msg.leftEarly,
    word: msg.leftEarly,
    left: true,
    look: { ahead: "won", behind: "lost", even: undefined }[
      b.standing
    ] as Ending["look"],
    guess: b.standing === "even" ? undefined : msg.standing[b.standing],
  };
}
