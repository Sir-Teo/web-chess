# Web Chess

Play, import and review chess games in the browser, with Stockfish 19 running
on your own device. No account, no ads, no trackers; it works offline once
loaded.

Live at <https://teozeng.dev/web-chess/>.

## Native Stockfish on your computer

The hosted version runs Stockfish as WebAssembly. From a checkout, the app can
run the official executable instead, with native threads and local Syzygy
tablebases. It needs Node 24, curl and tar:

```bash
npm ci
npm run build
npm run native:install
npm run native
```

Open the local address it prints. The [native guide](docs/native.md) covers
larger tablebases, source builds, pondering and direct UCI access. The
[Stockfish guide](docs/stockfish.md) covers the browser engines: offline Full
engines, local-only mode, grade verification, Chess960 and benchmarks.

## Features

**Play**
- Stockfish from Learner (below the engine's 1320 Elo floor) to Maximum, as
  either colour, with clocks, premoves, hints and take-backs.
- With the optional human model, Learner and Beginner play like people.
- Pass-and-play and engine-vs-engine modes.
- A Coach warns after a blunder while it can still be taken back.
- The material count beside the board, with the captures that have not
  been traded back drawn as pieces.

**Analyze**
- Cloud evaluation first, then the local engine: MultiPV lines, WDL, threats,
  and lines you can step through or preview without playing them.
- Opening explorer (Masters and Lichess), tablebase, and ECO names offline;
  exact endgames of up to four pieces offline with a 4.9 MB download.
- Variations, comments, glyphs, arrows and square marks; Engine Lab with a
  UCI console and search diagnostics.

**Review**
- One press from a pasted PGN to a full review graded on winning chances,
  with accuracy by phase and every mistake one step away.
- The grading method is published in [docs/grading.md](docs/grading.md).
  Coach view adds Brilliant, Great and Miss; Pro view shows the depths, nodes
  and network each review reached.
- Saved reviews you can reopen, compare and export.
- Your recent games, reviewed in the background: give a Lichess or Chess.com
  username (or paste a PGN database) and up to 50 games are reviewed one
  after another while you play, saved as reviews, with your costly moves
  added to the mistake deck. The list carries on after the tab is closed and
  opened again, and only one tab works on it at a time.
- Insights counts each game once across saved reviews. Compare accuracy by
  phase, results by opening, repeated mistakes and moves played short of
  time. Open the game at the position or practise a selection.

**Practice**
- [Your openings](docs/openings.md): up to 300 of your games become a tree of
  the moves you play, with no engine. Change any move, add lines from a PGN,
  export each side. A review says where the game left it and who left first.
- [Play it out](docs/play-it-out.md) offers up to three positions from your
  games. Find a better move, face a local Stockfish reply and find the
  follow-up. Compare your line with the game, one move at a time. Try the
  example from the empty mistake deck or search Commands for **Play it out**.
- Drill a line from memory, and replay your own critical moments. Any move
  the review would grade Excellent counts, not only the engine's.
- A mistake deck: every review adds your own mistakes, blunders and missed
  chances, and asks them again on a spaced-repetition schedule (FSRS), a few
  new ones a day. Opening moves you left join the same daily queue, and the
  first screen leads with it when something is due.

**Library and sharing**
- Import PGN or FEN, a whole database, or recent games by Lichess or
  Chess.com username (`#lichess=NAME`, `#chesscom=NAME`).
- A saved-game library in IndexedDB with backup and PGN export; the backup
  carries the mistake deck and your openings too.
- Starting a new game keeps the one on the board: Undo puts it back, and the
  library lists the last five.
- Share links for a position or a whole game.
- Installed, it opens Lichess game links, PGN and FEN shared from other
  apps, and `.pgn` files, and shares a review or a picture of the position.

**Everywhere**
- Keyboard play and navigation, a command palette, light and dark themes,
  board themes, three piece sets, blindfold mode, and layouts tested from
  320 px phones to desktops at 200% text.

## Develop

```bash
npm install
npm run dev
```

| Command | What it does |
| --- | --- |
| `npm run verify` | Typecheck, lint, unit tests, build, bundle-size budget and a check of the built CSS |
| `npm run audit` | Dependency audit (not in `verify`, so `verify` works offline) |
| `npm run test:ui:browser` | Build, serve and drive Chromium through every workflow, with a simulated engine |
| `npm run engine:build` | Compile the app's own Stockfish builds (needs Emscripten; `-- --check` compares) |
| `npm run sync:stockfish` | Copy the installed `stockfish` package's lite builds into `public/engine` |

The browser suite runs every check and lists the failures together at the end.
`UI_TEST_ONLY=name,name` runs named checks: a key of `focusedChecks` in
`scripts/test-ui-browser.cjs`, or a check's function name.
`UI_TEST_ONLY=accessibility` runs axe (WCAG 2.2 A and AA) on the main screens
and dialogs, at a desktop and a phone size.
`UI_TEST_SHARD=2/4` runs a quarter of them, as CI does, and
`UI_TEST_FAIL_FAST=1` stops at the first failure. Install its browser once with
`npm run test:ui:install`.

With a dev server on port 4324 (`npm run dev -- --host 127.0.0.1 --port 4324`):

- `node scripts/smoke-engines-browser.cjs` runs the real engine in Chromium,
  Firefox and WebKit (`SMOKE_URL`, `SMOKE_OUTPUT`, `SMOKE_WIDTHS`).
- `node scripts/benchmark-review-browser.cjs` times a real-engine review.

## How it works

React 19, TypeScript and Vite; `chess.js` for rules; a board of its own;
Stockfish.js 19.0.2 in Web Workers. Lite is bundled and Full is an optional
download. GitHub Pages cannot send the COOP/COEP headers that threads need, so
`public/sw.js` adds them and the page reloads once to become isolated. The same
worker opens the app from its cache on later visits and fetches a new release
behind it; reload to get it at once. The site must be served over `https://`
for that and for Lichess login. See [docs/architecture.md](docs/architecture.md).

The Lichess opening explorer needs authentication. **Log in with Lichess**
uses OAuth with PKCE and no scopes, so no app registration is needed; the
token lives in memory for the session. A personal token also works.

## Deploy

Every push to `main` runs `npm run verify` and deploys the build that passed
to GitHub Pages; a failing `verify` deploys nothing. After the deploy, and once
a day, `scripts/check-live-site.ts` checks that the live site serves that
commit's build whole: the page, every file it lists, the engine and the
service worker. Pull requests run `verify` and the dependency audit, and the
browser suite in four shards plus the real engine in Chromium and WebKit.

## Docs

- [Architecture](docs/architecture.md)
- [Stockfish setup and verification](docs/stockfish.md)
- [Native Stockfish](docs/native.md)
- [Grading method](docs/grading.md)
- [Play it out](docs/play-it-out.md)
- [Your openings](docs/openings.md)
- Records from December 2026: [competitor and UX review](docs/competitor-and-ux-review-2026-12-05.md)
  and the [milestone it led to](docs/next-milestone-2026-12-06.md)

## License

The application uses the [MIT license](LICENSE). Stockfish uses [GPLv3](public/engine/Copying.txt),
and so do the [Maia networks](public/human/source.txt).
See [engine sources](public/engine/source.txt) and the [Chess960 library license](public/engine/chess960-license.txt).
