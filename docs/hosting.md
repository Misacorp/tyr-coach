# The hosted part

Built on 25 December 2026. **Not deployed.** It ran on this computer: the Worker in Cloudflare's own local runtime, the packed code of the Lambda in Node, and a stand-in for S3 that checks signatures. The code of the Windows uploader sent ten real replays. The ten reports were identical to those made directly. No part has been tried against a real account.

```
Gaming PC --1. may I send this?--> Worker --2. address for one file
    |                                 ^
    3. the file                       | 5. the report
    v                                 |
Private S3 bucket --4. event--> Lambda, then the file is deleted
```

| Part | Does |
| --- | --- |
| `platform/hosted.ts` | The Worker. Knows people, gives out addresses, keeps reports |
| `platform/worker.ts` | Where Cloudflare starts. Its runtime refuses a file that exports plain values |
| `platform/schema.sql` | The bookkeeping in D1. The reports themselves are in KV |
| `platform/sign.ts` | Signs addresses for S3. Gives the same signature as the example of AWS |
| `platform/reading.ts` | What the Lambda does with one replay. `platform/lambda.ts` is where AWS starts |
| `platform/aws.yaml` | The bucket, the Lambda and their rights |
| `platform/people.ts` | Makes and withdraws keys, and turns uploads off and on |
| `platform/collect.ts` | Brings the reports of one person here and makes the private page |

## Decisions

- **No bill may grow without a limit.** This rule of the owner decides the rest. They stay on Cloudflare's free plan, where [D1](https://developers.cloudflare.com/d1/platform/pricing/) and [KV](https://developers.cloudflare.com/kv/platform/pricing/) refuse more work instead of charging. R2 is billed by use and its pages name no cap, so it is not used.
- **Read in AWS Lambda.** Reading a replay takes 38 to 66 ms of computing. Cloudflare's free plan allows 10 ms.
- **The Worker gives out the addresses**, not a second Lambda. So nothing of ours at AWS can be called by a stranger.
- **A replay is deleted once it is read.** The owner accepts that a better decoder cannot read old matches again. One that cannot be read stays for 7 days.
- **Reports in KV, bookkeeping in D1.** KV has twice the free room of one D1 database and takes the bytes as they are.
- **No packages were added.** The code for the Lambda is 29 KB.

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

`AtOnce` in `aws.yaml` is 1, so there is never a second Lambda. [Reserving](https://docs.aws.amazon.com/lambda/latest/dg/configuration-concurrency.html) it is free, but 100 must stay unreserved, and new accounts start with less than usual.

**One hole stays open.** S3 [charges for most refused requests](https://docs.aws.amazon.com/AmazonS3/latest/userguide/ErrorCodeBilling.html) when the address is genuine. Somebody with a key could send thousands of requests a second to a good address. That is why it lives for 30 seconds, but 50 addresses a day still allow about $25 a day at S3's usual limit of 3,500 a second. Strangers cannot do this, because S3 does not charge for a wrong signature. This must be closed before anybody else gets a key.

The owner chose a member account in their existing AWS organization on 25 December 2026. AWS documents its hard [monthly spend limit](https://aws.amazon.com/free/free-tier-faqs/) only for accounts of the new kind, so nothing at AWS stops the bill here. Our own limits and a switch must do it. A budget alone is slow: its data is [8 to 12 hours old](https://docs.aws.amazon.com/cost-management/latest/userguide/budgets-managing-costs.html).

Somebody can also use up the 100,000 free requests of a day. Then uploads stop until midnight UTC, and so do the other free Workers in the account. That costs nothing.

## Deploy

**These steps will change.** The owner wants the AWS part in TypeScript with CDK instead of `aws.yaml`.

`mise.local.toml` selects the AWS profile `tyr-coach` inside this folder. It is not in git, so make it in each clone, with `AWS_PROFILE = "tyr-coach"` under `[env]`, and run `mise trust`. Programs that do not load the shell, such as Claude Code, need `mise exec --` before `aws`. Without it they have no account and fail.

Only with the owner's word, and not tried yet. `$FOLDER` is a private folder outside this checkout. The address of the Worker is `https://tyr-coach.<subdomain>.workers.dev`.

1. `npm run people -- "$FOLDER" add owner`, then the same with `reader`.
2. `aws lambda get-account-settings`. `ConcurrentExecutions` must be at least 101.
3. `aws cloudformation deploy --stack-name tyr-coach --template-file platform/aws.yaml --capabilities CAPABILITY_IAM --parameter-overrides Server=<address> ReaderKey="$(cat "$FOLDER/.reader-key")"`
4. `aws cloudformation describe-stacks --stack-name tyr-coach --query "Stacks[0].Outputs"` shows the names for the next steps.
5. `npm run lambda`, then `aws lambda update-function-code --function-name <Reader> --zip-file fileb://build/lambda/lambda.zip`
6. `aws iam create-access-key --user-name <Signer> | npm run -s people -- "$FOLDER" storage <Storage> <Region>`
7. `npx wrangler@4.177.0 login`, by the owner. Then `npx wrangler@4.177.0 deploy --config platform/wrangler.jsonc --secrets-file "$FOLDER/.hosted.json"`. It should make the database and the KV space by itself.
8. `npx wrangler@4.177.0 d1 execute tyr-coach --remote --file platform/schema.sql --config platform/wrangler.jsonc`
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

## When something is wrong

- **Stop everything:** `npm run people -- "$FOLDER" stop <address>`. If that is not enough, set the reserved concurrency of the Lambda to 0 and turn off the key of the signer.
- **A lost key:** `npm run people -- "$FOLDER" remove <name>`, then step 7.
- **A game update breaks the decoder.** Replays that could not be read stay in the bucket for 7 days. Copy them to a private folder, repair the decoder and repeat step 5. Then start the Lambda by hand with `{"Records":[{"s3":{"object":{"key":"<name of the file>"}}}]}`.
- **The Worker was away for longer than two tries.** The file stays, but nobody reads it. The uploader sends it again after its next start, if the game still has it.

## Before other people get a key

- A switch that turns uploads off by itself, within minutes of unusual use and again when a budget is passed. Only a person turns them on again. The owner asked for it on 25 December 2026, in a form that other projects can use too.
- [Consent and terms](uploader.md#before-other-people-upload). A replay holds names and account numbers of everybody in the match.
- A way to see one's own reports. Today only the owner can collect them.
- The list of people is one secret of at most 5 KB, which is room for about 40.

## Other places considered

| Place | Why not |
| --- | --- |
| Cloudflare, paid | Simplest, but beyond [$5 a month](https://developers.cloudflare.com/workers/platform/pricing/) it is billed by use |
| R2 for the replays | Billed by use, and a Worker on the free plan cannot read them |
| On the gaming PC | No AWS and no upload of raw files. But each player must update when the game breaks the decoder |
