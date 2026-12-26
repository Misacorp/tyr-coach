# Working on Tyr Coach

- Keep credentials, recordings, derived exports and real player identifiers outside the checkout. Game pictures may enter only from the official Stoke Games repository, under [its license](public/stoke/README.md). Use synthetic fixtures. Do not fetch or publish player data.
- Read README.md and SECURITY.md before changes. Keep local hooks active. Never skip failing checks. Run `npm run verify` and inspect the staged diff and file list before committing. Check the latest security guidance when changing authentication, storage or deployment.
- Work on main in small changes. Keep one production environment and keep external writes separate from local development. No staging, remote pushes or releases without owner direction.
- Before writing a function, look in [the helpers](docs/helpers.md) for one that does it. `node scripts/copies.mjs` finds code that repeats other code, also with other names, and is part of the checks. Share it instead of raising the limit.
- The database counts each row it reads. A request must read about as many rows as it gives back, however long the history is. `fakeDatabase` in `platform/shared/fakes.ts` lists queries that do not. Read [the measured costs](docs/hosting.md#everybodys-matches-together) before changing one.
- Try every screen of a signed-in player with `npm run mock`. It needs no account and no real data. See [the mock](docs/mock.md).
- Keep coaching deterministic. Every rule needs a version, evidence, missing-data behavior, positive and negative tests and a test for hindsight. Keep visual demo data out of real reports.
- Read [the design direction](docs/design.md) before changing a screen, graph, popup or page address. It records what the owner chose and what was dropped. Do not undo those choices without the owner. When the owner decides something new, update it in the same change.
- Read [how replays are counted](docs/replays.md) before changing a rule, threshold or number. It records the evidence and the rejected ideas.
- Review rendered changes at Discord panel widths. Use the user's feedback before settling on a direction. Prefer a single actionable moment over a wall of metrics.

## Frontend

- Read [the catalog](docs/catalog.md) before adding a component or hook. Reuse `src/ui` controls. Only that directory may import React Aria Components or render raw buttons, selects or inputs. Use documented variants. Parents own child spacing. Review placement flags and semantic duplication by hand.
- Use [token roles](docs/tokens.md) in CSS Modules and SVG paint. For example, use `gap: var(--group)` or `fill={theme.friendly}`. Change tokens.json and regenerate outputs together. Keep map geometry separate from paint. Use src/messages.ts for visible and accessible text and Intl for formatting.
- In src/ui and src/hooks, export one named function matching its file. Write `/** Use when choosing a tank. */` directly above it. Define component `type Props` locally and type hook parameters. Keep authored components within 220 formatted lines. Regenerate docs with `node scripts/frontend.mjs --write`.
- Check a file with `node scripts/frontend.mjs check src/main.tsx`. Update rules, examples, diagnostics and tests together. A local exception must explain one finding immediately below it, for example `/* frontend-ignore token -- preserve calibrated map scale */`. Remove stale exceptions. Never suppress security checks.
- Run `npm run browser` with Playwright Chromium installed. Review desktop and phone captures, keyboard interaction, reduced motion and contrast. Investigate every unexpected visual difference before changing a baseline.
