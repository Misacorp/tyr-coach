// Which Discord account a browser signed in with. We sign it instead of
// keeping it, so there is no list of sessions. A new secret ends all of them.
const bytes = (text: string) => new TextEncoder().encode(text);
const keyOf = (secret: string) =>
  crypto.subtle.importKey(
    "raw",
    bytes(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );

/** Bytes as text that fits into addresses and cookies. */
export const base64 = (value: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(value)))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
const unbase64 = (text: string) =>
  Uint8Array.from(
    atob(text.replaceAll("-", "+").replaceAll("_", "/")),
    (letter) => letter.charCodeAt(0),
  );

export async function seal(secret: string, id: string, until: number) {
  const said = id + "." + until;
  const mark = await crypto.subtle.sign(
    "HMAC",
    await keyOf(secret),
    bytes(said),
  );
  return said + "." + base64(mark);
}

/** The account, if we sealed this and its time is not up. */
export async function unseal(
  secret: string,
  sealed: string | undefined,
  now = Date.now(),
) {
  const [, said, id, until, mark] =
    /^((\d{1,20})\.(\d{13}))\.([\w-]{43})$/.exec(sealed ?? "") ?? [];
  if (!said || Number(until) <= now) return;
  const ours = await crypto.subtle.verify(
    "HMAC",
    await keyOf(secret),
    unbase64(mark),
    bytes(said),
  );
  return ours ? id : undefined;
}
