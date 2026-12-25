// What a browser may do here: sign in with Discord, and read the reports of
// the one player that this account belongs to.
import type { Env, Person } from "./hosted.ts";
import { base64, seal, unseal } from "./session.ts";

const discord = "https://discord.com";
const api = discord + "/api/v10";
const month = 30 * 24 * 3600;
// Only over https, only for this server, and out of reach for scripts.
const session = "__Host-session";
const attempt = "__Host-attempt";
const keep = (name: string, value: string, seconds: number, site: string) =>
  `${name}=${value}; Path=/; Max-Age=${seconds}; Secure; HttpOnly; SameSite=${site}`;
const kept = (request: Request, name: string) =>
  (request.headers.get("cookie") ?? "")
    .split("; ")
    .find((part) => part.startsWith(name + "="))
    ?.slice(name.length + 1);

const base = {
  "cache-control": "no-store",
  "x-content-type-options": "nosniff",
  "cross-origin-resource-policy": "same-origin",
  "referrer-policy": "no-referrer",
};
const reply = (status: number) => new Response(null, { status, headers: base });
const go = (to: string, ...cookies: string[]) => {
  const headers = new Headers({ ...base, location: to });
  for (const cookie of cookies) headers.append("set-cookie", cookie);
  return new Response(null, { status: 302, headers });
};
const random = () => base64(crypto.getRandomValues(new Uint8Array(32)));

/** On to Discord. The cookie proves later that this browser asked. */
async function leave(env: Env, home: string) {
  const state = random(),
    verifier = random();
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(verifier),
  );
  const query = new URLSearchParams({
    client_id: env.DISCORD_ID,
    response_type: "code",
    // Only who it is. No email, no servers.
    scope: "identify",
    redirect_uri: home + "/signed-in",
    state,
    code_challenge: base64(digest),
    code_challenge_method: "S256",
    // Whoever agreed before is not asked again.
    prompt: "none",
  });
  return go(
    discord + "/oauth2/authorize?" + query,
    keep(attempt, state + "." + verifier, 600, "Lax"),
  );
}

/** The account number that goes with a code from Discord. */
async function account(
  env: Env,
  home: string,
  code: string,
  verifier: string,
  send: typeof fetch,
) {
  const agent = { "user-agent": `DiscordBot (${home}, 1)` };
  const signal = AbortSignal.timeout(10_000);
  const swap = await send(api + "/oauth2/token", {
    method: "POST",
    headers: {
      ...agent,
      authorization: "Basic " + btoa(env.DISCORD_ID + ":" + env.DISCORD_SECRET),
    },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: home + "/signed-in",
      code_verifier: verifier,
    }),
    signal,
  });
  if (!swap.ok) return;
  // Used once and then forgotten.
  const { access_token: token } = (await swap.json()) as Record<string, string>;
  const answer = await send(api + "/users/@me", {
    headers: { ...agent, authorization: "Bearer " + token },
    signal,
  });
  if (!answer.ok) return;
  const { id } = (await answer.json()) as { id: unknown };
  return typeof id === "string" && /^\d{1,20}$/.test(id) ? id : undefined;
}

/** Back from Discord. */
async function arrive(
  request: Request,
  env: Env,
  url: URL,
  send: typeof fetch,
) {
  const over = keep(attempt, "", 0, "Lax");
  const [state, verifier] = kept(request, attempt)?.split(".") ?? [];
  const code = url.searchParams.get("code");
  const ours = !!state && url.searchParams.get("state") === state;
  // Pressed Cancel at Discord.
  if (ours && !code) return go("/", over);
  let id: string | undefined;
  try {
    if (ours && code) id = await account(env, url.origin, code, verifier, send);
  } catch {
    // Discord is away or answered nonsense.
  }
  if (!id) return go("/?failed", over);
  // Also for people who are not on the list: the app then shows them the
  // number that puts them on it.
  const sealed = await seal(env.SESSION, id, Date.now() + month * 1000);
  return go("/", over, keep(session, sealed, month, "Strict"));
}

/** Answers a browser, or nothing if this is no address for one. */
export async function viewer(
  request: Request,
  env: Env,
  send: typeof fetch = fetch,
) {
  const url = new URL(request.url);
  const { method } = request;
  const path =
    /^\/(sign-in|signed-in|sign-out|mine)(?:\/([0-9a-f]{64}))?$/.exec(
      url.pathname,
    );
  if (!path || (path[2] && path[1] !== "mine")) return;
  const [, page, hash] = path;
  if (page === "sign-out") {
    // Another site must not be able to do this.
    if (method !== "POST" || request.headers.get("origin") !== url.origin)
      return reply(405);
    const answer = reply(204);
    answer.headers.append("set-cookie", keep(session, "", 0, "Strict"));
    // Reports stay in the browser's cache otherwise.
    answer.headers.set("clear-site-data", '"cache"');
    return answer;
  }
  if (method !== "GET") return reply(405);
  if (page !== "mine") {
    // Strangers get here, and it makes us ask Discord something.
    const from = request.headers.get("cf-connecting-ip") ?? "";
    if (!(await env.PACE.limit({ key: "from " + from })).success)
      return reply(429);
    return page === "sign-in"
      ? leave(env, url.origin)
      : arrive(request, env, url, send);
  }

  const id = await unseal(env.SESSION, kept(request, session));
  if (!id) return reply(401);
  // Looked up each time, so somebody who left the list is out at once.
  const person = Object.entries(
    JSON.parse(env.PEOPLE) as Record<string, Person>,
  ).find(([, { discord }]) => discord === id)?.[0];
  if (!person) return Response.json({ id }, { status: 403, headers: base });
  if (!(await env.BROWSE.limit({ key: person })).success) return reply(429);
  if (!hash) {
    const { results } = await env.DB.prepare(
      `SELECT hash, at FROM replays
       WHERE person = ? AND at > ? AND state = 'read' ORDER BY at DESC LIMIT 100`,
    )
      .bind(person, Number(url.searchParams.get("after")) || 0)
      .all();
    return Response.json(results, { headers: base });
  }
  const report = await env.REPORTS.get(person + "/" + hash, "stream");
  if (!report) return reply(404);
  return new Response(report, {
    headers: {
      ...base,
      // A report never changes. The address says when it was made.
      "cache-control": "private, max-age=31536000, immutable",
      "content-type": "application/gzip",
    },
  });
}
