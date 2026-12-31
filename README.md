# Tyr Coach

Tyr Coach reads replays from [Tyr](https://www.playtyr.com/), a team tank game, and tells you what worked and what to try next time.

![The home page after a match: the result, one tip, the damage numbers and a small map that plays the moment](docs/previews/Home.png)

- **Home** shows how your last match went, with at most one thing to repeat and one to try. The map beside them plays the moment each tip is about.
- **The replay** shows the whole match from above: who was spotted, who shot whom, how much it hurt and where the match turned.
- **Patterns** looks for habits over many matches, such as the range where you lose fights or the tanks that beat you. Its stats show which tank you do best in.
- **Squad cards** show what you and your friends did best in a session.

The tips come from fixed rules, tested on real matches. No language model is involved.

It runs in a browser on a computer or a phone, and inside Discord as an Activity.

## Use it

Sign in with Discord at [tyr-coach.misacorp.dev](https://tyr-coach.misacorp.dev) and pick your player. Your matches show up when you or a teammate sends replays with the [uploader for Windows](https://github.com/Misacorp/tyr-coach-uploader). To send, open the join link of the owner once and get an upload link of your own. Not everybody gets that link, because sending uses paid storage.

You can also run it yourself and drop `.replay` files into the window. The browser reads them, and nothing is uploaded.

## Run it

You need Node 24.12 or newer.

```sh
npm ci --ignore-scripts
npm run dev
```

`npm run mock` opens the signed-in app with [made-up players and matches](docs/mock.md). It needs no account.

## Work on it

| Command | What it does |
| --- | --- |
| `npm run verify` | Types, style rules, unit tests and a build |
| `npm run browser` | Browser tests, after `npm run build`. Uses Chrome on macOS and Playwright's Chromium on Linux |
| `npm run generate` | Updates the generated docs and tokens |

The Git hooks run these checks and look for secrets. [Turn them on](SECURITY.md#set-up-each-clone) in a new clone.

| Folder | Holds |
| --- | --- |
| `src` | The app. `src/decode` reads replay files |
| `platform/cloudflare` | The server: a Worker, a D1 database and Discord sign-in |
| `platform/aws` | Uploads to S3, and the Lambda that reads them |
| `platform/local` | Tools for replays on your own computer |

More to read: [how replays are read and tips are made](docs/replays.md), [coaching rules](docs/coaching.md), [design](docs/design.md) and [hosting](docs/hosting.md).

## Credits

The replay decoder is ported from tyr_replay by legomaster188, with parts from FortniteReplayDecompressor by Shiqan. Both are under the [MIT License](src/decode/stream.ts).

The game pictures belong to Stoke Games and are used under [their license](public/stoke/LICENSE). Tyr Coach is a fan project. Stoke Games did not make it and does not endorse it.
