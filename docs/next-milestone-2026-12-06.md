# Next milestone: "Your games, on your device"

*Proposed 2026-12-06 at `528a2c5`. Builds on the
[2026-12-05 competitor review](competitor-and-ux-review-2026-12-05.md); this
document covers only what changed since then and what to do next. Where each
item stands: [Status on 2026-12-11](#status-on-2026-12-11).*

## Summary

Most of the Dec 5 roadmap's quick wins (Q2–Q7) and most of its
one-to-two-month items (N1, N3–N5, N7, N8, N11) were written on Dec 5–6, but
**none of it is live**. The Pages deploy at
`528a2c5` failed ("Deployment failed, try again later") and was never
retried, so production still serves the Oct 28 build with Stockfish 18 and
plain HTTP. The browser suite on `main` is also red. Testing the unshipped
build turned up two critical bugs: a review can hang forever on positions
where Stockfish 19 lite never finishes its depth-16 search, and the service
worker can replace the offline app with the Lichess login callback page.

The market moved as well. On 2026-10-12 Lichess shipped on-device full-game
review with a fixed 1,000,000-node budget
([lila #21705](https://github.com/lichess-org/lila/pull/21705)), and
ChessGrader already offers in-browser review, a published method, an
estimated rating and spaced-repetition drills of your own mistakes
([methodology](https://chessgrader.com/methodology)). Free, unlimited
on-device review is no longer a differentiator. What remains open is the
**loop around the review**: import all your games, review them in the
background, see your patterns, and drill your own mistakes on a schedule.
Paid tools sell exactly that loop (Noctie, Aimchess, Chessable PRO, Chess.com
Diamond). Among the free tools only ChessGrader has it, and only after you
invite a friend.

The milestone therefore has four parts, in this order:

1. **Ship and stabilize** (about a week). Get the existing work live, fix the
   bugs found in it, and gate deploys.
2. **A review you can trust.** The same game gets the same grades on every
   device; the summary leads to key moments and practice.
3. **Your games, on your device.** Bulk import, background review, a mistake
   deck with a "Due today" queue, and Insights v1.
4. **Foundation, in parallel.** Carve the review out of `App.tsx`, move the
   browser suite to sharded Playwright Test, and upgrade the toolchain.

## Where the project stands

Measured on a 4-vCPU container against a local production build of `528a2c5`,
unless marked as live.

| Area | Now | Dec 5 review |
|---|---|---|
| Live site (`teozeng.dev`) | **Oct 28 build**: SF 18, `stockfish-19-*` 404, `http://` answers 200, github.io redirects to `http://` | same |
| Deploy / CI | Deploy failed at `528a2c5`; `verify` green; browser suite red (first failure stops it); deploy not gated, runs `npx vite build` without `tsc` | no CI |
| Paste to finished review | 3 interactions; Opera game (33 positions) **7.4 s** desktop, 9.4 s emulated Pixel 7 | 4 interactions, 18–33 s |
| Reproducibility | Same device ×3: identical. **Desktop vs phone: 93.0/98.4/87.7 vs 92.5/98.3/86.8** (overall/White/Black) | not measured |
| Entry chunk | 444 KB raw, **140.8 KB gzip of a 150 KB budget (94%)** | 425 / 137 KB |
| `App.tsx` | 10,404 lines; 131 `useState`, 88 `useRef`, 67 `useEffect`, 136 `useCallback` | 10,414 lines |
| Unit tests | 132 files, 2,214 passing; `tsc` and ESLint clean | 2,178 |
| Accessibility (axe, WCAG 2.2 AA) | 0 violations on first screen and finished review (desktop and phone); **2 serious contrast nodes in the phone import dialog** | 0 on first screen |
| Review hang | **Reproduced**: a position from [stockfish.js #124](https://github.com/nmrugg/stockfish.js/issues/124) never finishes `go depth 16`, and the fallback path has no deadline | not known |
| Offline (Pages-like headers) | App and engine work offline after one visit; **Import, Library and New-game dialogs fail offline unless opened online first** | not tested |

## Part 1: Ship and stabilize (bugs and operations)

Fix B1–B5 before the next deploy. Each is small, and B2 is in code that has
never been live.

| # | Item | Evidence | Fix | Effort |
|---|---|---|---|---|
| B1 | **A review can hang forever** (critical). Stockfish 19 lite never finishes `go depth 16` on some positions | Reproduced with the shipped `stockfish-19-lite-single`: on `3r3k/pbq1rpp1/1p2pNnp/2p1P2Q/2BP2R1/2P4R/P4PPP/6K1 b - - 3 24` ([stockfish.js #124](https://github.com/nmrugg/stockfish.js/issues/124)) there is still no `bestmove` after 30 s, stuck at depth 15, yet `stop` answers in 50 ms. The review pool waits 60 s (`reviewPoolRunner.ts:27, 229`), fails, and hands the rest to the shared engine, which sends a bare `go depth` with no deadline (`App.tsx:1941-1951`). Phones skip the pool, so they hang at once | Give every search a deadline; on expiry send `stop` and keep the partial result. One stuck position must not fail the whole pool. Add the FEN as a regression test. R1's `go nodes` budget removes the cause | S |
| B2 | **Service worker caches the Lichess callback as the app shell** (critical). After a Lichess login, an offline launch shows "Login cancelled. You can close this window." On slow networks the race also runs the other way, so the callback is served the app shell and the login hangs | `public/sw.js:219` keys every in-scope navigation to `APP_SHELL_URL`, including `lichess-callback.html` | Use the shell key only for the scope root and `index.html`; send the callback page to the network and never cache it | XS |
| B3 | **Offline, lazy dialogs fail to load.** "Analyze a game", Library and Choose settings fail if they were never opened online, and the toast says "Reload the page" | Reproduced with Pages-like headers: `TypeError: Failed to fetch dynamically imported module …/PgnDialog-*.js`. The worker caches only what passes through it | Precache every file in `build-files.json` (except engines) on `install`. This also fixes the latent case where a host sending real COOP/COEP never reloads, so caches nothing on the first visit | S |
| B4 | **Browser suite red**: "Commands" breaks mid-word ("Command\|s") at 375 px with 200% text under CI's DejaVu Sans | `CommandPaletteDialog.css:19` sets `overflow-wrap: anywhere`; the `@container (max-width: 10rem)` breakpoint (line 47) is too narrow. It fails at `58af452` too, so it was exposed by the new `browser.yml`, not caused by this week's code | Raise the breakpoint to about 12rem, or wrap the Close button instead of the word | XS |
| B5 | **Learner reverts to Beginner after a reload** | `engine/autoSave.ts:149` clamps difficulty to 1–8, but Learner is 0 | Clamp to 0–8, and add a round-trip test | XS |
| B6 | **Safari never becomes cross-origin isolated, yet still reloads.** `index.html:116` copies the old `coi-serviceworker` test `!(window.chrome \|\| window.netscape)`, which upstream reported as backwards ([coi-serviceworker #20](https://github.com/gzuidhof/coi-serviceworker/issues/20)). It gives Safari COEP `credentialless`, which Safari does not support | No test covers it, because the dev and preview servers send the headers themselves | Decide deliberately. Isolating Safari would put iPads on the threaded build, which crashes on iOS ([stockfish.js #93](https://github.com/nmrugg/stockfish.js/issues/93)) and in Safari 26.2 ([lila #18894](https://github.com/lichess-org/lila/issues/18894)), and iPads report as desktop, so `profiles.ts:89` misses them. The safer choice is the one Lichess makes: keep Safari single-threaded on purpose and skip its reload. Add a WebKit run against a host that sends no headers | S |
| B7 | **Brilliant awarded for non-sacrifices**: a king stepping out of a fork that was already winning a rook, or a routine `e8=Q Rxe8 Rxe8` | `engine/coachNotes.ts:79-99, 137-139` counts material that was already en prise before the move, and values a promotion at 9 | Count only material the move newly offers (compare with a null-move baseline), and cap a promotion's offer. Update `docs/grading.md` and its examples | S |
| B8 | **Practice rejects equally good moves**: only the engine's single best move counts | `App.tsx:4608` uses `engine/reviewPractice.ts`, which compares exact UCI | Accept any move graded Excellent or better (≤1.8% winning-chance loss), or any mate at least as fast; check it with a short, time-limited search when it isn't already in the review's evaluations | S |
| B9 | **The board component adds a page-wide right-click listener on every tap or drag and never removes it** | react-chessboard 5.10.0, [#233](https://github.com/Clariity/react-chessboard/issues/233); fixed in 5.12.1 | Upgrade to 5.12.4 (since then the app draws its own board) | XS |
| B10 | An engine crash mid-search is reported as "ran out of memory while starting", and the running review is cleared | `stockfishWorker.ts:44-57`, `engineBootError.ts:35-37` | Tell startup crashes from mid-search ones; restart once and resume the review | S |
| B11 | Cancelling the Lichess login shows the generic failure text | `public/lichess-callback.html:24` relays `error_description` before `error`; `useLichessLogin.ts:74` matches `'access_denied'` | Relay the code and the description separately | XS |
| B12 | Lichess tokens are never revoked except by "Log out"; "Reset settings" leaves `oauthToken` set | `App.tsx:2817`; every login mints a new long-lived token | Revoke on reset and on `pagehide` (keepalive), or reuse one token per session | XS |
| B13 | The Coach warns least at Learner: the blunder check compares with the engine's best line, not the weakened move it actually played | `useAiPlayer.ts:617`, `engine/playMode.ts:207` | Judge the human's move against the position after the engine's actual move | S |
| B14 | Phone import dialog: 2 serious contrast failures (a label and Cancel) | axe 4.x on a Pixel 7 profile | Use the text-ladder tokens | XS |

Operations, done in the same week:

- **O1. Re-run the deploy** after B1–B5, then check the live site: `stockfish-19-lite.wasm` returns 200, `build-files.json` exists, and the build id in Engine Lab's diagnostics matches `main`.
- **O2. Turn on "Enforce HTTPS"** in the Pages settings (owner only). The environment URL in `deploy.yml`'s run is still `http://teozeng.dev/web-chess/`.
- **O3. Gate the deploy on `verify`** (one workflow with `needs:`), and build with `npm run build` so `tsc` runs. Update the actions to their Node 24 majors; every run currently warns that Node 20 actions are forced onto 24.
- **O4. Post-deploy smoke check**: a workflow step, or a check run on a schedule, that fetches the live `index.html` and the engine file and fails loudly on a mismatch. A failed deploy went unnoticed this time.

**Exit:** the live site serves the milestone build over HTTPS only. CI, the
browser suite and the deploy are green on `main`. B1–B14 are fixed, each
with a test.

## Part 2: A review you can trust (performance and UX)

| # | Item | Why | Acceptance | Effort |
|---|---|---|---|---|
| R1 | **Fixed node budget per position.** Run the review on single-threaded workers with `go nodes N` and a hash state that does not depend on how many workers ran (clear it per position, or make the split independent of worker count). Use two passes, as ChessGrader does: a cheap pass for every move, then a deeper MultiPV-2 recheck of candidate mistakes and moves near a grade boundary | Grades now depend on thread count and hash (`reviewPoolRunner.ts:229` sends `go depth`), so the published method cannot be reproduced from one device to the next. A depth target can also never be reached (B1). Lichess uses 1M nodes per position ([lila #21705](https://github.com/lichess-org/lila/pull/21705)); ChessGrader uses 100k plus a 600k recheck | One PGN gives byte-identical grades and accuracy with 1, 2 and 4 workers, and on the threaded and single-threaded builds (a unit test with a fixture, plus a browser check). An 80-ply game finishes in ≤ 20 s on a 4-core desktop. Pick the budget from a benchmark on 4-, 8- and 16-core machines and a real mid-range phone | M |
| R2 | **The review lands on its summary, then key moments.** Make "Next key moment" (with Previous) the primary action and "Practise these N moments" the second. Once the review is complete, demote "Review Game" to a quiet "Re-run". Group moments as good moves, missed chances and mistakes | After a review the desktop sits on the final position, with "Review Game" still the first button and the "3 costly moves" list below the fold. Duolingo and Chess.com structure reviews around key moments | From a finished review, any mistake is one press away and practice is two, on desktop and at 375 px | M |
| R3 | **Template "why" lines from engine facts**: the refutation (the first two plies of the best reply), a piece left hanging, a missed mate in N, a missed capture of at least 2 points | Chess.com charges for explanations; LLM text is wrong on 9–22% of claims ([arXiv 2608.04240](https://arxiv.org/pdf/2608.04240)). Lichess Learn & Practice and Duolingo explain pins and threats | Every mistake and blunder shows one sentence that cites a line you can play through. No free-form text | M |
| R4 | **Remove mixed signals**: default the theme to System (`appSettings.ts:160` is `'dark'`); hide Human vs Human / Human vs AI / AI vs AI outside Play; stop the status bar reading "Human vs Human" beside a "Play Stockfish" button; move the 10 unrelated Carlsen games out of the analysis column into the Library | All seen on the first screen and in review today | The first screen and the review show only controls that apply to what is on screen | S |
| R5 | **Prefetch the engine during idle time** after the first interaction, and keep cloud evaluation as the instant first number | SF 19 lite is ~1.7 MB, which is cheap enough to fetch speculatively | Local engine ready in < 1 s after "Analysis board" on a warm visit | S |

**Exit:** the reproducibility test passes in CI. `docs/grading.md`
publishes the budget, the network and the passes. A newcomer on a phone goes
from a pasted game to practising their first mistake in five presses or fewer.

## Part 3: Your games, on your device (features)

One loop: import → background review → patterns → daily drill. It reuses the
IndexedDB library, the review pool, Critical Moments, review practice and line
drills.

| # | Item | Evidence | Acceptance | Effort |
|---|---|---|---|---|
| F1 | **Bulk import plus background review.** "Review my last N games" for a Lichess or Chess.com username (the archive fetch exists) runs as a resumable, pausable on-device queue that stores each review. Ask once which side is "you" | Games are reviewed one at a time today. WintrChess users asked for bulk review (issue #10); FireChess scans thousands of games in the browser | 20 games import and review unattended; closing the tab and coming back resumes the queue; the tab stays responsive (INP < 200 ms) | M |
| F2 | **Mistake deck with a "Due today" queue.** Your mistakes, blunders and misses from every reviewed game become cards, plus any line drill you choose to add. Schedule them with FSRS (`ts-fsrs`, MIT). Cap new cards at about 8 a day; accept good-enough answers (B8); keep a forgiving streak. Show "Due today" on the first screen | Deliberate practice is 3.61× as efficient for rating gains as playing ([APS 2026](https://www.psychologicalscience.org/journals/psychological-science/09567976261452568/)). ChessGrader schedules at 1/3/7/16/35 days but locks it behind an invite; Noctie, Aimchess and Chessable charge for it; Lichess users keep asking ([lila #6980](https://github.com/lichess-org/lila/issues/6980), 15 reactions; [forum](https://lichess.org/forum/lichess-feedback/create-learn-from-your-mistakes-across-all-games)), as do En Croissant's ([#360](https://github.com/franciscoBSalgueiro/en-croissant/issues/360)) | Unconditional, offline and private. Cards survive backup and restore. From a finished review, "add to deck" takes zero extra steps | M |
| F3 | **Insights v1** across reviewed games: accuracy and blunders by phase, results and accuracy by opening (ECO), positions where you went wrong in two or more games, and time trouble from `[%clk]` when it is present | Lichess has this free and Chess.com only for Diamond; `PhaseAccuracy.tsx` and `clockMsFromComment` already compute the inputs per game | One screen with drill-downs, each opening the game at that position | M |
| F4 | **Installed-app entry points**: `share_target` (share a game from the Lichess or Chess.com app into a review), `file_handlers` for `.pgn`, `launch_handler`, Web Share of a review, and a PNG of the current position | The manifest has none of these. En Croissant added an import URL handler on 2026-11-10; Chess.com and Lichess export images and GIFs | On Android, sharing from the Lichess app opens a running review in one tap | S |
| F5 | **Polish that comes along**: material difference in Play, and 2–3 licence-checked piece sets | Single piece set today; Lichess has 40 piece sets and added a 12th sound set on 2026-12-06 | Licences recorded next to the assets | S |

**Stretch:** a "Your games" tab in the opening explorer built from the local
library, and an estimated game rating shown with a range and published
inputs. The rating ships only if it is calibrated against public rated games;
ChessGrader calls its own "a vibe, not a measurement".

**Exit:** a user who enters a username gets their recent games reviewed, sees
their weakest phase and openings, and has a "Due today" queue the next day,
with no account and nothing leaving the device except the game download.

## Part 4: Foundation (in parallel, and a precondition for Part 3)

| # | Item | Why | Acceptance | Effort |
|---|---|---|---|---|
| A1 | **Carve the review out of `App.tsx`**: review state in a store (`useSyncExternalStore` or a small Zustand-style store), with the review panel, trend graphs, saved reviews and Engine Lab loaded lazily. New Part 3 code goes into modules, not `App.tsx` | The entry chunk is at 94% of its budget, and every Part 2 and Part 3 item touches the review; `App.tsx` has 0% unit coverage | Entry chunk ≤ 120 KB gzip; `App.tsx` < 8,000 lines; review logic unit-tested | L, in steps |
| A2 | **Browser suite → Playwright Test**: sharded, reporting every failure rather than stopping at the first, with a fixed font in CI, plus one real-engine smoke test, axe on the main screens and dialogs, a review-hang regression test (B1), a service-worker navigation test (B2), an offline test (B3) and a WebKit run (B6) | One failing check hid about 260 others on `main`; the suite takes 30 minutes | Under 10 minutes on PRs; a required check | M |
| A3 | **Toolchain upgrades**: TypeScript 7 (native compiler), Vite 8, Vitest 5, ESLint 10, React 19.3, react-chessboard 5.12, Playwright 1.65 | All available now; TS 7 cuts the 9 s typecheck that every change waits on | `verify` still green, and faster | S–M |

## Deferred, with reasons

- **Maia human-like bots**: AGPL licensing is unresolved, and maiachess.com moved Maia play to its server on 2026-12-03. Learner covers the low end for now.
- **Translations**: wait for A1; otherwise about 340 inline strings move twice.
- **Hosting move** (real COOP/COEP, Brotli): reconsider after B3 and O2. It now saves one reload and about 16% of the shell, not the engine download.
- **LLM explanations, board-from-photo, GIF export**: after R3 and F4 prove the simpler versions.

## Decisions for the owner

| Decision | Recommendation |
|---|---|
| Enforce HTTPS on Pages | Yes, now (no code) |
| Deploys gated on CI | Yes; a failed deploy and a red suite both went unnoticed this week |
| Review budget (R1) | Two passes, chosen by benchmark. Reproducibility matters more than raw depth |
| Who is "you" in a bulk import (F1) | Take it from the username used to import; ask once for pasted PGNs |
| Estimated rating | Only with a range and a published calibration; otherwise skip |
| Telemetry | Keep none; success is measured by the CI checks above and runs on real devices |

## How to know the milestone is done

- The live site serves the milestone build over HTTPS; deploys are gated; `main` has been green for two weeks.
- The same PGN gets identical grades with any worker count and either engine build, checked in CI.
- Every screen and dialog works offline after one visit, checked in CI.
- A username import goes from 20 games to a populated "Due today" queue with no account.
- Entry chunk ≤ 120 KB gzip; `App.tsx` < 8,000 lines; the browser suite takes under 10 minutes.
- axe finds 0 violations on every main screen and dialog, on desktop and phone.

## Status on 2026-12-11

All of this was merged to `main` as `e16e7a2` and deployed on 2026-12-11.
The live site serves that build, and its engine files, `build-files.json`
and the Lichess callback answer 200. Figures were measured on a 4-vCPU
container unless marked otherwise.

**The first CI run on `main` failed.** It found six browser checks and the
WebKit engine smoke failing, none of which failed here. The cause was the
font: this container has Inter, and CI's Ubuntu runners have DejaVu Sans,
which is wider. Four were real layout bugs for anyone whose sans-serif is
DejaVu, as on many Linux desktops, at 200% text on a phone:

- the Pause and Resume clock button ran past both edges at 320 px;
- the library's sort control was 3 px too narrow for "Longest first";
- "Chess.com" ran past the PGN dialog;
- a fetch error quoting a long username ran past the dialog.

All four now wrap or fit. The other three failures were races in the
checks: each waited a fixed number of frames, or 400 ms, for a resize or a
search that can take longer on a busy runner. They now wait for the resize
or the search itself. Every check passes here under both fonts: fontconfig
set to reject Inter gives CI's DejaVu Sans.

On the second CI run on `main` (`65ddc35`) all six checks passed. Two
others timed out once, in code this fix did not touch; neither fails here,
even with every core busy. The WebKit smoke failed again, and its new
measurements showed the board still at its 1x size: its wait had returned on
a board that had not yet started to resize. It now waits for the board to
fit, up to 15 seconds, and records the page's rendering state if it does
not.

On the third run (`9224acb`) the WebKit smoke passed. Three checks failed,
and two of them were races in the checks that also fail here once CI's own
browser is used (Playwright's Chromium 151 rather than this container's
Chrome 158):

- The Engine Lab check typed its next console command as soon as the last
  setting was stored, before the engine's `readyok`, and the console
  rightly refused it. That failed 3 of 8 runs here and 0 of 12 once the check
  waited for the console to be idle.
- The Opening Intel check advanced its fake clock before a ResizeObserver
  had reported the new text size, so the layout moved after the field was
  revealed. That failed 3 of 18 runs here and 0 of 14 once the check waited
  for that report.

The third, the saved-review delete check, failed on CI twice and in none of
33 runs here, in either browser, with or without CPU throttling. It now
reports where focus went if it fails again.

**Part 1, bugs and operations.** B1–B14 are fixed, each with a test. O3
(deploys gated on `npm run verify`) and O4 (a live-site check after each
deploy and daily) are done. O1 (merge and deploy) is done. One item needs
the owner:

- **O2:** turn on Enforce HTTPS. On 2026-12-11, `http://teozeng.dev/web-chess/`
  still answered 200 rather than redirecting.

**Part 2, a review you can trust.** R1–R5 are done. R1 is not quite what
was planned:

- **Fixed regime, not a node budget.** Every review search runs on one
  thread, with a 16 MB table cleared before each position, to the review
  depth or for 10 seconds. A game then gets byte-identical readings on 1, 2
  or 4 engines and on either build.
  `tests/engine/reviewReproducible.test.ts` checks this on the shipped
  builds as part of `npm test`.
- **Not done:** the two-pass recheck, and the benchmark on 4-, 8- and
  16-core machines and a real phone.
- **What can still differ** is listed in `docs/grading.md`. The main case
  is a device slow enough to reach the 10-second limit.

**Part 3, your games on your device.** F1–F5 are done; the stretch items
are not. To measure F1's responsiveness, the board was flipped every 150 ms
while 20 pasted games were reviewed (Chromium, 1280 px). Each INP figure is
a 98th percentile:

| CPU | INP with no review | INP during review | p75 during | Worst during | 20 games took |
|---|---|---|---|---|---|
| Unthrottled | 32 ms | 40 ms | 24 ms | 64 ms | 291 s |
| 4× throttled | 128 ms | 184 ms | 88 ms | 432 ms | 330 s |

Both runs are under the 200 ms target. The throttled run is close to it,
and throttling only emulates a slow device; it is not a real phone.

**Part 4, foundation.**

| # | State |
|---|---|
| A1 | Three steps: the Review tab, Engine Lab and the graphs load on demand; then the startup code goes into one chunk; then the Analyze tab and the Settings controls load on demand. From before A1 to now, with F1–F5 added in between: app JS at startup 141.6 → **126.4 KB** gzip; critical path 259.7 → 243.5 KB; `App.tsx` 10,685 → **9,922** lines. **Not met:** the 120 KB and 8,000-line targets. What remains in `App.tsx` is mostly logic, not markup, so the next step is the review store rather than more lazy components. |
| A2 | Done: every check runs and every failure is reported; CI runs 4 shards; the real-engine smoke runs in Chromium and WebKit. Regression tests cover B1, B2, B3 and B6. axe runs on the main screens and dialogs at desktop and phone sizes, and finds nothing. **Not done:** Playwright Test, a fixed font in CI, and the 10-minute target. On CI the four shards took 9–12 minutes each on the first run on `main`; here, two shards take 22–27 minutes each. CI's font is DejaVu Sans rather than a pinned one, and the suite now passes under it as well as under Inter. |
| A3 | Done: Vite 8, Vitest 5, ESLint 10, React 19.2.9, react-chessboard 5.12.4 (since replaced by the app's own board). **Waiting:** TypeScript 7, since typescript-eslint 8.75 accepts TypeScript below 6.1 only; React 19.3, which adds 8.7 KB gzip to the critical path for features the app does not use. **Not done:** Playwright 1.66, which needs its own browser build. |

Against the milestone's own checklist:

| Done when | Now |
|---|---|
| Live over HTTPS; deploys gated; `main` green for two weeks | Live and gated. HTTPS is not enforced yet (O2). `main` is not green yet: see the CI runs at the top of this section. |
| Identical grades with any worker count and either build, in CI | Yes, in `npm test` |
| Every screen and dialog works offline after one visit, in CI | Yes, for every part that loads on demand. The worker stores every file of the build after one visit. The offline checks then open each such dialog, the Settings controls and the three Analysis tabs offline, on a host with the isolation headers and on one without. |
| A username import reaches a populated "Due today" queue with no account | Yes: the background-review check imports by username with the archive mocked, and the reader's costly moves reach the deck |
| Entry ≤ 120 KB gzip; `App.tsx` < 8,000 lines; suite < 10 minutes | Not yet: 126.4 KB, 9,922 lines, and the suite time in A2 above |
| axe finds 0 violations on every main screen and dialog, desktop and phone | Yes, for the screens the check visits: Play, six dialogs, the palette, Settings, the three Analysis tabs and a finished review |
