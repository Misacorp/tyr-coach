# The receiver on Cloudflare

**Do not deploy this version.** It stores replays in R2, which is billed by use. See the next design below.

Prepared on 25 December 2026. Not deployed. It ran in Cloudflare's own runtime on this computer, with Wrangler 4.177.0. The code of the Windows uploader sent ten real replays, and `collect` brought back the same ten. A dry run of the deployment passed. The other commands below have not been tried against an account. No Discord part exists.

```
Gaming PC            Cloudflare                     This computer
Uploader  --PUT-->   Worker --> private storage     collect --> watch --> report
                       ^------------GET-------------'
```

The gaming PC can send replays while this computer is off. This computer collects them later and makes the reports as before. The server never reads what is inside a replay, apart from the header that says it is complete.

| Part | Does |
| --- | --- |
| `platform/hosted.ts` | Takes replays from people with a key and gives them to the owner |
| `platform/worker.ts` | Where Cloudflare starts. Its runtime refuses to start a file that exports plain values, so this one exports only the handler |
| `platform/wrangler.jsonc` | Its settings. No secrets |
| `platform/people.ts` | Makes and withdraws keys. Keeps their hashes in `.people.json` in the private folder |
| `platform/collect.ts` | Saves new replays into the private folder, once a minute |

## Decisions

- **Stream, do not hold.** [The free plan](https://developers.cloudflare.com/workers/platform/limits/) gives a request 10 ms of work and 128 MB of memory. The receiver at home keeps the whole file in memory and hashes it. The Worker reads 32 KB for the header, passes the rest on, and storage compares the SHA-256.
- **The free plan cannot read replays.** See the next design.
- **One key per person.** A key can send and ask about its own files, and read nothing. Only the owner's key can read, and it cannot send. Cloudflare gets hashes of the keys, not the keys.
- **Each person has a place of their own.** The answer to HEAD never tells what somebody else sent.
- **A full store answers 507**, which the uploader treats as "try again later", so nothing is marked as refused.
- **No log of requests.** Addresses hold hashes of recordings.
- **Wrangler is not a dependency.** It brings about 150 MB. Run a fixed version with `npx`.

## Next design: read replays in AWS Lambda

Proposed on 25 December 2026, not approved and not built. It would replace the R2 receiver in this file.

**The rule behind it, from the owner: no bill may grow without a limit.** That is why they stay on Cloudflare's free plan, where [the database refuses more work instead of charging for it](https://developers.cloudflare.com/d1/platform/pricing/). R2 is billed by use and its pages name no spending cap, so it breaks this rule as well. The owner also accepts that old matches cannot be read again by a better decoder, because a replay is deleted once it is read.

```
Gaming PC --1. may I send this?--> Worker (free) --2. address for one file
    |                                 ^
    3. the file                       | 5. the report, into D1
    v                                 |
Private S3 bucket --4. event--> Lambda, then the file is deleted
```

The Worker gives out the address, not a second Lambda. Signing is little work, and then nothing at AWS can be called by a stranger.

Measured with ten real replays of 3.5 to 8.9 MB: reading one takes 38 to 66 ms of computing, about 20 MB of heap and up to 18 MB for the file. The free plan allows 10 ms. A report is 0.7 to 1.4 MB, or about 0.26 MB compressed. A D1 row holds 2 MB, and a free database 500 MB, so about 1,900 matches.

### Before an address is given out

| Check | First value |
| --- | --- |
| A known key, one per person, that can be withdrawn | Invite only |
| This content is not known yet | By SHA-256 |
| The announced size | 1 byte to 20 MB |
| Addresses per person | 1 open, 20 a day |
| Addresses for everybody together | 200 a day |
| A switch that stops all uploads | Off by default |

Count in D1, in one statement, so that two requests at once cannot pass a limit together. The Worker cannot know what is in the file. Everything a sender says about it is only a claim.

### What the address allows

One file, under a name the server chose, for two minutes. The exact size, the SHA-256 and `If-None-Match: *` are part of the signature. An address [can be used more than once](https://docs.aws.amazon.com/AmazonS3/latest/userguide/using-presigned-url.html) until it expires, and [the last header](https://docs.aws.amazon.com/AmazonS3/latest/userguide/conditional-writes-enforce.html) makes S3 refuse the second time. The bucket policy requires it too, and refuses old signatures.

**To prove before relying on it:** that S3 refuses another size or hash than the signed one. The pages we could read do not say so plainly. The other way is a POST form with a size range.

### In Lambda

1. Look at the size again before reading, then the header and the hash.
2. Decode with the limits on work that exist, and pass the result through the same strict checks as an opened report.
3. Send the report to the Worker with a key of its own. Delete the replay.
4. Keep a replay that could not be read for 7 days, then delete it by a rule on the bucket.

Its role may read and delete in this one bucket and nothing else. No packages from outside. It never writes to the bucket that starts it, because [that can loop](https://docs.aws.amazon.com/lambda/latest/dg/with-s3.html).

### The worst bill

With 512 MB, 15 seconds at most and one retry. Prices of S3 come from other sites, because the official page did not show them to us: $0.005 for 1,000 uploads and $0.023 for a GB each month.

| Case | A month |
| --- | --- |
| 200 uploads every day, each as slow as allowed, twice | 90,000 GB-seconds of 400,000 free, and $0.03 for uploads |
| Reading is broken, and 7 days of 20 MB files pile up | About $0.65 |
| The daily limit fails, and one Lambda runs without a pause | About $15 |
| The same with ten at once | About $212 |

So the number of Lambdas at once must be limited. [Reserved concurrency](https://docs.aws.amazon.com/lambda/latest/dg/configuration-concurrency.html) of 1 does that for free, but 100 must stay unreserved, and new accounts start with less than usual. Check the quota before the first deployment.

The last line of defense is AWS's own [monthly spend limit](https://aws.amazon.com/free/free-tier-faqs/), from $20, which stops the project. Accounts of the older kind reportedly cannot set one. A budget is no replacement: its data is [8 to 12 hours old](https://docs.aws.amazon.com/cost-management/latest/userguide/budgets-managing-costs.html).

### What stays possible

Somebody can use up the free requests of a day. Then uploads stop until midnight UTC, and so do the other free Workers in the same Cloudflare account. It costs nothing.

### Also needed

- A new version of the uploader. Today it sends the file to the server in the invite and follows no other address.
- The in-game name of each sender, because the decoder needs it.

### Other places considered

| Place | Why not |
| --- | --- |
| Cloudflare, paid | Simplest, but beyond [$5 a month](https://developers.cloudflare.com/workers/platform/pricing/) it is billed by use |
| On the gaming PC | No AWS and no upload of raw files. But each player must update when the game breaks the decoder |

## Limits of the receiver above

| Limit | Value | Reason |
| --- | --- | --- |
| One file | 64 MB | Real ones are 3 to 9 MB |
| One person | 2 GB, and 100 files in 24 hours | One lost key cannot fill the store |
| Everything | 8 GB, and 1000 files | [Free up to 10 GB](https://developers.cloudflare.com/r2/pricing/) |
| Requests per person | About 60 a minute | Approximate, and counted [for each location](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/) |
| Age | 30 days, by a rule on the bucket | Raw replays hold names and account numbers |

Two uploads at the same moment can pass a limit together. The gap between 8 and 10 GB allows for that. Storage beyond the free part costs money, there is no hard stop at Cloudflare, so the limits above are the stop.

## Deploy

Only with the owner's word. `$FOLDER` is a private folder outside this checkout.

1. `npm run people -- "$FOLDER" add owner`
2. `npx wrangler@4.177.0 login`, by the owner.
3. Create the private bucket: `npx wrangler@4.177.0 r2 bucket create tyr-coach-replays`. Leave public access off.
4. Add the rule that deletes files after 30 days, before the first upload: `npx wrangler@4.177.0 r2 bucket lifecycle add tyr-coach-replays delete-old --expire-days 30`. See [lifecycle rules](https://developers.cloudflare.com/r2/buckets/object-lifecycles/).
5. `npx wrangler@4.177.0 deploy --config platform/wrangler.jsonc --secrets-file "$FOLDER/.people.json"`. It prints the address.
6. `npm run people -- "$FOLDER" add <name> <address>` prints the invite once. Repeat step 5, so the key starts to work.
7. Check that a request without a key gets 401.
8. Connect the uploader with the invite, then run `npm run collect -- "$FOLDER" <address>` and `npm run watch -- "$FOLDER"`.

To withdraw a key, run `people remove` and repeat step 5. To stop everything, delete the Worker. The bucket stays until it is emptied and deleted.

## Before other people get a key

The key is for the owner's own PC for now. Still open: the question about Stoke's terms in the README, a text that says what is stored and for how long, and a way for a person to have their files deleted.
