// What a browser may do here: sign in with Discord, say once which player it
// is, and read the matches of that player.
import { everything, pageSize } from "../../src/rows.ts";
import { insideOf, proofOf, seat, seated } from "./activity.ts";
import type { Env, Person } from "./hosted.ts";
import { insightsOf, tell } from "./insights.ts";
import {
  find,
  fold,
  link,
  matchesAfter,
  matchesOf,
  playerOf,
  senderOf,
  unlink,
  unreadOf,
} from "./pool.ts";
import { makeLink, senderOfAccount, sendingOf, takeBack } from "./senders.ts";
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
  { code, verifier }: { code: string; verifier: string },
  // Where Discord sent the browser. A frame inside Discord went nowhere.
  back: { redirect_uri?: string },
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
      ...back,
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
    if (ours && code)
      id = await account(
        env,
        url.origin,
        { code, verifier },
        { redirect_uri: url.origin + "/signed-in" },
        send,
      );
  } catch {
    // Discord is away or answered nonsense.
  }
  if (!id) return go("/?failed", over);
  const sealed = await seal(env.SESSION, id, Date.now() + month * 1000);
  return go("/", over, keep(session, sealed, month, "Strict"));
}

/** The same inside Discord, where the page itself brings the code. */
async function sitDown(
  request: Request,
  env: Env,
  url: URL,
  send: typeof fetch,
) {
  const proof = await proofOf(request);
  if (!proof) return reply(400);
  const id = await account(env, url.origin, proof, {}, send).catch(() => {});
  if (!id) return reply(401);
  const answer = reply(204);
  const sealed = await seal(env.SESSION, id, Date.now() + month * 1000);
  answer.headers.append("set-cookie", seated(sealed, month));
  return answer;
}

/** Those with a key who say that they are this player. */
const sendersNamed = (people: string, name: string) =>
  Object.entries(JSON.parse(people) as Record<string, Person>)
    .filter(([, { player }]) => player && fold(player) === fold(name))
    .map(([person]) => person);

/** Answers a browser, or nothing if this is no address for one. */
export async function viewer(
  request: Request,
  env: Env,
  send: typeof fetch = fetch,
) {
  const url = new URL(request.url);
  const { method } = request;
  const path =
    /^\/(sign-in|signed-in|sign-out|activity|players|mine|mine\/([0-9a-f]{64})|player|player\/(\d{1,15})|insights|insights\/about\/([a-z]{2,20})|uploads|uploads\/(link|[0-9a-f]{64}))$/.exec(
      url.pathname,
    );
  if (!path) return;
  const [, page, hash, chosen, about, upload] = path;
  const inside = insideOf(env);
  if (page === "activity" && !inside) return;
  // Another site must not be able to change anything.
  const from = request.headers.get("origin");
  const ours = from === url.origin || (!!inside && from === inside);
  if (page === "sign-out") {
    if (method !== "POST" || !ours) return reply(405);
    const answer = reply(204);
    answer.headers.append("set-cookie", keep(session, "", 0, "Strict"));
    if (inside) answer.headers.append("set-cookie", seated("", 0));
    // Reports stay in the browser's cache otherwise.
    answer.headers.set("clear-site-data", '"cache"');
    return answer;
  }
  if (page === "activity") {
    if (method !== "POST" || from !== inside) return reply(405);
  } else {
    const right =
      chosen || about
        ? "PUT"
        : upload === "link"
          ? "POST"
          : upload || page === "player"
            ? "DELETE"
            : "GET";
    if (method !== right || (right !== "GET" && !ours)) return reply(405);
  }
  if (page === "sign-in" || page === "signed-in" || page === "activity") {
    // Strangers get here, and it makes us ask Discord something.
    const place = request.headers.get("cf-connecting-ip") ?? "";
    if (!(await env.PACE.limit({ key: "from " + place })).success)
      return reply(429);
    if (page === "activity") return sitDown(request, env, url, send);
    return page === "sign-in"
      ? leave(env, url.origin)
      : arrive(request, env, url, send);
  }

  const id = await unseal(
    env.SESSION,
    kept(request, session) ?? (inside && kept(request, seat)),
  );
  if (!id) return reply(401);
  if (!(await env.BROWSE.limit({ key: id })).success) return reply(429);
  if (chosen) return reply((await link(env.DB, id, +chosen)) ? 204 : 404);
  if (page === "player") {
    await unlink(env.DB, id);
    return reply(204);
  }
  if (page === "players") {
    const name = (url.searchParams.get("name") ?? "").slice(0, 128);
    return Response.json(await find(env.DB, name), { headers: base });
  }
  // Before the question who this is: nobody finds a player without matches.
  if (page === "uploads")
    return Response.json(await sendingOf(env.DB, id), { headers: base });
  if (upload === "link") {
    const link = await makeLink(env.DB, id, request);
    return typeof link === "number"
      ? reply(link)
      : Response.json({ link }, { headers: base });
  }
  if (upload) return reply(await takeBack(env, id, upload));
  const player = await playerOf(env.DB, id);
  // Signed in, but has not said yet who it is.
  if (!player) return Response.json({}, { status: 403, headers: base });
  if (about) return reply(await tell(env.DB, id, player.id, about, request));
  if (page === "insights")
    return Response.json(await insightsOf(env.DB, id), { headers: base });
  if (!hash) {
    const ask = (name: string) => url.searchParams.get(name) ?? "";
    const after = Number(ask("after"));
    const now = Date.now();
    const [found, unread] = await Promise.all([
      after
        ? matchesAfter(env.DB, player.id, after).then((matches) => ({
            matches,
          }))
        : matchesOf(env.DB, player.id, {
            before: ask("before") || "9",
            from: ask("from"),
            tank: ask("tank"),
            most: Math.min(
              everything,
              Math.max(1, Number(ask("most")) || pageSize),
            ),
          }),
      unreadOf(
        env.DB,
        [...sendersNamed(env.PEOPLE, player.name), senderOfAccount(id)],
        now,
      ),
    ]);
    const body = { name: player.name, now, ...found, unread };
    return Response.json(body, { headers: base });
  }
  const at = Number(url.searchParams.get("at")) || 0;
  const sender = await senderOf(env.DB, player.id, hash, at);
  const report =
    sender && (await env.REPORTS.get(sender + "/" + hash, "stream"));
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
