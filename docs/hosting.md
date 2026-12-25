# The receiver on Cloudflare

Prepared on 25 December 2026. **Not deployed.** It ran in Cloudflare's own runtime on this computer, with Wrangler 4.177.0. The code of the Windows uploader sent ten real replays, and `collect` brought back the same ten. A dry run of the deployment passed. The other commands below have not been tried against an account. No Discord part exists.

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
- **The free plan cannot read replays.** See the next section.
- **One key per person.** A key can send and ask about its own files, and read nothing. Only the owner's key can read, and it cannot send. Cloudflare gets hashes of the keys, not the keys.
- **Each person has a place of their own.** The answer to HEAD never tells what somebody else sent.
- **A full store answers 507**, which the uploader treats as "try again later", so nothing is marked as refused.
- **No log of requests.** Addresses hold hashes of recordings.
- **Wrangler is not a dependency.** It brings about 150 MB. Run a fixed version with `npx`.

## Reading replays without the owner's computer

The owner asked for this on 25 December 2026, and for replays to be deleted as soon as they are read. Not built yet. The place is not decided.

Measured with ten real replays of 3.5 to 8.9 MB: reading one takes 38 to 66 ms of computing in Node and 27 to 66 ms in all in Cloudflare's local runtime. It needs about 20 MB of heap and up to 18 MB for the file. The report is 0.7 to 1.4 MB. The decoder uses nothing that only Node has.

| Place | Fits? | Cost | Catch |
| --- | --- | --- | --- |
| Cloudflare, free | No. 10 ms for each request | 0 | |
| Cloudflare, paid | Yes. 30 seconds and 128 MB | [At least $5 a month](https://developers.cloudflare.com/workers/platform/pricing/) for the account | |
| [AWS Lambda](https://aws.amazon.com/lambda/pricing/) | Yes | 0 at this size | A second cloud with its own account, keys and deployment |

Receiving alone may also be too much for the free plan. A rough profile of one 6 MB upload showed 45 ms of work, but the local runtime does not enforce or report the real number. Lambda would not solve that.

At 50 ms a replay can be read during the upload itself, so a good one is never stored. Keep in mind:

- An improved decoder cannot read old matches again. The directions of tanks came that way. The game keeps only ten files.
- A replay that could not be read should stay for a few days, because a game update can break the decoder.
- The hash must be remembered, or the uploader sends the file again after a restart.
- The decoder needs the in-game name of the sender, so an invite must know it.

## Limits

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
