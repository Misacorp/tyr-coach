# The hosted part

Built on 25 December 2026. **Not deployed.** It ran on this computer: the Worker in Cloudflare's own local runtime, the packed code of the Lambda in Node, and a stand-in for S3 that checks signatures. The code of the Windows uploader sent ten real replays. The ten reports were identical to those made directly. After the change to CDK, 13 real replays went through the packed Lambda and the code of the Worker, again with identical reports. No part has been tried against a real account.

```
Gaming PC --1. may I send this?--> Worker --2. address for one file
    |                                 ^
    3. the file                       | 5. the report
    v                                 |
Private S3 bucket --4. event--> Lambda, then the file is deleted
```

| Folder in `platform` | Holds |
| --- | --- |
| `cloudflare` | `hosted.ts` is the Worker: it knows people, gives out addresses and keeps reports. `worker.ts` is where Cloudflare starts, because its runtime refuses a file that exports plain values. `schema.sql` is the bookkeeping in D1 |
| `aws` | `stack.ts` lists everything at AWS, in CDK. `reader` is the code of the Lambda. [`kill-switch`](../platform/aws/kill-switch/README.md) is a separate tool for any project |
| `shared` | What several places use: the limits, the signatures for S3 and stand-ins for tests |
| `local` | The owner's computer: `people.ts` makes and withdraws keys and turns uploads off and on. `collect.ts` brings the reports of one person here. Also the watcher and the receiver |
| `discord` | The check for a later Discord activity |

## Decisions

- **No bill may grow without a limit.** This rule of the owner decides the rest. They stay on Cloudflare's free plan, where [D1](https://developers.cloudflare.com/d1/platform/pricing/) and [KV](https://developers.cloudflare.com/kv/platform/pricing/) refuse more work instead of charging. R2 is billed by use and its pages name no cap, so it is not used.
- **Read in AWS Lambda.** Reading a replay takes 38 to 66 ms of computing. Cloudflare's free plan allows 10 ms.
- **The Worker gives out the addresses**, not a second Lambda. So nothing of ours at AWS can be called by a stranger.
- **A replay is deleted once it is read.** The owner accepts that a better decoder cannot read old matches again. One that cannot be read stays for 7 days.
- **Reports in KV, bookkeeping in D1.** KV has twice the free room of one D1 database and takes the bytes as they are.
- **AWS in TypeScript with CDK**, by the owner's wish. It is used on this computer only. The code for the Lambda has no packages.

## Before an address is given out

| Check | Value |
| --- | --- |
| A known key, one per person. Only its hash is stored | Invite only |
| This content was not read before | By SHA-256 |
| The announced size | Up to 20 MB. Real ones have 3 to 9 MB |
| Addresses for one person | 50 a day, and about 60 requests a minute |
| Addresses for everybody together | 1,000 a day |
| Room for reports | 300 MB per person and 900 MB in all, about 3,500 matches |
| Uploads are not turned off | `npm run people -- <folder> stop <address>` |

The owner chose 50 and 1,000. Counting is one statement in the database, so requests at the same moment cannot pass a limit together. A day begins at midnight UTC. There is no limit on open uploads: the first start sends ten replays in a row, and the daily limits bound the rest.

At 1,000 matches a day the room for reports is full after four days. Uploads then wait until something is deleted. The free part of KV also ends at 1,000 writes a day, and it is shared with everything else in the Cloudflare account.

## What an address allows

One file, under a name the server chose, for 30 seconds. The exact size, the SHA-256 and `If-None-Match: *` are part of the signature, so another file or a second use is refused. The rules of the bucket demand the last one again, refuse signatures older than a minute and allow no public access. The Worker's own AWS key can add files and do nothing else.

## In the Lambda

1. Ask the Worker whether this file is wanted, and who the player is. Delete it if not.
2. Check the size, the hash and the header.
3. Decode with [limits on work](replays.md#the-decoder), then the same strict checks as for an opened report.
4. Hand over the report. Delete the replay.

Its role can read and delete in this one bucket. Its key for the Worker can only answer what somebody asked for. It writes nothing to the bucket, because [that can loop](https://docs.aws.amazon.com/lambda/latest/dg/with-s3.html). The log holds one word for each replay.

## The worst bill

Prices: [Lambda](https://aws.amazon.com/lambda/pricing/) from its page, S3 from other sites because the official page did not show them: $0.005 for 1,000 uploads and $0.023 for a GB each month.

| Case | A month |
| --- | --- |
| 1,000 normal replays every day | About $0.15. Lambda stays in its free part |
| 1,000 a day, each as slow as allowed, twice | About $1 |
| Also, reading is broken and 7 days of 20 MB files pile up | About $4 |
| All limits fail, and one Lambda runs without a pause | About $15, plus storage |

Ten Lambdas can run at once, because that is the limit of this new account. Then the worst is about $212 a month, but the switch below ends it within the day. Holding one place free for each function needs a limit of [at least 101](https://docs.aws.amazon.com/lambda/latest/dg/configuration-concurrency.html). AWS [raises the limit by itself](https://docs.aws.amazon.com/lambda/latest/dg/gettingstarted-limits.html) as an account is used, so do not count on ten. It can be raised in Service Quotas of this account. Templates for quotas in the organization [change new accounts only](https://docs.aws.amazon.com/servicequotas/latest/userguide/organization-templates.html).

### The switch

Any of these turns off the key that signs addresses and the Lambda, and sends an email. Only a person [starts them again](../platform/aws/kill-switch/README.md#start-again).

| Trigger | Normal |
| --- | --- |
| More than 500 requests to the bucket in a minute | 3 for each replay |
| More than 150 runs of the Lambda in 5 minutes | 1 for each replay |
| More than 1,500 runs in a day | At most 1,000 replays |
| $5 in a month, for the whole account | Under $2 |

1,500 of the slowest runs every day still fit in the free part of Lambda. Counting the requests may cost up to about $2 a month: S3 has some 16 such numbers, ten are free, and each other one costs $0.30.

**One hole is now small, not closed.** S3 [charges for most refused requests](https://docs.aws.amazon.com/AmazonS3/latest/userguide/ErrorCodeBilling.html) when the address is genuine. Somebody with a key could send thousands of requests a second to a good address. That is why it lives for 30 seconds, but at S3's usual limit of 3,500 a second it still costs about $1 a minute, for up to 25 minutes a day. The switch should end it after some minutes. AWS sends these numbers without a promise about the delay, and does not say plainly that refused requests are counted. So prove it before anybody else gets a key. Strangers cannot do this, because S3 does not charge for a wrong signature.

The owner chose a member account in their existing AWS organization on 25 December 2026. AWS documents its hard [monthly spend limit](https://aws.amazon.com/free/free-tier-faqs/) only for accounts of the new kind, so nothing at AWS stops the bill here. Our own limits and the switch must do it.

Somebody can also use up the 100,000 free requests of a day. Then uploads stop until midnight UTC, and so do the other free Workers in the account. That costs nothing.

## Deploy

`mise.local.toml` selects the AWS profile `tyr-coach` inside this folder. It is not in git, so make it in each clone, with `AWS_PROFILE = "tyr-coach"` under `[env]`, and run `mise trust`. Programs that do not load the shell, such as Claude Code, need `mise exec --` before `aws`. Without it they have no account and fail. `npm run aws -- <command>` packs the Lambda and runs CDK with that profile.

Only with the owner's word, and not tried yet. `$FOLDER` is a private folder outside this checkout. The address of the Worker is `https://tyr-coach.<subdomain>.workers.dev`.

1. `npm run people -- "$FOLDER" add owner`, then the same with `reader`.
2. `npm run aws -- bootstrap aws://<account>/eu-north-1`, once. CDK then has a bucket for code and [roles of its own](https://docs.aws.amazon.com/cdk/v2/guide/bootstrapping.html) in the account.
3. `npm run aws -- diff TyrCoach`, and read it. Then `npm run aws -- deploy TyrCoach --parameters Server=<address> --parameters Email=<owner> --parameters ReaderKey="$(cat "$FOLDER/.reader-key")"`. It shows the names for the next steps.
4. The owner confirms the email from AWS. Without that, the switch works but tells nobody.
5. `npm run aws -- deploy TyrCoachBudget`. This may set off the switch, if Budgets sends a message to test the topic. Then start the Lambda [again](../platform/aws/kill-switch/README.md#start-again).
6. `aws iam create-access-key --user-name <SignerName> | npm run -s people -- "$FOLDER" storage <Storage> eu-north-1`
7. `npx wrangler@4.177.0 login`, by the owner. Then `npx wrangler@4.177.0 deploy --config platform/cloudflare/wrangler.jsonc --secrets-file "$FOLDER/.hosted.json"`. It should make the database and the KV space by itself.
8. `npx wrangler@4.177.0 d1 execute tyr-coach --remote --file platform/cloudflare/schema.sql --config platform/cloudflare/wrangler.jsonc`
9. `npm run people -- "$FOLDER" add <name> <address>` asks for the name in the game and prints the invite once. Repeat step 7, so the key starts to work.
10. Prove the list below, with made-up files.
11. Connect the uploader, version 0.2 or later. Then `npm run collect -- "$FOLDER" <address> <name>`.

Use `collect` or `watch` in one folder, not both at once.

### To prove on real S3

The pages of AWS we could read do not say these plainly.

- Another size than the signed one is refused, and so is other content.
- An address works once, and not after 30 seconds.
- An upload that began in time may take longer than 30 seconds.
- A file that is gone gives 404 to the Lambda, not 403.
- The switch [works](../platform/aws/kill-switch/README.md#try-it): the key is off, an address given out before is refused, and the Lambda takes concurrency 0 although the account has only ten.
- Refused requests count in the number that the switch watches, and how late it comes.

## When something is wrong

- **Stop everything:** `npm run people -- "$FOLDER" stop <address>`. If that is not enough, set off [the switch](../platform/aws/kill-switch/README.md#try-it) by hand.
- **A lost key:** `npm run people -- "$FOLDER" remove <name>`, then step 7.
- **A game update breaks the decoder.** Replays that could not be read stay in the bucket for 7 days. Copy them to a private folder, repair the decoder and repeat step 3. Then start the Lambda by hand with `{"Records":[{"awsRegion":"eu-north-1","s3":{"bucket":{"name":"<bucket>"},"object":{"key":"<name of the file>"}}}]}`.
- **The Worker was away for longer than two tries.** The file stays, but nobody reads it. The uploader sends it again after its next start, if the game still has it.

## Before other people get a key

- The switch, proven in the real account. The owner asked for it on 25 December 2026, in a form that other projects can use too.
- [Consent and terms](uploader.md#before-other-people-upload). A replay holds names and account numbers of everybody in the match.
- A way to see one's own reports. Today only the owner can collect them.
- The list of people is one secret of at most 5 KB, which is room for about 40.

## Other places considered

| Place | Why not |
| --- | --- |
| Cloudflare, paid | Simplest, but beyond [$5 a month](https://developers.cloudflare.com/workers/platform/pricing/) it is billed by use |
| R2 for the replays | Billed by use, and a Worker on the free plan cannot read them |
| On the gaming PC | No AWS and no upload of raw files. But each player must update when the game breaks the decoder |
