// The same app inside Discord. It works while ACTIVITY in wrangler.jsonc is
// "on". See docs/platform.md.
import type { Env } from "./hosted.ts";

/** Where Discord shows the app, or nothing while this is off. */
export const insideOf = (env: Env) =>
  env.ACTIVITY === "on"
    ? `https://${env.DISCORD_ID}.discordsays.com`
    : undefined;

/** The frame belongs to another site, so its cookie cannot be as strict as the
 * one of the web page. "Partitioned" keeps it inside Discord. */
export const seat = "__Host-activity";
export const seated = (value: string, seconds: number) =>
  `${seat}=${value}; Path=/; Max-Age=${seconds}; Secure; HttpOnly; SameSite=None; Partitioned`;

/** What the page sends after Discord gave it a code. */
export async function proofOf(request: Request) {
  // Without a length, nothing says how much would be read.
  const size = Number(request.headers.get("content-length"));
  if (!(size > 0 && size <= 1000)) return;
  const { code, verifier } = Object(await request.json().catch(() => {}));
  const good = (text: unknown, form: RegExp) =>
    typeof text === "string" && form.test(text);
  // PKCE demands 43 to 128 letters.
  if (good(code, /^[\w-]{1,128}$/) && good(verifier, /^[\w-]{43,128}$/))
    return { code: code as string, verifier: verifier as string };
}
