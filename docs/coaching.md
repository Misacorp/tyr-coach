# Coaching rules

Keep three kinds of evidence separate.

1. **At the time.** Use only the subject's team and samples at or before the timestamp. A missing living teammate suppresses spacing advice. The prototype samples once a second, accepts positions up to one second old and marks a gap over 100 metres lasting eight seconds. This describes separation. It cannot establish line of sight, intent or a tactical error. Tune thresholds by role, speed and map. Exclude intentional scouting and last-survivor cases where evidence allows.
2. **Before this match.** Count distinct prior matches with reliable coverage of a location and time window. Match map revision, mode, spawn side and phase. Account for differing visibility. The prototype requires 20 known observations. Example wording for hypothetical data is “Opponents used this bush in 7 of 24 comparable openings. Check the approach before crossing.” Suppress estimates with biased or unknown coverage. Calibrate thresholds on later held-out matches.
3. **Afterwards.** Show outcomes separately. Never let a hidden enemy, a later death or a future match change a decision judgment. Apply the same rules to every recorded player from their team's perspective where coverage allows. Keep opponents as per-match aliases. Avoid persistent dossiers.

For recurrence, start with five or more eligible games, three or more hits and at least half the opportunities. Count a match once. Show the denominator. Exports carry the match time, and the watcher uses it to count a match once. Track version and evidence with each result. A repeated event is a review candidate until context supports a recommendation.

For maps, store world coordinates in metres and calibrate orientation, origin and scale against independent landmarks per revision. Begin on a neutral grid. Count deaths with known positions in fixed cells. Divide by observed tank-minutes in the same cells before comparing risk. Avoid interpolating across missing spans, teleports or deaths. Keep smoothing visual only. Show sample size and suppress thin cells. Sum measured health decreases separately from healing. Require reliable actor attribution for outgoing damage. Never place scoreboard totals at death points. See [decoder constraints](replays.md).

To add a rule, bring a minimal anonymized incident to chat, identify what the player knew, find a similar successful play, define conditions and exclusions, and test on unseen matches. Record false positives and retire weak rules. Keep this manual review outside the app.
