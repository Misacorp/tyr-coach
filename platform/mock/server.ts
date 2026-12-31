// The app with somebody signed in, on this computer only: the real code of the
// server, a database in memory and made-up matches. Nothing goes to Discord or
// anywhere else, and no key is needed. See docs/mock.md.
import { readFileSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { join } from "node:path";
import { Readable } from "node:stream";
import { gzipSync } from "node:zlib";
import { createServer, preview, type Plugin } from "vite";
import { briefOf } from "../../src/brief.ts";
import { seenBy } from "../../src/merge.ts";
import { parseReports, type Report } from "../../src/report.ts";
import { type Env, hosted } from "../cloudflare/hosted.ts";
import { link, remember } from "../cloudflare/pool.ts";
import { fakeDatabase } from "../shared/fakes.ts";
import { hashOf } from "../shared/key.ts";
import { sha256 } from "../shared/replay.ts";
import { madeUp } from "./matches.ts";

const root = join(import.meta.dirname, "../..");
/** Whom one can be. Each sign-in is a new account, so that two tests at the
 * same time never see what the other one wrote. */
const people = {
  ada: "Ada has many matches",
  bea: "Bea has two matches and an unreadable replay",
  cleo: "Cleo has none yet",
  new: "Somebody new, who still has to say which player this is",
};
type Who = keyof typeof people;
const isWho = (name: string | null): name is Who =>
  name !== null && Object.hasOwn(people, name);

/** The server's own code, with everything around it made up. */
export async function mockServer(now: Date, real?: Report[]) {
  const { DB } = fakeDatabase();
  const reports = new Map<string, Report>();
  const accounts = new Map<string, string>();
  const accountOf = (name: string) => {
    if (!accounts.has(name))
      accounts.set(name, "7656119" + String(1e9 + accounts.size));
    return accounts.get(name)!;
  };
  async function add(person: string, m: Report) {
    const hash = await sha256(new TextEncoder().encode(person + m.played));
    reports.set(person + "/" + hash, m);
    const { host } = m.squadSuggestion;
    const ours = m.players.find((p) => p.id === host)!.team;
    const seats = m.players.map(({ id, team }) => ({
      account: accountOf(m.roster![id].name),
      name: m.roster![id].name,
      id,
      own: team === ours ? (1 as const) : (0 as const),
      brief: JSON.stringify({ ...briefOf(seenBy(m, id)), own: id === host }),
    }));
    const at = Date.parse(m.played + "Z") + 5 * 60_000;
    const size = JSON.stringify(m).length;
    await remember(DB, { game: m.game?.id, seats }, { person, hash, at, size });
  }
  const lists: Partial<Record<Who, Report[]>> = {
    ada: real ?? madeUp("Ada", now, 126),
    bea: madeUp("Bea", now, 2),
  };
  // As they were played, so that names and times end up as they would.
  for (const [who, list] of Object.entries(lists))
    for (const m of [...list].reverse()) if (m.played) await add(who, m);
  await DB.prepare(
    "INSERT INTO players (account, name, fold, seen) VALUES (?, 'Cleo', 'cleo', 0)",
  )
    .bind(accountOf("Cleo"))
    .all();
  await DB.prepare(
    "INSERT INTO replays (person, hash, state, at) VALUES ('bea', 'x', 'unreadable', ?)",
  )
    .bind(Date.now() - 3600_000)
    .all();
  await DB.prepare("INSERT INTO joining (code) VALUES (?)")
    .bind(await hashOf("made-up-code"))
    .all();
  const [first] = lists.ada!;
  const names = {
    ada: first.roster![first.squadSuggestion.host].name,
    bea: "Bea",
    cleo: "Cleo",
  };

  const enough = { limit: async () => ({ success: true }) };
  const env: Env = {
    DB,
    REPORTS: {
      get: async (key) => {
        const m = reports.get(key);
        if (!m) return null;
        const text = JSON.stringify({ version: 2, matches: [m] });
        return new Blob([gzipSync(text)]).stream();
      },
      put: async () => {},
      delete: async () => {},
    },
    PACE: enough,
    BROWSE: enough,
    PEOPLE: JSON.stringify({ bea: { key: "x", player: names.bea } }),
    STORAGE: "https://storage.invalid",
    STORAGE_REGION: "x",
    STORAGE_KEY: "x",
    STORAGE_SECRET: "x",
    DISCORD_ID: "1",
    ACTIVITY: "on",
    DISCORD_SECRET: "x",
    SESSION: "0".repeat(64),
  };
  let visits = 0;
  /** Discord, where the code is simply who somebody wants to be. */
  const discord = (async (url: string, init: RequestInit = {}) => {
    if (url.endsWith("/oauth2/token"))
      return Response.json({
        access_token: (init.body as URLSearchParams).get("code"),
      });
    const who = new Headers(init.headers).get("authorization")!.slice(7);
    if (!isWho(who)) return Response.json({}, { status: 401 });
    const id = String(1e17 + ++visits * 1000);
    if (who !== "new") {
      const row = await DB.prepare("SELECT id FROM players WHERE account = ?")
        .bind(accountOf(names[who]))
        .first<{ id: number }>();
      await link(DB, id, row!.id);
    }
    return Response.json({ id });
  }) as typeof fetch;

  /** Instead of the page where Discord asks whether that is all right. */
  function choose(state: string) {
    const to = (who: string) =>
      "/signed-in?" + new URLSearchParams({ code: who, state });
    const list = Object.entries(people).map(
      ([who, text]) =>
        `<li><a href="${to(who).replace("&", "&amp;")}">${text}</a></li>`,
    );
    return new Response(
      `<!doctype html><title>Made-up sign-in</title><h1>Who are you today?</h1><ul>${list.join("")}</ul>`,
      { headers: { "content-type": "text/html" } },
    );
  }
  return async function answer(request: Request) {
    const url = new URL(request.url);
    if (url.pathname === "/made-up-discord")
      return choose(url.searchParams.get("state") ?? "");
    const found = await hosted(request, env, discord);
    if (url.pathname !== "/sign-in") return found;
    const state =
      new URL(found.headers.get("location")!).searchParams.get("state") ?? "";
    // A test says at once who it is: /sign-in?as=ada
    const as = url.searchParams.get("as");
    const headers = new Headers(found.headers);
    headers.set(
      "location",
      (isWho(as) ? "/signed-in?code=" + as + "&" : "/made-up-discord?") +
        new URLSearchParams({ state }),
    );
    return new Response(null, { status: 302, headers });
  };
}

const ours =
  /^\/(sign-in|signed-in|sign-out|activity|made-up-discord|players|player|mine|insights|uploads|replays)(\/|\?|$)/;
/** Between Vite, which has the files of the app, and the code above. */
function plugin(answer: (request: Request) => Promise<Response>): Plugin {
  // What Cloudflare adds to each file. Without a certificate, not all of it.
  const rules = readFileSync(join(root, "public/_headers"), "utf8")
    .split("\n/")[0]
    .matchAll(/^ {2}([\w-]+): (.*)$/gm);
  const extra = [...rules].filter(([, name]) => !/^strict-tr/i.test(name));
  async function handle(from: IncomingMessage, to: ServerResponse) {
    const headers = new Headers();
    for (const [name, value] of Object.entries(from.headers))
      if (typeof value === "string") headers.set(name, value);
    // The server wants https, which Cloudflare has in front of it.
    const origin = headers.get("origin");
    if (origin) headers.set("origin", origin.replace("http:", "https:"));
    // Browsers keep such cookies only over https.
    // A test that plays Discord's address has them, and says which it is.
    const played = headers.get("x-played-host");
    const cookies = headers.get("cookie")?.replaceAll("made-up-", "__Host-");
    if (cookies) headers.set("cookie", cookies);
    const body = /^(PUT|POST)$/.test(from.method!)
      ? Readable.toWeb(from)
      : undefined;
    const found = await answer(
      new Request("https://" + (played ?? from.headers.host) + from.url, {
        method: from.method,
        headers,
        body,
        duplex: "half",
      } as RequestInit),
    );
    for (const [name, value] of found.headers)
      if (name !== "set-cookie") to.setHeader(name, value);
    to.setHeader(
      "set-cookie",
      found.headers
        .getSetCookie()
        .map((line) =>
          played
            ? line
            : line.replace("__Host-", "made-up-").replace("; Secure", ""),
        ),
    );
    to.statusCode = found.status;
    to.end(Buffer.from(await found.arrayBuffer()));
  }
  type Use = (
    from: IncomingMessage,
    to: ServerResponse,
    next: (error?: unknown) => void,
  ) => void;
  const use =
    (built: boolean): Use =>
    (from, to, next) => {
      if (ours.test(from.url!)) return void handle(from, to).catch(next);
      if (built) for (const [, name, value] of extra) to.setHeader(name, value);
      next();
    };
  return {
    name: "made-up-server",
    configureServer: (vite) => void vite.middlewares.use(use(false)),
    configurePreviewServer: (vite) => void vite.middlewares.use(use(true)),
  };
}

if (import.meta.main) {
  const options = process.argv.slice(2);
  const file = options.find((x) => !x.startsWith("--"));
  const real = file && parseReports(readFileSync(file, "utf8"));
  // Tests stop the clock. Then "this week" is the same week every day.
  const now = process.env.NOW ? new Date(process.env.NOW) : new Date();
  const setup = {
    root,
    plugins: [plugin(await mockServer(now, real || undefined))],
  };
  // Nobody else on the network may look, above all at real matches.
  const place = {
    host: "127.0.0.1",
    port: Number(process.env.PORT ?? 5190),
    strictPort: true,
  };
  const server = options.includes("--built")
    ? await preview({ ...setup, preview: place })
    : await (await createServer({ ...setup, server: place })).listen();
  server.printUrls();
}
