# Tyr Coach

A private post-match review tool for friends. Pick one decision worth discussing, see what the player knew and agree on something to try next round. No model calls, subscription to a coaching service or live game integration.

## What runs today

The React board opens a fictional match by default. Choose **Open report** to read a local Review.tyr.json produced by the [batch converter](docs/replays.md). Select a tank or use the roster picker to inspect it. Squad edits last until reload or the next import. The opening comparison uses replay seconds 60–90. Time spent over 100 metres from every living ally excludes seconds without fresh positions for all living allies. No terrain, cover or sight lines are inferred. Times include any recorded setup.

For a portable single file, run `npm run private -- /absolute/path/to/Review.tyr.json`. This writes After Action.html next to the report without overwriting existing files. It contains match data and should stay private. It opens offline without a server. Real recordings and derived files never belong under the project root. Discord and Cloudflare are still planned.

Use Node 24.12+, npm, Python 3.10+ and Gitleaks. Follow [security setup](SECURITY.md) for a new clone. Run `npm ci --ignore-scripts`, `npm run verify`, then `npm run dev`. Use `npm run generate` after token or shared API changes. The [catalog](docs/catalog.md) and [role reference](docs/tokens.md) are generated.

Run `npm run browser` after building. macOS uses installed Chrome. On Linux install Chromium via Playwright. For visual comparisons use `TYR_VISUAL_COMPARE=1 npm run browser -- --update-snapshots=missing` on a reviewed reference, then `TYR_VISUAL_COMPARE=1 npm run browser` with the same browser and fonts after the change. Review differences manually. Only use fictional input for baselines.

## Product choices

[Scope.gg](https://scope.gg/guides/cs2-stats-match-analysis/) ties an event timeline to a 2D replay. [WOTInspector](https://wotinspector.com/en/mods/heatmaps/) separates map layers by the question a player asks. [Tyr Tools](https://tyr.tools/) describes the limits of reconstructing individual matches from leaderboard movements. Use completed matches and let each observation lead back to its moment.

| Direction | First question | Tradeoff |
| --- | --- | --- |
| Moment | What could I try next time? | Fast between games. One player gets most of the space. |
| Atlas | Does this crossing keep coming up? | Best after several matches. Weak evidence early on. |
| Squad | When did we split? | Fits voice discussion. More demanding in a narrow panel. |

The [approved frontend plan](docs/frontend-plan.md) supersedes the three design studies. Start with group loss review, one interactive board and optional layers. Use a single timeline and reveal individual detail on selection. Preserve the existing screens as visual references only. The owner approved the frontend plan. The first local screen is in place.

## Delivery plan

| Step | Work and completion check |
| --- | --- |
| 1. Local foundation, implemented | Git hooks, read-only GitHub checks, offline adapter, synthetic rule tests and three previews. Hosted checks await a remote. |
| 2. Agree on the review flow | The owner approved the plan. Desktop, panel and mobile layouts are covered by browser tests. Review the first board with the owner. |
| 3. Connect the local pipeline | The batch converter, validated local import and file picker are in place. Add per-file decoder resource isolation before accepting untrusted recordings. On the first personal replays check at least three deaths, two spawn points and the scoreboard against playback. Reject partial data per feature. Record build and decoder revision. Fix incompatibilities when observed. |
| 4. Build the private room | Use synthetic reports first. Implement the [Discord and Cloudflare design](docs/platform.md). Test two accounts, duplicate uploads, disputed claims, leaving, deletion and a second isolated room. |
| 5. Add evidence across matches | Enable death and exposure layers per calibrated map. Add long-term opt-in player history, anonymous aggregates for both teams and rule review. Only ship damage layers with validated sources. |
| 6. Release to friends | Private GitHub repository, main protections, hosted verification, deployment from one approved main revision, health check and rollback drill. One production target. Invite testers only after access and retention tests pass. |

Workstreams remain separate for replay correctness, coaching and interface design, platform identity, and release security. Each change gets a second review against its acceptance cases. Keep an individual commit small enough to revert.

## User stories and acceptance checks

| As a… | I want to… | I know it works when… |
| --- | --- | --- |
| Host | Drop one completed replay locally | I can inspect the sanitized report, share once and retry without adding a duplicate. Raw files stay on my computer. |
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

For recurrence, start with five or more eligible games, three or more hits and at least half the opportunities. Count a match once. Show the denominator. The proposed importer must supply a verified group-scoped deduplication key and reliable match time before history can run. The current adapter has neither. Track version and evidence with each result. A repeated event is a review candidate until context supports a recommendation.

For maps, store world coordinates in metres and calibrate orientation, origin and scale against independent landmarks per revision. Begin on a neutral grid. Count deaths with known positions in fixed cells. Divide by observed tank-minutes in the same cells before comparing risk. Avoid interpolating across missing spans, teleports or deaths. Keep smoothing visual only. Show sample size and suppress thin cells. Sum measured health decreases separately from healing. Require reliable actor attribution for outgoing damage. Never place scoreboard totals at death points. See [decoder constraints](docs/replays.md).

To add a rule, bring a minimal anonymized incident to chat, identify what the player knew, find a similar successful play, define conditions and exclusions, and test on unseen matches. Record false positives and retire weak rules. Keep this manual review outside the app.

## Permission check

[Stoke's agreement, sections 1 and 4](https://store.steampowered.com//eula/2445260_eula_0) broadly restricts reuse and storage of game content, scraping and reverse engineering. [Replay settings](https://www.playtyr.com/dev-blog/708904182867823583) support saving files. I found no explicit authorization for third-party decoding or private shared analytics. The decoder's software license cannot settle those questions. The owner intends private use and defers contacting Stoke until broader sharing is considered. Private use does not resolve this uncertainty. No game memory access, network interception, automated play, live overlays or redistribution of maps.

Draft for Stoke Games, unsent

> May I use a community decoder on my own completed Tyr replay files for private, noncommercial post-match coaching? The tool would run locally after a match. Could I share a derived timeline and anonymized position and death statistics from both teams in a private Discord Activity with the friends I played with, and keep aggregate statistics across games? No raw files or game art would be shared. Are there specific restrictions, an approved export or a supported way to verify a consenting player's Discord link?
