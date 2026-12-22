# Stockfish in Web Chess

The app runs Stockfish.js 19.0.2 in browser workers. The default Auto profile
chooses Lite. Select a profile in **Analysis → Pro → Engine Lab**. Look at
**Loaded** for the running profile and at the score's source for the engine that
produced it.

## Choosing an engine

| Profile | Download | Network | When to use it |
| --- | ---: | --- | --- |
| Lite Single | 1.85 MB | nn-61e7af4bb97d | Quick starts and devices without threads |
| Lite Multi | 1.70 MB | nn-61e7af4bb97d | Threaded analysis on supported devices |
| Full Single | 99.17 MB | nn-1a298aa575a0 | Rechecking moves, offline analysis and optional Maximum play |
| Full Multi | 99.08 MB | nn-1a298aa575a0 | Threaded analysis with the larger network |

Sizes are approximate WASM file sizes in decimal MB. The browser needs
additional working memory to verify and run each engine. Full reviews use one
worker. Close other analysis tabs before downloading on devices with little
memory.

**Offline engines and networks** installs either Full profile. Keep the panel
open while the files download. Installation and selection are separate. The CDN
label identifies the package source even when the engine runs from the local
cache. The app checks file sizes and SHA-256 digests before installing or
executing Full. The worker checks the cached files again at startup. Remove and
reinstall a profile if its checksum fails. Remove does not stop an already
running engine.

Each browser and site origin has its own cache. Browser storage can be cleared
or evicted. To prepare for travel, load the site, install the profile, select it
and try an offline reload. Full Multi requires cross-origin isolation and
SharedArrayBuffer. Unsupported devices can use Full Single. A failed Full
startup can fall back to Lite. Look for the fallback notice before relying on a
score.

**Settings → Engine and privacy** offers three independent switches.

- **Local only** blocks new automatic cloud evaluations, opening and tablebase
  requests, account and game archive requests, and Full downloads. Choose this
  before opening a sensitive position. Existing requests may finish. The site
  can still load its own resources and check for updates. External links you
  open and files you share remain your choice.
- **Full Single for Maximum play** uses the larger network for unrestricted
  play. Install it first to avoid a download at the start of a game.
- **Stockfish clock management at Maximum** passes both clocks and increments to
  Stockfish in timed play. It reserves 300 ms for overhead and deducts elapsed
  time. Hints, untimed games and positions with less than one second left use
  the app's move budget.

## Analysis and review

The analysis slider supports up to 16 principal variations. More lines divide
the same search effort. The online cloud service remains capped at five lines.
Mate searches can use simultaneous node and clock limits. Infinite searches run
until stopped. Engine Lab requires a positive clock for each side for a
clock-only search outside expert mode.

In **Review → Verify grades and inspect searches**, check mistakes and blunders
with Full Single. Incomplete reviews offer the same check for pending moves.
Both positions around a selected move are checked, with at least depth 10, one
thread, a cleared 16 MB hash and a 10-second ceiling per position. Verification
results remain separate from grades, saved reviews and the practice deck. Save
the original report before starting a replacement review at a lower depth.

**Download search data** exports the original report as JSON. It includes the
line and FENs, so treat it like a game file. The report identifies the producer,
version, expected file hashes for the current release, search settings and
readings. New pooled searches record the advertised NNUE name and requested
depth. Partial searches stay out of grading. Older saved reviews, imported
scores and shared-worker fallback searches may lack details. A reported network
name comes from the UCI handshake. The file digests identify the release
artifacts. EvalFile is read-only because this port embeds the network.

For eligible standard endgames, **Explore up to 8 plies on Lichess** follows
legal moves with confirmed tablebase outcomes. Each new position may be sent to
Lichess. The line stops on missing or uncertain data and leaves your game
unchanged. The half-move clock and distance to a zeroing move (DTZ) help
interpret the 50-move rule. This feature requires an online tablebase. Web Chess
does not load local Syzygy files.

## Chess960

Use **Engine Lab → Chess960 board** for a separate, untimed game. Choose 0–959,
select a random start, or load a six-field FEN or a PGN with a FEN tag. Start
518 has the orthodox array. Castle by selecting the king and then its rook, or
type O-O or O-O-O. The board supports both colors, promotions, undo, hints and
Stockfish Lite moves.

Export PGN before leaving the tab. The main game, timed play, study library and
review workflow remain standard chess. A dedicated worker handles Chess960 move
encoding. Standard analysis resets the Lab's UCI_Chess960 setting before a
managed search.

## Reproducing checks

Use Node 24 and run `npm ci`. The main `npm run verify` checks types, lint,
tests, build, size and CSS. Run `npm run sync:stockfish` after changing the
pinned package. Commit the refreshed Lite files and manifest together. Review
the [source and build references](../public/engine/source.txt) on every upgrade.

- Run `STOCKFISH_NATIVE=/path/to/stockfish npm run test:native` with the
  official Stockfish 19 release. The [parity
  workflow](../.github/workflows/stockfish.yml) pins a Linux release archive by
  SHA-256. Twenty move-generation fixtures cover seven standard and thirteen
  Chess960 entries from [the upstream
  tests](https://github.com/official-stockfish/Stockfish/blob/sf_19/tests/perft.sh)
  at depths up to three. Ten depth-12 searches compare native and Full Single
  best moves, scores, WDL, node counts and principal variations. Lite uses a
  different network and is checked for legal move counts and completed searches.
- Run `npm run test:ui:install`, `npm run build` and
  `npm run test:full-offline`. The test starts a local preview, downloads about
  198 MB from unpkg, disconnects the browser, reloads the app, checks both Full
  profiles, plays Chess960, verifies a blunder, tests a timed game and removes
  the downloads. It uses an isolated Chromium context. Set CHROMIUM_PATH to use
  a system Chromium.
- Use **Engine Lab → Device benchmark** to compare devices. Run the same profile
  on each device. Close other searches and record the reported startup time and
  nodes per second. The three positions each use a fresh 16 MB hash, one thread
  and at most 100,000 requested nodes or 10 seconds. Stockfish may slightly
  exceed the node target. These results measure speed. An Elo estimate would
  require controlled games.

The app tracks the stable browser port. It does not provide a native engine
service, arbitrary NNUE imports, upstream development builds, a local Syzygy
installation or native tuning commands.
