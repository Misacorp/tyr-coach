# Uploading replays

Tyr saves each match in `%LOCALAPPDATA%\Tyr\Saved\Demos`, for example `C:\Users\you\AppData\Local\Tyr\Saved\Demos`, once **Settings > Game > Enable Replays** is on. By default it keeps ten files and reuses their names. [Tyr HQ](https://www.tyrhq.com/guides/faq) and the [Tyr wiki](https://tyrgame.wiki/guides/controls/) name this folder. The uploader found the replays there on a real gaming PC on 25 December 2026.

| Part | Runs on | Does |
| --- | --- | --- |
| Uploader, in its own project [tyr-coach-uploader](https://github.com/Misacorp/tyr-coach-uploader) | The gaming PC | Sends every complete replay in that folder, then each new one |
| Receiver, `platform/local/receive.ts` | This computer, for now | Saves replays into a private folder |
| `platform/local/watch.ts` | This computer | Turns that folder into feedback |

## Try it at home

On this computer, in two terminals:

```sh
npm run receive -- "$HOME/Private/recordings" --network
```

```sh
npm run watch -- "$HOME/Private/recordings"
```

The receiver prints an invite. Copy it on the PC, then right-click the uploader's icon next to the clock and choose **Connect with copied invite**. The Node program asks for the two halves instead: the address before `#` and the key after it. Both programs keep them in `%LOCALAPPDATA%\Tyr Coach\uploader.json`. Without `--network` only this computer can reach the receiver. With it, the key and the replays cross the home network without encryption, so do not use it on a shared network. The uploader accepts plain HTTP for private network addresses only, and needs HTTPS for everything else.

## Choosing how to build and ship it

Compared and decided on 24 December 2026: **Rust, as an `.msi` on GitHub Releases, from a public repository.** The first test release, [0.1.0](https://github.com/Misacorp/tyr-coach-uploader/releases/tag/v0.1.0), came out the same day. It is not signed yet. The public repository lets players read what the program does, gives free Windows machines for the build, and is what SignPath Foundation asks for. The first version is not signed. On a clean GitHub Windows machine the `.msi` installs, connects with an invite, uploads a made-up replay and removes itself. On 25 December 2026 the owner used it on a real gaming PC: it connected to a receiver on a Mac at home and sent all ten replays that were there. A match played while it runs has not been tried yet. The Node program stays until that has worked.

### Shipping and signing

| Way | Cost | What a player sees | Notes |
| --- | --- | --- | --- |
| **Microsoft Store, MSIX package** | Free. No fee for an individual account | A Store page, no warning | Microsoft signs it. Needs ID and a selfie for the account |
| Azure Artifact Signing | About $10 a month | Warnings until the file has a reputation | Organisations in the US, Canada, EU and UK. Individuals in the US and Canada only |
| OV certificate | $150 to $300 a year | Warnings until the file has a reputation | The key lives on a hardware token |
| EV certificate | $400 a year or more | The same as OV since 2024 | No longer worth the extra price |
| SignPath Foundation | Free | Warnings until the file has a reputation (inferred) | Public open-source projects only, and they choose |
| Not signed | Free | A strong block | Fine for a test at home |

Sources: [Microsoft on signing](https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/code-signing-options), [Store accounts](https://learn.microsoft.com/en-us/windows/apps/publish/partner-center/open-a-developer-account), [SignPath terms](https://signpath.org/terms).

### Language

Sizes and tray support are from experience, not measured here, except for Node.

| | Size | Tray icon, start with Windows | Building | Drawbacks |
| --- | --- | --- | --- | --- |
| **Rust** | 0.9 MB, installer 0.8 MB (measured) | Yes, through Microsoft's own bindings | Best on a Windows runner | A new language here |
| Go | About 10 MB | Yes, through libraries | One command, also on a Mac | Unsigned Go programs are often flagged by virus scanners |
| C#, .NET Framework 4.8 | Under 1 MB, uses what Windows has | Built in | Best on a Windows runner | An old platform, though still supported |
| Tauri | 5 to 10 MB | Ready-made plugins, windows in HTML | Windows or a runner. [From a Mac only as a last resort](https://v2.tauri.app/distribute/windows-installer/) | More parts than a program without windows needs |
| Node, as now | Over 100 MB | No, a console window | One command, also on a Mac | Large, and looks unfinished |

The Microsoft Store stays possible later with the same program. It needs a Store account opened by the owner, a privacy statement, and a check that the name may contain the name of the game.

## Build the Node program

```sh
npm run uploader -- "/path/to/windows/node.exe"
```

This writes `build/uploader/Tyr Coach Uploader.exe`, one file with Node inside, so players install nothing. Use the official Windows `node.exe` of exactly the version that runs the build, and compare its checksum. Without an argument only `upload.cjs` is built, which any computer with Node can run. The program is not signed, so Windows warns at the first start. Signing needs a certificate.

## How duplicates are found

A replay is known by the SHA-256 of its content, never by its name. The uploader reads the whole file first and then hashes and sends those same bytes, because the game can put another match under that name at any time.

| Request | Answer |
| --- | --- |
| `HEAD /replays/<sha256>` | 200 known, 404 unknown |
| `PUT /replays/<sha256>` | 201 saved, 200 known already |
| Either | 401 wrong key |
| `PUT` | 400 content differs from the hash, 413 over 64 MiB, 422 no complete replay |

Both are safe to repeat. The uploader keeps no list of its own. After a restart it asks again and sends only what is missing. A file must stay the same for five seconds, and its header must say that recording ended. When the server is away it waits up to five minutes between tries. Matches are lost only if the game deletes them before the server returns.

`platform/local/intake.ts` holds these rules without anything specific to Node's server, but it holds the whole file in memory. The [hosted part](hosting.md) works differently, and players can [make their own invite](hosting.md#upload-links-that-players-make) there. The uploader asks it with `POST /replays/<sha256>?size=<bytes>`. It answers 204 when the replay is known, or 200 with an address in S3 and the headers to send there. It answers 413 for a size over 20 MB, 426 to uploaders before 0.2, 429 at a daily limit and 507 when full. Version 0.2 tries this first, and falls back to the requests above when the server answers 404 or 405.

## Before other people upload

The [decoder](replays.md#the-decoder) behind the watcher runs each file in a thread with limits on work, memory and time. A key still only says who sent a file, not that it is safe.

1. **One key per person**, stored as a hash, that can be withdrawn. The receiver has one key per folder.
2. **Limits** on requests, files per day and total storage, and a time after which raw files are deleted.
3. **Consent.** A replay holds the names and account numbers of all players in the match. The uploader says so before its first upload.
