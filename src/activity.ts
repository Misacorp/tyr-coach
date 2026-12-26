// Signing in when the app runs inside Discord. No page uses this yet, because
// the Activity is switched off. See docs/platform.md.

/** The parts of Discord's Embedded App SDK that this needs. */
export type Sdk = {
  ready: () => Promise<void>;
  commands: {
    authorize: (ask: {
      client_id: string;
      response_type: "code";
      state: string;
      prompt: "none";
      scope: ["identify"];
      code_challenge: string;
      code_challenge_method: "S256";
    }) => Promise<{ code: string }>;
  };
};
/** Discord adds this to the address of the frame. Ask before the app changes
 * its address. */
export const inDiscord = (query: string) =>
  new URLSearchParams(query).has("frame_id");

const text = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
const random = () => text(crypto.getRandomValues(new Uint8Array(32)));

/** Afterwards the server knows this frame, as after signing in on the web. */
export async function enter(
  sdk: Sdk,
  // Discord puts the number of the application in front of its own name.
  client = location.hostname.split(".")[0],
  send: typeof fetch = fetch,
) {
  await sdk.ready();
  const verifier = random();
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(verifier),
  );
  const { code } = await sdk.commands.authorize({
    client_id: client,
    response_type: "code",
    state: random(),
    prompt: "none",
    // Only who it is. No email, no servers.
    scope: ["identify"],
    code_challenge: text(new Uint8Array(digest)),
    code_challenge_method: "S256",
  });
  const answer = await send("/activity", {
    method: "POST",
    body: JSON.stringify({ code, verifier }),
  });
  if (!answer.ok) throw Error("Server " + answer.status);
}
