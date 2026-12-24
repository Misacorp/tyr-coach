# Frontend plan

Approved, and partly overtaken. For the look, pages, graphs and navigation of today, [the design direction](design.md) counts. The original interface studies remain as screenshots. See README.md for implementation progress.

## Product direction

Start a post-match conversation with “What did their team do together that we could try?” Open one replay board with the Discord group highlighted, a single time readout and a timeline. Click a tank to focus it. Hover previews details. Right-click, keyboard menu key or a visible action on selection opens the same actions. Touch uses selection and that action. Escape restores focus. Keep all tanks reachable through a compact accessible list linked to the board. No essential information requires hover.

Friends join the Activity, select their own tank once and can correct mistakes. Resolve collisions with the host. A remembered mapping is optional and requires a reliable identifier and consent. The interface distinguishes joining the Activity from merely being in voice. Keep individual history private until shared. Explain the group's movement relative to both full teams.

One tap opens lobby preparation from the board. Pick a named map by preview, north or south spawn and optionally the current tank. Preserve the choice when switching layers. Start with historical opening routes and death counts on the same board. Show coverage and sample size. Keep the lobby manual and historical. No live tracking. Keep damage dealt, health lost and other non-spatial evidence beside the board only when available.

### Evidence levels

| First useful question | Minimum evidence | What to avoid |
| --- | --- | --- |
| Where did our group split while they concentrated? | Both teams' position coverage, living players and comparable times. Show the difference before and after the fight. | Blaming a player or presenting a later enemy position as known. |
| Could someone have helped? | Start with ally distance and time until arrival. Later validate lines of fire, terrain, range and movement constraints. | Treating distance as proof that support was impossible. |
| Was the early push useful? | Compare survival, allies nearby, objective progress and validated contribution. Include successful scouting counterexamples. | Calling an early death a wasted trade by default. |
| Did spotting lead to damage? | Reliable spotting ownership, target, damage source and timing or explicit assist credit. | Inferring causation from proximity or a scoreboard total. |
| What should I practise? | One opt-in metric across comparable games, such as early isolated deaths per eligible opening. Show numerator, denominator and a contrasting success. | Ranking friends, pooling incompatible roles or rewarding passive play. |

These are hypotheses. Ship only measurements that survive playback checks. Start with the two-team comparison and one spacing observation. Use a neutral outcome label if a winner cannot be verified. No paid inference.

## Audit of the current checkout

| Practice | Current gap or conflict |
| --- | --- |
| 1. Design decisions | src/style.css has role-like variables mixed with literal spacing, typography, colours and three themes. Terrain.tsx also embeds paint. No generated reference. |
| 2. Controls | src/main.tsx uses native buttons and range inputs directly. No shared facade or accessible menu pattern. |
| 3. Context | One App owns navigation, selection, text and rendering. Layout selectors depend on view names. No message file or shared browser hooks. |
| 4. Discovery | No component catalog, documented hook contract or file-size check. |
| 5. Agent instructions | AGENTS.md covers privacy and general review. It does not direct agents to approved UI patterns. |
| 6. Enforcement | Formatting, type, domain and security tests exist. No checks for design rules, duplicates, exceptions or orphaned files. |
| 7. Timing | Pre-commit scans the index for secrets. Pre-push runs verification. GitHub runs separate steps. No shared UI gate or required remote check. |
| 8. Browser proof | Three desktop images illustrate happy paths. No phone proof, reproducible baselines, state coverage, keyboard checks or accessibility automation. |
| 9. Retirement | The studies are the active entry point. Copying these would reproduce their shortcuts. |

## Implementation sequence after approval

**Foundation** precedes the first product screen. **Board** is the first reference screen. **Growth** follows a demonstrated need. Each numbered item includes its acceptance test.

1. **Foundation — token source.** Use a small JSON file with role, value, category, use and avoid fields. Cover colour, type, spacing, radius, shadow and motion, including reduced motion. A Node script emits CSS custom properties, typed theme references and Markdown guidance. CSS Modules need no default utility palette. Start with one dark theme. For spacing ask in order whether elements touch (none), form a control (control gap), belong to one group (group gap) or start a new section (section gap). Validate schema, references and units. Regenerate in memory and fail on drift or missing guidance. Test that changing one value updates every output. Treat map world coordinates, path geometry and calculated timeline progress as data through a typed renderer. Paint and typography still use tokens.

2. **Foundation — controls.** Use React Aria Components for accessible interaction primitives and existing CSS for styling. Only src/ui may import the library. Begin with Button and TimelineSlider, add Menu when actions arrive. Wrap native semantics where sufficient. Provide each wrapper before enforcing its ban elsewhere. Use documented variants for new looks. Test accessible names, disabled state, focus, arrow keys and pointer behavior on wrappers. A fixture using a direct import or raw control in a screen must fail. Check the facade's own tokens and messages too.

3. **Foundation and Board — boundaries.** Use TypeScript props describing behavior or size. Parents own child spacing through layout styles. Keep measurements in pure functions. Store English strings and accessible labels in a typed message module, with Intl for numbers, durations and plurals. Extract a shared hook when browser state such as selection URLs, resize or playback timing has a second consumer. Review props for placement flags. Render a control in two layouts unchanged and test cleanup and long labels. Reject inline visible copy and accessible text while permitting data names and formatting symbols.

4. **Foundation — discovery.** Generate a short Markdown catalog from exported UI components and hooks using the TypeScript syntax tree from @typescript-eslint/typescript-estree, JSDoc use guidance and prop or parameter types. Require a name, import, use case and major props. One main component per same-named file, provisional limit 220 formatted lines per authored component. Compare generated content in the gate. A missing description, duplicate export, stale catalog or oversized file must fail. Link the catalog from the automatically loaded agent file before the first product screen.

5. **Foundation — agent instructions.** Add a short scoped section to AGENTS.md at implementation time. Examples for screens: “Use src/ui controls, not raw controls.” “Use the generated role reference, not literal spacing.” “Read the catalog before adding a component.” Keep each policy in one place. Link to it from check messages. Require rules, diagnostics, examples and tests to change together. After Board, give a fresh agent a small task such as adding a disabled follow action without hints. Inspect whether it discovers the catalog and fixes a deliberate fixture error. Correct the documentation or checker if it fails.

6. **Foundation onward — checks.** Use a small Node checker with the same syntax parser as the catalog and PostCSS for CSS declarations. Inspect JSX, inline styles, SVG paint, CSS shorthand and custom property definitions. Permit structural layout values and zero where defined. Enforce role categories, facade boundaries, raw controls, inline copy, file size and exact duplicate names or implementations. Review semantic duplication by hand. Report file, line, valid replacement and relevant catalog or reference path. Require a local rule-specific exception with reason, list exceptions in the check output and reject empty, stale or blanket suppressions. Start at zero with positive and negative fixtures per rule. No permanent prototype exclusion. If future migrations genuinely need a baseline, lock it to existing findings and reject additions.

7. **Foundation — one gate.** Extend npm run verify to include the above fast checks, types, unit tests, production build and existing security tests. Target under ten seconds on the development Mac, measure before enforcing. Preserve staged secret scanning and push history checks. Verify the exact staged snapshot before commit, including partial stages. Run the same command in GitHub and require it on main once a remote exists. Run browser tests separately in CI. Offer a single-file command and optional editor feedback where supported. Test a shell edit, partially staged violation and separate worktree. No edit integration may be needed for the gate to catch all three.

8. **Board — real browser proof.** Use Playwright with Chromium and axe-core for the principal Discord desktop path. Render 1280×800, a narrow Discord panel and 390×844. Exercise loading, empty, error and retry, disabled, long copy, reduced motion and unavailable evidence. Test joining, selecting a tank, tabbing, scrubbing, opening and dismissing actions and returning focus. Add lobby steps when implemented. Require manual review of desktop and phone captures, keyboard and contrast checks, including a non-visual board alternative. Capture deterministic before/after images with fixed fonts, data, time and browser version. Start with a board pair. Investigate every unexpected diff in refactors. Never auto-approve changed baselines. Smoke-test the embedded Discord client before release.

9. **Foundation and Growth — remove old paths.** Preserve the study screenshots and domain tests. Replace the prototype entry with an empty buildable shell and delete obsolete UI and styles together before applying zero-violation checks. Keep the original synthetic fixtures only where tests use them. Use TypeScript unused-symbol checks and Knip for unused files and exports with explicit tooling entry points. A deliberately orphaned component must fail. Migrate callers and remove obsolete variants in the same change.

## Decisions for the owner

| Decision | Recommendation |
| --- | --- |
| Opening view and visual style | Squad-focused loss review with Moment's restraint, one dark Discord-friendly theme and optional historical layers. |
| Language | English first. Typed messages now, translation tooling with the second language. |
| Accessibility | Aim for WCAG 2.2 AA, plus keyboard and touch alternatives and reduced motion. Validate manually before claiming conformance. |
| Browser support | Discord desktop first, current Chromium for automation, phone-sized responsive layout from day one. Test actual Discord mobile before promising support. |
| Identity and sharing | One-tap self-selection for friends. Private individual trends and opt-in sharing. No auto-link by nickname. |
| Hosting | Shared launcher for new trusted apps only, production only, free tier as a hard budget. Local-only review when capacity is exhausted. |
| History | Start with 30 days of bounded shared reports and longer local aggregates. Revisit after measuring real file sizes. |

Keep v1 small. Skip Storybook, a separate token platform, a large translation framework, a full browser matrix, custom controls for every possible input and automatic semantic similarity detection. Generated Markdown, one reference board, a few wrappers, a small set of checks and focused screenshots cover the current need. All nine practices apply.

## When recordings matter

The foundation can proceed after approval without recordings. Before designing real map alignment, match outcomes, timing or trade rules, inspect three to five completed replays from the same build. Prefer a loss with a failed push, a close loss and a win on the same map, ideally with repeated tanks or opposite spawns. Keep recordings outside the checkout. Optional notes about the group, map, spawn and a disputed moment help verify interpretation. A small sample validates fields and timing. It cannot establish a recurring habit.
