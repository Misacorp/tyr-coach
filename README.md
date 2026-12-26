# Tyr Coach

A private post-match review tool for friends. Pick one decision worth discussing, see what the player knew and agree on something to try next round. No model calls, subscription to a coaching service or live game integration.

## What runs today

The main page is **Home**: how your newest match ended, at most one thing to try and one to repeat, and the damage you dealt against the damage you took, next to what is usual for you in that tank. The damage you dealt comes from the scoreboard when the recording reached it, because recordings miss some hits. When the recording stopped before the scoreboard, the result is unknown and the page says so. Beside them a small map plays the moment behind the chosen tip in a loop, at double speed. Choose the other tip, or its window on the timeline, to watch that one. Click the map or press space to pause. From five matches in the same tank on, the page also shows how often the thing to try came up before. Only earlier matches in the same tank count. **View full replay** opens the full replay at that moment. The logo and **Home** lead back to the newest match. The menu also holds **Recent matches**, **Patterns** and **Open replay** on every page. It folds to icons and remembers that. Over the replay it always starts folded and opens on top, so the map keeps its size.

Drag a finished `.replay` file into the window, or several at once. A file that cannot be read does not stop the others. A worker inside the browser reads it, so nothing is uploaded. The first time it asks which player you are. New matches can also arrive from a Windows PC on their own. See [uploading replays](docs/uploader.md).

**Filter** on Recent matches and Patterns keeps only one tank, one map, or the matches of today, this week or this month. **Patterns** looks at all matches. Five graphs each answer one question: what your matches cost and bring, at which range you lose, which opponents beat you, how early you fall and which side of your tank holds. The answer stands above its graph, once there are enough matches. Point at the icon beside a name for what the graph counts, and at a match for its numbers. Press a match to open it. [How they count](docs/replays.md#patterns).

Opened matches stay in the browser, compressed, and are there again after a reload. The latest 100 are kept. **Forget all matches** at the end of Recent matches removes them. A browser can also clear them itself when its disk is full, in private windows, or in Safari after a week without a visit. The replay files are the only lasting copy.

Every page has an address behind the `#`: `#/` for the last match, `#/match/3`, `#/match/3/replay?t=141`, `#/matches?since=week` and `#/patterns?tank=Helio&map=Ravine`. Back and forward return to the filter, the scroll position and the replay time that were left, and links open in new tabs. A dropped replay is gone after a reload, so its address then leads to the last match and says so.

It shows a fictional match by default. **Open replay** also takes a report made by the [batch converter](docs/replays.md). Or let the [watcher](docs/replays.md#feedback-on-every-new-match) do everything. In the replay, the square map takes the full window height, with the teams beside it and one playback bar below. It is built for a small desktop window such as a Discord panel. Narrower windows put both teams on one side. Shells and damage numbers appear as they happen. A faded tank is not spotted. A grey tank with a cross is destroyed. The bright part of an outline is the health left. Click a tank on the map or in a list to see its exchanges around the playhead. This tank is on the left and the other one on the right. The arrow points at the tank that was hit. Hover for names, distance and time. Exchanges below the green line are still to come. Click an exchange to jump to it and see only its two tanks, its shell and its angle. Click it again, press Escape or press anywhere else to see everything again. When the playhead is already there, pointing at the row is enough. Yellow icons are broken modules, in the lists and beside the tank on the map until they are repaired. A yellow rail marks the exchanges while the tank was spotted, with start and end time. A crossed eye marks a shot that kept the tank hidden, a yellow eye the shot that gave it away, a shield a blocked shell. A match opens on your own tank with a short summary: the angle of every shell, the totals, and at most one thing to repeat and one to try, each with the moment to watch. The list under it holds every exchange and every spotted period, and follows the playhead. A hammer marks a ram, a bomb a Glom charge. Point at a tank on the map to read its name and, in words, that it is unspotted or which module is broken. A shell that cost no health says Blocked, or names the module it broke. Space plays and pauses, whatever has the focus. Zoom the map to 2× or 4×, then drag it or follow the selected tank. **Good and bad ground** is one switch. It colors where our team dealt or took more damage in every loaded match on this map. Click empty map to clear the selection. Drag anywhere on the timeline to scrub.

For a portable single file, run `npm run private -- /absolute/path/to/Review.tyr.json`. This writes Tyr Coach.html next to the report without overwriting existing files. It contains match data and should stay private. It opens offline without a server. Real recordings and derived files never belong under the project root. The same app runs online, with matches from the server: [the hosted part](docs/hosting.md). There, players can also write what they know about a tank or a map and whether a tip fits. The same app also runs [inside Discord](docs/platform.md), as an Activity.

Use Node 24.12+, npm and Gitleaks. Follow [security setup](SECURITY.md) for a new clone. Run `npm ci --ignore-scripts`, `npm run verify`, then `npm run dev`. To see the app as somebody signed in, run `npm run mock`, with [made-up players and matches](docs/mock.md). Use `npm run generate` after token or shared API changes. The [catalog](docs/catalog.md) and [role reference](docs/tokens.md) are generated.

Run `npm run browser` after building. macOS uses installed Chrome. On Linux install Chromium via Playwright. For visual comparisons use `TYR_VISUAL_COMPARE=1 npm run browser -- --update-snapshots=missing` on a reviewed reference, then `TYR_VISUAL_COMPARE=1 npm run browser` with the same browser and fonts after the change. Review differences manually. Only use fictional input for baselines.

## Product choices

[Scope.gg](https://scope.gg/guides/cs2-stats-match-analysis/) ties an event timeline to a 2D replay. [WOTInspector](https://wotinspector.com/en/mods/heatmaps/) separates map layers by the question a player asks. [Tyr Tools](https://tyr.tools/) describes the limits of reconstructing individual matches from leaderboard movements. Use completed matches and let each observation lead back to its moment.

Owner feedback, 23 December 2026:

- Every element must answer a question a player has while reviewing. Remove it otherwise.
- The tank matters more than the player's name. Show it first.
- Prefer sight lines to distance. Distance is a stand-in until lines of fire can be measured.
- Never fill gaps in a recording with a guess, even a labelled one.
- Revisit chases of weak opponents when about 50 recordings are available. See docs/replays.md.
- Start with few controls. Add a switch only when players ask for it.
- Do not blame the last tanks of a losing team.
- Square corners, contour lines, five graphs with one story each, and more choices since: [design direction](docs/design.md).
- Leave squads out until every squad in a match can be shown reliably. Party data exists only in recordings with a final scoreboard.

| Direction | First question | Tradeoff |
| --- | --- | --- |
| Moment | What could I try next time? | Fast between games. One player gets most of the space. |
| Atlas | Does this crossing keep coming up? | Best after several matches. Weak evidence early on. |
| Squad | When did we split? | Fits voice discussion. More demanding in a narrow panel. |

The [approved frontend plan](docs/frontend-plan.md) supersedes the three design studies. Start with group loss review, one interactive board and optional layers. Use a single timeline and reveal individual detail on selection. Preserve the existing screens as visual references only. The owner approved the frontend plan. The first local screen is in place.

## Delivery plan

Next up: collect proven lines of fire across matches as the first sight-line evidence, then use them in place of the 200 m rule. The private Discord room (step 4) follows.

| Step | Work and completion check |
| --- | --- |
| 1. Local foundation, implemented | Git hooks, read-only GitHub checks, offline adapter, synthetic rule tests and three previews. Hosted checks await a remote. |
| 2. Agree on the review flow | The owner approved the plan. Desktop, panel and mobile layouts are covered by browser tests. Review the first board with the owner. |
| 3. Connect the local pipeline | The batch converter, validated local import and file picker are in place. Each recording is read in a thread with its own limits. On the first personal replays check at least three deaths, two spawn points and the scoreboard against playback. Reject partial data per feature. Record build and decoder revision. Fix incompatibilities when observed. |
| 4. Build the private room | Use synthetic reports first. Implement the [Discord and Cloudflare design](docs/platform.md). Test two accounts, duplicate uploads, disputed claims, leaving, deletion and a second isolated room. |
| 5. Add evidence across matches | Map pictures and per-hit damage are in place. Enable death and exposure layers per calibrated map. Add long-term opt-in player history, anonymous aggregates for both teams and rule review. Only ship damage layers with validated sources. |
| 6. Release to friends | Private GitHub repository, main protections, hosted verification, deployment from one approved main revision, health check and rollback drill. One production target. Invite testers only after access and retention tests pass. |

Workstreams remain separate for replay correctness, coaching and interface design, platform identity, and release security. Each change gets a second review against its acceptance cases. Keep an individual commit small enough to revert.

## User stories and acceptance checks

| As a… | I want to… | I know it works when… |
| --- | --- | --- |
| Host | Drop one completed replay locally | I can inspect the sanitized report, share once and retry without adding a duplicate. Raw files stay on my computer, or go only where I set the uploader to send them. |
| Friend | Join from Discord and confirm my slot | My private report opens for my tank. Ambiguous choices need confirmation, and I can unlink. |
| Player | Revisit a decision | A click rewinds to the lead-up and shows only known evidence, a timestamp and one possible next move. |
| Squad member | Follow the host or explore alone | I can jump to the same moment without moving everyone else's playhead. |
| Map learner | Compare openings on both sides | I can filter by map revision, spawn, phase and role and see counts, exposure and missing coverage. |
| Returning player | Find repeated habits | I see affected matches out of comparable opportunities with examples, counterexamples and dismiss controls. |
| Player | Understand damage | The map distinguishes where health fell from where shots originated. Unsupported layers explain what is missing. |
| Host | Remove a match | The room, history and future aggregates lose its contribution. Another group cannot retrieve it. |
| Rule author | Turn a shared example into a check | A minimal anonymized example and a counterexample become regression tests. Changing a rule produces a new version. |
| Hobby developer | Add a second trusted app | It gets a separate route and data scope under the existing launcher without copying Discord secrets. |

## Coaching logic

Keep three kinds of evidence separate.

1. **At the time.** Use only the subject's team and samples at or before the timestamp. A missing living teammate suppresses spacing advice. The prototype samples once a second, accepts positions up to one second old and marks a gap over 100 metres lasting eight seconds. This describes separation. It cannot establish line of sight, intent or a tactical error. Tune thresholds by role, speed and map. Exclude intentional scouting and last-survivor cases where evidence allows.
2. **Before this match.** Count distinct prior matches with reliable coverage of a location and time window. Match map revision, mode, spawn side and phase. Account for differing visibility. The prototype requires 20 known observations. Example wording for hypothetical data is “Opponents used this bush in 7 of 24 comparable openings. Check the approach before crossing.” Suppress estimates with biased or unknown coverage. Calibrate thresholds on later held-out matches.
3. **Afterwards.** Show outcomes separately. Never let a hidden enemy, a later death or a future match change a decision judgment. Apply the same rules to every recorded player from their team's perspective where coverage allows. Keep opponents as per-match aliases. Avoid persistent dossiers.

For recurrence, start with five or more eligible games, three or more hits and at least half the opportunities. Count a match once. Show the denominator. Private exports carry the match time, and the watcher uses it to count a match once. A shared room still needs a verified group-scoped key. Track version and evidence with each result. A repeated event is a review candidate until context supports a recommendation.

For maps, store world coordinates in metres and calibrate orientation, origin and scale against independent landmarks per revision. Begin on a neutral grid. Count deaths with known positions in fixed cells. Divide by observed tank-minutes in the same cells before comparing risk. Avoid interpolating across missing spans, teleports or deaths. Keep smoothing visual only. Show sample size and suppress thin cells. Sum measured health decreases separately from healing. Require reliable actor attribution for outgoing damage. Never place scoreboard totals at death points. See [decoder constraints](docs/replays.md).

To add a rule, bring a minimal anonymized incident to chat, identify what the player knew, find a similar successful play, define conditions and exclusions, and test on unseen matches. Record false positives and retire weak rules. Keep this manual review outside the app.

## Permission check

[Stoke's agreement, sections 1 and 4](https://store.steampowered.com//eula/2445260_eula_0) broadly restricts reuse and storage of game content, scraping and reverse engineering. [Replay settings](https://www.playtyr.com/dev-blog/708904182867823583) support saving files. I found no explicit authorization for third-party decoding or private shared analytics. The decoder's software license cannot settle those questions. The owner intends private use and defers contacting Stoke until broader sharing is considered. Private use does not resolve this uncertainty. No game memory access, network interception, automated play, live overlays or redistribution of maps.

Draft for Stoke Games, unsent

> May I use a community decoder on my own completed Tyr replay files for private, noncommercial post-match coaching? The tool would run locally after a match. Could I share a derived timeline and anonymized position and death statistics from both teams in a private Discord Activity with the friends I played with, and keep aggregate statistics across games? No raw files or game art would be shared. Are there specific restrictions, an approved export or a supported way to verify a consenting player's Discord link?
