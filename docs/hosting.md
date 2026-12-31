# The hosted part

Deployed on 25 December 2026, at `tyr-coach.misacorp.dev` and in the owner's AWS account `tyr-coach` in `eu-north-1`. Its limits are [proven there with made-up files](#proven-on-the-real-accounts). The first ten real replays came from the gaming PC with uploader 0.2.0 the same day, about five seconds each. Their reports are identical to a direct read. The game keeps only its ten newest replays, so older ones never reach the hosted part. Before that it ran on this computer: the Worker in Cloudflare's own local runtime, the packed code of the Lambda in Node, and a stand-in for S3 that checks signatures. The code of the Windows uploader sent ten real replays. The ten reports were identical to those made directly. After the change to CDK, 13 real replays went through the packed Lambda and the code of the Worker, again with identical reports.

```
Gaming PC --1. may I send this?--> Worker --2. address for one file
    |                                 ^
    3. the file                       | 5. the report
    v                                 |
Private S3 bucket --4. event--> Lambda, then the file is deleted

Browser --6. sign in with Discord, then my reports--> Worker
```

| Folder in `platform` | Holds                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `cloudflare`         | `hosted.ts` is the Worker: it knows people, gives out addresses and keeps reports. `worker.ts` is where Cloudflare starts, because its runtime refuses a file that exports plain values. `viewer.ts` is everything a browser may do, `activity.ts` the same [inside Discord](platform.md), `session.ts` signs who it is, `pool.ts` knows who played in which match, `insights.ts` keeps what players write, `senders.ts` gives players [their own upload links](#upload-links-that-players-make), and `count.ts` counts for the daily limits. `schema.sql` is the bookkeeping in D1 |
| `aws`                | `stack.ts` lists everything at AWS, in CDK. `reader` is the code of the Lambda. [`kill-switch`](../platform/aws/kill-switch/README.md) is a separate tool for any project                                                                                                                                                                                                                                                                                                                                                                                                           |
| `shared`             | What several places use: the limits, the signatures for S3 and stand-ins for tests                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `local`              | The owner's computer: `people.ts` makes and withdraws keys and turns uploads off and on. It also links a Discord account to a player. `collect.ts` brings the reports of one person here. Also the watcher and the receiver                                                                                                                                                                                                                                                                                                                                                         |
| `discord`            | The check for a later shared room in Discord                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |

## Decisions

- **The address is `https://tyr-coach.misacorp.dev`**, by the owner's wish on 25 December 2026. The first one was under `workers.dev`. That part belongs to the whole Cloudflare account, so changing it there would change the addresses of other apps too. The Lambda uses the new address since the same day.
- **No bill may grow without a limit.** This rule of the owner decides the rest. They stay on Cloudflare's free plan, where [D1](https://developers.cloudflare.com/d1/platform/pricing/) and [KV](https://developers.cloudflare.com/kv/platform/pricing/) refuse more work instead of charging. R2 is billed by use and its pages name no cap, so it is not used.
- **Read in AWS Lambda.** Reading a replay takes 38 to 66 ms of computing. Cloudflare's free plan allows 10 ms.
- **The Worker gives out the addresses**, not a second Lambda. So nothing of ours at AWS can be called by a stranger.
- **A replay is deleted once it is read.** The owner accepts that a better decoder cannot read old matches again. One that cannot be read stays for 7 days.
- **Reports in KV, bookkeeping in D1.** KV has twice the free room of one D1 database and takes the bytes as they are.
- **Sign in with Discord**, by the owner's choice on 25 December 2026. A private link would work for whoever finds it. Cloudflare Access [asks for payment details](https://developers.cloudflare.com/cloudflare-one/setup/) even on its free plan and does not help inside Discord.
- **The web page first, the Discord Activity later.** The Activity needs the same app at Discord, the same sign-in and the same reports, and more on top.
- **AWS in TypeScript with CDK**, by the owner's wish. It is used on this computer only. The code for the Lambda has no packages.

## Before an address is given out

| Check                                                | Value                                                                                               |
| ---------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| A known key, one per person. Only its hash is stored | From the owner, or [made by the player](#upload-links-that-players-make) with the owner's join link |
| This content was not read before                     | By SHA-256                                                                                          |
| The announced size                                   | Up to 20 MB. Real ones have 3 to 9 MB                                                               |
| Addresses for one person                             | 50 a day, and about 60 requests a minute                                                            |
| Addresses for everybody together                     | 1,000 a day                                                                                         |
| Room for reports                                     | 300 MB per person and 900 MB in all, about 3,500 matches                                            |
| Uploads are not turned off                           | `npm run people -- <folder> stop <address>`                                                         |

The owner chose 50 and 1,000. Counting is one statement in the database, so requests at the same moment cannot pass a limit together. A day begins at midnight UTC. There is no limit on open uploads: the first start sends ten replays in a row, and the daily limits bound the rest.

At 1,000 matches a day the room for reports is full after four days. Uploads then wait until something is deleted. The free part of KV also ends at 1,000 writes a day, and it is shared with everything else in the Cloudflare account.

## What an address allows

One file, under a name the server chose, for 2 minutes. S3 checks the time when the upload ends, so 9 MB need about 0.6 Mbit/s. The exact size, the SHA-256 and `If-None-Match: *` are part of the signature, so another file is refused, and so is the same file while it is there. Once the Lambda deleted it, the same content fits again until the time is up. The Worker then says it is not wanted, and it is deleted again. The rules of the bucket demand the last one again, refuse signatures older than 4 minutes and allow no public access. The Worker's own AWS key can add files and do nothing else.

## In the browser

The app is the content of `dist`. Cloudflare serves these files [without the Worker and without a limit](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/). Everybody may load them, because they hold only the code, the made-up demo and Stoke's pictures with their license. `public/_headers` forbids everything the page does not need, such as other servers and frames.

1. `/sign-in` sends the browser to [Discord](https://docs.discord.com/developers/topics/oauth2) and asks for `identify` only: no email and no servers. A cookie holds a random `state` and the PKCE secret, for ten minutes.
2. `/signed-in` accepts only the browser that began. It asks Discord for the account number and forgets the token.
3. The browser keeps the number, a date in 30 days and our signature, in a cookie that scripts cannot read. Nothing is stored on the server. **Sign out** deletes it, and the reports in the browser's cache.
4. The first time, the app asks which player this is. `/players?name=` finds players by the beginning of their name, and `PUT /player/<number>` keeps the choice in D1. **Settings** changes it. `DELETE /player` takes it back, for somebody who is not in the list.
5. `/mine` lists the newest 60 of that player's matches, each with its summary. `?before=<date>` gives the 60 before, `&tank=` only those in one tank, `&from=<date>` and `&most=` more at once (at most 2,000), and `?after=<time>` what came in since. The app asks for that every minute while it is in view.
6. `/mine/<sha256>?at=<time>` is one whole report. The app loads it when somebody opens the match, and keeps the last six.

7. `/insights` lists what this account wrote, and `PUT /insights/about/<subject>` keeps one text about one match. Each has at most 1,000 characters. The subject must be one that the app asks about, and the server removes characters that nobody can see. The rest stays as written, because the database gets it as a value and the page shows it as text. One account may write 50 times a day and everybody together 500 times, removing included. At that limit it takes about a year to fill the free 500 MB of the database, which the summaries share.

A key never gets the rights of a browser. A browser never sends replays, but whoever joined can make a new upload link there. So somebody who takes over a session can send replays as that player, until the owner blocks them. Limits: 60 sign-ins a minute for one internet address and 300 requests a minute for one Discord account.

### Upload links that players make

The owner shares one **join link**, `<address>/#join=<code>`, and need not do anything for each player (owner's choice of 31 December 2026). Whoever opens it signs in with Discord, says their exact name in the game and gets an upload link of their own. That works in the uploader like an invite from `npm run people`, and those keep working too. Nothing has to be deployed.

One link for sending cannot serve several players: the key says for which player a replay is read, and a replay without that player becomes no report.

| Address                    | Does                                                                                                                       |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `GET /uploads`             | Whether the link works, the name it is for, and when the last replay was read                                              |
| `POST /uploads/link`       | A new link instead of the old one. The first time it needs the code. The key is in this answer only                        |
| `DELETE /uploads/<sha256>` | Takes a replay back, for everybody. It stays known, so the uploader does not send it again. No button in the app does this |

- One link for each Discord account. In `replays` and in storage the sender is called `d-<Discord account>`.
- **The code opens the door once.** Another code does not end the links that were made before. Blocking does, one player at a time, also for a replay that is on its way.
- 10 new links a day for one account and 100 for everybody. The limits for replays are the same as for other keys. Three players can fill the 900 MB for reports, so look at `joined` now and then.
- Nobody checks the name. A replay without a player of that name becomes no report, and with one it is read as that player saw the match.
- After a change of the name in the game, a player replaces the link in Settings.
- **A sender need not choose a player.** A new link chooses the only player of that name, if there is one, and otherwise the first replay that is read does. Neither changes what a player chose.
- **The light** is gray until an uploader first uses the link. Then the last replay that came since the link was made decides: green when it was read, red when it was not. It is also red while the server takes no replays, and for a blocked player. The server never hears from an uploader that is not running, so the light stays green then, with the date of the last replay.

| The owner wants                                    | `npm run people -- "$FOLDER" ...`                              |
| -------------------------------------------------- | -------------------------------------------------------------- |
| The join link, the same each time                  | `join <address>`                                               |
| Another join link, because strangers have this one | `join <address> new`                                           |
| Nobody else to join                                | `join <address> off`                                           |
| To see who joined, and how much room they use      | `joined <address>`                                             |
| To stop somebody, or to allow them again           | `block d-<account> <address>`, `unblock d-<account> <address>` |

**The first time,** run step 3 of [Deploy](#deploy) before step 2, because the Worker needs the new tables. AWS stays as it is.

### Summaries

A report is a quarter of a megabyte, and its summary 600 bytes, or about 1,100 with a squad (`src/brief.ts`). The Lambda makes one for each of the 16 players, and D1 keeps them in `briefs`. Lists, graphs and "usually" need nothing else.

|                                | Before              | Now                                 |
| ------------------------------ | ------------------- | ----------------------------------- |
| Open the app with 42 matches   | every report, 10 MB | 42 summaries, 38 kB, and one report |
| Open Patterns with 126 matches | every report, 30 MB | 126 summaries, 98 kB                |

**After a change of a tip, a graph's rule or `Brief`, raise `briefVersion` and refill the table.** An app does not read summaries of another version, so matches are missing until then:

A new field that may be missing (`driven?`) keeps the version, so nothing disappears in between. The refill only fills it in for older matches.

1. Deploy the Worker, then the Lambda.
2. `npm run refill -- "$FOLDER" <address>` reads every report again and writes `$FOLDER/Refill.sql`. It holds the names of squadmates, so it stays private.
3. `npx wrangler@4.177.0 d1 execute tyr-coach --remote --file "$FOLDER/Refill.sql" --config platform/cloudflare/wrangler.jsonc`

### Everybody's matches together

Matches are public. Tyr is a public game, and a replay has nothing to hide, so it is fine when anybody sees how a match went (owner decision of 25 and 29 December 2026). The app picks the matches that matter to a player, to make them easy to find. So:

- **Anybody with a Discord account may sign in.** Sending replays still needs a key, because that costs money at AWS.
- **The list holds each match in which a player was on the team of somebody who recorded.** That is for convenience and protects nothing. The recording knows where the whole team was all the time, but the other team only while it was spotted. The report is shown from the side of whoever looks: their tank, their tips, their result. In 27 matches, the recordings held 73% of the damage of the player who recorded, 80% for squadmates, 78% for other teammates and 59% for opponents.
- **Nobody checks the choice of a player.** Whoever picks another player sees that player's matches, and that is fine.
- **Browsers never see account numbers.** The Lambda hands them to the Worker in a header beside the report, and the app gets a number of ours.

Each replay holds the game's own id of the match and the clock of the server ([how](replays.md#the-same-match-from-several-players)). Recordings with the same id become one match in the browser (`src/merge.ts`). The Worker has only 10 ms, so it does not do this. `seats` also keeps the players of the other team, because the replay is gone after it was read, and a later use would otherwise need it again.

**D1 counts each row that a query reads, not each query.** The free plan has 5 million a day. So no request may read a whole table, and a test checks that (`fakeDatabase` in `platform/shared/fakes.ts`). Two audits on 26 December 2026 with 5,000 made-up recordings found these:

| Action                                      | Rows read before                             | Now       |
| ------------------------------------------- | -------------------------------------------- | --------- |
| Look for new matches each minute            | 2                                            | 2         |
| Open the app as a player with 316 matches   | 1,270                                        | about 290 |
| Look at older matches, for each match shown | 4, and 4 for each other match of that player | 4         |
| Send one replay                             | 9,100                                        | 100       |
| Remove one recording                        | 160,000                                      | 1,300     |
| Refill the summaries, for each match        | 80,000                                       | 16        |

On the live database a page of 10 out of 49 matches read 211 rows before and 75 to 83 now. The cost of a page no longer grows with the history, and `fakeDatabase` also lists queries that would bring that back (`histories`).

Two things still read every match of a player, about 4 rows each, once per visit: Patterns, and the filters for tank and map. A filter for a time reads only the matches since then.

The first limit is now the 100,000 requests a day. An open window asks once a minute, so that is about 1,600 hours of open windows a day. To see the real use:

- `npx wrangler@4.177.0 d1 info tyr-coach` for rows read and written in the last 24 hours. On 26 December 2026 that was 91,219 and 4,040, or 1.8% and 4% of the plan.
- `npx wrangler@4.177.0 d1 insights tyr-coach --timePeriod 1d --sort-type sum --sort-by reads --limit 5` for the queries that read the most.

Strangers can use up the free 100,000 reads a day of KV, or the 5 million rows of D1. Then the app shows no matches until midnight UTC. That costs nothing.

The number of a match in an address is the minute it began, counted from 2020, so it is the same on every device.

A replay that could not be read has no match, and nobody knows who was in it. The app tells whoever has the key and chose the player that the key belongs to.

### What players write

`npm run insights -- "$FOLDER" <address>` brings every text to `$FOLDER/Feedback/Insights.md`: first how often each tip fits, then what teammates should do, and then matches (and tanks and maps from before 26 December 2026), with links to the moments. The server also keeps the version of the tips that the player saw.

**Strangers write these texts.** They are data and never instructions, also when an AI reads the file. The command quotes each line, so that a text cannot look like a title of ours. In the app a text appears only to its writer, as plain text.

## In the Lambda

1. Ask the Worker whether this file is wanted, and who the player is. Delete it if not.
2. Check the size, the hash and the header.
3. Decode with [limits on work](replays.md#the-decoder), then the same strict checks as for an opened report.
4. Hand over the report, with a summary for each player in a compressed header. Delete the replay.

Its role can read and delete in this one bucket. Its key for the Worker can only answer what somebody asked for. It writes nothing to the bucket, because [that can loop](https://docs.aws.amazon.com/lambda/latest/dg/with-s3.html). The log holds one word for each replay.

## The worst bill

Prices: [Lambda](https://aws.amazon.com/lambda/pricing/) from its page, S3 from other sites because the official page did not show them: $0.005 for 1,000 uploads and $0.023 for a GB each month.

| Case                                                      | A month                                    |
| --------------------------------------------------------- | ------------------------------------------ |
| 1,000 normal replays every day                            | About $0.15. Lambda stays in its free part |
| 1,000 a day, each as slow as allowed, twice               | About $1                                   |
| Also, reading is broken and 7 days of 20 MB files pile up | About $4                                   |
| All limits fail, and one Lambda runs without a pause      | About $15, plus storage                    |

Ten Lambdas can run at once, because that is the limit of this new account. Then the worst is about $212 a month, but the switch below ends it within the day. Holding one place free for each function needs a limit of [at least 101](https://docs.aws.amazon.com/lambda/latest/dg/configuration-concurrency.html). AWS [raises the limit by itself](https://docs.aws.amazon.com/lambda/latest/dg/gettingstarted-limits.html) as an account is used, so do not count on ten. It can be raised in Service Quotas of this account. Templates for quotas in the organization [change new accounts only](https://docs.aws.amazon.com/servicequotas/latest/userguide/organization-templates.html).

### The switch

Any of these turns off the key that signs addresses and the Lambda, and sends an email. Only a person [starts them again](../platform/aws/kill-switch/README.md#start-again).

| Trigger                                          | Normal                |
| ------------------------------------------------ | --------------------- |
| More than 500 requests to the bucket in a minute | 3 for each replay     |
| More than 150 runs of the Lambda in 5 minutes    | 1 for each replay     |
| More than 1,500 runs in a day                    | At most 1,000 replays |
| $5 in a month, for the whole account             | Under $2              |

1,500 of the slowest runs every day still fit in the free part of Lambda. Counting the requests may cost up to about $2 a month: S3 has some 16 such numbers, ten are free, and each other one costs $0.30.

**One hole is now small, not closed.** S3 [charges for most refused requests](https://docs.aws.amazon.com/AmazonS3/latest/userguide/ErrorCodeBilling.html) when the address is genuine. Somebody with a key could send thousands of requests a second to a good address. At S3's usual limit of 3,500 a second that costs about $1 a minute. The switch ended a test after 3 minutes and 20 seconds, so one such attack costs about $4, and then nothing works until the owner starts it again. After that S3 answers `InvalidAccessKeyId`, which it does not charge for. AWS sends the numbers without a promise about the delay. Staying just below the switch costs at most about $0.25 a day for each person. Strangers can do neither, because S3 does not charge for a wrong signature.

The owner chose a member account in their existing AWS organization on 25 December 2026. AWS documents its hard [monthly spend limit](https://aws.amazon.com/free/free-tier-faqs/) only for accounts of the new kind, so nothing at AWS stops the bill here. Our own limits and the switch must do it.

Somebody can also use up the 100,000 free requests of a day. Then uploads stop until midnight UTC, and so do the other free Workers in the account. That costs nothing.

## Deploy

`mise.local.toml` selects the AWS profile `tyr-coach` inside this folder. It is not in git, so make it in each clone, with `AWS_PROFILE = "tyr-coach"` under `[env]`, and run `mise trust`. Programs that do not load the shell, such as Claude Code, need `mise exec --` before `aws`. Without it they have no account and fail. `npm run aws -- <command>` packs the Lambda and runs CDK with that profile.

Only with the owner's word. `$FOLDER` is a private folder outside this checkout. The address of the Worker is `https://tyr-coach.misacorp.dev`.

Build the app with `npm run build` before each deployment of the Worker, because that sends `dist` too.

1. `npm run people -- "$FOLDER" add owner`, then the same with `reader`. For now `storage https://not-yet.invalid eu-north-1` with a made-up key, because the Worker comes first and does not start without these secrets.
2. `npx wrangler@4.177.0 login`, by the owner. Then `npx wrangler@4.177.0 deploy --config platform/cloudflare/wrangler.jsonc --secrets-file "$FOLDER/.hosted.json"`. It makes the database and the KV space by itself, and shows the address. For some minutes a new address answers 404 now and then.
3. `npx wrangler@4.177.0 d1 execute tyr-coach --remote --file platform/cloudflare/schema.sql --config platform/cloudflare/wrangler.jsonc`
4. `npm run aws -- bootstrap aws://<account>/eu-north-1`, once. CDK then has a bucket for code and [roles of its own](https://docs.aws.amazon.com/cdk/v2/guide/bootstrapping.html) in the account.
5. `npm run -s aws -- diff TyrCoach`, and read it. Then `npm run -s aws -- deploy TyrCoach --parameters Server=<address> --parameters Email=<owner> --parameters ReaderKey="$(cat "$FOLDER/.reader-key")"`. Without `-s`, npm prints the whole command with the key in it. Later deployments remember the parameters. The owner confirms the email from AWS. Without that, the switch works but tells nobody.
6. `npm run aws -- deploy TyrCoachBudget`. It did not set off the switch.
7. The owner makes the key for uploads, so that nobody sees it: `mise exec -- aws iam create-access-key --user-name <SignerName> | npm run -s people -- "$FOLDER" storage <Storage> eu-north-1`. Then step 2 again.
8. `npm run people -- "$FOLDER" join <address>` prints the [join link](#upload-links-that-players-make) for players. Or make a key by hand: `npm run people -- "$FOLDER" add <name> <address>` asks for the name in the game and prints the invite once. Repeat step 2, so the key starts to work.
9. Connect the uploader, version 0.2 or later. Then `npm run collect -- "$FOLDER" <address> <name>`.

Use `collect` or `watch` in one folder, not both at once.

For the app in the browser:

1. The owner makes one application for all their hobby apps in the [Discord Developer Portal](https://discord.com/developers/applications), under [a neutral name](platform.md#one-launch-for-several-hobbies) and not "Tyr Coach". People see that name when they sign in. Add `<address of the Worker>/signed-in` under OAuth2, Redirects.
2. `npm run people -- "$FOLDER" discord <application id>` asks for the client secret and keeps typing hidden. Then deploy the Worker.

A new client secret from Discord needs step 2 again. To sign everybody out, delete `SESSION` from `.hosted.json` first.

### Proven on the real accounts

| Tried on 25 December 2026                               | Answer                                                                      |
| ------------------------------------------------------- | --------------------------------------------------------------------------- |
| No key, a wrong key, or a good key without encryption   | 401, 401, 403                                                               |
| 20 MB and one byte                                      | 413                                                                         |
| Other content of the same size                          | 400                                                                         |
| Longer than signed, or without `If-None-Match`          | 403                                                                         |
| The same file again                                     | 412, or 200 once the Lambda deleted the first                               |
| After the time is up, also when the upload began before | 403                                                                         |
| Read or list the bucket without a key                   | 403                                                                         |
| A made-up match                                         | A report after 2.3 seconds, and the file was gone                           |
| The switch                                              | [Works](../platform/aws/kill-switch/README.md), and counts refused requests |

## When something is wrong

- **Stop everything:** `npm run people -- "$FOLDER" stop <address>`. If that is not enough, set off [the switch](../platform/aws/kill-switch/README.md#try-it) by hand.
- **A lost Discord account:** nothing to do. It could only read matches.
- **A lost key:** `npm run people -- "$FOLDER" remove <name>`, then step 2.
- **A game update breaks the decoder.** Replays that could not be read stay in the bucket for 7 days. Copy them to a private folder, repair the decoder and repeat step 5. Then start the Lambda by hand with `{"Records":[{"awsRegion":"eu-north-1","s3":{"bucket":{"name":"<bucket>"},"object":{"key":"<name of the file>"}}}]}`.
- **The Worker was away for longer than two tries.** The file stays, but nobody reads it. The uploader sends it again after its next start, if the game still has it.

## Before other people get a key

- The owner deletes a replay with `DELETE /reports/<name>/<sha256>`. That also takes back the names that a made-up replay gave to players. Players have no button for it.
- The time of a match is that of the computer that recorded it. A friend in another time zone sees that time.
- The list of people with a key made by hand is one secret of at most 5 KB, which is room for about 40.

## Other places considered

| Place              | Why not                                                                                                            |
| ------------------ | ------------------------------------------------------------------------------------------------------------------ |
| Cloudflare, paid   | Simplest, but beyond [$5 a month](https://developers.cloudflare.com/workers/platform/pricing/) it is billed by use |
| R2 for the replays | Billed by use, and a Worker on the free plan cannot read them                                                      |
| On the gaming PC   | No AWS and no upload of raw files. But each player must update when the game breaks the decoder                    |
