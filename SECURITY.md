# Security

Report a security problem in private, with **Report a vulnerability** under the Security tab of this repository. Please do not open an issue for it.

Use synthetic fixtures and demo screenshots. Keep real replays, derived match data, account links, log files, credentials and database snapshots outside the checkout. Avoid sharing these in issues and build logs.

## Set up each clone

Install Node 24, Git and Gitleaks 8.30.1. Review the two hooks and the scripts they call, then run these commands from the repository root.

```sh
git config --local core.hooksPath .githooks
git config --get core.hooksPath
node --test scripts/security.test.mjs
node scripts/security.mjs staged
```

The pre-commit hook reads the Git index. It checks paths, sizes, file modes, common private data formats and the decoder's output shape. It blocks unexpected binaries and files over 5 MiB. It also runs Gitleaks against staged changes. After scanning, the pre-commit hook runs `npm run verify` in a temporary copy of the index using this checkout’s installed dependencies. Keep dependencies synchronized with the lockfile. The pre-push hook checks the history reachable from pushed tips, including deleted files. Missing tools stop the hooks.

Inspect staged changes before committing. Hooks are local and bypassable. Secret detection is heuristic. Images, metadata, disguised private data, commit messages and unfamiliar token formats can still reveal information. If a credential escapes, revoke or rotate it immediately, then remove the exposure and check usage.

## Matches saved in the browser

The app keeps the matches a player opens in IndexedDB, in that browser only (`src/saved.ts`). They hold player names, times and movements, and no keys or logins. Nothing is sent anywhere. Anybody with access to the browser profile can read them, so treat them as private but not as secret. Everything read back passes the same checks as an opened file, because any script on the same address could have changed it. **Forget all matches** under Recent matches removes them all. Matches from the hosted part are not saved this way. The browser's cache holds them until **Sign out**. Pages opened as a file from disk may share their storage with each other, depending on the browser.

## Uploaded replays

The receiver listens on this computer only, unless started with `--network`. It checks the key, size, content hash and header of each upload, chooses the file name itself and saves files for the owner only. The key is in `.uploader-key` in the recordings folder. Delete that file and restart the receiver to make a new one. Each file is read in a thread with limits on work, memory and time. Do not give the key to others yet, for the reasons in the uploader notes. See [docs/uploader.md](docs/uploader.md).

A hosted part runs on Cloudflare and AWS since 25 December 2026. Anybody with a Discord account can sign in and read matches, because [matches are public](docs/hosting.md#everybodys-matches-together). Recordings and exports still stay out of the checkout, because they hold account numbers. Only people with a key can send replays. The owner makes one, or players make their own [with the owner's join link](docs/hosting.md#upload-links-that-players-make). The database holds only hashes of these, next to the Discord account and the name in the game. Its secrets are in `.owner-key`, `.reader-key`, `.join-key` and `.hosted.json` in the recordings folder, readable by the owner only. The last one also holds the names of players in the game. None belongs in the checkout. What players write about matches is in the same database and in `Feedback/Insights.md` of that folder. Only the writer and the owner can read it. Treat it as text from strangers. Since the app itself is hosted, `.hosted.json` also holds the secret of our app at Discord and the secret that signs sessions. Which player a Discord account chose, and the account numbers of players in the game, are in the database at Cloudflare. Rights and limits are in [docs/hosting.md](docs/hosting.md).

## GitHub setup

The Checks workflow repeats history scans and runs tests, build and dependency audit on pull requests, main pushes and a weekly schedule. High or critical dependency findings fail the run. Review Dependabot updates before merging and review the pinned Gitleaks checksum when upgrading. The workflow has read-only repository access and requires no deployment secrets.

On GitHub, turn on private vulnerability reporting, secret scanning, push protection and branch rules blocking deletion and force pushes to main. A push workflow runs after publication. Gate production deployment on a successful verify job for that exact main revision. Keep production credentials in a protected GitHub environment, scope deployment permissions to this project, and keep Discord credentials in Worker secrets. Never expose a secret through a browser build variable.
