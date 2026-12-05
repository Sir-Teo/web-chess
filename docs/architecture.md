# Architecture

Web Chess is a single-page React app with its engines in Web Workers. Game
state, analysis results and every setting live on the main thread; Stockfish
runs in a worker so the board stays responsive while it searches. There is
more than one: the panel's analysis engine, a separate one for the opponent
you play against, and — for the length of a game review on a machine that can
afford it — a short-lived pool of them.

Structured to mirror [web-katrain's `docs/architecture.md`][katrain], so the
three sibling apps can be read against each other. The third is
[web-xiangqi][xiangqi]; how the three compare, and what is worth moving
between them, is tracked in [the cross-app learning plan](cross-app-learning-plan.md)
alongside this file.

[katrain]: https://github.com/Sir-Teo/web-katrain/blob/main/docs/architecture.md
[xiangqi]: https://github.com/Sir-Teo/web-xiangqi/blob/main/docs/architecture.md

## Runtime Overview

```mermaid
flowchart LR
  User["User input"] --> App["App.tsx"]
  App --> Tree["useGameTree"]
  App --> Engine["useStockfishEngine"]
  Engine <--> Worker["Stockfish worker (UCI)"]
  App --> Ai["useAiPlayer"]
  Ai <--> AiWorker["Opponent worker (UCI)"]
  App --> Pool["runReviewPool"]
  Pool <--> PoolWorkers["Review workers, 2-4, for one review"]
  App --> Cloud["Lichess services"]
  App --> Storage["localStorage / IndexedDB"]
  Tree --> App
  Engine --> App
  Ai --> App
  Pool --> App
```

## Main Thread

`src/App.tsx` is the whole application shell, and at ~10,400 lines (December
2026; it was ~6,400 when this section was first written) it is by far
the largest file in the repo. It owns the board, the panels, every dialog, and
all persisted settings. This is the one place the three apps diverge sharply:
web-katrain moved the equivalent state into `store/gameStore.ts` and has
component-level tests as a result. Breaking `App.tsx` into a store is the
largest outstanding item in `docs/cross-app-learning-plan.md`, **and it is
still outstanding**: every hook is still in one component.

What has come out is everything that did not need the state — the two trend
graphs, the review move list and the engine option control as components, and
the pure logic as `engine/` modules with tests: `panelReadings`, `moveLabels`,
`arrowColors`, `reviewLabels`, `boardSizing`, and the board's accessibility
sync. Two defects surfaced in the moving, which is the argument for the rest of
it: `boardSizing`'s zero-width guard and `boardAccessibilitySync`'s mount race
were both invisible while they were twenty lines in the middle of a component
nothing could render.

What is already factored out and worth reaching for before adding to `App.tsx`:

- `src/engine/` — pure logic: UCI parsing, analysis math, PGN, FEN, the
  saved-games model, opening and tablebase clients. Nearly every module here
  has a colocated `*.test.ts`; **this is where new logic belongs.**
- `src/hooks/` — stateful glue: the engine, the game tree, the AI player,
  cloud evaluation, the library.
- `src/components/` — dialogs and panels. The three dialogs share
  `NewGameDialog.css` and `useModalFocus`.

## Game Tree

`useGameTree` owns the move tree and is the only thing that mutates it. It
returns a memoized handle, so `gameTree` keeps its identity between renders
and changes only when the tree does — which several effects depend on.

Nodes carry the move, the FEN after it, a comment and a review quality label.
Variations are real: `mainLine()` and `currentPath()` are different walks, and
PGN export can include either.

## Engine Boundary

`useStockfishEngine` is a full UCI client, not a thin wrapper:

- Commands go through a queue with per-command completion detection, so
  `isready`/`uci`/`go` are never interleaved wrongly.
- `info` lines are parsed by `parseInfoLine` and flushed to React on a 100 ms
  interval rather than per line, because the engine emits far faster than the
  UI can usefully render.
- Engine builds are declared in `engine/profiles.ts` with the capabilities each
  needs. `pickAutoProfile` chooses `lite-multi-local` on a cross-origin-isolated
  desktop with enough cores and memory, and `lite-single-local`, which needs no
  special headers, everywhere else. GitHub Pages cannot send COOP/COEP, so the
  app's own `public/sw.js` adds them to every response it serves; `index.html`
  registers that worker and reloads once, when it takes control, to become
  isolated. (`coi-serviceworker` did this job before `sw.js` existed and has
  been removed.)
- Thread count and starting hash size are sized to the device by
  `recommendedThreadCount` and `recommendedHashMb`.

Both sizing functions compare memory well below 8, because **browsers disagree
about the top of `navigator.deviceMemory`'s range**. The spec describes
clamping the value to limit fingerprinting, and Chromium 148 was observed here
reporting `32`. A threshold at 8 therefore sorts identical hardware differently
depending on the browser — the same desktop got four threads in one and eight
in another. Below 4 is a constraint under either behaviour; 8GB is not.

## The review pool

A review is the slowest thing the app does, and its positions are independent
of one another, so the wall clock is a scheduling choice rather than a fact
about the work. On a machine that can afford it, `runReviewPool` boots two to
four engines of its own for the length of one review and gives each a
contiguous run of the game.

Measured on an 83-move blitz game at depth 16, same session, same game:

| | wall clock | overall | ACPL | evaluated |
| --- | --- | --- | --- | --- |
| one engine | 105.5s | 93.4 | 20 | 83/83 |
| four engines | 21.0s | 93.1 | 19 | 83/83 |

Five times faster, and the grades differ by less than two single-engine runs
of the same game differ from each other — a multi-threaded search is not
deterministic, and an earlier single-engine run came out at 94.7 and ACPL 17.

The sizing in `engine/reviewPool.ts` is built around the costs rather than
around core count, and each one is a reason the answer is not "one engine per
core":

- Each engine owns a transposition table, and adjacent positions in a game
  transpose heavily. So the queue is split into **contiguous** blocks rather
  than round-robin — an engine given moves 1-20 keeps its own table warm,
  while one given every fourth position never does — and the reader's Hash is
  **divided** rather than multiplied, because four engines at the setting they
  chose would be four times the memory they asked for.
- Threads are divided for the same reason. Four engines on two threads each is
  the CPU of one on eight, spent on four positions instead of one.
- Each engine is a WASM instance with its own heap and about a second of boot,
  so a queue under twelve never earns them back.

A phone, too few cores, a build with no threads, or a Hash too small to divide
all keep the single engine — and so does a pool that will not boot, since no
result is reported until an engine has answered, so the fallback starts from
clean. That fallback hands the queue to the single-engine effect in a promise
callback, which is why `batchReviewTick` exists: the effect depends on the
engine's status and the search settings, and none of them move at that moment.
Without the tick the queue sat full, the engine sat ready, and the button sat
at "Reviewing 0%" for as long as anyone waited.

The engines live exactly as long as the review. Every way out of one
terminates them — finishing, Stop, leaving Analysis, and starting another
review over the top, which was the one that leaked: the button becomes Stop
while a review runs, but the command palette's "Review game" does not, and
running it again measured eight live engines and none terminated.

## Evaluations

Evaluations are keyed by FEN in a single `Map` on `App.tsx`.
`mergeEvaluationSnapshot` decides whether a new snapshot replaces a stored one
— deeper, more nodes, and a live search beats a cloud probe of equal depth.

The map gets a **new identity on every accepted engine update**, which is
several times a second during a search — `shouldReplaceEvaluationSnapshot`
takes a reading with more nodes at the same depth as an improvement, so every
100ms flush produces a new Map. Measured in `analysis.test.ts`: 100 identity
changes across 100 flushes of a live search.

Anything that reacts to evaluations must expect that. A debounced effect that
lists it as a dependency will never fire while the engine runs — the auto-save
did, and a game review could grind through a hundred positions with nothing
written. It keeps the dependency, deliberately, so a recovered game carries the
analysis it had; what changed is that `autoSaveDelayMs` adds a five-second
deadline to the 700ms debounce, so the wait shrinks as the deadline approaches
and reaches zero at it.

There is a second cost to the churn, and it is the reason `analysis.ts` caches
its replay: every consumer of the map recomputes at that rate. `buildReviewRows`,
`buildWinrateSeries` and `buildWdlSeries` each walked the whole game from the
root, 14.72 ms together on a 120-ply game, ten times a second. They now share
one content-keyed replay — 0.09 ms warm, 1.11 ms cold — because none of the
replay depends on an evaluation.

## Review and Accuracy

`engine/analysis.ts` turns the evaluation map into review rows. Scoring is on
**winning chances, not centipawns**, using Lichess's published curves:

- `winPercentFromCp` — the win-percentage model, also used by the trend graph.
- `accuracyFromWinPercentLoss` — accuracy from percentage points given up.
- Quality labels take the milder of the raw centipawn reading and the
  practical one, with the win-percent ladder *derived* from the centipawn
  ladder so the two agree at equality and only diverge once a game is decided.
  That derivation is what makes "take the milder" safe rather than a silent
  re-grading; `qualityAgreement.test.ts` pins it.

Every row also carries the phase it was played in:

- `gamePhase.ts` reads the phase from **material**, not the move number.
  web-katrain splits by move number, which suits Go; here a queen trade on move
  8 and a 90-move rook ending are both "the middle" by move count.
- The phase is taken from the position *before* the move, so the move that
  trades the last queen is filed in the middlegame it was played in rather than
  the endgame it created.
- The ply is counted from the start of the **game**, not the review, so
  analysing from a mid-game FEN does not restart the phase clock and call move
  20 an opening.
- `summarizeAccuracyByPhase` splits accuracy by phase and omits a phase with
  nothing scored; `filterReviewRowsByPhase` narrows the whole review to one.
  Nothing about the phase is persisted — it is recomputed from the position.

Coach mode can turn a ranked critical moment into a retry exercise. The
exercise holds the position before the reviewed move and the engine's UCI best
move. `applyHumanMove` compares a legal attempt before it mutates the game tree:
an incorrect move is undone on the mutable `Chess` instance and never becomes
a variation; the exact answer follows the ordinary add-move path. Candidate
arrows and review best-move text are hidden until the move is solved or two
misses reveal the answer. The prompt lives in the board's existing metadata
strip so the exercise does not cover the playfield.

Done goes back to the node the exercise began from. A solved answer is a
variation, and the review follows the line the board is standing in, so the
first version left the reader inside the solution reading "No major swings
found in this reviewed line" -- with the game's critical moments, and the
next one to practise, one node back on the main line and no button to reach
them. Found by solving one in the browser and looking for the next.

## Storage

| What | Where | Module |
| --- | --- | --- |
| Saved games | IndexedDB `web-chess-library`, falling back to localStorage then memory | `engine/gameLibraryStorage.ts` |
| Game in progress | localStorage, one slot | `engine/autoSave.ts` |
| Analysis settings | localStorage | `storageKeys.ts` |
| Cloud eval / tablebase / opening caches | localStorage, bounded | `engine/storageCache.ts` |

Everything read back from storage goes through a normalizer that drops
anything malformed, so a corrupted store degrades to empty rather than
reaching the UI.

`engine/storage.ts` is the boundary where storage is allowed to *fail* —
distinct from the normalizers, which handle data that is present but wrong.
`readStorage`/`writeStorage`/`removeStorage` return `null`/`false` instead of
throwing, so private mode, a blocked-cookie setting and a quota error stop being
things each reader has to remember. Ported from web-katrain, which guards once
at the boundary rather than once per reader.

`autoSave.ts` uses it. The others still carry their own `try`/`catch`, which
works — the wrapper is for anything new, and for whichever of them is next
touched. Worth knowing why it exists at all: `autoSave` had a private
`getDefaultStorage` that was a duplicate of `getLocalStorage` down to the
`globalThis` fallback, and web-xiangqi's `autoSave` had independently grown the
same eight lines. A missing abstraction had manufactured the duplication twice
over.

## External Services

Lichess cloud evaluation, the opening explorer and the tablebase all go
through `engine/lichessQueue.ts`: one request at a time, with a shared backoff
after a 429. Tokens are session-only and never persisted.

## Data Formats

- PGN import/export: `engine/pgn.ts`. Import builds the whole variation tree
  and recovers the machine annotations.

  A PGN is this app's save format, so what it can carry decides what a saved
  game keeps. Three things were being lost, all for one reason — they were
  written for a human to read rather than for the app to read back:

  | | was | is |
  | --- | --- | --- |
  | Per-move evaluation | `[%eval 0.31]`, recovered | unchanged |
  | Root evaluation | never written; first move ungradable on reload | written in the comment ahead of the first move |
  | Best move | prose `Best Nf3`, unreadable | also `[%wcbest e2e4]`, beside the eval it belongs to |
  | Quality label | prose `Blunder`, re-appended every round trip | derived from the evaluations, not stored |

  The rule the three arrived at is in the invariants: a machine annotation gets
  a `[%name ...]` command, because the standard reserves that shape and nothing
  else in a comment is distinguishable from something the reader typed. Import
  strips every such command from the human comment now, not only `[%eval]` —
  a Lichess export's `[%clk 0:03:00]` was being shown as a comment.

  Note what is *not* stored: the quality labels. They are recomputed from the
  evaluations on load, which is why removing them from the comment lost
  nothing. Verified by saving a reviewed game and loading it back: every row
  returns with its grade and its best move.
- FEN parsing, validation and the position editor: `engine/fen.ts`,
  `engine/positionSetup.ts`.
- Share links: `engine/shareLink.ts` (FEN in the URL hash).

## The board had no labels until it was touched

`syncRenderedBoardAccessibility` writes each square's description onto the DOM
`react-chessboard` renders, because that DOM belongs to a third party. It ran
three times per position: immediately, on the next animation frame, and again
after 360ms. Its effect's dependencies are the position, the selection and the
legal targets — none of which change again until the reader does something.

`<Chessboard>` is held back until its width has been measured (see the section
below). So the three attempts race the board's mount, and when they lose, every
square stays anonymous until the first click — which is precisely the state a
screen reader user cannot get out of, because the interaction that would fix it
is the one the labels exist to make possible.

Seen in the browser pane, where `document.hidden` is true and animation frames
are throttled: **0 labelled elements on load, 96 after one click.** The pane
makes it reproducible rather than causing it; anything that delays the first
paint — a slow phone, a cold WASM boot — races the same way.

**Fixed** by making the sync report whether it found a board and having the
caller keep asking on each frame until it does, capped at
`BOARD_A11Y_SYNC_MAX_RETRIES`. It costs one extra frame in the normal case and
stops the moment it succeeds. Same load now: 64 squares labelled, no
interaction.

The function moved to `components/boardAccessibilitySync.ts` with it, and is
tested against a stubbed `document` — four calls are all it makes of one, so it
needs no DOM library to check that it labels what it finds, says so when there
is nothing to label, makes an empty legal target focusable, and gives that
focusability back.

## Board measurement in a zero-sized viewport

`react-chessboard` measures its own container and throws `Square width not
found` from `<Piece2>` when that container has no width. `AppErrorBoundary`
catches it; enough repeats and the app falls back to its error screen.

The only trigger found is a viewport of literally `0 × 0` — a hidden or
collapsed browser window, which is what an automation pane looks like when it
is not on screen. Every real size behaves: 800×500, 800×700 and 1400×900 all
load a historical game without complaint, in dev and in a production build.

Recorded because it is easy to misdiagnose, and was: it first looked like a
dev-only timing issue sensitive to `App.tsx`'s import graph, then like a
regression from a specific commit, because the pane happened to be hidden for
some runs and not others. It is neither. If you see it, check `innerWidth`
before bisecting anything.

**Guarded.** `<Chessboard>` is held back while the computed board width is
zero. The guard is on the width the board is *given* rather than on a measured
container: only the mobile branch of the sizing maths can reach zero, because
it is `max(0, viewport - chrome)` and goes to zero as soon as the chrome is
wider than the window, while the desktop branch floors at 260px.

The maths itself is `engine/boardSizing.ts` now, out of `App.tsx` and under
test — the breakpoints, the per-breakpoint chrome, the measured height budget,
the desktop floor and ceiling, and the zero this paragraph is about. Worth
having asserted rather than described: it is rem-based on purpose, so a test
that the budget shrinks as the root font grows is the only thing standing
between a reader at 150% text and the bug two paragraphs up.

Measured at `innerWidth` 80, the narrowest this repo's preview allows: before
the guard, 64 squares and `Square width not found` thrown repeatedly; after,
no board, no throw, and the rest of the app intact. At 1440x900 the board
still renders 64 squares at 667px.

Written after hitting it for real while resizing the preview, which is what
turned the note above from a curiosity into a guard.

## A mate turns the centipawn loss into nonsense

Found by reading a finished review rather than a test. On the Opera Game the
panel showed **ACPL 316** beside **Mistake 0, Blunder 0**, which cannot both be
true, and one row read:

    15... Nxd7   Lost 93.61   Inaccuracy

A 93.61-pawn loss labelled an inaccuracy. The mechanism:

- `scoreToCp` maps any mate to ±10000, whatever its distance.
- Black stands at roughly -500 and plays into a forced mate. `before` is -500
  from Black's point of view; `after` is +10000 from White's. The delta is
  therefore about -9500, i.e. "lost 95 pawns".
- `summarizeAccuracy` averages that raw figure, so one such move adds ~284 to a
  33-move ACPL. That is nearly all of the 316.
- The *label* is right, because labels moved to win-percent loss: someone
  already lost gives up little by being mated. So the label and the number next
  to it disagree, and the number is the wrong one.

This predates the win-percent work but was hidden by it: when labels were also
centipawn-based the two at least agreed with each other, wrongly. Only the
scoring changed; nobody looked at ACPL in a game that ends in mate.

**Fixed.** `reportedCentipawnLoss` bounds what gets reported at 1000cp, the
figure Lichess uses. The raw `deltaCp` is left raw — move quality reads winning
chances and is unaffected, and anything that legitimately wants the real number
still has it. Measured on the same review of the Opera Game: ACPL 316 -> 62, and
the row above from "Lost 93.61" to "Lost 10.00+". Accuracy and every quality
count were unchanged, which is the point — only the centipawn half was wrong.

The trailing "+" is deliberate: it says the real figure is off this scale, which
is what a forced mate is, rather than presenting a bound as though it had been
measured.

## A third pair, latent: two accuracy curves

Found by applying the rule the two real defects suggested — look for one
judgement expressed two ways — rather than by hitting it.

`accuracyForRow` prefers `accuracyFromWinPercentLoss` (Lichess's curve over
winning chances) and falls back to `accuracyFromCentipawnLoss`
(`100 * exp(-loss/300)`) for a row with no win-percent reading. Those are two
answers to "how accurate was this move", and neither is derived from the other.
They disagree, measured at equality:

| centipawn loss | via winning chances | via centipawns | gap |
| --- | --- | --- | --- |
| 20 | 92.1 | 93.6 | -1.5 |
| 100 | 66.2 | 71.7 | -5.4 |
| 200 | 44.7 | 51.3 | **-6.6** |
| 800 | 11.4 | 6.9 | +4.4 |

**Unreachable, and now pinned as such** by `accuracyCurveReach.test.ts` — the
claim was read off the code, so it is enforced rather than trusted. Deliberately
kept: `buildReviewRows` sets
`winPercentLoss` on every row it also gives a finite `deltaCp`, and
`summarizeAccuracy` skips anything pending, so the fallback has no live caller.
It exists for rows built before the win-percent work and is pinned by a test.

The hazard is not today's behaviour, it is the shape: `winPercentLoss` is
optional on `ReviewRow`, so any future producer that omits it puts rows scored
on *different curves* into the same average, differing by up to 6.6 points, with
nothing to signal it. If the legacy path is ever confirmed dead, deleting it
removes the second representation entirely, which is the fix this codebase keeps
arriving at.

## The winrate line draws across gaps it does not have data for

`buildWinrateSeries` skips a ply whose position has no evaluation
(`if (!isFiniteNumber(cp)) continue`), and the trend graph then joins the
remaining points with one continuous path, positioning each by its real `index`.
A skipped ply is therefore drawn as a straight segment spanning it — a line
where there is no evaluation.

The full picture only shows this after a completed review, where every position
is evaluated and there are no gaps. It is visible during a partial analysis,
which is exactly when someone is watching the graph fill in.

Not changed, for two reasons: interpolating a trend line across a missing sample
is a defensible reading rather than plainly wrong, and the `area` fill is built
by closing the same path string, so breaking the stroke into subpaths needs the
fill reworked with it and a look at the result. web-katrain's `buildPath` is the
pattern if it is ever done — it sets `started = false` on a gap so the stroke
stops and restarts, and it filters non-finite values before taking min/max for
the axis, since one bad value there poisons the whole scale rather than one
point. This repo is safe from the scale half already, because the skip happens
at the source and the series only ever holds finite numbers.

Partial White expected score and WDL charts now show how many positions have
readings, including the starting position. When readings span an unevaluated
position, the caption explains that lines connect across gaps. The graph's
accessible description includes that context, and its cursor explicitly says
"no reading" at an unevaluated position. The caption disappears when coverage
is complete; the interpolation and area geometry remain the same.

## A finished position has no engine reading

Stockfish answers a checkmated position with `info depth 0 score mate 0` and
`bestmove (none)`. `scoreToCp` refuses a mate with no distance, because it is
not a score, so nothing was ever recorded for the last position of a game
that ended on the board. `buildReviewRows` had a fallback for exactly this --
the replay knows the position is terminal and grades the mating move from
the result -- but the two trend series, the eval bar and the Coach card read
the evaluation map directly. Import a fool's mate and navigate to the end:
the bar sat at an even split under the mated king, both graphs stopped one
ply short, and the Coach card read "...".

`terminalSnapshotForFen` gives the result as a reading, side-to-move like
every engine score: the mate sentinel with a WDL of all losses, or level with
all draws. The series take it where the map has nothing; `App` reads it
behind the map for the board position. A FEN cannot show a repetition, so a
game drawn that way is only caught by the replayed history -- that is the one
ending the board-position fallback cannot see, and it lands on the final
engine reading instead, which is level anyway.

Two things about how it prints. The sentinel formats as `-100.00`, which is a
number but not one anybody means, so a finished position prints its score
line -- `0-1`, `½-½` -- on the bar and in the Position tile, and the Coach
verdict is the ending rather than "completely winning · 100%". And the Depth
tile says "Final": a mated king with seven men left is in the tablebase, and
"TB exact" is a strange thing to say about it.

The WDL series takes the final point only when it already has one. With WDL
off nothing else in the game has a reading, and a graph of a single closing
point would claim there was a trend to show.

## The browser harness was red, and nothing said so

`npm run test:ui:browser` is not in `verify`, and its last check -- the
visibility pause added with the practice work -- had never passed. Three
things hid that, and each is worth carrying.

**The exit code was piped away.** The first run of the day went through
`| tail`, which reports `tail`'s status, so a failing harness printed its
assertion and then "exited with code 0". The README already warns about
this shape for `typecheck`; it applies to every command that can fail.
Redirect to a file and read `$?`.

**The app asked for the same search twice.** With the trace printed, the
failing assertion read `go depth 16 | stop | position … | go depth 16`: the
auto-analysis was requested, stopped and requested again for one position.
On mount the settled target is already the board position, so switching to
Analysis inside the 140ms debounce fired the effect once against the initial
object and once against an identical replacement. A real engine is still
booting and takes the second request quietly, which is why the pane showed
one `go`; the harness's instant fake had already started, and answered with
a stop and a restart. The debounce now keeps the previous target's identity
when nothing changed.

**The check pressed a button that is 0×0 on a desktop.** The Settings sheet
lays its header away above 900px -- `useModalFocus` documents this -- so
"Done" exists and cannot be clicked, and Playwright waited thirty seconds
for a visibility that never comes. The check closes the sheet with Escape,
which every overlay honours at every breakpoint.

The harness is still the only thing that clicks anything, and the only
thing that can see the second of those. Run it before a push that touches
the engine hook or the analysis effects, and read its exit code.

## What `npm run verify` covers

`npm run verify` runs typecheck, lint, the test suite and the build — every gate
CI runs except `npm audit`, which is left out so the command works offline. For
this repo that is the whole of CI, so a green verify means the deploy should go
through.

Two things worth knowing about the pieces:

- `tsc -b` here *does* include the test files, unlike web-katrain where `test/`
  sits outside the built projects and needs a separate `test:typecheck`.
  Confirmed by putting a type error in a test file: verify exits 2.
- `npm test` alone does not typecheck anything. Vitest transpiles without
  checking, so a test can pass while failing to compile — which is how a broken
  fixture was committed tonight.

Run `verify` rather than the parts. Chaining them by hand is how the same
mistake gets made twice: `npm run typecheck | tail -2 && npm run lint` reports
tail's exit code, not the compiler's.

## A derived default becomes a stored preference on first run

`defaultHashMb()` sizes the engine hash from `detectEngineCapabilities()`, and
settings load takes the stored value if there is one:

    hashMb: normalizeInteger(parsed.hashMb, 16, 512, defaultHashMb())

But `persistSettings` runs from an effect on mount and writes the whole settings
object. So on a first visit the derived value is computed, immediately written to
localStorage, and read back on every later visit. It stops being a default and
becomes a stored preference the user never set.

The consequence: improving `recommendedHashMb` reaches only browsers that have
never opened the app. Anyone already using it keeps whatever their first visit
concluded — which for most existing users is the flat 64 that predates the
capability-aware sizing.

A setting the user *chose* should of course persist. The problem is that a
derived default is indistinguishable from a choice once it is in the same
object, so there is no way to re-derive it without also discarding real
preferences. The fix would be to store only what was explicitly set and derive
the rest on load, which is the same "keep the evidence, not the conclusion"
shape as web-xiangqi's stored review summary.

Not changed: it alters stored user settings and wants a decision about whether
existing values are preferences or fossils. Recorded because it silently caps
what a change to the sizing logic can achieve.

## The share hash is unbounded, and that is fine

`parseFenShareHash` puts no length limit on the URL hash, which looks like an
omission next to web-xiangqi, whose `shareTree.ts` bounds its share parameter to
8,000 characters before decoding. It reads like a missing guard, and it runs at
startup — `loadSharedFenFromUrl` is called from a `useMemo` during the first
render, so a slow parse would delay first paint on a link someone clicked.

Measured rather than assumed:

| hash size | parse | validate |
| --- | --- | --- |
| 10,000 | 0.3ms | 0.1ms |
| 100,000 | 1.0ms | 0.0ms |
| 1,000,000 | 4.1ms | 0.0ms |
| 5,000,000 | 32.4ms | 0.1ms |
| 4,000,000 of alternating whitespace | 121.0ms | — |

Nothing here is quadratic. `normalizeFenForShare`'s `\s+` collapse is linear
even on input that is half whitespace, and `validateFenForAnalysis` rejects on
the rank count before doing any real work, which is why validation is flat at
0ms regardless of size.

So the asymmetry with xiangqi is real but not a defect: xiangqi needs its bound
because it base64-decodes and JSON-parses its parameter, which is work
proportional to the input. Here the input is rejected before anything expensive
happens. Recorded so the next reader who spots the missing limit does not have to
re-derive this, or add a bound that buys nothing.

## A derived annotation came back in as user data

`commentForNode` writes what the app concluded — `[%eval 0.31]`, `Best Nf3`,
`Blunder` — into a move's PGN comment, alongside whatever the reader wrote
there. The importer stripped `[%eval ...]` and kept the rest as the move's
human comment.

So the app's own words came back as the reader's, and the next export appended
freshly derived copies beside them. One export/import cycle, one more copy;
measured over four rounds on a single move, `Best d4` appeared 1, 2, 3, then 4
times. The auto-save writes a PGN and restoring reads it back, so a reload was
a full cycle, and the slot found on the board during this work read:

    2. Bc4 { [%eval 0.00]; Best Nf3; Best Nf3; Best Nf3; Best Nf3 }

Growth is unbounded against a 2 MB auto-save ceiling, past which the snapshot
is *removed* rather than truncated — so the end state is the analysed game
quietly no longer being offered back.

**Fixed** by dropping, on import, the fragments the exporter regenerates:
`Best <move>` and the six quality words, matched whole and anchored. A note
that merely contains one ("Blunder, but the only practical try") is not a match
and survives. Existing PGNs are cleaned by the same rule on the way in, so
nothing had to be migrated.

This is the same shape as the two defects recorded above and as web-xiangqi's
stored review summary: **keep the evidence, derive the conclusion**. The
evaluation map is the evidence and it round-trips fine — `[%eval]` is read back
into it. The conclusions drawn from it should not have been persisted in a
field that also carries user text, because nothing downstream could then tell
which was which. `[%eval]` gets this right by being namespaced; the two plain
sentences beside it did not.

## Setting an engine option is not free

`buildAnalyzeCommand` names every option a search depends on — `Hash`,
`MultiPV`, `UCI_ShowWDL` — because an analyze request is self-describing, and
`startAnalysis` sent all of them before every `go`. One of them has a side
effect: `setoption name Hash` resizes the transposition table, and a resize
clears it whatever size is asked for. Every search therefore began by deleting
what the last one learned.

Measured against `stockfish-18-lite-single`, one position searched twice to
depth 20:

| | nodes on the 2nd search |
| --- | --- |
| table survives | 0.63x |
| same-value `Hash` sent in between | 1.12x |

and over the sequence a game review actually sends — 61 positions of a 60-ply
game at depth 16, MultiPV 1 — 21.1M nodes and 12.9s became 19.3M and 11.2s,
repeatable to a tenth of a second. Navigating back and forth over an analysed
line gets the larger figure, because there it really is the same position
twice.

`changedSetOptions` in `engine/uci.ts` is the rule; `useStockfishEngine` keeps
the record of what its worker was last told, resets it when the worker is
replaced, and records what the Engine Lab console sends as well. That last
part was claimed by a comment and not true: the console's commands went out by
a path that skipped the record, so `setoption name MultiPV value 4` typed in
the Lab left the next search believing its own `MultiPV 2` was already applied
-- and the engine at 4, showing four lines under a control that said two.
`parseSetOptionCommand` reads the typed command back into the record, and
names are matched the way Stockfish matches them, without regard to case, so
`hash` in the console is filed over `Hash` rather than beside it. A valueless
option is a UCI button rather than a setting, so it is always sent and never
recorded.

The general shape: **a UCI option is a command, not a declaration.** Before
sending one every search, check what the engine does when it receives it.

## Off-screen analysis is suspended, then resumed

Stockfish runs in a Web Worker, which keeps the interface responsive but does
not make the search free. In particular, an infinite analysis can continue to
occupy every configured engine thread after the tab is hidden. The engine hook
listens for `visibilitychange`, sends one `stop`, retains only the newest
analysis request, and restarts that request when the page becomes visible.

Both halves matter. Stopping without remembering the request saves the laptop
but leaves the analysis board unexpectedly idle on return; restarting without
stopping does not save anything. An explicit Stop or New Game clears the held
request, so visibility cannot resurrect work the reader cancelled. The browser
harness keeps a fake infinite search open and checks the UCI sequence is one
`go`, one `stop`, then one resumed `go`.

Only an *unbounded* search is parked (`suspendsWhileHidden`). The first
version parked every search, and the game review paid for it: the batch
effect counts a position as reviewed the moment the engine goes `ready`, and
cannot tell a search that reached depth 16 from one a tab switch cut off at
depth 6. A review left running behind another tab -- the one thing a reader
switches away *to let finish* -- came back finished, with positions graded
shallow and nothing to say so. The import sweep has the same shape. A finite
search ends on its own in seconds; the work worth parking is the search that
never ends. Measured in the preview pane, which is itself a hidden document:
before, a restored game sat at `ready` with no engine lines for as long as it
was watched; after, the navigation search runs to depth and the lines fill.

The position snapshots also carry their best move and search depth. Coach mode
reads those fields back when the current worker lines belong to another
position; otherwise navigating away and back restored the evaluation number
but left the adjacent Best move and Depth tiles blank.

## Completed automatic searches are reused

Scrubbing backward and forward through a line used to launch the same finite
automatic search every time. The evaluation map prevented the score from being
lost, but it did not prevent Stockfish from doing the expensive work again, and
the live lines briefly disappeared while it did so.

The engine hook now keeps the 96 most recently completed automatic and
navigation-ponder searches in an in-memory LRU. Its identity is the built UCI
request: position plus history, `go` limits and root-move filter, and the
requested Hash/MultiPV/WDL options. Returning to an exact request restores every
principal variation and the best/ponder moves without another `go` command.
Manual Analyze remains a true refresh, infinite searches are never cached,
stopped searches never enter the cache, and a manual Engine Lab option change
invalidates it because the Lab can change options that are intentionally not
part of the normal request model.

The browser harness completes the normal and deeper navigation searches for
two positions, revisits the first, and checks both that its analysis is visible
and that the worker did not receive a fifth `go` command.

## Profiling React here in dev measures the dev runtime

A render-cost investigation on the dev server said each re-render during a live
search cost 150-230ms, which for a page with 421 DOM nodes is absurd on its
face. Two things were wrong with the measurement, and both are easy to repeat:

- **A hidden browser pane throttles everything.** `document.hidden` was true, so
  timers were clamped to ~1s and the renderer was deprioritised. Check
  `document.hidden` before trusting any number taken from an automation pane.
- **`jsxDEV` dominates a dev profile.** A CPU profile against the dev server
  attributed ~1.5s of an 8s window to `exports.jsxDEV` — element creation in the
  development JSX runtime, which the production build does not use.

The same scenario against `vite preview` — a 60-ply game, infinite analysis,
MultiPV 3, 8 seconds — leaves the main thread **94% idle**, with the non-idle
remainder mostly `(program)` and a few ms of `chess.js`. There is no React
rendering problem in this app today.

Recorded because the conclusion is the opposite of what the dev numbers say, and
because the fix someone would reach for — memoising subtrees, splitting
`App.tsx` for performance — would have bought nothing. Split `App.tsx` for
testability, which is the reason `docs/cross-app-learning-plan.md` gives; not
for speed.

## The strongest local engine never started

`auto` picks `lite-multi-local` on a cross-origin-isolated desktop, and on the
machine this was found on -- isolation yes, `SharedArrayBuffer` yes, 18 cores,
32GB reported -- it duly picked it. The Engine Lab still read:

    Loaded: Lite Single (Local)

`createStockfishWorker` wrapped a profile in a bootstrap blob only when
`needsBootstrap` said so, and that was `source === 'cdn' || id ===
'lite-single-local'`. Every profile *except* the local multi-threaded one. So
`lite-multi-local` alone was booted as a bare `new Worker(workerPath)` -- and
it is the one local build that spawns pthread workers, which is exactly what
the bootstrap's `self.Worker` proxy exists to serve. The pthread came up with
no `self.window` and no wasm URL, the parent answered

    worker sent an error! undefined:undefined: undefined

and died. `useStockfishEngine` caught it, fell back to `lite-single-local`, and
the replacement's own boot then overwrote `profileMessage` with its
description -- so nothing anywhere said the strongest available engine had
failed. Two worker requests in the network panel and one silent downgrade.

Measured in the browser, same position, same `go depth 16`:

| | nodes | nps | time |
| --- | --- | --- | --- |
| before | 336k | 443k | 758ms |
| after | 2.4M | 3.5M | 691ms |

Seven times the nodes, and the game review is a few hundred of those searches.

**And the opponent was not running at all.** `useAiPlayer` boots
`resolveProfile('auto', ...)` through the same factory, so on the same machines
it asked for the same build and got the same dead worker -- but unlike
`useStockfishEngine` it had no fallback. `requestMove` returned null from then
on and the engine never played a move. Confirmed by restoring the branch and
starting a Human vs AI game: `"Lite Multi (Local) play engine is error at
Intermediate difficulty"`, no move, ever. So on a cross-origin-isolated desktop
-- which is what this app arranges for itself, with `vite`'s headers in dev and
`sw.js` in production -- analysis quietly ran at a seventh of its nodes and
*playing against the computer did not work.*

**Fixed** by deleting `needsBootstrap`: every profile goes through the
bootstrap, which is what three of the four already did.
`stockfishWorker.test.ts` pins it by booting each profile with `Worker`, `Blob`
and `URL.createObjectURL` stubbed and asserting what they were handed --
reverting the branch fails two of its four tests. `useAiPlayer` also has the
fallback now, because "no opponent" and "a slightly weaker opponent" should not
be the same failure.

Two things worth carrying:

- **A silent fallback is worse than a failure.** The app behaved correctly at
  every step: it detected the failure, degraded, and kept working. What it did
  not do is say so, and the cost was invisible for as long as nobody read the
  node counts.
- **An exemption list is the shape to distrust.** `needsBootstrap` named the
  cases that needed wrapping rather than the case that did not, so adding a
  profile meant remembering to add it there too. It now wraps everything.

## The opponent did not know there was a clock

`useAiPlayer` searched `go movetime DIFFICULTY_MOVETIME[difficulty]`, and
nothing ever told it the game was timed. `DIFFICULTY_MOVETIME[8]` is 2000ms.

So at Maximum on a 1+0 clock the opponent spent two seconds a move on a sixty
second clock and **flagged itself at about move thirty**, every time, in a game
it was otherwise winning. Seen on the board: a fresh 1+0 game, White to move,
0:56 left after its first move, and a fixed two seconds gone per move from
there.

`aiMovetimeMs` takes the reading for the side about to move and gives it the
ordinary sudden-death share -- a thirtieth of what is left, plus most of the
increment -- capped at what it actually has, minus a 300ms margin for the round
trip. That decays instead of running out: 2.0s at the start of a 1+0 game, 1.0s
at half time, 0.33s with ten seconds left, and it can be asked with nothing on
the clock and still answer.

Two rules ride along with it, both the same rule the thread count follows:

- **Maximum may spend the whole share; one to seven may not.** They are capped
  by `UCI_Elo`, and an Elo-capped search does not get better with more time --
  it would only make a beginner wait for a move that was already decided. So a
  15+10 game against Maximum gets a real 38-second think, and against Novice
  still moves in 300ms.
- **The reading is taken after the speed throttle's delay,** not before. That
  delay is real time off the same clock.

`Move Overhead` is deliberately left at Stockfish's default: the budget is
computed here, and two mechanisms clipping the same number would only make the
sum hard to reason about.

Measured by watching an AI vs AI game at 1+0, Maximum, both sides: **move 47
with seven seconds each still on the clock**, where the fixed budget could not
have reached move 31.

## Ponder, and why the opponent does not

Stockfish supports it — `bestmove X ponder Y` names the reply it expects, and a
GUI can search that position while the human thinks, then send `ponderhit` and
keep the work. It is the standard "permanent brain" of a desktop GUI, and this
app throws the `ponder` half of every `bestmove` away.

Looked at properly and **deliberately not built**, which is a different answer
from the thread count above: there the objection was a missing handshake, and
building the handshake made the trade worth taking. Here the objection is
structural.

**App's AI loop cancels on every re-run.** The effect that drives the opponent
lists `fen` among its dependencies and calls `cancelAiRequest()` from its
cleanup. So the *next* thing to happen after the engine's move lands is a
cleanup that cancels — including a ponder started microseconds earlier. Ponder
cannot be added to `useAiPlayer` alone; the loop in `App.tsx` has to learn the
difference between "the position changed, stop searching" and "the position
changed because we moved, keep searching", and that is a redesign of the one
piece of this app with three separate bugs already recorded against it.

**A stuck ponder is silent and expensive.** Every other engine state announces
itself — `thinking`, `stopping`, a status pill. A ponder that is never stopped
is eight cores at full tilt with the UI reading `ready`. The paths that would
have to stop one are every path that abandons a position: pause, takeback,
navigation, resign, new game, import, mode switch, and the tab being left open
on a game nobody returns to. Missing one is not a wrong move, it is a laptop
fan.

**And the payoff is bounded to one difficulty.** One to seven are capped by
`UCI_Elo` and do not play better with more search, the same reason they get one
thread and the shorter clock share. So the whole benefit is a deeper search at
Maximum, roughly half the time — the fraction where the predicted reply is the
one played.

What would change the answer: an AI loop whose cancellation is scoped to a
search rather than to a render, which is one of the things splitting `App.tsx`
into a store would give. Until then the honest version of "use the opponent's
time well" is the clock share above, which is a larger win, costs nothing while
nobody is thinking, and cannot leave a search running.

## The engine you play against, and how many threads it gets

`useStockfishEngine` sizes its thread count with `recommendedThreadCount` and
sends `setoption name Threads 8` on a capable desktop. `useAiPlayer` boots the
same multi-threaded profile — `resolveProfile('auto', ...)` — and never sends
`Threads` at all, so the opponent searches on one thread. Confirmed by tracing
what reaches its worker: at difficulty 8 it sends only `position` and
`go movetime 2000`.

There is no download saving in it. The two binaries are the same size
(`stockfish-18-lite.wasm` 6.8 MB, `...-single.wasm` 7.0 MB; with Stockfish 19 they are
1.7 and 1.8 MB), so the app already
pays for the multi-threaded build and then uses one core of it.

Worth reading against "The strongest local engine never started" above, which
was written later: when this section was written the multi-threaded build was
not booting at all, so the opponent was not on one thread of it -- it was on
`lite-single-local`, or on nothing. The trade below is a real one again now
that the build works.

What the threads are worth, measured at the 2000ms budget difficulty 8 uses,
over two middlegame positions:

| | mean depth | nodes |
| --- | --- | --- |
| 1 thread | 25.5 | 7.8M |
| 8 threads | 23.5 | 55.3M |

Seven times the nodes, and *lower* nominal depth — which is the normal Lazy SMP
picture and the reason depth is not comparable across thread counts. It is a
real strength increase, but not one this table can put an Elo number on.

**Decided, and changed.** `aiThreadCount` gives the opponent
`recommendedThreadCount` at difficulty 8 and one thread everywhere else. The
two halves of the old objection are answered separately:

- **Only difficulty 8 gets them,** which is the half that was always right. One
  to seven set `UCI_LimitStrength` with a `UCI_Elo`, and an Elo-capped search
  does not get stronger with more threads — it would burn eight cores to keep
  playing like a 1320. Maximum is the level whose definition is "no limit", it
  is chosen deliberately, and it is only busy for the two seconds it thinks.
- **The handshake got built.** `applyStrength` returns whether it is safe to
  search: when the thread count changed it has sent `setoption name Threads`
  and an `isready`, put the status back to `loading`, and a request that arrives
  meanwhile waits inside the hook for the `readyok` rather than resolving
  null. It used to resolve null and leave the retry to the caller: the AI
  loop retried on the ready tick, the hint never did, and on a multi-core
  machine every hint after an engine move -- Maximum for the hint, one
  thread for the opponent -- silently did nothing. `awaitingReadyRef` counts the outstanding `readyok`s
  so a boot handshake and a thread change cannot be confused for each other.
  Nothing issues a `go` between the option and its acknowledgement, which is
  the whole of the hang.

Checked in the browser in both directions, which is where a thread change hangs
if it is going to: Maximum boots on 8 threads and opens 1.e4; a new game at
Novice takes it back to 1 and opens 1.d4; Maximum again returns to 8. The Play
panel says "at Maximum strength on 8 threads", and says nothing about threads at
one, because one is the unremarkable case.

## The weakest levels vary among the engine's lines, not among all legal moves

Beginner and Novice used to play a uniformly random legal move 38% and 20%
of the time, before any search. At Beginner that is a hung queen every third
move -- a thing no 1320 does, and the opposite of what a learner needs from
an opponent, which is mistakes of the kind people make. Stockfish's own
strength limit already produces those: `UCI_Elo` sets an internal skill
level that picks among several lines with a bias towards the better ones.

The random layer is gone. The two levels ask for `MultiPV 4`, the hook keeps
the newest line per rank as the `info` lines arrive, and on `bestmove`
`pickVarietyMove` rolls once for whether to vary and once for which
alternative -- uniformly among the lines within a window of the best
(180cp at Beginner, 90 at Novice), the best excluded, because the point of
the roll is to not play it. A mate scores as the sentinel and sits outside
any window on its own, so the opponent never varies into being mated or
away from mating. Anything above Novice, a search that reported nothing, or
a window nothing falls inside, plays the engine move.

`MultiPV` is sent with the strength options on every handshake; unlike
`Threads` it rebuilds nothing, so it needs no `isready` of its own.

## The evaluation bar draws from the score when there is no split

`WdlBar` only ever drew from a WDL split and fell back to an even three-way
split without one. Three readings carry a score and no split: a Lichess
cloud evaluation, an `[%eval]` read out of a PGN, and a search with
`UCI_ShowWDL` off. The first is the common case -- in every ordinary opening
the cloud reading outranks the local depth-16 search on depth, so the stored
snapshot was the cloud one, and the bar sat at 33/33/33 beside a label
reading +0.2. Measured on the start position.

`engine/evalBar.ts` gives the bar its split: the WDL when there is one,
otherwise White's winning chances on `winPercentFromCp` -- the same curve the
trend graph and the accuracy read -- with no draw band, because nothing
measured one, and a full bar for a forced mate. The column follows the engine
alone now rather than the WDL switch, which used to take the whole bar away
when a Pro reading was turned off.

## Keep searching, and autoplay

Two things the bottom of the panel and the bottom bar gained in the third
pass, both built from pieces that already existed.

**Keep searching** (`continuousAnalysis`, Pro only) turns the automatic
search and the move-list ponder into `go infinite`. Nothing new runs: a new
position replaces the search through `flushPendingAnalyze`, Stop stops it,
`suspendsWhileHidden` parks it, and `reusableAnalysisCacheKey` never cached
an infinite search. Pro only twice over -- Coach mode is never left running
the machine, and a persisted switch behind a view that does not show it is a
setting nobody can find to turn off. The import sweep and the review keep
their bounded searches, because both count a position as done when the
engine goes ready.

**Autoplay** is `goNext` on a `setTimeout`, at `AUTOPLAY_MS` for the chosen
speed pill. That is why it is safe wherever the engine is not on move: it
navigates, it never plays. It turns itself off at the end of the line and
whenever the reader takes over -- a move made, a game started or imported,
the engine put on the board. In Analysis, Space toggles it; in Play mode
Space still pauses the game, which a pass-and-play clock depends on.

One thing worth knowing from building it: the Browser pane keeps
`document.hidden` true, and an infinite search is parked while hidden, so
with the switch on nothing is analysed in the pane at all. Anything about
either feature has to be measured headlessly; see the third audit pass.

## A light theme, from the tokens

The app was dark-only, with `color-scheme: dark` in the root and the meta
tag. Making it light in two commits:

**First, nothing changed.** The stylesheets used tokens 572 times and raw
literals 175 times, and the literals were of two kinds. A teal button, a red
chip and the board's own squares mean the same thing on any surface. The
"white glass" of a dark theme does not: a highlight at 3.5% white, a scrim
at 94% near-black, a well at 42%, White's winrate line drawn in white --
on a light surface each is the other way round. Those became tokens
(`--glass-1..5`, `--bg-scrim`, `--bg-inset`, `--bg-tooltip`, `--backdrop`,
`--accent-chip-*`, `--graph-*`) with exactly the values they had, so the
dark theme was byte-for-byte unchanged and could be checked as such.

**Then the palette.** `:root[data-theme="light"]` redefines every token;
`resolveTheme` in `engine/appSettings.ts` turns the persisted preference
(`dark` | `light` | `system`) into what to draw, and an effect writes it to
the root element and the `color-scheme` meta so the browser's own
scrollbars and form controls follow. Dark is the default: a reader who never
touches the switch gets what they had.

The light review grades were chosen by the probe, not by eye. The first
try -- each grade a step darker in its own hue -- put inaccuracy 0.7 units
from mistake for a deuteranope, who keeps lightness and blue-yellow and
little else. On white the three bad grades are therefore a lightness ladder
(amber-700, orange-800, red-900), and `reviewPalette.test.ts` now measures
both blocks of `index.css` separately, since one pass over the file would
keep whichever definition came last and guard only that one. The
normal-vision best/blunder gap is 81.7 against the dark set's 119.5 -- what
darker, lower-chroma inks cost -- and that recorded "> 100" stays a dark
measurement; the dichromat guards are the ones both sets carry.

Not themed: the board (it has its own five schemes), the Engine Lab console
(a dark terminal on a light page is the expected look), and the WDL bars,
whose white segment *is* White.

## A blunder is pointed out where it happens

The review says afterwards which move lost the game. A learner needs it at
the moment, while the take-back is one click away -- and Play mode runs no
analysis engine, deliberately. But the opponent's search is an evaluation of
the position after every human move, and its search before its own previous
move is an evaluation of the position before. Both are from the engine's
side with the engine to move, so their gap is what the human gave up:
`judgeMoveBetweenSearches` flips the sign, grades the loss on the review's
ladder through `qualityForLoss`, and reports mistakes and blunders only.

The property that makes this safe at the weak levels: the first reading is
the engine's *best* line, and if the engine then chose a worse move -- which
the skill limit and the variety roll both do on purpose -- the human's true
loss is larger than the measured gap. So the nudge can miss a mistake; it
cannot invent one. A mate score is the sentinel on both sides, so walking
into a forced mate reads as a blunder and being mated a move later does not
read as a second one.

The readings are consecutive only while the game goes forward. Everything
that moves the board any other way -- a takeback, a navigation, a new game,
a position handed over from analysis -- runs through `syncGameToNode` or
its own reset and clears the previous reading, or the next comparison would
be between two different games. The hook exposes the reading through a
function rather than state, because the loop reads it the moment a move
resolves and a state value would be a render behind.

The judgement is unit-tested; whether the move loop feeds it two readings
and clears it on a takeback is App wiring, which only the browser suite can
drive. `checkBlunderIsPointedOut` gives the fake engine a `blunder-nudge`
scenario -- its first search reads +0.30 and answers 1...e5, its second
+3.30 and answers ...Nc6 -- plays 1. e4 and 2. Qh5 against it, and reads
"Qh5 looks like a blunder: it gave up about 3.0 pawns" off the card before
pressing the take-back and checking the turn came back.

## Play mode

Play mode and Analysis mode share one board, one tree and one set of input
handlers, and three bugs found in one night came from the same place: a rule
that is right in analysis is wrong in a game.

**A played move is the game.** `addMove` appends a new child last and the main
line is the first-child chain, so a move played from a position that already
has a continuation becomes a variation. In analysis that is the point. In a
game it meant taking a move back and playing a different one left the move you
*abandoned* as the main line — and the main line is what the PGN export, the
auto-save, the library, Review Game and both graphs all read. A beginner who
took back a blunder got a review of the blunder. Play mode passes
`{ mainLine: true }`; the move you took back is kept as a variation rather than
deleted.

**A move that ends the game hands over to nobody.** `moveMade` always starts
the opponent's clock, because that is what a move does. A fool's mate therefore
left the loser's clock running down to zero and flagging, replacing "Checkmate"
with "flagged on time" — and a stalemate would have turned a draw into a loss.
`moveEndedGame` is the same bank-and-increment followed by a stop.

**The clock follows the turn.** `moveMade` presses the clock for the other
side, and a takeback put the turn back without telling it: measured in a 3+2
pass-and-play game, "White to move" over Black's face counting down. Against
the engine the two-ply takeback hid it, since undoing both moves lands on the
side the clock was already running for. `takebackMove` now makes the same
handover `resume` does -- no refund, and not for a game that has ended off
the board.

**State queued against a position has to die with the position.** A premove is
a move for a position that has not happened yet, and the effect that plays it
asks only whether it is your turn. Take a move back and the queued move fired
into the position the takeback created. It is cleared in `syncGameToNode`,
which is the funnel every navigation already goes through to clear the
selection and any pending promotion — the general form of the same rule.

The clock is the reason `engine/chessClock.ts` stores a bank and a start time
rather than a countdown: what is displayed is derived on read, so the state
object changes only on a move, a pause or a flag, and the repaint loop lives
inside `<ChessClock />`. Measured against a production build with a 1+0 clock
running, in its tenths band: **7,994ms idle out of 8,026ms sampled**, the
remaining 29ms browser internals and effectively no JavaScript.

Two smaller things worth knowing here:

- Some endings have to lock the board explicitly. Every other one locks it by
  leaving no legal move, so `isBoardInputLocked` never had to know about them.
  A flag and a resignation leave an ordinary position where every move is still
  legal, which is why the field is called `endedOffBoard` rather than
  `clockFlagged`: it was never about the clock.
- `canPremove` is what re-enables dragging while the board is locked, which is
  exactly when a premove is made. It is the only thing that relaxes that lock,
  and it is off in pass and play, in analysis, while paused, and once the game
  is over.

## The result is a fact about the game, not about the board

Three of the ways a game ends cannot be read off the position, and for a long
time none of them was written down. `Result` was set by the clock-flag handler
alone, so a checkmate exported as `[Result "*"]` — which every other program
reads as *unfinished* — and the library and the auto-save stored the same `*`.

The reach of that was larger than the export. `narrativeTags` takes the winner
from the header and falls back to the final evaluation without one, so a game
drawn from a winning position was read as a win. On a series peaking at 93% for
White and then drawn, `*` produces **Wire-to-wire** and `1/2-1/2` produces
**Draw, Missed win** — an inverted verdict, with the most useful thing the
review had to say suppressed.

`engine/gameEnd.ts` returns the label and the result tag together so the two
cannot disagree, and three things now feed it:

- **The board**, via `describeGameEnd`, which also separates the three draws the
  strip used to call all "Draw": a dead position, a repetition and the
  fifty-move rule are not the same ending to anyone trying to learn from one.
- **The clock**, unchanged, which still wins over everything: a flag is the
  last thing that can happen.
- **A resignation**, held beside the board like the flag.

Two things about `describeGameEnd` are easy to get wrong:

- **It reads the main line, not the board.** A mate found while exploring a
  variation is not how the game ended, and neither is the quiet position you
  navigated back to. The strip still follows the board — a variation that mates
  says so — but the header does not.
- **The line is replayed, not read off its last FEN.** Threefold repetition is
  a fact about the history: a position cannot show that it has occurred before,
  so a FEN alone can never detect it.

## One Lichess backoff covers every Lichess endpoint

`engine/lichessQueue.ts` keeps a single `lichessBackoffUntilMs`, so a 429 from
any endpoint pauses all of them. That is deliberate -- one polite backoff per
host -- and it has a consequence worth knowing before anyone debugs it.

Measured on a machine whose IP had been rate-limited by a night of automated
testing:

    game/export   200   the sample games
    cloud-eval    429   fires automatically on every page load
    explorer      401   needs a token

Cloud eval is the endpoint that runs on its own, constantly, with no one asking
for it; the sample games are fetched only when a reader clicks Load. So the
call nobody made throttles the call somebody did: clicking a Historical Library
game with cloud eval throttled queues behind the shared backoff and loads about
thirty seconds later. The app is doing what it was told to; it just looks like
a hang.

That is also why `scripts/test-ui-browser.cjs` can fail on a rate-limited
machine while the branch is fine -- the sample-load wait there says so
explicitly now.

Whether the backoff should be per-endpoint instead is a real question and not
one to settle quietly: Lichess rate-limits per endpoint, so a per-endpoint
backoff would be more accurate and would stop an optional background call
blocking a deliberate one -- at the cost of pressing a host that has just asked
you to slow down.

## The review colours are measured, not eyeballed

The five classifications are told apart in the move list by a 5px coloured
dot, and roughly one man in twelve sees those colours differently.
`engine/reviewPalette.test.ts` reads the real `--quality-*` values out of
`index.css` -- not a copy, which would guard nothing -- simulates protanopia,
deuteranopia and tritanopia, and measures CIE76 distance between every pair.

Two numbers are worth carrying:

- **Best against Blunder is 119.5 normally and 21.1 for protanopia.** Most of
  the separation goes on the red-green axis and enough survives. The test
  asserts both, so a palette tuned for how it looks to the tuner cannot
  quietly collapse the one distinction the review exists to draw.
- **Best against Good is 9.1, for everyone.** They are two greens, and at 5px
  they are the same dot whatever your vision. The classification is still in
  the label, the tooltip and the review list, so the cost is small -- but the
  dot carries four categories rather than five, and that is recorded as a
  choice rather than left as a surprise.

`engine/colorVision.ts` does the simulation, the same way `boardThemes`
computes its coordinate contrast in tests instead of asserting it in a comment.

## chess.js takes less PGN than the standard defines

The PGN standard lets any number of comments and NAGs follow a move, in any
order. chess.js's grammar takes `e4 $1 {note}` and refuses both of these:

    e4 {note} {more}      two comments
    e4 {note} $1          a NAG after its comment

with `Expected end of input, game termination marker, move number, standard
algebraic notation, or whitespace but "{" found` — which the app surfaced as
"Check the move text, headers, and move numbers", unhelpful advice about text
that is correct. Found by building a Lichess-shaped export and importing it: a
game with a written note beside an `[%eval]` lands in the second shape, and so
do annotated games out of a database.

`reorderPgnAnnotations` rewrites both into the order chess.js accepts, before
`parsePgn` sees the text. It is safe on input that contains neither, and it
cannot reach inside a comment, because a `}` only ever ends one — PGN comments
do not nest.

Worth knowing if the parser is ever replaced: this is a workaround for a
grammar, not a normalisation the format needs.

## A played best move, graded by the drift between two searches

The two readings that grade a move -- the position before it and the position
after -- come from two separate searches, and at a fixed depth they disagree by
a few dozen centipawns as a matter of course. `buildReviewRows` never asked
whether the move played was the one the engine wanted, so that drift alone
could label the engine's own choice an inaccuracy. The row then read
*Inaccuracy* beside *Best e4* -- the move the reader had just played, on the
engine's advice.

**Fixed.** A move that matches the recorded best move is graded Best and its
loss reported as zero, so ACPL and accuracy agree with the label; a gain is
kept, because a deeper second search that likes the move more is information.
Lichess and chess.com both do the same. The shallow gate still applies first: a
best move recorded by a 70ms sweep never reaches grading at all.

The rule underneath: **a judgement about a move has to be consistent with the
evidence it is printed beside.** "Best e4" and "Inaccuracy" on one row cannot
both be true, and when they disagree it is the number that was measured
wrongly, not the label.

## Book, Best and Excellent

Reading a finished review of Carlsen--Topalov 2015, the first row said

    1. d4    Best e4    No loss    Best

The label "Best" was the top rung of the loss ladder -- within 20 centipawns
-- and the hint "Best e4" was the engine's actual choice, so a move the
engine had *not* chosen was called Best beside the move it preferred. True
under the thresholds, and a contradiction to everyone else.

`best` is now the engine's move by identity and nothing else; the top rung
is `excellent`. That is chess.com's ladder, kept because it is the one
readers arrive knowing, and it changes what a row without a recorded best
move can say: with nothing to be identical to, a near-lossless move is
Excellent, which is the honest word. Several tests that asserted `best` for
such rows were asserting the old ambiguity and were changed to say so.

`book` is a sound move played while the game is still in the opening
table -- the same 3,641 positions the opening name reads -- and it grades
the opening before the engine reaches it, because the review fills outward
from the board and theory is theory whether or not a search has confirmed
it. The opening lasts as far as the *last* position the table knows, gaps
included: on the first pass 3...Nf6 in a Slav read "Best" between six Book
moves, because that one position is missing from the table, and a gap
inside the opening is the table's, not the game's. A move the engine faulted
keeps its fault: "in the book" is not an answer to "was it a mistake", so
Book replaces only Pending, Best, Excellent and Good.

The colour was measured rather than picked. Blue-400 looked right and
collapsed onto Best's green for a tritanope at 0.5 CIE76 units;
`reviewPalette.test.ts` caught it and a probe over fourteen candidates
chose slate-300, 23+ from every grade and 37 from Pending under all three
simulations. Excellent takes Best's colour deliberately: both mean the move
was fine, which is the trade the palette already makes for Best and Good.

One thing rode along. The review list printed a best-move hint from
whatever snapshot the position had, and before the review ran that was the
70 ms import sweep -- "Best e4" beside 1. d4, from a search the review
itself refuses to grade on. The hint now needs a standard or deep reading
behind it, the same bar the grade has.

## The move list drew the tree's first level

`MoveListTree` rendered variations only off main-line nodes, walking each
one's first-child chain. A variation inside a variation -- which every
annotated game has -- was in the tree, in the exported PGN, and nowhere on
screen. Imported, `2. Nf3 (2. Nc3 Nf6 (2... Nc6 3. Bc4 (3. f4 exf4) 3... Bc5)
3. f4)` showed as "Nc3 Nf6 f4": no numbers, and the inner line gone.

Nested lines are drawn in brackets within their row, the way a PGN writes
them, and numbered the way a PGN is: the first move of a line, every White
move, and a Black move that follows a bracket. `moveNumberPrefix` in
`engine/moveLabels.ts` reads the number off the position a move produced.

The preview cap that keeps a long variation short had to learn one thing, and
the test found it rather than the screen: a sub-line is drawn *after* the move
it is an alternative to, which is the chain's next node. When the reader
stands in a sub-line, the chain has to be shown one node past the fork, or the
line they are in has nothing to follow -- the first version cut it exactly
there. `buildVariationPreview` takes the whole current path for that reason.

Two things rode along. NAGs print as the glyph they stand for -- `$1` is `!`,
`$16` is `±` -- with the words for a screen reader (`engine/nags.ts`); the list
used to print the file format, and only in the tooltip. And the reader can
judge the move under the cursor from the list, which writes the PGN suffix the
exporter already prints; an imported `$1` is replaced rather than kept beside a
written `?`, or the export says two things at once.

## Chunks by what changes

Everything shipped as one 561 kB chunk whose hash changed on every deploy. The
service worker is network-first, so every deploy re-downloaded React and the
board for every returning reader, for code that changes only when a dependency
is upgraded.

| chunk | raw | gzipped | changes when |
| --- | --- | --- | --- |
| react | 192 kB | 60 kB | React is upgraded |
| chess | 118 kB | 37 kB | chess.js or react-chessboard is |
| index | 255 kB | 81 kB | every deploy |
| eco | 470 kB | 61 kB | the opening table is regenerated |

`manualChunks` is a function keyed on module path, not Rollup's object form.
The object form names package entry points, and this app reaches React
through `react/jsx-runtime` and `react-dom/client`, which are not those: the
first attempt produced a `react` chunk of 0.00 kB and left everything in
`index`. The build output reports chunk sizes and nothing else would have
said so; read them after changing this.

### How long a chunk stays cached

`sw.js` serves a hashed chunk from its cache once it has one, and keeps it
there when a deploy removes the file from the server: a tab opened before the
deploy still has to be able to load the lazy dialog it was built against.
Until December 2026 nothing ever left, so every deploy added a full set of
chunks to every returning reader's cache, and the Stockfish 18 → 19 upgrade
left ~14 MB of dead engine files behind.

Now the build writes `build-files.json`, every file under `assets/` (the
`build-file-list` plugin in `vite.config.ts`; not Vite's `build.manifest`,
which leaves out the bundled review worker), and on each network navigation
the worker keeps the chunks of the deployed build and of the one before it and
deletes the rest. The first time it runs it only records: until it has seen a
deploy it cannot tell an older chunk an open tab still needs from a dead one.
Engine files are named by Stockfish major version, not hash, so storing one
version deletes the cached files of any other. The `offline` browser check
walks three fake deploys through this and fails if the previous build's chunks
are evicted, if nothing is, or if anything is before a deploy has been seen.

## Project Invariants

- Engine scores are POV side-to-move; after a move the perspective flips.
  `deltaCp` in a review row is `-after - before` for that reason.
- Anything user-facing derived from an evaluation should be win-percent based,
  not centipawn based, so it reads correctly in a decided position.
- New pure logic goes in `src/engine/` with a colocated test, not into
  `App.tsx`. This is about *new* logic: `App.tsx` already carries top-level
  helpers that predate the rule, so it is "stop adding", not "this is already
  true". Most are six lines or fewer and not worth moving. Of the ones this
  file used to name, `describeBestMove`, `buildBatchReviewTargets`,
  `loadPersistedSettings` and `defaultHashMb` have since moved out —
  `engine/appSettings.ts` took the last two, along with every guard and bound
  they use, and `topArrowColor` — named here for a long time as the one left —
  now lives in `engine/arrowColors.ts` with the scale it depends on.

  The extraction of `loadPersistedSettings` is what the rule is *for*, and the
  record of it is instructive: three settings were added to it in one session —
  move sounds, the time control, the board theme — each editing sixty lines of
  normalisation that nothing exercised, before anyone stopped to move it. The
  twenty-one tests written the moment it landed in `engine/` all passed first
  time, which is the good outcome and also the reason it kept being put off.

  The backlog this paragraph used to describe has since been cleared.
  `engine/panelReadings.ts` took the display formatters, `engine/moveLabels.ts`
  the two move-notation helpers, `engine/arrowColors.ts` the candidate arrow
  scale, `engine/reviewLabels.ts` the classification words, and
  `openingMoveGameCount` went to sit beside `openingExplorerGameCount`, which
  was the same sum over a move rather than a position. All of them arrived with
  tests, and two of those tests describe behaviour nothing had asserted:
  `ponderMoveLabel` plays the best move before naming the reply, because the
  reply happens a move ahead of the board, and `topArrowColor` scales by
  absolute loss so that three moves within a tenth of a pawn read as three good
  moves rather than as one good move and two blunders.

  The trap is editing one in place: `reviewImpactLabel` was modified while the
  centipawn bound was added, which quietly changed the text under every review
  row with nothing asserting any of it. Moving it out took ten minutes and
  found nothing broken — but that is the point at which the cost is lowest and
  the risk highest. Treat "I am changing a pure helper in `App.tsx`" as the
  moment to extract it.
- Storage readers must never throw on bad data; return empty and move on.
- Anything the app derives and writes into a field that also carries user text
  must be recognisable on the way back in, or the next export appends to its
  own output. Prefer a namespaced marker like `[%eval ...]`; a plain sentence
  is indistinguishable from something the reader typed.
- A capability value read from a browser API needs its documented range
  checked before a threshold is chosen against it.
- Anything the reader draws on the board takes a colour the engine does not
  already use. Amber is the move that was played, violet the threat probe, and
  the red-to-green scale a candidate's ranking; a mark in green would assert
  something about a square the reader picked. `boardMarks.test.ts` pins the
  three against the four engine colours.
- Performance claims about this app come from a production build. See
  "Profiling React here in dev measures the dev runtime".
- A rule that is right in analysis is not automatically right in a game. Before
  sharing a handler between the two modes, ask what it means in each; see
  "Play mode".
- Anything held against a position — a premove, a pending analysis, a selection
  — is cleared in `syncGameToNode`, because that is where the board stops being
  the position it was held for.
