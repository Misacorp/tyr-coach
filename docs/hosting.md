# The receiver on Cloudflare

Prepared on 25 December 2026. **Not deployed.** The tests use a stand-in for Cloudflare's storage. It has not run in Cloudflare's own runtime yet, and the commands below have not been tried. No Discord part exists.

```
Gaming PC            Cloudflare                     This computer
Uploader  --PUT-->   Worker --> private storage     collect --> watch --> report
                       ^------------GET-------------'
```

The gaming PC can send replays while this computer is off. This computer collects them later and makes the reports as before. The server never reads what is inside a replay, apart from the header that says it is complete.

| Part | Does |
| --- | --- |
| `platform/hosted.ts` | The Worker. Takes replays from people with a key and gives them to the owner |
| `platform/wrangler.jsonc` | Its settings. No secrets |
| `platform/people.ts` | Makes and withdraws keys. Keeps their hashes in `.people.json` in the private folder |
| `platform/collect.ts` | Saves new replays into the private folder, once a minute |

## Decisions

- **Stream, do not hold.** [The free plan](https://developers.cloudflare.com/workers/platform/limits/) gives a request 10 ms of work and 128 MB of memory. The receiver at home keeps the whole file in memory and hashes it. The Worker reads 32 KB for the header, passes the rest on, and storage compares the SHA-256.
- **The free plan cannot read replays.** Reading one takes far more than 10 ms. A hosted page would let the browser do it, as the app does today.
- **One key per person.** A key can send and ask about its own files, and read nothing. Only the owner's key can read, and it cannot send. Cloudflare gets hashes of the keys, not the keys.
- **Each person has a place of their own.** The answer to HEAD never tells what somebody else sent.
- **A full store answers 507**, which the uploader treats as "try again later", so nothing is marked as refused.
- **No log of requests.** Addresses hold hashes of recordings.
- **Wrangler is not a dependency.** It brings about 150 MB. Run a fixed version with `npx`.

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
4. Add the rule that deletes files after 30 days, before the first upload. See [lifecycle rules](https://developers.cloudflare.com/r2/buckets/object-lifecycles/).
5. `npx wrangler@4.177.0 deploy --config platform/wrangler.jsonc --secrets-file "$FOLDER/.people.json"`. It prints the address.
6. `npm run people -- "$FOLDER" add <name> <address>` prints the invite once. Repeat step 5, so the key starts to work.
7. Check that a request without a key gets 401.
8. Connect the uploader with the invite, then run `npm run collect -- "$FOLDER" <address>` and `npm run watch -- "$FOLDER"`.

To withdraw a key, run `people remove` and repeat step 5. To stop everything, delete the Worker. The bucket stays until it is emptied and deleted.

## Before other people get a key

The key is for the owner's own PC for now. Still open: the question about Stoke's terms in the README, a text that says what is stored and for how long, and a way for a person to have their files deleted.
