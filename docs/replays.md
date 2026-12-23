# Local replay import

This prototype reads a completed file locally. The decoder runs as a separate dependency. It is absent from the repository, automated tests and production. No upload or account link takes place.

## Try it with a personal recording

1. Enable replays in Tyr under Settings → Game. After the match ends, wait until the replay stops growing. Copy it out of `%LOCALAPPDATA%\Tyr\Saved\Demos` before Tyr rotates it. See [retention settings](https://www.playtyr.com/dev-blog/708904182867823583) and [folder details](https://www.tyrhq.com/guides/faq).
2. Keep the replay and its output outside the checkout. Use only a trusted personal recording in a disposable, offline environment. The external decoder parses binary data with no sandbox or resource limit provided by this adapter. Confirm game rules before using real recordings.
3. Use a reviewed copy of [tyr-replay-tools at 12a63f8](https://github.com/legomaster188/tyr-replay-tools/tree/12a63f83c9ddb229ad405d859e38f3f146e0c4de). Point Python at the directory containing the `tyr_replay` package. Example for macOS from the project root, assuming both the decoder checkout and recording are in a private folder.

```sh
umask 077
PYTHONPATH="$HOME/Private/tyr-replay-tools" python3 -B offline/replay.py "$HOME/Private/match.replay" > "$HOME/Private/match.json"
```

Run `python3 -B -m unittest discover -s offline` for synthetic checks without a recording or external library. Treat any nonzero exit as a failed import.

## Local verification

Ten private recordings on build 43444 passed decoding, normalization and JSON serialization in memory with Python 3.14. Four contained a scoreboard. The remaining six still yielded rosters, movement, death events and team health. Each roster had two teams of eight. Of 160 roster slots, 157 had at least one position. All 94 decoded deaths were retained but none included a confirmed location. This checks output structure and coverage. Accuracy against in-game playback still needs review.

Do not count a missing scoreboard as a win, loss or zero damage. A recording can stop before the match ends. Death maps must exclude unknown locations. A separate layer could show recent last observations with their age. Reject implausible movement jumps for speed analysis.

## Version 1

The [decoder implementation](https://github.com/legomaster188/tyr-replay-tools/blob/12a63f83c9ddb229ad405d859e38f3f146e0c4de/tyr_replay/decode.py) and [sample client](https://github.com/legomaster188/tyr-replay-tools/blob/12a63f83c9ddb229ad405d859e38f3f146e0c4de/examples/dump_match.py) informed the adapter.

| Output | Meaning and limits |
| --- | --- |
| `build`, `map`, `durationS` | Game changelist, first raw level name and replay end time in seconds. Confirm the level and clock offset against playback. |
| `scoreboard` | `missing` if no scoreboard rows decoded, `partial` if supplemented or missing damage, `present` otherwise. This does not certify complete recording coverage. |
| `players` | Match-local aliases in scoreboard order followed by other known team members. The fallback joins replicated PlayerState and PlayerRecord rows by name. Ambiguous player identities or conflicting team assignments stop the import. Team, internal tank code, total damage dealt and position history. Tank and damage may be null. Names, Steam identifiers, parties and clans stay out of the output. Movement can still identify a player. |
| `positions` | Samples with replay seconds `t` and world metres `x`, `y`. Join the player state actor through the active avatar link at each sample time. Skip missing or ambiguous links and respect changes when an avatar reappears. The decoder caps each actor track at 5,000 samples. Never extrapolate across gaps. |
| `deaths` | Victim alias, optional killer, seconds and optional location. Omit events without an identified victim. Exclude unknown locations from maps. |
| `teamHealth` | Shared team health readings. Missing readings do not imply zero health. |

The decoder currently returns an empty per-hit damage list. Its raw health attributes use reusable channel numbers. To build a **health lost** map, first validate channel lifetimes, player ownership, healing and respawns against playback. A fall in health alone cannot identify the shooter. Damage dealt by location requires separate evidence. Never spread a scoreboard total along a route.

Validate the first matches against the scoreboard, time of deaths, team labels and known spawn points. Calibrate each level before overlaying a minimap. Keep unobserved enemies out of decision checks. A recorded track does not imply the player saw it. Upstream can merge duplicate names before this adapter sees them. Never use these aliases or display names as authentication.

The [upstream MIT license](https://github.com/legomaster188/tyr-replay-tools/blob/12a63f83c9ddb229ad405d859e38f3f146e0c4de/LICENSE) includes notices for legomaster188 and Shiqan. Preserve both if bundling the decoder. Game permissions are separate.

## Local squad preview

Pass a locally confirmed Steam account identifier as the optional host_id keyword to normalize. The default command omits squad data. For a known host, squadSuggestion contains only the host slot, member slots, source and a review flag. An unresolved or ambiguous host produces no suggestion. Never use a display name to grant access.

A valid nonzero party identifier takes priority. Without one, the host's structured clan field suggests same-team members, even when the displayed name has no tag. Guests and separate parties can make this inference inaccurate. Prompt for review on clan fallback or disagreement. A missing clan leaves the host alone. Suggestions are local until the host accepts or corrects them. The Activity must handle sign-in separately.

## Private batch review

Use a folder outside the project with 1 to 50 numbered files such as `TyrReplay1.replay` and `TyrReplay10.replay`. Leave out other recordings. Run from the project root on a Mac with a reviewed decoder. Enter your confirmed in-game display name at the hidden prompt. The optional `--host` argument is visible in shell history and process listings.

```sh
PYTHONPATH="$HOME/Private/tyr-replay-tools" python3.14 -B offline/batch.py "$HOME/Private/recordings"
```

The converter checks that the name resolves to one consistent account across every recording. It stops on missing or conflicting host identity, duplicate file numbers, decoding failures, output at least 60 million bytes, or an existing review. It creates a private `Review.tyr.json` in the input folder. Keep the file private because movement patterns and squad membership can still identify people.

The bundle holds `version: 1` and `matches` in numeric filename order. A match's `number` is the filename suffix. It carries no chronology. Each match includes `squadSuggestion` using local aliases. The host's `outcome` is `win` or `loss` only with a present scoreboard and exactly one of two final team health pools at zero. Other outcomes stay null. The importer keeps decoded times and coordinates at their original precision. The decoder rounds sample times to milliseconds, so the final sample can exceed the raw replay duration by less than a millisecond.
