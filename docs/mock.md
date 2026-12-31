# Trying the app as somebody signed in

`npm run mock` opens the app with made-up players and matches, on this computer only. It needs no Discord account, no key and no network.

Open <http://127.0.0.1:5190/sign-in> and choose who to be, or go there directly:

| Address            | Who                                                  | What it is good for                |
| ------------------ | ---------------------------------------------------- | ---------------------------------- |
| `/sign-in?as=ada`  | Has many matches, with several tanks and maps        | Lists, filters, Patterns, insights |
| `/sign-in?as=bea`  | Has two matches, and a replay that could not be read | Few matches, and that message      |
| `/sign-in?as=cleo` | Has none                                             | The empty app                      |
| `/sign-in?as=new`  | Has signed in, but did not say which player this is  | The first minute of a new player   |

The join link is <http://127.0.0.1:5190/#join=made-up-code>. It gives real upload links, but nothing reads replays here.

What you write stays until the server stops. Each sign-in is a new account, so tests that run together do not see each other.

## What is real and what is not

The page, the server code (`platform/cloudflare/hosted.ts`) and each database query are the real ones. Discord, the database file and the matches are made up. The matches come from the example in `src/example.ts`, so their numbers repeat and mean nothing. Do not judge a tip or a graph by them.

A library that answers in place of the server, such as Mock Service Worker (MSW), was considered. It would answer what we think the server says. This way a mistake in the server or in a query also shows up, and nothing more is installed.

## Settings

| Setting                   | Effect                                                                     |
| ------------------------- | -------------------------------------------------------------------------- |
| `PORT=5300 npm run mock`  | Another port                                                               |
| `NOW=2026-12-16T21:00:00` | The server thinks it is this time. The browser needs the same, as in tests |
| `npm run mock -- --built` | The built app from `dist`, with the security headers of the live one       |
| `npm run mock -- <file>`  | Your own matches from a `.tyr.json`. Keep that file outside the project    |

`npm run browser` starts it by itself for `browser/signed-in.spec.ts`. Add a test there when a change is only visible to somebody signed in. `browser/discord.spec.ts` uses it too, and plays Discord around a frame with the app in it.
