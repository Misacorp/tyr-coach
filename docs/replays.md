# Local replay import

Replays are read on this computer, by the TypeScript decoder in `src/decode`, described [below](#the-decoder). The app uses it for a `.replay` dropped into its window. Two commands use it for whole folders: [`npm run watch`](#feedback-on-every-new-match) and [`npm run convert`](#private-batch-review). No upload or account link takes place.

## Try it with a personal recording

1. Enable replays in Tyr under Settings → Game. After the match ends, wait until the replay stops growing. Copy it out of `%LOCALAPPDATA%\Tyr\Saved\Demos` before Tyr rotates it. See [retention settings](https://www.playtyr.com/dev-blog/708904182867823583) and [folder details](https://www.tyrhq.com/guides/faq).
2. Keep the replay and its output outside the checkout. Confirm game rules before using real recordings.
3. Run `npm run dev` and drop the replay into the window, or give its folder to the watcher.

## Local verification

Ten private recordings on build 43444 could be read. Four contained a scoreboard. The remaining six still yielded rosters, movement, death events and team health. Each roster had two teams of eight. Of 160 roster slots, 157 had at least one position. All 94 decoded deaths were retained. The decoder gave none a location, and the wreck match described below located all 94. This checks output structure and coverage. Accuracy against in-game playback still needs review.

Do not count a missing scoreboard as a win, loss or zero damage. A recording can stop before the match ends. Death maps must exclude unknown locations. A separate layer could show recent last observations with their age. Reject implausible movement jumps for speed analysis.

## Version 1

The [decoder implementation](https://github.com/legomaster188/tyr-replay-tools/blob/12a63f83c9ddb229ad405d859e38f3f146e0c4de/tyr_replay/decode.py) and [sample client](https://github.com/legomaster188/tyr-replay-tools/blob/12a63f83c9ddb229ad405d859e38f3f146e0c4de/examples/dump_match.py) informed the adapter.

| Output | Meaning and limits |
| --- | --- |
| `build`, `map`, `durationS` | Game changelist, first raw level name and replay end time in seconds. Confirm the level and clock offset against playback. |
| `scoreboard` | `missing` if no scoreboard rows decoded, `partial` if supplemented or missing damage, `present` otherwise. This does not certify complete recording coverage. |
| `players` | Match-local aliases in scoreboard order followed by other known team members. The fallback joins replicated PlayerState and PlayerRecord rows by name. Ambiguous player identities or conflicting team assignments stop the import. Team, internal tank code, total damage dealt and position history. Tank and damage may be null. Names, Steam identifiers, parties and clans stay out of the output. Movement can still identify a player. |
| `positions` | Samples with replay seconds `t` and world metres `x`, `y`. Join the player state actor through the active avatar link at each sample time. Skip missing or ambiguous links, ignore shells that reference the tank they hit, and respect changes when an avatar reappears. The decoder caps each actor track at 5,000 samples, under three minutes at the raw rate. The adapter thins tracks while decoding to about eight samples a second, so they reach the end of the match. Never extrapolate across gaps. |
| `deaths` | Victim alias, optional killer, seconds and optional location. Omit events without an identified victim. If the decoder has no location, use the wreck that appears within one second when its vehicle matches the victim and the pair is unique. In 30 deaths with a fresh position, wreck and track agreed within 0.5 m. Exclude unknown locations from maps. |
| `teamHealth` | Shared team health readings. Missing readings do not imply zero health. |

The decoder returns an empty per-hit damage list. The adapter builds `hits` itself, as described below. Never spread a scoreboard total along a route.

Validate the first matches against the scoreboard, time of deaths, team labels and known spawn points. Calibrate each level before overlaying a minimap. Keep unobserved enemies out of decision checks. A recorded track does not imply the player saw it. Upstream can merge duplicate names before this adapter sees them. Never use these aliases or display names as authentication.

The [upstream MIT license](https://github.com/legomaster188/tyr-replay-tools/blob/12a63f83c9ddb229ad405d859e38f3f146e0c4de/LICENSE) includes notices for legomaster188 and Shiqan. Preserve both if bundling the decoder. Game permissions are separate.

## Squad suggestion

`squadSuggestion` contains only the host slot, member slots, source and a review flag. An unresolved or ambiguous host stops the import. Never use a display name to grant access.

A valid nonzero party identifier takes priority. Without one, the host's structured clan field suggests same-team members, even when the displayed name has no tag. Guests and separate parties can make this inference inaccurate. Prompt for review on clan fallback or disagreement. A missing clan leaves the host alone. Suggestions are local until the host accepts or corrects them. The Activity must handle sign-in separately.

## What a recording cannot show

A replay is recorded by one player's game client. The server sends an enemy tank only while that player's team can see it. Across ten recordings on build 43444, no enemy tank actor existed before its first sighting (0:34 at the earliest), and each was destroyed when sight was lost. Opponents had a fresh position for 29–42% of their time alive. Hidden movement is absent from the file, so no decoder change can recover it.

A full view needs a recording of the same match from someone on the opposing team. Merging two recordings is not implemented. A view that placed hidden enemies at their nearest sighting was tried and removed on owner feedback. It suggested more than the data holds.

A tank that stands still sends no updates. For the recording player's team all 257 pauses of more than a second started and ended at the same place, so the converter fills them (`hold` in `src/decode/normalize.ts`). It needs the host to know the team. Opponents are never filled.

## Health, hits and shooters

`health` lists each player's health over time. It rides the player state, so it covers hidden opponents for the whole match. Channel numbers are reused, so each reading is joined to the actor holding that channel at that time.

`hits` holds one row per health loss with the victim, amount, and a shooter when known. The recording has no damage log. It does have the launch point, velocity and time of each visible shot. `src/decode/combat.ts` names a shooter only if exactly one opponent's shot passes within 6 m of the victim and arrives between 0.12 s before and 0.45 s after the loss. Otherwise shooter and launch point are null. Hidden shooters, mines and simultaneous shots stay unnamed. The board also uses the recorded killer to name an unnamed final hit.

Across ten recordings on build 43444, the final hit and the game's own killer agreed in all 65 cases where both were known. The named share of damage was 49–94% per match. The killer is not used for matching, so this is an independent check. Shells fired at blocked armour cause no health loss and do not appear. Two hits between readings merge into one row.

Distances of 650 attributed hits: median 110 m, 75% within 205 m, 90% within 325 m, and similar on all four maps. The spacing rule uses 200 m for this reason. Every hit also proves a clear line of fire between two points. Collecting these across matches is the planned route to sight lines.

`source` says what caused the loss (`src/decode/sources.ts`):

| Source | Evidence | Share of damage |
| --- | --- | --- |
| `shell`, shooter known | flight path, as above | 73% |
| `shell`, shooter null | the game logged a shell impact on this tank up to 0.5 s before the loss | 21% |
| `fire` | 20 damage, repeated within 1.6 s | 1% |
| `ram` | no shell, exactly one living opponent within 10.5 m (centre to centre) that closed at 25 km/h or more | 2% |
| `glom` | exactly 150 damage per Glom charge that ended up to 0.55 s before, with one possible Fuse | 1% |
| `crash` | a collision cue on this tank within 0.15 s and no shell impact | under 1% |
| null | nothing fits | 3% |

A crash can be a fall or a wall. Rams and Glom (`src/decode/contact.ts`) replace an unnamed loss, and Glom also a shell that only matched by chance. Ten recordings hold 15 rams and 9 Glom losses. For two players the scoreboard total only fits with the ram included (498 and 498, 363 and 364). A charge also ends when the tank it sticks to is destroyed. Reading the last bit of health as Glom disagreed with the game's killer, so only full damage counts. When the recording missed the launch, the place is unknown and the loss stays unnamed. Mines and burning ground stay unnamed. About one known shell hit in seven has no logged impact, so a null source can still be a shell. Shells also exist as actors with their own flight path. Tracing those back to a tank named 26 more hits but disagreed with the method above in about 5% of cases, so it is not used.

## Hit side

A logged impact holds the start and end of the shell's last step, which gives its direction even when the shooter is not in the recording. Against 653 hits with a known launch point the median error was 0.4° and 97% were within 10°. `heading` is that direction in the world. `side` is where the shell came from as the driver sees it, using the hull direction at that moment. Without a logged impact the launch point gives the direction. All 804 shell hits in ten recordings have both. The hull counts, not the turret.

The figure in the player summary draws every shell at its exact angle. Bars did damage, short marks were blocked. Damage alone hides good play: shells that a strong front stops cost nothing, so what is left tends to be side hits. Never read side damage alone as a mistake.

Shells within 60° of straight ahead were blocked 28% of the time on tanks with a strong front, and 11% beyond that. For Maul it was 10 of 37 against 1 of 28. Its front is strong but not impenetrable. Blocked shells are undercounted, so the real share is higher.

## Blocked shells

`blocked` lists impacts on a tank that cost no health, broke nothing and were not covered by a healing of 50 or more (`src/decode/aim.ts`). Shells from teammates are left out. The amount that was blocked is not known per shell.

Four recordings hold official blocked totals. For 60 of 64 players both sources agree on whether the player blocked anything. Three have one shell here and an official zero, one has 230 blocked and no shell here. Ten recordings hold 109 blocked shells, 84 with a known shooter.

The summary shows the scoreboard's blocked total when the recording has one. Otherwise each blocked shell counts as the median shell of its shooter in that match, marked with ~. Over the 18 players with an official total and at least one blocked shell here, this found about three quarters of the damage.

**Yellow armor is not in the recordings.** The game shows yellow for a roughly even chance to penetrate. A trial matched impacts to the TyrStats armor models and compared resistance with the shooter's penetration. Clearly weaker armor stopped 3% of shells, clearly stronger armor 63%, so the method works. It placed only 328 of 912 impacts, and 12 of those were in the yellow band. That is too few to say whether such shots pay off. Better turret directions would place more.

## Squad sessions

Squad v4 (`src/squad.ts`) holds what each squadmate did in one match, and session v6 (`src/session.ts`) adds a series of matches up. A break of more than 20 minutes, from the end of one recording to the start of the next, begins a new session. In 49 matches the breaks within a session were 1 to 8 minutes, and one of 27 minutes came with other squadmates.

The squad is the party, or the clan while the party is unknown. Everything describes, and nothing is advice. A line appears from three matches on, and only when it is at least 1.25 times what an even split would give.

| Line | Rule | In sessions of 10, 18 and 8 matches |
| --- | --- | --- |
| Falls first | The first of the squad to fall. Matches where nobody fell do not count. | 7 of 9, 9 of 17, 3 of 4 |
| Last one standing | The only one left, or the last to fall. Only when everybody's end is known. Damage after the others fell is the average of the matches that have some. | too few, 10 of 10, 3 of 4 |
| Lands the first hit | The first damage of the squad that has a known shooter | 8 of 10, 9 of 18, 5 of 8 |
| Finishes what another starts | Destroyed a tank to which that squadmate did the most damage. At least three. | 0, 4 of 16, 5 of 7 |
| Tanks you track get hit | Damage of squadmates to a tank while its track is broken by this player. At least 50 a match. | 0, 32, 155 a match |
| Most damage | At least 1,000 a match. The list below the cards leaves it out, because the table shows it. | |
| Has somebody's back | Hits an opponent within 10 seconds after it hit that squadmate. At least five, and 15% of the hits on that squadmate. Teammates outside the squad did so after 2 to 5% of the hits without meaning to. | 11 of 69, none, 5 of 19 |
| Eyes, wall | Assist without the health given to others (at least 300), and blocked damage (at least 200) a match | |
| Medic | Health that shells of this player gave to others. At least 100 a match. | |
| Most health back | Health regained from anywhere, at least 100 a match. A line, never a card. | |
| Drives the farthest | Meters on the ground, at least 1,000 a match. A position comes at most 0.9 seconds after the one before. Only steps of a meter count, because a tank that stands still trembles (1 to 2% of the sum). A step above 50 m is an error. The largest real one was the dash of an Alecto, 20 to 24 m. In 32 matches the squad drove up to 3.4 km each, and one drove at least 1.25 times the average of the others in 22. | |
| The same tanks | Damage within 10 seconds of a squadmate's hit on the same tank, at least 25% of all | 18%, 30%, 28% |

A player who survived is counted only when the recording has a scoreboard or everybody fell. Otherwise the ones who fell would count and the ones who lived would not. Average damage uses scoreboards only.

The best moment is the 20 seconds in which the squad did the most damage, counted from one of its hits. At least two of them must have dealt some, so a match without that has none. It was there in 31 of 36 matches, with 1,213 to 1,584 damage in the best one of a session. The title says how long it really took, until the last hit, and the replay ends 3 seconds after that. The map holds still and shows the place of every hit in it, with the numbers of everybody in the squad. Before 26 December 2026 it followed one player and showed only their numbers, so of 1,213 damage the owner saw 513. A tank that was in sight up to 1.2 seconds before or after a hit is drawn there, as for naming the shooter. In 31 moments with 127 hits that is all of them, and 3 were missing with 1 second. When another recording tells about the squad, its seconds move to the clock of the first one.

The last six are averages over the matches where the value is known, at least three. **The highest average wins, and the card shows the best match** (owner request of 26 December 2026): the average says that somebody always does it, and one match is the proof. Any lead is enough for a card. A line in the list needs 1.25 times the average of the others. Sums were tried for some hours and dropped, because they favor whoever played longest. For the others the best match is the one with the most damage alone, the earliest first hit, the most tanks finished, or the most hits answered.

Each friend gets one card, the one with the largest lead. **Falling first is no reason for a card** (owner: a strange thing to celebrate), and being healed is none either. Both stay lines. A friend without anything to celebrate gets no card. The card shows the map and the tank of the best match, and a press opens the replay of it. Of several that are the same, it takes a map that no other card shows, then the newest.

### Cards of one match

Cards v3 (`cardsOf` in `src/session.ts`) are for Home and use one match only. A card needs the smallest amount from the table above, here for that one match, and at least 1.25 times the average of the other friends. Damage after the others fell needs 150, hits answered need 2, and tanks finished for one friend need 2, because a single one was a weak card. Values that a recording without a scoreboard does not know count as nothing. Each friend gets the card with the largest lead. Somebody always lands the first hit, so that one comes last. In 45 matches, 32 had friends, and all of those had at least one card.

### Healing

Heals v1 (`src/decode/heals.ts`). The game has no total for healing, but the health of every tank is known. A rise is healing only up to the highest health the tank had before, so the parts that raise the maximum at the start do not count.

A heal belongs to a Valor when one of its shells explains it, by the same rule that names a shooter, with a Valor of the same team. In 24 recordings that names 59 heals with 14,291 health, mostly 220 to 305 each. Of 84 large rises outside of zones with such a Valor in the team, 55 match a shell of it. Only 1 does when the times move by 6 seconds, and 1 matches a shell of another tank. So a named heal is nearly always right, but some are missing. The text says "health given", never that it is all of it.

**Healing is no spotting** (owner decision of 31 December 2026). The game counts it as [assist](#running-totals-reloads-and-height), so "the eyes" and "Eyes for the team" subtract it (`spottingOf` in `src/squad.ts`). A Valor in a report that does not know who healed gets neither. Heals without a name stay in the number, so it can still be a little too high. In the summaries of 160 matches, for all players, the tip went from 211 to 165, and all 46 that lost it were Valors. In 28 of those, another praise took its place. The cards on Home went from 176 to 168.

Reports have this as `heals` since the afternoon of 26 December 2026. Older ones do not say who healed, and their replays are gone, so those matches do not count for the medic. **Health regained** needs only the health, so it works for all matches. It holds everything: a Valor, zones (440 to 493 each), and what a tank does by itself (a Valor 30 to 57 at a time). Which one it was is unknown for many small ones, so no text says it.


**Tested and left out.** Revenge on whoever destroyed a squadmate: at most 4 in 18 matches. The distance between squadmates: 213 to 800 m on average, mostly because of the tanks. The damage of the squad against the rest of the team: 1.25 to 1.34 times its share in all three sessions, so it says the same each time.

## Misses

Misses v1 (`src/decode/misses.ts`). The game logs where nearly every shell ends, also in the ground or a wall: in 24 recordings, 2,720 of 2,741 shells have a place that fits their flight path. `missed` lists the shells that ended in the world and did nothing. The replay draws them from the gun to that place, with the word "Miss".

An impact carries a mark for the world (bit 16 of its flags). A drone, a wreck or an unknown tank lacks it. Of 685 shells with the mark and no tank, 40 still belonged to a recorded loss and 1 to a blocked shell. So a shell has no word at all when:

- no logged end is within 5 m of its path and half a second of its arrival,
- any of its possible ends is a tank or lacks the mark,
- a hit, a blocked shell or a broken module belongs to it or to another shell of the same trigger pull (0.3 s),
- an opponent lost health to an unknown shooter at that moment.

The same 24 recordings hold 547 misses, next to 1,514 hits with a known shooter and 203 blocked shells. 51 of the misses are from the recording player, who had 113 hits. Shots of opponents are in the recording only while our team sees them, so never compare the accuracy of the two teams. Reports from before 26 December 2026 have no misses, and an absent list never means that nobody missed. No tip uses them.

## Shot view

Shot view v1 (`src/shots.ts`) says whether a tank was hidden when it fired and stayed hidden, was spotted within a second, or was already spotted. Of 237 shots from hidden tanks, 49 were followed by spotted status within one second and only 4 more within two. Ten seconds before those shots, 6 of 206 tanks became spotted within two seconds anyway, so a few of the 49 are chance. Shots by opponents we did not see are not in the recording. They show up as unseen hits on our side. Damage dealt while hidden is unknown when the status is unknown for any of the shots.

## Player summary

Player advice v8 (`src/advice.ts`) describes one player in a finished match. It shows at most one thing to repeat and one to try, the one with the most damage behind it. When nothing qualifies it says nothing. In ten matches 103 of 160 players got at least one. Unless noted, a finding to try needs at least two hits and 30% of the tank's health, and opens its costliest ten seconds.

| Finding | Rule | Evidence |
|---|---|---|
| Took a flank alone | Our team only (Opening v1, `src/alone.ts`). In the second before either team saw the other, no teammate was within 150 m and at most one had gone the same way, 35° to each side as seen from the start. The tank was found within a minute, and in the minute after that it fought alone, as below. Not when it dealt as much as it took, or its spotting assist equals its health. Goes first and opens at the choice, up to 60 s. Needs the places of the whole team. | 43 such tanks lost 44% of their health in the 45 s after they were found, and 23% fell, against 34% and 13% of 694 others (−2 to +21, −5 to +24). Not proven. Kept at the owner's request. See [the trial](#choosing-a-way-tried-on-113-matches). |
| Tracked in the open | Our team only, with the same limits on tanks left as Crossfire (Tracked v1, `src/tracked.ts`). A shell broke the track of a tank that had been spotted for 5 s and drove 30 m or more in up to 15 s before, still moving. In the 10 s after that it took at least two hits, and more than it dealt from the start of that drive on. Counts only that loss, not the shell that broke the track. Goes after a flank, and opens where the tank was found. | Driving 30 m or more while spotted cost a track within 20 s in 10% of 2,746 cases in 119 matches. The track is mostly bad luck, so the tip is about the drive. See [the trial](#tracked-in-the-open-tried-on-119-matches). |
| Two sides had their guns on you | Our team only, with the same limits on tanks left as Crossfire (`src/pincer.ts`). Two seen opponents within 250 m, from directions 60° or more apart, keep their guns within 25° of the tank for a second, and it was not hit for 8 s. Counts losses 3 to 21 s after that, at least two, one of them from these guns or their direction. Goes after Tracked in the open, and opens the warning. Needs gun directions. | Without looking at what follows: 25% of such tanks fell in the next 20 s, against 14% with the guns on one side (+4 to +17, 284 and 643 cases in 95 matches). In the newest 32 matches alone 30% and 14%, not clear. See [the trial](#decisions-a-player-could-have-made-tried-on-95-matches). |
| Outnumbered | Our team only, at least four of ours left. Losses 5 to 9 s after two or more extra spotted opponents were near: opponents within 250 m against this tank and teammates within 150 m. Opens the first warning. | Samples every 10 s. With two or more extra opponents near, tanks lost 32% of their health in the next 20 s and 40% died (40 samples), against 14% and 11% at even numbers (540). An earlier count found the gap at low, middle and full health, with only 7 samples at low health. The opponents were visible at the time, so this is not hindsight. |
| Crossfire | Shells from directions 60° or more apart within 6 s, while the tank moved less than 40 m. Not when fewer than four of ours are left or we are two or more tanks behind. | A general rule of tank games. Below a third of health, 66% died within 10 s against 46% from one direction (44 and 113 cases, measured with a 10 s window). No difference was seen above that. |
| Fought alone | No living teammate within 150 m, at least four alive, all with a known position, and an opponent seen in the last 5 s within 200 m of the tank (Alone v2) | Spotted tanks with such an opponent near fell in the next 20 s in 28% of cases when alone, against 16% with a teammate near, for snipers and scouts (+5 to +20, 161 and 574 cases in 113 matches), and 29% against 16% for the rest (+5 to +17). With nobody that near there was no difference: 7% and 4%, 5% and 5%. |
| Fought your own battle | Our team only. At least five exchanges, in three quarters no teammate hit the same opponent within 20 s, and less damage and spotting assist than the tank's own health. Shown last. | A description. Twelve such players did no worse than the rest, so there is no proof that it costs matches. |
| Side left open | Tanks with a strong front only. A shell beyond 60° that followed one from the same direction by 1.5 to 15 s, with no other direction in play and track and engine working. | The blocked shares above. Rare, 2 of 160 players. |
| Unseen shooters | Shells without a visible shooter. Our team only, with the same limits on tanks left as Crossfire. Not when the team had seen a living opponent within 3° of that direction in the last 20 s. | The recording shows every opponent our team has spotted. For 35% of 1,220 such shells there was one in that direction, against 6% by chance. |
| The shot gave you away | Our team only, with the same limits on tanks left as Crossfire (Hiding v1, `src/hiding.ts`). A shell fired from hiding, whether it hit or not, with an opponent seen in the last 5 s within 200 m, and the tank is spotted within a second. In the 10 s after that shot it takes at least two hits and more than it deals. Of several such shots the costliest counts, never their sum. | In 113 matches 155 of 300 shots that near gave the tank away, against 139 of 1,018 from farther. In the next 10 s those tanks lost 15% of their health, against 1% of the ones that stayed hidden (+10 to +18), and 10% against 1% fell within 20 s (+4 to +16). Both dealt the same, 21% and 20%. |
| Front to the enemy | Tanks with a strong front, at least four shells, 75% within 60°, blocked or not | The blocked shares above |
| Turned toward the fire | Tanks with a strong front. A first shell from beyond 45°, then at least two from the same direction within 25 s, all within 45° | The blocked shares above. Tanks whose later shells all met the front lost 10% of their health to them, others 20% (11 and 24 cases, too few to rely on). |
| Fired from hiding | At least 30% of the tank's health dealt while hidden before and after the shot | After such a hit the shooter lost 32 health in the next 10 s, against 202 when already spotted (79 and 559 hits) |
| Team crossfire | At least twice, the player and a teammate hit one opponent within 8 s from directions 60° or more apart, and at least one of these tanks fell within 15 s. | Such targets fell in 56% of cases, against 45% when hit from one side (+2 to +20, 290 and 270 cases in 95 matches). With a strong front 50% against 35%. |
| Focused fire | Two thirds of at least five hits on targets a teammate hit within 10 s | Below a third of health such targets died within 10 s in 54% of cases against 41% |
| Good trade, Eyes for the team | Damage dealt, or the scoreboard's assist without the health given to others, at least equal to the tank's health | A common yardstick, not a tested rule. Good trade shows the scoreboard's damage when there is one, but recorded hits decide whether it appears, so matches with and without a scoreboard compare. |

Every tip with a moment has a scene (`src/scenes.ts`): 14 seconds from that moment, or for Outnumbered, Two sides and Tracked in the open up to 30, and for a flank up to 60, so that it reaches the losses. It ends three seconds after the tank is lost.

On the main page, "usually" is the middle result of up to ten earlier matches in the same tank, once there are three. The strip under a tip counts the same tank only, from five matches on. Recordings that end early count as they are, which lowers it.

Tanks with a strong front are Atlas, Fortis, Helio, Maul, Pyre, Rook and Tricera. In the TyrStats armor models (23 December 2026) at least 60% of their front and at most half of their side resists 75 mm. Terrapin does not qualify. Recheck the list after a balance update.

These are links within ten matches, not proof of cause. Samples within a match are not independent.

**Tested and left out.** Driving back to teammates after the first hit did not lower later losses. Being unspotted again within 10 s did: 12% of health lost in the next 30 s against 21%, and 10% died against 26% (79 and 194 cases). That is why the advice says to break line of sight first. Staying spotted longer did not raise the losses per ten seconds, so there is no advice about long exposure. Health left at the end is not judged, because six of the ten recordings stop before the match does.

### Tips from directions, tried on 24 December 2026

Hull and gun directions are new, so five ideas were tested on all players of the ten matches. Each compares what a tank lost after a moment, never before it. The ranges in brackets are 95% intervals from drawing players again at random.

| Idea | Health lost | Died | Cases | Verdict |
| --- | --- | --- | --- | --- |
| The gun points more than 60° away when the first shell lands / within 30° | 25% / 19% (−1 to +13 points) | 24% / 14% (−1 to +21) | 68 / 178 | Most promising, not proven |
| Tanks with a strong front: front to the shooter 5 s after the first shell / not | 13% / 14% (−10 to +8) | 5% / 21% (−34 to 0) | 62 / 29 | Supports "Turned toward the fire", few cases |
| Falling back in reverse / after turning round | 11% / 15% (−17 to +8) | 27% / 32% | 30 / 19 | Too few cases |
| Gun off every opponent within 120 m / on one of them, while spotted | 14% / 12% (−4 to +8) | 18% / 12% | 56 / 793 | No clear difference |
| Strong fronts at an angle of 20 to 60° to the shell / 0 to 20° | 31% / 25% of shells blocked | | 127 / 89 | Within chance |

About 30 comparisons were made, so one or two would look clear by luck alone. None became a tip. The first two are now part of the evidence page below and are measured again with every new match, with slightly different limits on the time window. Decide again at about 30 matches. "Keep your gun toward the place you expect trouble" would be the tip. It also needs a fair rule for a tank that is hit from an unknown place.

### Checking the tips again

The table above holds the reasons. The numbers can be made again at any time, with the same rules the app uses:

```sh
node scripts/evidence.mjs /absolute/path/to/Roster.tyr.json
```

It prints every comparison with its number of cases, how many players get each tip, and in which of your matches. The watcher saves the same page as `Evidence.md` beside the feedback after every new match. Keep that file private. When a number moves, change the rule, its version and the table together.

### Decisions a player could have made, tried on 95 matches

Done on 26 December 2026, after the owner asked for feedback like a chess coach. The owner chose the first two rows, the third as praise, and the turning point. They are built, the rest is not. Each case uses only what the team had seen by then, and is held against cases of the same kind of tank with similar health, distance and number of opponents. The ranges are 95% intervals from drawing whole matches again. The newest 32 matches are also counted alone, but they were visible during the search, so they are no clean test. About 300 comparisons were made, so some look clear by luck.

| Idea | Fell, with / without | Cases | Newest 32 alone | Verdict |
| --- | --- | --- | --- | --- |
| Two known guns point at a tank from sides 60° or more apart, no hit for 8 s / from one side, next 20 s | 27% / 16% (+3 to +18) | 260 / 538 | 23% / 12%, not clear | Best new tip. Holds with other limits for age, aim and angle |
| The same, 8 s later: out of it / still in it, both opponents alive | 19% / 31% (−30 to −2) | 138 / 54 | 20% / 43%, not clear | Supports "leave one of the two sides". Driving 25 m alone does not help: 31% / 17% fell |
| Target hit by two tanks from sides 60° or more apart / from one side, next 15 s | 56% / 45% (+2 to +20) | 290 / 270 | 65% / 48%, not clear | Praise or squad tip |
| The same, strong fronts only | 50% / 35% (+5 to +30) | 112 / 95 | 58% / 32%, clear | The clearest part of it |
| Below 45% health and 20 m or more in front of a healthy teammate / behind one, next 20 s | 42% / 31% (+2 to +23) | 240 / 187 | 41% / 37%, not clear | Promising. The group as a whole lost about as many tanks |
| Drove 25 m or more to where two or more known guns have open ground / drove elsewhere | 12% / 9%, lost 22% / 16% (+3 to +11) | 206 / 5,411 | 10% / 16% | With the end distance compared too, lost 22% / 18% (0 to +8). Not ready |
| Closed in on a lone opponent with two teammates near, at most two opponents unknown / did not | Target fell 44% / 36% (−4 to +20) | 225 / 291 | 46% / 37%, not clear | Not proven. It looked like 60% / 39% until the time of the move itself was left out |
| Every opponent known, outnumbered nearby: drove to the team / did not | 27% / 25% | 130 / 431 | | No effect |
| Seen again within 20 m of the place of the last hit / 40 m away | 13% / 16% | 53 / 91 | | No effect, few cases |
| Teammate fell nearby and nobody hit the killer in 10 s / somebody did | Another fell in 30 s: 66% / 63% | 106 / 67 | | No effect |
| Left a target that one shell would finish for a healthy one | | 6 | | Too rare to judge |

- **The turning point** (Swing v1, `src/swing.ts`) is the largest change of the lead within 20 seconds, when it is at least 12% of the health of a whole team. That is so in 84 of 95 matches. It went to the winner in 46 of 53 with a result, and only then is it called a turning point. It describes and advises nothing. In 61 matches with a result, the side with 15% more health after two minutes won 26 of 29. The largest change of the lead within 20 seconds went to the later winner in 50 of 61, at 1:54 in the middle match.
- **Line of sight from heights.** The places where tanks drove give the height of about 0.4 km² per map. Ground more than 3 m above the straight line lay between shooter and target for 8 to 49% of shells, depending on distance, and for 50 to 77% of pairs that did not spot each other inside the circle. Buildings and rocks are missing. So it can make a case less likely, but never prove that a tank could be hit.
- **Which target was open** can only be proven when a teammate nearby, or the tank itself, hit it seconds before. That is so for 105 hits in 95 matches.
- **Damage by distance is not fair yet.** 36% of the damage taken has no known place of the shooter, and those are often far away.

### Choosing a way, tried on 113 matches

Done on 28 December 2026. The owner asked for tips about strategy, such as a tank that goes to one flank while the team goes to the other. First, how much time there is to choose. Seconds from the start of the recording, for the middle match:

| Map | Matches | First opponent seen | First shell hits | First tank lost |
| --- | --- | --- | --- | --- |
| Scorch | 10 | 36 | 45 | 70 |
| V2 | 15 | 37 | 47 | 82 |
| Fields | 13 | 41 | 48 | 88 |
| Wind Valley | 19 | 42 | 50 | 98 |
| Expanse | 18 | 43 | 53 | 82 |
| Ravine | 23 | 43 | 50 | 84 |
| Divide | 15 | 50 | 56 | 80 |
| All | 113 | 42 | 50 | 82 |

Tanks move off at second 8 to 9, so there is about half a minute.

- **Going alone is not bad in itself.** Tanks that went their own way lost as much health in the next 90 s as the others (39% and 44%), and as many fell (25% and 22%). A third of them were not found within a minute, against 17% of the rest. Matches with such a tank were won 25 times of 34, others 24 of 38. So there is no tip about the choice alone.
- **It does lead to bad odds.** 38% of them stood alone against two or more known opponents within 90 s, against 22% (+6 to +29).
- **When it goes wrong, it goes wrong more often.** See Took a flank alone in the table of tips. It shows for 9 of 904 players, and all nine lost their tank.
- **Driving back in time is not proven.** Tanks that were alone at second 40 and close to a teammate 15 s later fell in 9% of cases in the next minute, against 19% (−21 to +3, 36 and 129 cases). At seconds 35 and 45 it was the other way round.
- **A shot that gives a hidden scout away.** Of the first shots from hiding, those that got the tank spotted cost 34% of its health in 40 s, against 17% (+7 to +30, 71 and 205 cases). That became The shot gave you away.
- **Many light tanks on the other side.** The owner thought that heavy tanks should then stay near the base. Matches against five or more were won 17 times of 22, against two or fewer 8 of 19. How far our heavy tanks went made no clear difference.

### Tracked in the open, tried on 119 matches

Done on 29 December 2026. The owner was spotted early, looked for a better place, was tracked on the way and lost the tank. Our team only. The ranges are 95% intervals from drawing whole matches again.

| Question | Result | Verdict |
| --- | --- | --- |
| Shells that break a track | 407 of 4,639, so 9%. Between 7% and 10% for each side of the tank, 8% to 9% at every speed. Heavy tanks 15%, light 8%, medium 4% | Mostly luck. Nothing to advise about the side or the speed |
| Health lost in the 10 s after a shell that broke a track / another shell, same kind of tank, health and number of opponents | 18% / 13% (+2 to +6) | A real cost, but a small one |
| Fell within 20 s | 34% / 31% (−1 to +8) | Not clear |
| Spotted in the first 30 s of contact while driving: drove on or to the side / stopped or went back, fell in the next 26 s | 7% / 2% (+1 to +9, 348 and 176 cases). Newest 39 matches 5% / 5% | Not proven. It depends on the limits |

So the tip shows what happened and names cover first, and does not claim that waiting wins. It fits 45 of 960 players in 120 matches. The recording has no buildings or rocks, so the tip cannot say which cover.

What players said about the tips, so that a rule does not go back:

| Tip | Verdict of the owner | What changed |
|---|---|---|
| Side left open | Unfair on a Maul that faced its attackers | Strong fronts judged by blocked shells too, and only when there was time to turn |
| Crossfire | Good, but only for shells close in time and place. Unfair for the last tanks left | 6 s and 40 m limits, and four of ours left |
| Unseen shooters | Agreed. The real mistake was staying too long. Later feedback: a place that was known just before is not unseen | Outnumbered added. Shells from where an opponent was just seen no longer count |
| Outnumbered, Fought your own battle | Good | |
| Fought alone | Keep it for light tanks too. Snipers belong far from teammates unless somebody threatens them, and then cover comes first | Kept, but only with an opponent within 200 m, and it names cover first |
| Fired from hiding, Good trade, Eyes for the team, Front to the enemy | Good | Turned toward the fire added |

## Broken modules

`modules` lists every broken part with its start, end and, when known, the shooter (`src/decode/modules.ts`). The game puts `Gameplay.Module.<name>.Damaged` in the same status tags as spotted status, for all 16 tanks. The recording player has effects named `GE_Module_<name>_Damaged` instead. The names are the game's own: ability, bonus, engine, fire, gun, track and turret. We do not know what the bonus module does. It lasts under a second.

Ten recordings hold 145 broken modules, 80 of them tracks. A track is usually back after 5 seconds, most other parts after 8 to 10. All but 15 coincide with a health loss, nearly always in the same update. The shooter comes from that hit. The other 15 are tracks that stopped a shell without health loss, 14 of them with a logged impact. There the flight path names the shooter. A shooter is known for 105.

A gun that breaks with no hit and no impact is left out. This happened 42 times, 36 on Fuse for up to 3.4 seconds and 6 on Phantom, mostly for exactly 10. No other tank had one, so these are probably their own abilities. A broken module ends when its tank is destroyed.

**Bonus is the crit module.** The owner says that some tanks have a crit module that takes more damage. The official armor files list a module of the type Bonus for 11 of the 20 tanks: Ark, Arbalest, Atlas, Fortis, Helio, Kestrel, Parallax, Phantom, Ranger, Tricera and Valor. All nine broken bonus modules in the ten recordings belong to these tanks. How much more damage it causes is not known. Nine hits are too few to tell, and some were below the usual damage of their shooter. The map marks a hit when the module breaks within 0.15 seconds of it. A hit on a module that is already broken may be missed.

## Directions

`headings` lists where hull and gun of each tank point, in whole degrees on the map, clockwise from its right edge. A row is added when either has turned 4 degrees or more (`src/decode/headings.ts`). The hull comes from the movement updates. The gun comes from `ReplicatedPitchAndYaw` of the turret: the lower 12 bits are its direction from the hull with the middle ahead, the upper 12 its elevation.

Checks over ten matches: at 1,018 shots the gun pointed along the shell's path within 0.4 to 0.7 degrees (median per match, 90% within 3). While a tank drove, its hull pointed along or against the way within 1.3 degrees (median of 74,349 samples).

## Fights and the lead

Fights v1 (`src/fights.ts`) puts the exchanges of one tank into fights. A pause of 10 s without a hit ends one. A fire counts until it stops. Blocked shells count as exchanges.

Over 49 matches (26 December 2026), pauses between two exchanges became rare at that length: 38 lasted 8 to 10 s and 12 lasted 10 to 12 s. The result is four fights in a match (median), and seven or fewer in 90%. A fight describes what is in the recording. It does not say who started it, and no tip uses it.

Inside a fight, hits in a row on the same tank, by the same source and seen in the same way, become one line.

The lead (`src/lead.ts`) is the health of our team minus that of the other. It starts at the first loss, because tanks appear one by one in the first seconds and the sums still grow. Without the health of both teams there is no line.

## Spotted status

`spotted` lists when each player becomes spotted or unspotted, on both teams and for hidden opponents. Other players carry it as replicated effect tags (`Gameplay.Vision.Spotted` and `Gameplay.Vision.UnSpotted`). The recording player has a full effect list instead, so `src/decode/spotting.ts` follows its additions and removals. `seen` is null when a reading does not say. If any update of the effect list fails to parse, that player gets no status. The board must never show unknown as unspotted.

All 16 players had a status in each of ten recordings on build 43444, with no unclear readings. An opponent's tank only appears in a recording while spotted, which gives an independent check: status and appearance agreed in 15,541 of 15,834 sampled seconds (98%).

Exposure v1 cut a match into stretches, from spotted to unspotted, with the damage in each. The replay page showed them until 26 December 2026. Fights replaced them. Over ten matches an ally's stretch lasted 12 s (median), 53% held a hit, and the first hit came after 4.7 s (median).

**Chases were tested and left out.** A trial rule looked for a player moving 50 m or more towards an opponent below 40% health within 8 s. It found 55 cases. The target died in 27 of them, 4 to the chaser. The chaser died in 4. Movement towards a weak opponent does not prove intent, and 55 cases are too few to judge the choice. Run the trial again once about 50 recordings are available, and compare with moves towards healthy opponents.

## Sight

The game draws two circles around a tank: how far it sees, and how close an opponent must be to spot it. The replay page shows both for the tank under the pointer (Sight v1, `src/sight.ts`).

| Circle | Where it comes from |
| --- | --- |
| Sees | 400 m. The game's data has this for all 20 tanks. No recording says otherwise. |
| Spotted within | 400 m × (1 − camouflage). The recording holds the camouflage of all 16 tanks at every moment. |

Camouflage is value 65 of `TyrAttributeSetVehicleStats`. The recording does not name it. For 268 of 375 players in 24 recordings, the first value equals `CamoPercentage` in the [official data](https://github.com/StokeGames/GameData) (build 43446). All others have more and never less, which fits talents, but the recording does not say why. Those players drove 18 of the 20 tanks, and each of the 18 was seen with exactly the official value. The Atlas has none, and none is recorded. `src/decode/camo.ts` keeps each change as `camo` in the report. It adds 0.6% to the size.

| Tank | Camouflage | Spotted within |
| --- | --- | --- |
| Fuse | 45% | 220 m |
| Kestrel | 39% | 244 m |
| Ranger | 23% | 308 m |
| Maul | 6% | 376 m |
| Atlas | 0% | 400 m |

A shot lowers it to `camouflage × 0.6 − 15` for half a second: 1,578 of 1,687 recorded drops fit. A Kestrel can then be spotted within 366 m. Not every shot shows such a drop in the recording, so the circle is sometimes too small just then.

**Checked against real spotting.** In 24 recordings, an opponent became spotted 726 times while both sides' places were known. The nearest tank of the own team was inside the circle 699 times (96%). With the value from the game's data instead, 685 times (94%). That is what reports from before 25 December 2026 use, and the page then says "Usually".

**Inside the circle is not the same as spotted.** Only 61% of the seconds inside a visible opponent's circle were spotted ones. Hills, buildings and bushes hide a tank, and the recording does not hold them. So the circles are only drawn. No tip uses them.

**Hindsight:** the values of opponents are also known while they are hidden. The page shows circles only for tanks that are on the map at that moment. A rule must never use the others.

## Bushes

The recording holds no bushes. The official map pictures draw them, each map in one color of its own, and `scripts/bushes.mjs` turns them into the circles of `src/bushes.ts`. Run it again when a picture or a frame in `src/maps.ts` changes, and compare the circles with the picture by eye. The small bridge and the dome of Expanse and a fountain of Wind Valley have the color of bushes and are left out by hand. Expanse still misses a few small ones. Dunes has no picture. Glade, Ruins and Sandbox had no match to check them with.

**They are where the game has them.** In 146 recordings, our tanks stopped within 4 m of a bush much more often than they drove there:

| Map | Stops in a bush | Driving in a bush |
| --- | --- | --- |
| Divide | 41% of 289 | 11% |
| Wind Valley | 36% of 428 | 8% |
| Fields | 35% of 291 | 6% |
| Ravine | 28% of 600 | 5% |
| Expanse | 26% of 324 | 4% |
| Scorch | 22% of 137 | 7% |
| Core | 2% of 347 | 1% |

**They hide a tank.** Our tanks standing still, by how far the nearest known opponent was inside the circle "Spotted within". Checked with the maps of that day, without Expanse:

| Distance of the opponent | Spotted in a bush | Spotted in the open |
| --- | --- | --- |
| Below 50% of the circle | 35% of 265 | 83% of 2,320 |
| 50 to 75% | 21% of 403 | 55% of 1,045 |
| 75 to 100% | 9% of 519 | 34% of 892 |

The recorded camouflage does not change in a bush, so the circles do not know about it.

Hides v1 (`src/hides.ts`) lists the stops of the own team: less than 6 m of movement for at least 8 s, within 4 m of a bush, begun in the first 120 s after the first tank drives. The first 8 s do not count, because everybody still stands at the start. Stops of several matches within 15 m are one bush, and it takes three matches. The other team is never used, because a recording only shows it while it is spotted, which hides exactly those who hide well. The page uses the past of the same side instead.

**The graph of a bush** (Chances v1, `src/chances.ts`) covers the first 150 s. For each second it has the share of starts in which somebody stood there, spread over the seconds around it with a bell curve of 4 s. When one match had two tanks there at once, each counts as half, so all tanks together are the chance that anybody is there. That is lower than the share of starts on the ring, because not everybody comes at the same time: in Ravine a bush used in 71% of 14 northern starts has somebody in it in at most 39% of them at one moment. "Mostly" is the time around the peak with at least half its chance. With so few starts, one match more or less moves a value by several points.

**Blind fire.** Shells of our team at a tank that was not spotted, in the same recordings:

| Shell | Hit | Damage per shell |
| --- | --- | --- |
| At a spotted tank | 76% of 6,429 | 167 |
| Blind, an opponent was seen on that line in the last 3 s | 23% of 107 | 62 |
| Blind, otherwise | 3% of 457 | about 7 |

The best bush and moment of all matches but one held a hidden tank in that one match in 13 of 117 cases (11%), and in 20 of 117 (17%) at any of three moments within 20 s. So the page shows habits, and no tip tells anybody to fire into a bush. A hidden tank of ours was spotted within 1.5 s of 9% of its shots when the nearest visible opponent was beyond 366 m, 19% from 250 m, 39% from 150 m and 50% nearer.

## Running totals, reloads and height

Added on 25 December 2026. All three are optional in a report. Older reports stay valid without them, and nothing on the screen uses them yet. They make a compressed report about 8% larger, 0.27 MB on average.

| Field | Content | Checked with 24 recordings |
| --- | --- | --- |
| `counts` | Each change of the game's own totals, for all sixteen players: `damage`, `assist`, `taken`, `blocked` and `kills`. `total` is the sum so far. | 764 of 768 final values equal the scoreboard. The other four are assists, where the running total is higher. |
| `reloads` | From `t` to `end` the main gun was loading. `end` is earlier when something stopped it, such as other ammunition. | 2,736 of 2,741 shots start one. 24 shots, 22 of them by the Ikarus, fall inside one. |
| `z` of a position | Height in metres. Each map has its own zero. | Every position has one. |

- **Totals arrive late**, by up to 2.1 seconds. Do not use them to order events.
- **A last shell counts in full.** The total holds the whole damage of a shell that destroys a tank, but `hits` holds only the health it took. So never match a destroying hit by its amount.
- **This explains most of the missing damage.** For the owner, `hits` name 25,184 of 33,059. Full last shells are 2,771 of the rest, and hits without a known shooter another 4,253.
- **Assist** holds a flat 100 for the first sight of an opponent and a share of what teammates then hit. **Health given to teammates counts too, point for point.** On 31 December 2026, 160 matches had 330 heals by a teammate with running totals. In 328 the assist of the healer rose at that moment, and in 282 by exactly the healed amount. Of the 1,273 assist of an average Valor, 524 was recorded healing. Never call the whole number spotting. It may also hold damage on tanks with broken tracks.
- **No reload is no proof of a loaded gun.** Opponents only have reloads while they are in sight.
- Reloads use the server's clock. It drifts against the recording by up to 1.3 seconds in a match, so the decoder uses its latest update.
- Totals show how much the other team did, also out of sight. A tip must not use that, because the player could not know it.

### Tried with these: tanks that add nothing

The owner asked for a tip for tanks that stay back and do not contribute. Tried on the recording team of 24 matches, not built.

- Over a whole match it is rare. Ten of 192 players dealt under 300 damage and assist, nine of them in lost or cut-off matches.
- A quiet minute is better: no damage, assist, damage taken or blocked shell, every known opponent at least 250 m away, a teammate lost, and the team not ahead. It happens 18 times in 9 matches. Most of these tanks were driving to another place, which is no mistake. Of those that stood still, five in four matches remain, none of them the owner's.
- Moving at least 50 m closer was not clearly better than staying. In the next 45 seconds both added about 360 damage and assist. Nothing at all came from 22% against 37%, but those who moved took more damage (435 against 248), and 12% against 6% fell. That is 50 and 35 cases, too few to prove anything.

## Bases, zones and the clock

Added on 25 December 2026, from `src/decode/places.ts`. All three are optional in a report, and nothing on the screen uses them yet. They make a compressed report 0.13% larger.

| Field | Content | Checked with 24 recordings |
| --- | --- | --- |
| `bases` | Points on the base of `team`, with the tanks of the other team (`attackers`) and its own (`defenders`) inside. One row per change. A base without rows saw nothing happen. | All 519 changes of points are kept. Four matches have no rows. |
| `zones` | Each place that gives health, ammunition or energy, in metres. `taken` says when somebody took it and when it opens again. That can be after the recording. | 54 times taken, each closed for 180 s. A tank was within 30 m in 36 of them. In the other 18 an opponent was out of sight. |
| `clockEnd` | The second at which the clock runs out. | It starts at 10:00, about 16 s into each recording. |

What the numbers say about the rules of the game. None of this comes from the game's own text:

- One point a second for each attacker inside, with one, two or three of them.
- A hit that costs an attacker health takes about 20 points, or all when there are fewer.
- Points stay when the attackers leave. A defender alone inside removes about three a second.
- A zone of health takes 10 seconds and gives about 480 health (250 to 630, 29 times).

- 100 points win the match. On 26 December 2026 a match on Divide ended about two seconds after the owner's base reached 100, with 7,326 and 6,795 health left. The owner saw it as a defeat by capture. A match on Core the same day also ended soon after a base reached 100, with 1,685 and 807 health left.

**Seen once:** a match that ran out of time, on Wind Valley. The owner says that on time the points decide first, then the tanks left, then the health left. Nothing in the app uses that, because [the game names the winner](#who-won).

**Not known:** whether a player can see how many opponents stand in a base, or that a zone they took is closed. A tip must not use either before somebody has looked in the game.

### Tried with these: should you have captured

Tried on 24 matches, not built. A trial looked for moments in which the team could finish a capture before any known opponent came back within range of the base. It found none. One tank needs about 100 seconds, and a drive from base to base takes 80 to 90. So a tip that says "you should have captured" has no evidence. The trial covered only maps where both starting places were known.

## Who won

Outcome v2, from 26 December 2026. The last message of a match (`Multicast_SendEndGameStats`) holds the scoreboard and `WinningTeamIndex`. That is the result (`readWinner` in `src/decode/scoreboard.ts`). It is right however the match ended.

Version 1 knew only a team whose health fell to zero. A match won by capture had "No result", because both teams were alive. That rule remains for a build in which the field cannot be found.

**Evidence.** In all 16 recordings with a message, 9 wins and 7 losses, the field agrees with the health of the teams. Both numbers of a team occur as the winner. The recordings of matches that ended by capture or on time were deleted before this was found, so the field has not been compared in such a match yet.

- The message also has `MatchEndCondition`. It was 0 in all 16, so its other values are unknown.
- The numbers of the calls of this one class take one bit less than the reader expects of others. The same change for every class loses sightings and modules, so it holds only here.
- Without the message there is no result. Then [Left early](#left-early) applies.

## Good and bad ground

Ground v2 (`src/ground.ts`) colors the replay map with one switch. It adds up every loaded match on the same map and build, for our team only. Each hit counts where our tank fired, as damage dealt, and where our tank stood when hit, as damage taken. It is spread over 60 m around that place. Green places dealt more than they took, red places took more. Hits without a position are left out. A hit without a known shooter still counts as damage taken, so the total leans slightly red.

Version 1 also offered the opponents, one player, one match, the timeline and numbers. The owner asked for fewer controls. Add one back only when players ask for it.

This describes finished matches. With two to four matches per map it is no advice, and both start sides are mixed. Do not turn it into a rule before a place has evidence from many matches.

## Map pictures

All pictures come from the official repository of Stoke Games and are part of this one, see [their rules](../public/stoke/README.md). Dunes has no official picture, so it shows a grid. The board draws its own module icons.

`src/maps.ts` holds the centre and width of each picture in metres, read from the public TyrStats page code on 23 December 2026. The official pictures are the same files, byte for byte. Tracks from Core, Divide, Expanse, Ravine and Wind Valley were checked by eye against roads and rocks. The other maps are untested. Recheck after a map revision. The game puts a revision in the file name: build 43444 plays Core as `Map_Core_V2`. The app leaves the number out of the name and picture, because the official pictures of this build hold only one Core.

## Left early

A recording ends when the player leaves, and then it holds no result and no scoreboard. Standing v1 (`src/standing.ts`) says who was ahead, from the last known health of both teams:

| Share of all health that is ours | Words |
| --- | --- |
| 60% or more | Likely win |
| 40% or less | Likely loss |
| between | Nothing. The screens say only "Left early" |

**Evidence.** In 24 finished matches, the shares were looked at after every loss of a tank. When one team had 60% or more, it went on to win in 144 of 144 such moments. At 55% it was right in 200 of 202: match 39 turned around. Moments of one match are not independent, so this is 24 matches and not 144.

On 42 matches it gives 15 wins, 9 losses, 1 likely win, 7 likely losses and 8 that are too close. Two have a scoreboard but no winner. They are from before [the game's own word](#who-won) was read. The rule says nothing when there is a scoreboard, because then the player did not leave early. Without the health of both teams it says nothing either.

A likely win never counts as a win. Patterns counts it apart, and no tip uses it.

## Feedback on every new match

```sh
npm run watch -- "$HOME/Private/recordings"
```

`platform/local/watch.ts` looks at the folder every two seconds. Once a new recording stops growing it is converted, and the main page opens with that match on top. That takes a few seconds, most of them waiting for the file to rest. Everything lands in `Feedback` inside the folder, readable by you only:

| File | Holds |
| --- | --- |
| `Tyr Coach.html` | The page. Replaced after each new match. |
| `Evidence.md` | What all matches so far say about each tip |
| `Roster.tyr.json` | The newest 50 matches, or fewer when they are large, for **Open replay** |
| `matches/` | One converted file per match. It stays when the recording is gone. |

The date in the recording's header identifies a match. The game reuses file names, so a new match under an old name gets the next free number, and a copy of a known match replaces it. The date is the recording computer's own clock without a time zone. It decides which match is newest and only exists in the private export. An unreadable recording is skipped until its file changes. Changing the converter converts recordings again.

Your display name comes from the matches already converted, or from the latest `Roster*.tyr.json` in the folder. Without either, the first run asks for it. Add `--once` to handle what is there and stop, and `--quiet` to leave the browser alone. Each recording is read in a thread of its own, with at most half a gigabyte of memory and one minute.

## The same match from several players

Each replay names its match (`Matchdetailsid`, a UUID) and sends the clock of the server several times a second. In 34 replays, all had both, 24 different matches had 24 different ids, and the ten files that were there twice had the same ones. The report keeps them as `game`: the id, and by how many seconds the server's clock is ahead of the recording. That value stays within 0.2 to 1.3 seconds during a match. An update can only arrive late, so the largest difference counts.

`src/merge.ts` (Merge v1) makes one match out of all recordings with the same id:

- The player's own recording leads, otherwise the longest one of the team.
- A missing scoreboard and result come from any other recording.
- When a teammate's recording goes on longer, everything after the first one's end comes from there. Six of the first ten recordings stopped before the result, so this is the most common gap.
- The other team's recording never adds positions, hits or spotted times. The player could not know them, and the tips would judge with hindsight.
- Between the start and the end of the leading recording nothing is added. Two recordings can show one hit a little differently, and then it would count twice.

**Not proven yet:** no two people have recorded the same match so far. The rules are tested with a made-up match only. With the first real pair, compare the hits both show, and then decide whether a second recording can also fill holes in the middle.

## The decoder

`src/decode` is a TypeScript port of [tyr-replay-tools](https://github.com/legomaster188/tyr-replay-tools/tree/12a63f83c9ddb229ad405d859e38f3f146e0c4de) and of the converter that this project first wrote in Python. It needs no packages and adds about 15 kB (compressed) to the app. A worker runs it, so the page stays usable and can stop it after 60 seconds. It refuses compressed or encrypted files, checks every length and has a limit on its total work. The result passes the same checks as a saved report.

Python left the project on 24 December 2026, on the owner's request. Before that, both gave exactly the same match, value for value, for ten private recordings seen by each of their 16 players, 160 comparisons in all. Of 480 damaged copies, 479 were handled alike. The other one claims to be encrypted, which only the port refuses. The Python code is in the Git history up to the tag `before-overnight`.

After a change of the decoder, compare with a private report from before it. This names every match and field that differs:

```sh
npm run convert -- "$HOME/Private/recordings" --compare "$HOME/Private/Roster.tyr.json"
```

A replay does not say in words who recorded it, so the app asks once and then uses that name. In all ten recordings exactly one player carries an `Owner` property, and it was the recording player each time. All ten come from the same person, so this is not used yet. One recording from somebody else would show whether it can replace the question.

## Private batch review

Use a folder outside the project with 1 to 50 numbered files such as `TyrReplay1.replay` and `TyrReplay10.replay`. Leave out other recordings. Run from the project root. Enter your confirmed in-game display name at the hidden prompt. The optional `--host` argument is visible in shell history and process listings.

```sh
npm run convert -- "$HOME/Private/recordings"
```

The converter checks that the name resolves to one consistent account across every recording. It stops on missing or conflicting host identity, duplicate file numbers, decoding failures, output at least 60 million bytes, or an existing review. It creates a private `Review.tyr.json` in the input folder. Keep the file private because movement patterns and squad membership can still identify people.

The bundle holds `version: 1` and `matches` in numeric filename order. A match's `number` is the filename suffix. It carries no chronology. Only the private roster export adds `played`, the start of the match. Each match includes `squadSuggestion` using local aliases. The host's `outcome` is `win` or `loss` when the last message of the match [names the winner](#who-won), and otherwise only with a scoreboard and exactly one of two final team health pools at zero. Other outcomes stay null. The importer keeps decoded times and coordinates at their original precision. The decoder rounds sample times to milliseconds, so the final sample can exceed the raw replay duration by less than a millisecond.

## Optional named roster for private use

Add `--private-roster` to the batch command to produce a separate `Roster.tyr.json`. This file contains real display names. Keep it on your own computer, outside the project. The default `Review.tyr.json` continues to use aliases.

The private bundle has version 2. Each version 1 match gains a `roster` keyed by the exact player slots used for tracks and deaths. Its values contain only `name` and `tank`. Display names do not prove account ownership. The converter never adds account identifiers, parties or clans to these values.

Names lose control characters and characters that turn text around, because the report check refuses them. One player on 25 December 2026 had one. Use `roster[slot].tank` for display. The upstream scoreboard's legacy tank codes conflict with observed vehicles in build 43444. The converter follows player state → avatar → pawn class, then checks the vehicle tag if present. A tag can also resolve a missing class if it has an established one-to-one mapping for the build. A class or tag that is not in the list does not count against a known one. Unknown builds, missing evidence and conflicting mappings yield null. The default export retains its legacy fields for compatibility.

The build 43444 lookup in `src/decode/roster.ts` combines [decoder class notes](https://github.com/legomaster188/tyr-replay-tools/blob/12a63f83c9ddb229ad405d859e38f3f146e0c4de/tyr_replay/decode.py), observed vehicle abilities, [official renames](https://www.playtyr.com/dev-blog/717919626870130090) and [vehicle updates](https://www.playtyr.com/dev-blog/667259208409809493). Across ten recordings, 136 roster slots had both a matching pawn class and tag, 23 had a class alone and one had a tag alone. These are checks on internal consistency. TyrStats lists the same display name for 19 of the 20 vehicle codes. It still shows Deadeye, which the official renames change to Parallax. The Terrapin was missing from the list until 26 December 2026, because no recording before had one. Its tag 15491 fills the only gap between Stealth (15487) and Vanguard (15495), as the tags follow the alphabet in steps of 4. The three unnamed tanks in 65 live matches all had 2% camouflage, which the official data gives to no other tank. Its class has not been seen.

## Patterns

**Patterns** asks five questions about the matches of the chosen tank and map. Each has its own graph, with the answer above it. The calculations are in `src/stories.ts` (stories v1). They read the summary of each match (`src/brief.ts`, about 600 bytes) and never the replays, so a thousand matches are half a megabyte. On 42 matches, all five graphs, "usually" and the habits were the same as from the whole reports.

| Question | Graph | Speaks from |
|---|---|---|
| Trade: does a match bring more than it costs? | bars up for damage dealt and down for damage taken, one pair per match | one match |
| Range: at which distance does the damage go the wrong way? | two rows of bars, taken on the left and dealt on the right | 10 hits in 3 matches within 100 m |
| Opponents: which tanks win their fights with you? | two marks on one line per tank, the worst trade first | 10 hits in 3 matches with that tank |
| Survival: how early do you fall? | one mark per match on your place in the order your team fell | 5 matches |
| Armor: which side meets the shells, and does it hold? | shells by direction around the tank | 10 shells, and 10 on each side to compare them |

**Recordings miss some of the damage you deal.** In the four matches with a scoreboard, the recordings hold 5,550 of 6,782 damage dealt, between 42% and 99% per match. [Most of the reason](#running-totals-reloads-and-height) became known on 25 December 2026. So a graph never says you lose unless you took at least one and a half times what you dealt. The main page and the player summary lead with the scoreboard total and name the recorded amount below it. The Good trade tip shows the same total, at the owner's request. Trade shows the scoreboard total as an outline, and says "at least" while a match without a scoreboard could still change the count.

Shells from tanks the recording does not show have no distance and no name. In the first ten matches that was 3,859 of 20,000 damage taken. Range gives them their own row, because they may well come from far away. That is also why the headline speaks only about close fights.

Survival counts the last to fall and survivors as eighth. A player who was alive when a recording without a scoreboard stopped has no place. By chance the first three places hold three of eight matches, and the page says how many that would be. Armor uses only the tanks whose front stops shells when there are any, and names them. The three slices at the front cover 60 degrees to each side, the same as in the tips.

Left out after a look at the first ten matches:

- Time near teammates: the damage goes the wrong way about as much near teammates as far from them, so it had no story.
- Damage from hiding: known for three matches only.
- Assist: known for four matches only.
- Win rate: one player in eight decides little, and six of the ten recordings hold no result.
- Damage per minute: it follows how long the match lasts, and Survival tells the useful part.
- Tips over time: the main page already shows how often a tip came back.

Ten matches are few. Each headline reports what happened, not why, and none compares early matches with late ones.

### Stats

Stats (`src/stats.ts`, stats v1) holds the averages of each tank for one match. Win rate and assist were left out of the graphs above when ten matches held few of them. On 31 December 2026, the 160 matches of the owner held 110 results and 139 totals.

| Column | What it counts | Known in |
|---|---|---|
| Damage | Total of the scoreboard, as everywhere else | 139 of 160 |
| Assist | The assist of the scoreboard, [explained here](#running-totals-reloads-and-height). It is not spotting alone. | 139 |
| Blocked | Blocked damage of the scoreboard | 139 |
| Alive | Seconds from the moment tanks could drive until the player fell. A survivor lives until the end, if the recording has a scoreboard. | 160 |
| Wins | Share of the matches with a known result | 110 |

**A player who fell and left early has final totals too.** The running totals of the game stop when a tank is destroyed, apart from what arrives late, so the last one within the recording counts when it went on for at least 3 seconds. That adds 26 of the 47 matches without a scoreboard. For 896 tanks that fell in matches with a scoreboard, the total 3 seconds after the fall was the final one for damage in 887, for assist in 855 and for blocked in 896. All that was missing is 0.1% of the damage and 2.3% of the assist. Teammates still hit opponents that the player spotted. A player who was alive when such a recording stopped has no total, because it could still grow.

Each number is averaged over the matches where it is known. A tank needs five of those to lead a column. Below that, one good match decides: Tricera won both of its two matches and would lead the wins. Several recordings of one match fill in what the first one does not know. A summary from before that date has only the scoreboard's damage and the result.
