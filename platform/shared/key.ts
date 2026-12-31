import { sha256 } from "./replay.ts";

/** A new secret that is long enough that nobody can guess it. */
export const newKey = () =>
  [...crypto.getRandomValues(new Uint8Array(16))]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("")
    .match(/.{4}/g)!
    .join("-");

/** What the server keeps of a secret, which opens nothing. */
export const hashOf = (key: string) => sha256(new TextEncoder().encode(key));
