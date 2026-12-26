// Signing in when the app runs inside Discord. The server refuses this while
// the Activity is switched off. See docs/platform.md.

/** What this needs from Discord, named as in its Embedded App SDK. */
export type Sdk = {
  ready: () => Promise<void>;
  commands: {
    authorize: (ask: {
      client_id: string;
      response_type: "code";
      state: string;
      prompt: "none";
      scope: readonly ["identify"];
      code_challenge: string;
      code_challenge_method: "S256";
    }) => Promise<{ code: string }>;
  };
};
/** Discord adds this to the address of the frame. Ask before the app changes
 * its address. */
export const inDiscord = (query: string) =>
  new URLSearchParams(query).has("frame_id");

// The messages of @discord/embedded-app-sdk 2.5.0. The package itself brings a
// known weakness (GHSA-mrhx-c7xc-m3w5) and 46 kB, for one question.
const kinds = { greeting: 0, message: 1, end: 2 };
const homes = [
  "https://discord.com",
  "https://ptb.discord.com",
  "https://canary.discord.com",
  "https://discordapp.com",
  "https://ptb.discordapp.com",
  "https://canary.discordapp.com",
];
/** Tells Discord that the app is here. Discord wants that also from somebody
 * who is signed in already. */
export function greet(view: Window = window, patience = 10_000): Sdk {
  const partner: Window = view.parent.opener ?? view.parent;
  // Nothing sent is a secret: without the verifier, a code opens nothing.
  const say = (kind: number, body: object) =>
    partner.postMessage([kind, body], "*");
  const query = new URLSearchParams(view.location.search);
  const open = new Map<string, PromiseWithResolvers<{ code: string }>>();
  const ready = Promise.withResolvers<void>();
  const silence = setTimeout(
    () => ready.reject(Error("Discord is silent")),
    patience,
  );
  // Somebody who is signed in does not wait for it.
  ready.promise.catch(() => {});
  view.addEventListener("message", ({ origin, data }: MessageEvent) => {
    // Any page can send a message. Only Discord may answer.
    if (!homes.includes(origin) || !Array.isArray(data)) return;
    const [kind, body] = data;
    if (kind === kinds.end) {
      const over = Error("Discord ended the talk");
      ready.reject(over);
      for (const { reject } of open.values()) reject(over);
      return open.clear();
    }
    if (kind !== kinds.message) return;
    const { evt, nonce, data: answer } = Object(body);
    if (evt === "READY") {
      clearTimeout(silence);
      return ready.resolve();
    }
    const question = open.get(nonce);
    open.delete(nonce);
    if (evt !== "ERROR" && typeof answer?.code === "string")
      question?.resolve({ code: answer.code });
    else question?.reject(Error("Discord said no"));
  });
  say(kinds.greeting, {
    v: 1,
    encoding: "json",
    client_id: clientOf(view.location),
    frame_id: query.get("frame_id"),
    // Old phones refuse a greeting with this in it.
    ...(query.get("platform") === "desktop" && { sdk_version: "2.5.0" }),
  });
  return {
    ready: () => ready.promise,
    commands: {
      authorize(args) {
        const nonce = crypto.randomUUID();
        const question = Promise.withResolvers<{ code: string }>();
        open.set(nonce, question);
        say(kinds.message, { cmd: "AUTHORIZE", args, nonce });
        return question.promise;
      },
    },
  };
}

const text = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
const random = () => text(crypto.getRandomValues(new Uint8Array(32)));

/** Discord puts the number of the application in front of its own name. */
const clientOf = ({ hostname }: Location) => hostname.split(".")[0];

/** Afterwards the server knows this frame, as after signing in on the web. */
export async function enter(
  sdk: Sdk,
  client = clientOf(location),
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
