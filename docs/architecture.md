# Architecture

A single-page React app. Game state, results and settings live on the main
thread; Stockfish runs in Web Workers so the board stays responsive.

```mermaid
flowchart LR
  App["App.tsx"] --> Tree["useGameTree"]
  App --> Engine["useStockfishEngine"] <--> W1["analysis worker"]
  App --> Ai["useAiPlayer"] <--> W2["opponent worker"]
  App --> Pool["runReviewPool"] <--> W3["review workers"]
  App --> Lichess["Lichess services"]
  App --> Storage["localStorage / IndexedDB"]
```

## Layout

- `src/App.tsx` — the shell: board, panels, dialogs and persisted settings.
  It is large; new logic does not go here.
- `src/engine/` — pure logic with colocated tests: UCI parsing, analysis
  math, PGN/FEN, the library model, Lichess clients. New logic goes here.
- `src/hooks/` — stateful glue: engine, game tree, opponent, cloud eval,
  library, Lichess login.
- `src/components/` — the board, panels and dialogs.

What the first screen does not show loads on demand, so the startup code
holds only the board and its panels (`scripts/check-bundle-size.js` keeps
it under budget). Everything the entry imports statically is built into one
`app` chunk (`vite.config.ts`), so code that a lazy part shares with it is
not scattered over small files that load at startup anyway:

- The dialogs (new game, import, library), each its own chunk.
- The Analyze tab (`components/AnalyzeTab.tsx`, through
  `components/analyzeTabChunk.ts`), since the app opens in Play. When the
  first screen is the Analyze tab, `main.tsx` waits for it as it does for a
  piece set, so returning to Analysis never shows it loading.
- The Settings sheet's controls (`components/SettingsControls.tsx`). The
  sheet itself is in the entry, so it opens at once; its focus goes in once
  the controls are there.
- The Review tab's parts (`components/reviewTabParts.ts`): key moments,
  the report, the run notes, the book card, the move list and saved
  reviews, in one chunk.
- The Engine Lab tab (`components/EngineLabPanel.tsx`).
- The trend graphs, drawn meanwhile as empty boxes of the same height.
- What the installed app is handed from another app (`engine/sharedLaunch.ts`)
  and the picture of a position (`components/positionImage.ts`). Only reading
  the shared fields off the address (`engine/shareTargetUrl.ts`, with
  `hooks/useAppLaunches.ts`) is in the entry.
- The mistake deck. Its summary for the first screen is read in idle time
  (`hooks/useMistakeDeck.ts` with `engine/deckActions.ts`); the practice
  dialog (`components/DeckDialog.tsx`) brings the scheduler, ts-fsrs, with it.
  Only deciding whose moves a review hands over (`engine/deckSides.ts`) is in
  the entry.
- The background review of your games. The entry keeps only a flag
  (`hooks/useBulkReview.ts`): when a list is waiting, the controller
  (`engine/bulkReviewBrowser.ts`) is fetched in idle time and carries on;
  otherwise nothing loads until the dialog (`components/BulkReviewDialog.tsx`)
  opens.
- Your openings (`components/RepertoireDialog.tsx` with
  `engine/repertoireActions.ts`), read when the dialog opens. A review's note
  about them (`components/RepertoireNote.tsx`) is in the Review tab's chunk.
- Insights (`components/InsightsDialog.tsx` with `engine/insightsBrowser.ts`),
  read only when the dialog opens.
- The piece sets other than the board's own (`assets/pieces/<set>/`), one
  chunk each, through `components/pieceArt.tsx`. A reader who chose one gets
  it before the first render (`main.tsx` waits up to 1.5 s for it, with the
  Analyze tab), so the standard pieces never show first.

The other Analysis tabs are fetched in idle time once Analysis is on screen,
and the graphs, the Analyze tab and the Settings controls in idle time in
either mode, so opening one rarely waits. Their
wrappers come from `components/lazyChunk.ts`: once a chunk is in memory, a
part that mounts for the first time renders at once instead of suspending
for a frame, which would otherwise hide the whole tab behind its "Loading…"
fallback. A chunk that fails to load shows `LazyDialogBoundary`'s message
instead of the part.

## Engine

[Stockfish setup and verification](stockfish.md) covers engine selection,
privacy and offline operation. Full profiles use a separate versioned Cache
Storage namespace. The worker verifies JS and WASM before starting. Emscripten
helper threads receive the verified loader and share the compiled module. Engine
Lab loads the Chess960 rules library only when its separate board opens.

- `useStockfishEngine` is a UCI client with a command queue. `info` lines are
  parsed by `parseInfoLine` and flushed to React every 100 ms, or 200 ms on a
  phone or a small computer. `App` renders for every flush, so what it derives
  from the lines is set in the same tick, through the hook's `onLines`; set
  from an effect it would render the whole app again.
- Anything that moves while an engine searches animates `transform` or
  `opacity` only (`WdlBar.css`, `.analyzing-bar`), so the main thread does not
  lay out or paint every frame. `endlessAnimations.test.ts` checks the
  animations that never end.
- Builds are declared in `engine/profiles.ts`, versioned from
  `engine/localStockfishBuild.json`. A cross-origin-isolated desktop gets the
  multi-threaded lite build, sized by `recommendedThreadCount` and
  `recommendedHashMb`; everything else gets the single-threaded build. Safari
  and every browser on iPhone and iPad (`engine/appleWebKit.ts`) never run a
  threaded build, even when a host isolates them, because it crashes there;
  an iPad says it is a Mac, so this goes by the browser engine. Both
  the analysis engine and the opponent fall back to single-threaded, and say
  so, if the threaded build cannot start.
- `engine/engineFiles.ts` picks the files: our relaxed-SIMD build
  (`scripts/engine`) where the browser can run it, else the npm package's. Our
  Full builds take the network from a file of its own, cut out of the published
  WebAssembly once and kept for both (`engine/engineNetwork.ts`).
- The analysis engine does not run in Play, where the app opens. After the
  first key or pointer press there, the browser fetches the analysis build's
  loader and WebAssembly in idle time, at low priority and once
  (`engine/enginePrefetch.ts`), so "Analysis board" waits for the engine to
  start rather than for 1.8 MB to download. It is skipped on Save-Data, on a
  2G connection, offline, and for a CDN build.
- A worker that dies after `readyok` crashed while running; one that dies
  before it failed to start (`engine/engineCrash.ts`). A crash is restarted
  once, keeping the readings: the reader's own analysis is asked again by the
  hook, and a review or an import sweep asks its lost position again when
  `engineRestarts` moves. A second crash before the restarted engine has
  finished a search is reported as a failure, with Retry.
- A review runs on engines of its own (`engine/reviewPool.ts`,
  `engine/reviewPoolRunner.ts`): one, or for Lite reviews of 12 or more positions on a desktop
  one per usable thread up to 4, taking positions from one queue as each comes
  free. Each searches on one thread with a fixed 16 MB table, cleared before
  every position, so the grades do not depend on the device or on how many
  engines ran (see the grading doc). A crash mid-search replaces that engine
  once and searches the position again, and a second crash stops the review
  with what it graded (`ReviewEngineCrashed`); an engine that will not start
  hands the review to the shared engine. The engines live exactly as long as
  the review.
- Review practice judges a move other than the engine's with an engine of its
  own (`engine/practiceJudge.ts`, over the same `engine/engineProcess.ts` the
  pool uses). It boots when a practice question opens and lives while the
  Review tab does. Until the verdict arrives the board shows the move and
  takes no other; nothing is recorded unless the move is accepted.

## Board

`components/Board.tsx` draws the main board, the practice board and the
Chess960 board. It knows squares, pieces and arrows, and nothing of the rules:
the caller passes a position, square styles and arrows, and is told of drops
and clicks. The geometry is in `engine/boardGeometry.ts`.

- A new position is on the board in the commit that brings it. Moved pieces
  then slide from where they were, by `transform` alone, so stepping quickly
  through a game never waits for an animation and never draws a position twice.
- Each square is memoised, so a move renders the squares it changed. Events
  are handled once, on the grid.
- What changes with every move does not fade: the move list's chips, or the rows
  of a review. A colour that fades makes the browser draw the page again on
  every frame. On a phone the chips' fade was a third of the rendering in each
  step. Controls fade the properties in `--control-transition` (`index.css`),
  never `all`.
- What a square is called depends on the game around the board, so the caller
  writes the names after each render (`components/boardAccessibilitySync.ts`).

## Evaluations and review

Evaluations are keyed by FEN in one `Map`; `mergeEvaluationSnapshot` keeps the
deeper reading. The map gets a new identity on every accepted engine update, so
anything that depends on it must tolerate that rate. `analysis.ts` caches its
game replay for the same reason.

Grades are on winning chances, not centipawns; see [grading.md](grading.md).
The game phase comes from material in the position before the move.

A review that runs to the end hands the reader's costly moves to the mistake
deck (`engine/mistakeDeck.ts`): the position before each mistake, blunder or
miss, with the engine's move as the answer. Whose moves those are comes from
the game played here, or a name the reader has claimed; otherwise the review
asks once (`engine/deckSides.ts`). A card is keyed by the position and the
move played, so the same mistake in another game counts on the same card, and
a removed card stays removed. When to ask again is FSRS in whole days
(`engine/deckScheduler.ts`); nothing is self-graded: found at once is Good,
found after a wrong try is Hard, shown is Again, and a shown card is asked
once more at the end of the quick session.

The same review adds the game's opening to the reader's repertoire, and the
positions where they left it become cards in this deck (`label: 'opening'`),
answered from the repertoire with no engine; see [openings.md](openings.md).

[Play it out](play-it-out.md) and the quick deck use the same private
`PracticeBoard`. The session takes a snapshot of at most three cards on
open. `engine/playOut.ts` selects positions, joins saved lines, replays
branches and verifies the facts behind an explanation. `hooks/usePlayOut.ts`
owns the current decision and cancels the local worker when its question
unmounts. The first answer writes the schedule and a pending result in one
transaction. A second write can finish only that same attempt. A retry or a
preview from Key moments never writes a schedule.

The background review (`engine/bulkReview*.ts`) works through a stored list
of games, one at a time, with the same pool, depth and grading as the Review
tab (`engine/bulkReviewRunner.ts`); a game counts only when every position
was read at that depth. Each finished game becomes a saved review and hands
its costly moves to the deck; a game already saved as a review is skipped.
The list waits while a review on screen runs, uses at most two engines, and
pauses on its own after two games in a row fail or when saved reviews are
full. One tab at a time works on it, through a Web Lock
(`web-chess-bulk-review`); another tab shows its progress and takes over if
that tab closes.

Insights (`engine/insights.ts`) reads every saved review again with the
Review tab's own rows (`buildReviewRows` over the saved readings), for the
side that is one of the reader's names; a review where neither or both
players are is counted and left out. Runs of the same game are grouped by
the Lichess or Chess.com game ID where available. Otherwise a match needs
the same line, players and game tags. Insights flags that inference. It
prefers complete, deeper and then more recent runs. It sums accuracy and costly moves by
phase, results and accuracy by opening family (the ECO name before its
colon), mistakes and blunders made from the same position in two or more
games (`positionKey`, as the deck uses), and costly moves played short of
time, from `[%clk]`: under 15% of the starting clock, between 10 and 30
seconds. A sentence that claims a pattern needs enough moves behind it
(`components/insightsText.ts`); otherwise only the numbers are shown. The
reviews are read in one transaction, then the games a few at a time with the
page given a turn every 12 ms or so. Replaying a game is nearly all the cost
(about 15 ms for a 60-move game on a laptop), so each reading is kept for the
visit (`engine/insightsBrowser.ts`): reopening Insights, or adding a name,
reads only what it has not read before.

## The human model

`src/human` is Maia: which move players of a rating make. `humanNet.ts` reads
the authors' files and evaluates them (`convolve.c` is its one hot loop, built
by `npm run human:kernel`), `humanModel.ts` downloads them and runs them in a
worker, and three small modules use the answer: `humanInsights.ts` for a review,
`mistakeLikelihood.ts` for the deck's order and `humanOpponent.ts` for Learner
and Beginner. All of it loads on demand, and everything works without it. It
never feeds a grade. For the opponent it picks the move and Stockfish searches
only that move, so clocks, cancelling and the nudges are the same either way.

## Storage and services

| What | Where | Module |
| --- | --- | --- |
| Saved games | IndexedDB, then localStorage, then memory | `engine/gameLibraryStorage.ts` |
| Game in progress | localStorage, one slot | `engine/autoSave.ts` |
| Up to five games a new one replaced | localStorage, oldest dropped first | `engine/replacedGames.ts` |
| Settings | localStorage | `engine/appSettings.ts` |
| Cloud eval, tablebase, opening caches | localStorage, bounded | `engine/storageCache.ts` |
| Saved reviews (up to 200) | IndexedDB | `engine/savedReviewStorage.ts` |
| Background review list | IndexedDB, one transaction per change; a localStorage flag says one is waiting | `engine/bulkReviewStorage.ts` |
| Endgame tables and the human model, both optional | Cache Storage, checked by SHA-256 when stored and when read | `engine/offlineTables.ts`, `human/humanModel.ts` |
| Mistake deck: cards, practice days, removed cards | IndexedDB, one transaction per change | `engine/deckStorage.ts` |
| Your openings: how each game began, added lines, chosen moves | IndexedDB, one transaction per change | `engine/repertoireStorage.ts` |

Every reader normalizes what it gets back and never throws on bad data.
Lichess requests go through `engine/lichessQueue.ts`: one at a time, with a
shared backoff after a 429. Tokens are kept for the session only.

## Service worker

GitHub Pages cannot send COOP/COEP, so `public/sw.js` adds them to every
response it serves, and `index.html` reloads once, when the worker takes
control, to become isolated. The headers are applied as a response leaves the
worker, including one served from the cache. Safari's engine is left out of
both, on purpose: it would not run the threaded build isolation is for, so it
loads once and stays unisolated. The page and the worker each test the user
agent with the expression in `engine/appleWebKit.ts`, and a test keeps the
three copies equal.

The app's own page (the scope root or `index.html`) opens from the cache at
once, whatever the network is like; the network is asked behind it. A new
release therefore shows at the launch after the one that found it, or at once
for a reader who reloads the page, which asks the network first. Navigation
preload lets that request leave while the worker is still starting.
Content-hashed chunks and engine files asked for by full version (`?v=19.0.2`)
are answered from the cache without asking. Everything else goes to the network
first, with the cache behind a timeout. Lookups ignore `Vary`.

The build writes `build-files.json`, the list of its files. After activating,
and whenever the page is fetched, the worker stores every listed file it lacks,
so a dialog never opened online still opens offline and a host that sends the
headers itself, where the page never reloads, still gets a cache. Only then does
it replace the stored page, and last of all it drops chunks older than the
build before. A download that breaks off leaves the stored release as it was.
If the next launch cannot finish it either, the files the page itself names are
enough, so one blocked file cannot hold a reader on an old release. Other pages
in scope, such as `lichess-callback.html`, go to the network and are not stored.

Lite engine names include the Stockfish major version, and the query carries the
full package version, so a patch upgrade never reuses a stale loader. Storing a
new major version evicts the others.

## Invariants

- Engine scores are from the side to move; after a move the sign flips.
- User-facing judgements of an evaluation use win percent, not centipawns.
- Machine annotations written into PGN comments use `[%name ...]` commands, so
  they are recognisable on import and never mistaken for user text.
- Anything held against a position (a premove, a pending search, a selection)
  is cleared in `syncGameToNode`.
- Performance claims come from a production build.
