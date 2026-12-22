# Running native Stockfish in Web Chess

The local launcher serves the app from this computer and starts an official
Stockfish executable for each engine worker. Open the printed loopback URL on
**the machine running Node**. The hosted site cannot start a program on your
computer, so it runs the WASM engines instead. The native launcher never changes
to WASM after a crash, missing file or loss of connection.

## Quick start

Use Node 24, npm, curl and tar. From the root of the source checkout run:

```sh
npm ci
npm run build
npm run native:install
npm run native
```

Open [Web Chess on loopback](http://127.0.0.1:4174/web-chess/) after startup.
Leave the command running and press Ctrl+C to stop. Use
`PORT=4180 npm run native` if that port is busy. Closing a worker releases its
engine process. Reload the tab after restarting the launcher. The runtime itself
needs no Internet access.

Each **prebuilt Linux x86-64 package** contains the production build, server
dependency, table sets and the selected verified executable. With Node 24
installed, extract the archive, change into its directory and run `./start.sh`.
The release launcher runs `node scripts/native/server.js`. The development
launcher adds `--dev`. For rebuilding or running the test tools use `npm ci`
first. A prebuilt package is specific to its platform.

The installer selects an official universal archive for Linux x86-64, ARM64 or
RISC-V, macOS, or Windows x64 or ARM64. Windows needs tar with zip support. Only
Linux x86-64 was exercised here. The pins in
[builds.json](../scripts/native/builds.json) cover the archive, exact source
revision and NNUE digest. The installer verifies the archive before extraction
and checks the actual embedded network bytes. The launcher checks the installed
binary digest, probes the UCI identity and runs an evaluation before serving a
page. Keep the installation directory trusted.

## Choosing the engine

| Goal | Commands |
|---|---|
| Official release 19 | `npm run native:install` then `npm run native` |
| Compile release for the host CPU | After installing the release run `npm run native:build` then `npm run native -- --source` |
| Development at 5266764b | `npm run native:build -- --dev` then `npm run native -- --source --dev` |
| Direct UCI, including native file operations and benchmarks | `npm run native:uci` with the same optional switches |
| Check for upstream changes | `npm run native:upstream` or `npm run native:upstream -- --strict` |

The release is the default so older results can be reproduced. Development uses
a different architecture and different weights. Stockfish deletes its ready-made
development builds after a while, so development is compiled; `native:install
-- --dev` still works while the pinned build is offered, and says so when it is
not. The native build command needs
Git, GNU Make and a compatible C++ toolchain. It fetches an exact upstream
commit in a temporary directory, extracts the verified NNUE from the installed
binary, or downloads it from Stockfish's network server and checks it against
the pinned digest, and runs upstream’s `make ARCH=native build`. Pass `--pgo` for
profile-guided optimization. Built files remain separate under `.native`. A
CPU-specific binary may fail on a different machine. Rebuild for the target CPU
or use the official universal release.

## Expanded launcher

Use Node 24, curl and tar. Extract the upgraded ZIP into a writable directory.
Run `start.cmd` on Windows, `sh start.command` on macOS or `sh start.sh` on
Linux. Open the local address printed by the launcher. The first run downloads
roughly 2 GB. Keep 3 GB free. Later launches verify the cached files and work
offline. Add `--dev` to choose the pinned development build.

From source, run `npm ci` then `npm start -- --expanded`. This builds the site
if dist is absent. Run `npm run build` after editing the app. Plain `npm start`
skips the extra download and still uses installed tables.

Expanded mode adds all 110 five-piece WDL/DTZ pairs, nine six-piece pairs and
four seven-piece pairs. The selected larger sets are listed in
[extra-tables.js](../scripts/native/extra-tables.js). Many six- and seven-piece
endings still require search. File sizes and BLAKE2b-512 checksums come from the
[Lichess table server](https://tablebase.lichess.ovh/tables/standard/).

Use `npm run native:tables -- --check` to verify the expansion. To estimate
space for all sets through six or seven pieces run
`npm run native:tables -- --six --plan` or
`npm run native:tables -- --seven --plan`. Remove `--plan` to download. Set
`STOCKFISH_TABLE_DIR` for both installation and launch to store extras on
another drive. An explicit `STOCKFISH_SYZYGY` overrides automatic discovery.
Restart after installing new files.

## Using Engine Lab

Choose **Analysis → Engine Lab** to see the active profile, search threads, hash
memory and number of analysis lines. Stop the current search before changing
presets. **Low power** sets one thread, 16 MB of hash and one line. **Device
defaults** restores the recommended settings for this engine. The app saves hash
and lines. Thread changes last until the engine reloads. Devices already running
the lowest defaults show a recommendation instead of two identical presets.

- **Device benchmark** runs three searches with fixed settings. Compare results
  on the same profile with other searches stopped. This measures engine speed,
  not playing strength.
- **Offline engines and networks** in the browser verifies and saves the Full
  engines. Choose **Use Full Single** or **Use Full Multi** after installation.
  Online access is controlled under **Settings → Engine and privacy**.
- **Local tablebases** in the native launcher shows detected files and launcher
  limits. The Eco launcher limit applies to play as well as analysis.
- **Chess960 board** lets you tap a piece to show its legal destinations. Export
  and copy PGN before leaving the tab.

For browser regression checks after a build, run
`node scripts/test-engine-lab.js` with Playwright Chromium installed.

## Device performance

For laptops on battery, run `start.cmd --eco` on Windows,
`sh start.command --eco` on macOS or `sh start.sh --eco` on Linux. This limits
each native engine to two threads and 64 MB of hash or less. It skips the extra
table download and full scan while retaining installed tables. Use the normal
launcher for full speed. The hash limit covers only the search table. Stockfish
also uses memory for the neural network and other data.

For phones and tablets, use the static site served over HTTPS under
`/web-chess/`. It uses local Stockfish Lite WASM. The native launcher only
serves the machine running it. Keep engine selection on Auto. Phones and tablets
start with one thread, one analysis line and 16 MB hash. Manually saved settings
take precedence. On mobile, two-core or low-memory devices the board publishes
intermediate analysis up to five times per second and displays final results
immediately.

After a production build, with Playwright Chromium installed, run
`node scripts/device-smoke.js` to check emulated device budgets and
`node scripts/test-mobile-layout.js` to check the phone layout. Set
CHROMIUM_PATH for a system Chromium. Neither measures a physical device's
battery life.

## Native behavior

- In **Engine Lab**, confirm the native name, network, revision, table coverage
  and resource settings. A browser profile saved earlier cannot override the
  local launcher's choice. Analysis, play, verification, practice, play-out and
  Chess960 all use the pinned native executable.
- **Maximum** turns off UCI strength limiting, uses Skill Level 20 and one
  principal variation. Timed games send the clocks and increments after
  deducting elapsed time. Stockfish manages time with its own Move Overhead.
  Untimed games retain the two-second move budget. Training levels retain
  deliberate handicaps.
- Enable **Think during my turn at Maximum** under Settings → Native engine and
  privacy to use pondering against a human. A matching predicted continuation
  sends `ponderhit`. A miss stops the speculative search and consumes the
  obsolete best move before starting the requested search. This uses extra CPU
  while waiting.
- **Fresh review** re-searches every nonterminal target on the line. Each
  position starts with one thread, 16 MB hash cleared by `ucinewgame` and
  MultiPV 1. Native reviews request the actual depth. A ten-minute per-position
  watchdog catches a stuck process. A shallow, bounded or failed reading cannot
  silently fill a grade. The verification panel can recheck the entire line and
  export its source, search settings, move histories, network and tablebase hit
  counts.
- Reuse requires an exact UCI position including the root and history. The
  engine identifier combines the source revision and a digest of the executable,
  active NNUE and table inventory. The fixed review regime is versioned. Native
  reuse also requires the requested depth. Legacy reports remain readable.
  Entries without the history cannot become new verified review data.
- Native mode stays local. It skips online evaluation, opening and tablebase
  requests. Host file settings and advanced UCI commands belong in the terminal.
  The browser Lab cannot change arbitrary file paths. Local game storage belongs
  to this origin. Use PGN or backup export to move games from the hosted app.
  Browsing an external link is a separate action.

## Configuration

Set environment variables before launch. The examples below use a POSIX shell.

| Setting | Effect |
|---|---|
| `STOCKFISH_THREADS` | Maximum and default play threads, normally about three quarters of available cores, capped by host and container CPU limits. |
| `STOCKFISH_HASH` | Maximum hash allocation per process in MB and the Maximum opponent's allocation. Default up to 256 MB, between 16 MB and one eighth of detected memory. Analysis retains its own setting. |
| `STOCKFISH_SYZYGY` | Replace the default directory with one or more local table directories, separated by a colon on Unix or a semicolon on Windows. An empty value disables probing. |
| `STOCKFISH_NNUE` and `STOCKFISH_NNUE_SHA256` | Select a compatible network file and its full trusted SHA-256. Incompatible networks fail the startup test. |
| `STOCKFISH_NATIVE` and `STOCKFISH_SHA256` | Select an independently obtained executable and its trusted SHA-256. It must identify the selected build and include its pinned default net. |
| `STOCKFISH_ARCHIVE` | Supply a downloaded pinned archive to the installer. Use `--no-tables` to skip downloading tables. |
| `STOCKFISH_REPO`, `STOCKFISH_NET_FILE`, `JOBS` | Override the source checkout, verified network path or parallel job count for source builds. |

The [table manifest](../scripts/native/tables.json) pins the three- and
four-piece Syzygy WDL and DTZ sets mirrored in the [python-chess test
data](https://github.com/niklasf/python-chess/tree/0ae24c0791c05276a67fa1f54b8170f051168ce3/data/syzygy/regular),
with its provenance files. Both root and interior probing run inside Stockfish.
The launcher reports the tables Stockfish actually found. Larger five-, six- and
seven-piece sets require substantial storage and are not bundled. Point
`STOCKFISH_SYZYGY` at your own files including all needed smaller material sets.
External tables are identified by name, size and modification time. Base tables
are verified by SHA-256. Keep the files stable while the launcher is running.

```sh
STOCKFISH_THREADS=2 STOCKFISH_HASH=128 npm run native
STOCKFISH_SYZYGY=/data/syzygy:/data/syzygy-5 npm run native
STOCKFISH_SYZYGY='' npm run test:bridge -- --extended
```

The server binds only to IPv4 loopback. It checks the Host, WebSocket Origin and
a per-launch capability, permits one UCI command per frame, restricts file
access to launcher configuration and caps concurrent engines. Do not publish the
port or use it as a multi-user service. The direct terminal interface
intentionally has the file permissions of the launching user.

## Validation

After installing the release, compiling development and running `npx playwright install chromium`, or
setting `CHROMIUM_PATH` to a local Chromium executable, run the following in
order for uncontended measurements.

```sh
npm run verify
npm run test:bridge -- --extended
npm run test:bridge -- --source --dev --extended
npm run test:local-ui
npm run test:local-ui -- --source --dev
npm run test:throughput
npm run test:matches
```

The bridge compares the final move and the complete first line with an identical
direct process, excluding elapsed time and NPS. The 45 positions come from
[Stockfish 19
benchmark.cpp](https://github.com/official-stockfish/Stockfish/blob/sf_19/src/benchmark.cpp).
Tests cover repetition, Chess960, local probing, stop/restart, pondering,
browser activity and engine identity. The throughput run rotates the order of
500 ms searches. The match harness uses paired openings and colors, elapsed
client clocks and an explicit 300-ply cap. Set `MATCH_MS`, `MATCH_INCREMENT` and
`MATCH_PAIRS` to increase the sample. Inspect the reported flags and capped
games. These smoke matches do not establish an Elo margin.

[CI](../.github/workflows/stockfish.yml) runs native checks and scheduled
upstream comparisons. A changed upstream revision needs a reviewed archive
digest, source commit and matching NNUE in the manifest. Repeat both native and
browser checks before adopting new defaults. The upstream check never downloads
and executes unreviewed revisions.

Stockfish is distributed under GPLv3. See [release
source](https://github.com/official-stockfish/Stockfish/tree/edb0d9db6731067ec50ce619ff372b463bc4dd5d),
[development
source](https://github.com/official-stockfish/Stockfish/tree/5266764b104b532a17f1d6b0e0aa21f37ac21f5f)
and [official networks](https://github.com/official-stockfish/networks).
Preserve corresponding source, build instructions, credits and license materials
when redistributing the engine.
