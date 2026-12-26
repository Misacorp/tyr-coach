# The app inside Discord

The same app runs on the web and inside Discord, from one server and one database. This page says how, and what is not tried yet. State: 26 December 2026.

## What there is

| Part | Where | State |
| --- | --- | --- |
| Sign in from inside Discord | `platform/cloudflare/activity.ts` and `viewer.ts` | Built and tested with a stand-in for Discord. Answers nothing unless `ACTIVITY` is `on` |
| The page's half of that | `src/activity.ts`, `src/main.tsx` | Built and tested in a frame, with Discord played by the test |
| Matches, reports, insights | The same as on the web | Nothing to do |
| A layout for a small window | [Design](design.md) | Done, made for a Discord panel |

It works like the web page: Discord says which account this is, and the same link between account and player decides which matches appear. Matches are [public among their players](hosting.md#everybodys-matches-together), so the page asks for no server, channel or list of friends. What differs:

- **Another cookie.** The frame belongs to Discord's site, so a strict cookie does not work there. `__Host-activity` is `SameSite=None; Partitioned`, which means it exists only inside Discord. The web page keeps its strict one.
- **Changes are accepted from two places**: our own address, and `https://<application id>.discordsays.com`. No other site can use the cookie to change something.
- **The code from Discord is bound to the page that asked** (PKCE), works once, and the token is forgotten at once.

## What is left

The numbers and rules come from Discord's documents and were not tried here.

The owner had the Activity switched on on 26 December 2026. To stop it, set `ACTIVITY` to `off` in `wrangler.jsonc` and deploy. The web page goes on without a change, and the app in Discord then says that signing in failed.

Two things differ from the first plan:

- **No package from Discord.** `@discord/embedded-app-sdk` 2.5.0 was installed on 26 December 2026 and removed again. It needs a version of `zod` with a [known weakness](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5) rated high and without a fix, and our weekly check refuses those. The app needs one greeting and one question from it, so `src/activity.ts` sends these itself. They were compared with what the package sends. If the app ever needs more of Discord, such as who else is there, look at the package again.
- **Our `frame-ancestors 'none'` stays** in `public/_headers`. On 26 December 2026 Discord's proxy answered with its own `Content-Security-Policy` in place of ours, so ours does not stop the frame, and other sites still cannot frame the web page. Change it only if the frame stays empty.

Links to other sites would need Discord's `OPEN_EXTERNAL_LINK`. The app has none today. Inside Discord it has no **Sign out**, because Discord would sign the same person in again.

By the owner, in the [Developer Portal](https://discord.com/developers/applications), in the application **Misacorp Inc.** Steps 1 to 3 are done. On 26 December 2026 Discord's public answer about the application showed both kinds of installation and the Activity flag, and `https://<application id>.discordsays.com/` showed Tyr Coach:

1. Installation: allow **User Install** and **Guild Install**.
2. Activities, URL Mappings: `/` leads to `tyr-coach.misacorp.dev`. This does not tie the bot to Tyr, see [below](#one-name-for-several-apps).
3. Activities, Settings: enable Activities. Discord then makes the Launch command.
4. In Discord: Settings, Advanced, Developer Mode. Then start it in a voice channel of a small server.
5. Friends: add them as App Testers, at most 50. Until Discord verifies the application, it only starts in servers with fewer than 25 members.

Seen on the live address on 26 December 2026, without a Discord client: the proxy hands over the page and its pictures, keeps the `Origin` header, and the server refuses made-up codes and other sites.

Try these on the real thing, because a test here cannot:

- Discord's proxy keeps the cookie. If not, signing in fails and shows nothing private.
- Discord sends requests for many people from few internet addresses. The limit of 60 sign-ins a minute for one address may then be shared.
- Reloading the frame may hang while it waits for Discord.
- The page has no microphone there, so [speaking](voice.md) stays on the web page.

### One name for several apps

**Misacorp Inc.** is a bot for general use, and Tyr Coach is only its first app with a page. Discord gives each application one Activity, and `/` is the page that opens first. So:

| When | `/` leads to |
| --- | --- |
| Now, with one app | `tyr-coach.misacorp.dev` |
| With a second app | A small page that asks which one. Each app then gets its own path in URL Mappings, such as `/tyr` |

Changing that is one line in the portal. Commands, sign-in and everything else of the bot have nothing to do with this mapping. The app then also has to work below a path, which it does not yet: its addresses begin with `/`.

## A shared room, later

Watching one replay together needs more than reading matches: who is in the room, and who moves the playhead. [The check for that](../platform/discord/launcher.ts) exists and runs only in tests. It lets in only people who are in that Activity at that moment, by asking Discord with a bot token. The sections below are the plan from before the web page, for such a room. Where they say that matches are private, the owner has decided otherwise since.

## One launch for several hobbies

Start with one Discord application under a neutral name. It is called **Misacorp Inc.** Map its root path to a Cloudflare Worker serving the React and TypeScript client. Keep Discord's default Launch command. Open Tyr directly while it is the only module. Add an in-app picker when a second tool exists. Friends joining an existing session should land in its selected module. [Discord explains how Launch and the embedded browser work](https://docs.discord.com/developers/activities/how-activities-work).

| Decision | Consequence |
| --- | --- |
| Share one launch, identity check and production deployment | One set of Discord credentials and tester invitations. Everyone sees the umbrella name and icon. |
| Register trusted modules in source code | Each gets an explicit route, permissions and storage. No arbitrary remote scripts or user-supplied targets. Shared browser code has a common trust boundary. |
| Keep existing Activities independent | Creatures and Behemoth Road retain their identities. A future module needing separate branding, permissions or untrusted code should use a separate app. |

Use one Worker initially. Keep credentials inside its authentication code. If a module later needs independent deployments, move its backend to a private Worker reached through a [Cloudflare service binding](https://developers.cloudflare.com/workers/runtime-apis/bindings/service-bindings/). Pass verified user and room context explicitly. Strip caller-supplied identity headers. This isolates server credentials, while the shared browser origin still requires trusted client code.

**Check the server size first.** [Discord's guide for unverified Activities](https://support-dev.discord.com/hc/en-us/articles/21204493235991-How-Can-Users-Discover-and-Play-My-Activity) documents a launch limit of fewer than 25 server members. Invite friends as App Testers, have them accept the email and enable Developer Mode to find the Activity. Avoid granting developer access. For a larger server, try a separate small server or assess verification before relying on launch there. A production deployment and Discord verification are separate decisions.

## Suggest a squad locally

Use the replay's structured PlayerClan field independently of display names. Let the host choose a clan and team locally. Prefer a confirmed player's nonempty, nonzero shared party identifier for the actual group when available. Otherwise suggest same-team clan matches and label the selection as inferred. A missing tag is unknown. Allow adding guests, removing clanmates and correcting the group in one step. Prompt when party and clan disagree. Keep the two concepts separate from Activity attendance and account verification.

Only share the accepted per-match slot aliases. Keep clan, party and Steam identifiers out of reports, Git and logs. Test with synthetic cases covering hidden display tags, opposing clanmates, missing fields, multiple parties in one clan and guests.

## Who gets to see a match?

1. The client starts the [Embedded App SDK](https://docs.discord.com/developers/developer-tools/embedded-app-sdk). Request only the [OAuth2 identify scope](https://docs.discord.com/developers/topics/oauth2) for the initial flow. Bind the authorization code exchange to single-use session state. The Worker exchanges the code and retrieves the current user from Discord. Keep the client secret and bot token on the server. Keep any token needed for SDK authentication in memory only.
2. Before granting access, look up the instance using the bot token. Check application, server, channel, connected user and a configured private group allowlist. Reject missing or mismatched values. Bind a short-lived session to the verified user, group, instance and module. Recheck membership for each server request. Deny access if verification fails. [Discord's session verification guide](https://docs.discord.com/developers/activities/development-guides/multiplayer-experience) also describes beta proxy authentication. Defer that option until tested.
3. Display people who joined the Activity via the SDK participant list and update events. A person in voice may never open the Activity. The client list is for display only.
4. The host sees the original roster locally. Friends select their tank and team slot, with host confirmation if ambiguous. Prevent duplicate claims with a unique database constraint. Label this as a group-confirmed association. [Tyr supports Discord account linking](https://www.playtyr.com/dev-blog/717919626870130090), but no documented way for an unrelated Discord application to read that link was found. Never join accounts on nickname alone. Offer remembered links only after validating a stable replay identifier and obtaining consent. Allow unlinking and correcting mistaken claims.
5. The shared room shows the match map and anonymous events. Personal coaching is visible only to the confirmed player until shared. Keep group history separate from the current instance. Require an explicit action to bring an older match into another session. Filter data on the server before returning it.

## From file to room

- **Uploads, requested on 24 December 2026.** The owner wants players to upload raw replays from Windows. That replaces the rule below to keep raw files off the server, once the conditions in [uploader.md](uploader.md) are met. Until then the receiver runs on the owner's computer. A hosted part runs on Cloudflare and AWS since 25 December 2026, for the owner only, see [hosting.md](hosting.md).
- **Local first.** The host selects a finished replay on the computer running the decoder. A local command prepares a compact report for manual import in the Activity. Keep raw replays, player names and account identifiers off the Worker, until the owner's request in [hosting.md](hosting.md) replaces this. Test rooms with synthetic reports first. Keep personal use private and revisit Stoke’s terms before widening access. If the embedded file picker is unreliable, pair a local uploader using a short-lived, single-use grant scoped to one room and one report.
- **Import.** Accept only authenticated host submissions. Validate origin, request token, size, schema version, finite coordinates, time bounds, counts and team references. Rate-limit imports. Reject active content and unknown fields. Treat reports as untrusted claims. Avoid logging payloads or credentials. Use a group-scoped match key for idempotent retries. Store decoder, map and rule versions with every result.
- **Storage.** Start with Cloudflare D1 tables for groups, matches, roster slots, claims, derived events, evidence and rule results. Partition by group and module. Split large tracks into bounded pieces below [D1 row limits](https://developers.cloudflare.com/d1/platform/limits/). Publish only complete imports. Start with a proposed 30-day expiry for shared reports, immediate deletion on host request and removal of derived contributions on deletion. Keep long-term map statistics local initially. Aggregate across both teams without tracking opponents by name.
- **Refresh.** Check the room revision at most every 30 seconds while visible, with manual refresh, jitter and backoff. Stop while hidden or idle. Fetch a changed report once. Keep each viewer's timeline independent unless they opt to follow the host. Add a real-time coordinator only if synchronized playback proves useful.
- **Exit tests.** Two friends see one imported match after a retry. Each sees only their own private advice. A third person in another room cannot fetch it by guessing the match key. Departed users lose access. A malformed import leaves the prior match intact. Deleting a report removes its evidence and invalidates cached views.

## One production pipeline

Both [Creatures](https://github.com/Misacorp/creatures/blob/main/.github/workflows/deploy.yml) and [Behemoth Road](https://github.com/Misacorp/behemoth-road/blob/main/.github/workflows/deploy.yml) guard the deployment target, serialize production pushes to main and check the deployed commit. Their manual staging paths are unnecessary here. Creatures registers feedback and Behemoth Road configures a custom Launch endpoint. Retaining Discord's default Launch removes both tasks for the first release.

1. Run the same repository checks locally and in GitHub Actions on pull requests and pushes to main. Build from the lockfile with pinned actions and read-only repository permissions. Keep validation jobs free of production credentials. Test authentication failures, room isolation, report validation and the client build against synthetic data.
2. Restrict main against deletion and force pushes. Prefer short branches merged promptly with required checks where supported. Direct pushes can only be checked remotely after they land. In either case, require all checks for that exact commit to succeed before deployment.
3. Add a dependent job restricted to push events on refs/heads/main. Use one [GitHub production environment](https://docs.github.com/en/actions/concepts/workflows-and-actions/deployment-environments) restricted to main where supported. Use one production concurrency group, avoid cancelling running migrations and skip superseded commits. Deploy the checked artifact with a restricted Cloudflare token available only to deployment steps. Keep Discord runtime secrets configured once in the Worker. Never expose them to frontend builds.
4. Apply backward-compatible migrations, deploy with an explicit production target, verify the expected commit on a minimal health endpoint and check that unauthenticated room reads fail. If verification fails, halt promotion, restore the previous compatible Worker version and retain additive schema changes. Practice rollback before inviting friends.
5. Local tests use simulated Discord sessions entirely outside production bundles. No preview or staging deployment. If needed later, add a separate [Wrangler environment](https://developers.cloudflare.com/workers/wrangler/environments/) with explicit bindings, database, credentials, Discord mapping and release policy. Never redirect the live app to a development tunnel.

## Free-tier budget for approval

Keep existing apps independent. Treat account capacity as shared. [Workers limits](https://developers.cloudflare.com/workers/platform/limits/) allow 100,000 requests per day on Free. [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/) lists 5 million rows read and 100,000 rows written per day. [D1 limits](https://developers.cloudflare.com/d1/platform/limits/) include 500 MB per database and 5 GB per account. These are service limits, not capacity reserved for this app.

For eight friends with four hours of visible sessions, a 30-second check means 3,840 scheduled requests per day. Target one indexed row read per revision lookup plus authentication work. Fetch each report once per viewer. For 20 matches daily, allow up to 100 written rows per match including indexes, or 2,000 writes, plus expiry and session overhead. Target 250 KB per shared match, or 150 MB over 30 days before indexes and overhead. These are estimates to validate, not measured usage.

Decode and aggregate locally. Keep playback, hover, selection and layer changes in memory. Never write a row per frame or synchronize every scrub. Bound retention by bytes and age. Measure actual Worker CPU, all requests including access checks, D1 rows read and written, and storage under a simulated group session before launch. Include imports, retries, expiry and other hobby apps. Check query plans and D1 response metadata. Start with app budgets of 10,000 requests, 100,000 rows read, 10,000 rows written daily and 300 MB stored, reduced if account headroom is smaller. At 80% of a budget switch to manual refresh and defer background work. At capacity refuse new shared imports and preserve local viewing. No automatic paid upgrade. On quota errors stop retries and explain local mode.
