# Web Chess repository: architecture, code health, tests/CI, build output and performance budget

Hands-on inspection of `/home/user/web-chess` at HEAD `58af452` (Merge PR #7, 2026-10-28), done on 2026-12-05 with Node 22.23.5 / npm 10.9.9. Citation convention: links of the form `[path#Lnn](/path#Lnn)` are repo-root-relative file/line references; `[Measured: …]` means a command I ran in this inspection (logs in the session scratchpad, not committed). Nothing tracked in the repo was edited. `dist/` and `node_modules/` were regenerated. `@vitest/coverage-v8@4.1.12` was installed into node_modules with `--no-save` for one coverage run, and `git status` stayed clean.

## 1. Architecture: how state is organized, and how the engine layer works

### Takeaway
Almost the whole application lives in one React function component. `App()` in `src/App.tsx` is about 9,900 lines and holds 484 built-in hook calls. There is no store, context or reducer. Pure logic has been pulled out cleanly into `src/engine/` (94 modules), and stateful glue into a few hooks. The engine integration is well engineered: it picks an engine profile from device capabilities, uses a pthread bootstrap, falls back to the single-threaded build, throttles React updates to 100 ms, and runs a multi-worker review pool. But it is built as three separate UCI clients, and the "engine" layer imports from "hooks", which is an inverted dependency.

### Cited Findings
**The App.tsx monolith**
- `src/App.tsx` is 10,414 lines and 501,783 bytes. `function App()` starts at line 513 and ends at 10412, and its JSX `return (` starts at line 7541, so the JSX alone is about 2,870 lines — [src/App.tsx#L513](/src/App.tsx#L513), [src/App.tsx#L7541](/src/App.tsx#L7541); [Measured: `wc`, `grep -n`].
- Built-in hook calls inside App.tsx, comments excluded: 129 `useState`, 91 `useRef`, 66 `useEffect`, 5 `useLayoutEffect`, 135 `useCallback`, 58 `useMemo`, 3 `useId`. That is 484 calls in a single component. The rest of `src/` (excluding tests) has 236/192/89/29/217/85 `useState`/`useRef`/`useEffect`/`useLayoutEffect`/`useCallback`/`useMemo` calls in total — [Measured: grep token counts].
- App() also calls 21 custom hooks: `useStockfishEngine`, `useAiPlayer`, `useGameTree`, `useGameLibrary`, `useCloudEvaluation`, `useOpeningExplorer`, `useTablebase`, `useOpening` ×3, `useOpeningBook`, `useMoveSound`, `useModalFocus` ×2, `useElementHeight` ×4, `useDisarmAfter`, `useStableNodeList` ×2 — [Measured: grep over L513–7541].
- No state-management library and no context: 0 uses of `createContext`, `useContext`, `useReducer` or `useSyncExternalStore` anywhere in `src/`. `package.json` has six runtime dependencies (chess.js, coi-serviceworker, react, react-chessboard, react-dom, stockfish) — [package.json](/package.json); [Measured: grep].
- App.tsx section markers show its responsibilities and natural extraction seams:
  - Layout: L524
  - Engine settings (about 40 `useState`s): L709–925
  - Review hand-back: L925
  - Evaluations: L999
  - Game mode, click-to-move, AI speed, pause and game tree: L1010–1624
  - Engine: L1624
  - Batch review: L1687–2283
  - Viewport: L2309
  - Auto-analyze: L2372
  - Imported-game sweep: L2477
  - Derived move data: L3416
  - Move-quality annotation: L3916
  - Engine arrows: L4080
  - AI move loop: L4281
  - Human move: L4421–5211
  - New game: L5211
  - PGN drag-drop: L5282
  - "Back closes what is open": L5353
  - Auto-save: L5723
  - Step/flip/resize: L6865–6894
  - JSX: top bar L7600–8259, left panel L8259–8436, board L8436–8856, right panel L8856–10349 (about 1,490 lines), bottom bar L10349

  [src/App.tsx#L514](/src/App.tsx#L514) … [src/App.tsx#L10349](/src/App.tsx#L10349)
- Rough feature footprint inside App.tsx, as lines matching each feature's identifiers: drill/review-practice 243, clock 170, batch review/review pool 126, auto-save 86, Engine Lab console 82, opening explorer/book 80, threats 79, premove 61 — [Measured: `grep -c`].
- The workspace has two modes, `'play'` and `'analysis'`. Analysis has three tabs (`'analyze'`, `'review'`, `'engine-lab'`) and two experience levels (`'beginner'`, `'pro'`) — [src/engine/appSettings.ts#L26-L28](/src/engine/appSettings.ts#L26).
- App.tsx keeps growing:
  - 5,310 lines when the cross-app plan was written — [docs/cross-app-learning-plan.md#L59](/docs/cross-app-learning-plan.md#L59)
  - "~6,400 lines" in the architecture doc — [docs/architecture.md#L41](/docs/architecture.md#L41)
  - 9,209 lines at the shallow-clone graft base (2026-09-25)
  - 10,414 lines at HEAD (2026-10-28) — [Measured: `git show <graft>:src/App.tsx | wc -l`]

  The architecture doc says breaking up App.tsx "is still outstanding: every hook is still in one component" — [docs/architecture.md#L41-L47](/docs/architecture.md#L41). The cross-app plan lists "Break App.tsx into a store" as item 8, "highest long-term payoff" — [docs/cross-app-learning-plan.md#L182](/docs/cross-app-learning-plan.md#L182).
- The docs record a project invariant: "New pure logic goes in `src/engine/` with a colocated test, not into `App.tsx`" ("stop adding") — [docs/architecture.md#L1357-L1366](/docs/architecture.md#L1357).
- App.tsx is 166,739 bytes, or 39.3%, of the 424,743-byte main `index` chunk. Next largest: `useStockfishEngine.ts` 17.1 KB (4.0%), `analysis.ts` 10.6 KB, `pgn.ts` 10.4 KB, `TrendGraph.tsx` 9.7 KB, `icons.tsx` 9.4 KB, `SavedReviews.tsx` 9.4 KB — [Measured: sourcemap attribution of `vite build --sourcemap`].

**Engine layer**
- Profiles — [src/engine/profiles.ts#L28-L65](/src/engine/profiles.ts#L28):
  - `lite-single-local`: `/engine/stockfish-18-lite-single.js`
  - `lite-multi-local`: `/engine/stockfish-18-lite.js`, requires cross-origin isolation
  - `full-single-cdn` and `full-multi-cdn`: loaded from `https://unpkg.com/stockfish@18.0.7/bin/…`; the profile description says "~113MB wasm"
- `pickAutoProfile` chooses lite-multi only if SharedArrayBuffer and cross-origin isolation are available, device memory is reported above 4 GB, there are more than 2 cores, and the device is not mobile. Otherwise it chooses lite-single. `resolveProfile` forces lite-single whenever isolation is missing — [src/engine/profiles.ts#L149-L188](/src/engine/profiles.ts#L149).
- Device-sized defaults — [src/engine/profiles.ts#L88-L147](/src/engine/profiles.ts#L88):
  - Threads: `max(2, min(cap, floor(cores×0.75)))`, where cap is 8, or 4 when memory is ≤4 GB; 1 on mobile
  - Hash: 16 MB on mobile or ≤2 GB, 32 MB at ≤4 GB, 64 MB otherwise
  - MultiPV: 2 on desktop, 1 on mobile or low-end devices. The code comment says it was measured that MultiPV 2 costs 2–4.5× the nodes.
- Worker creation goes through a blob bootstrap script. It sets `self.window`, proxies `self.Worker` so pthread sub-workers get the wasm URL, and reports `__BOOT_ERROR__` back to the app. The comment documents an earlier bug where the multi-thread build silently fell back to one thread (7.8M vs 55.3M nodes in 2 s) — [src/engine/stockfishWorker.ts#L12-L112](/src/engine/stockfishWorker.ts#L12).
- `useStockfishEngine` (1,458 lines) is a full UCI client:
  - A command queue with per-command completion detection, plus an `isready` sentinel for commands with no known reply — [src/hooks/useStockfishEngine.ts#L96-L106](/src/hooks/useStockfishEngine.ts#L96)
  - `info` lines are buffered in a ref and flushed into React state every 100 ms (`ENGINE_STATE_FLUSH_INTERVAL_MS`) — [#L94](/src/hooks/useStockfishEngine.ts#L94), [#L528-L537](/src/hooks/useStockfishEngine.ts#L528)
  - A navigation-analysis cache of 96 entries — [#L95](/src/hooks/useStockfishEngine.ts#L95)
  - Infinite searches are suspended while the tab is hidden — [#L173-L175](/src/hooks/useStockfishEngine.ts#L173)
  - Any worker error falls back to lite-single with a user-visible reason — [#L1103-L1145](/src/hooks/useStockfishEngine.ts#L1103)
  - A startup timeout of 30 s for local builds and 120 s for CDN builds — [src/engine/engineStartup.ts](/src/engine/engineStartup.ts), [#L1369-L1374](/src/hooks/useStockfishEngine.ts#L1369)
  - On teardown it sends `quit`, terminates the worker and revokes the blob URL — [#L1378-L1398](/src/hooks/useStockfishEngine.ts#L1378)
- The engine is lazy. `engineEnabled = workspaceMode === 'analysis'` [src/App.tsx#L522](/src/App.tsx#L522), and the default workspace is `'play'` with `gameMode` `'human-vs-human'` [src/engine/appSettings.ts#L129](/src/engine/appSettings.ts#L129), [src/App.tsx#L1044](/src/App.tsx#L1044). The opponent engine starts only for human-vs-AI or AI-vs-AI games [src/App.tsx#L2019](/src/App.tsx#L2019). So a default first visit boots no Stockfish worker until the user picks Analysis or an AI game. A shared FEN link opens straight into analysis.
- Multi-worker review — [src/engine/reviewPool.ts#L47-L111](/src/engine/reviewPool.ts#L47):
  - Constants: `MIN_QUEUE_FOR_POOL = 12`, `MAX_POOL_WORKERS = 4`, `MIN_HASH_MB_PER_WORKER = 16`
  - No pool on mobile, at ≤4 GB memory, or with fewer than 4 cores
  - The game is split into contiguous blocks so each engine's transposition table stays warm (`splitReviewQueue`)
  - Hash and threads are divided across workers, not multiplied
- The runner (`reviewPoolRunner.ts`) owns its engines for the length of one review, with a 60 s per-search timeout, and its waiters fail fast when a worker dies — [src/engine/reviewPoolRunner.ts#L12-L80](/src/engine/reviewPoolRunner.ts#L12).
- Doc claim: an 83-position review at depth 16 took 105.5 s with one engine and 21.0 s with four — [docs/architecture.md#L106-L114](/docs/architecture.md#L106) (not re-measured).
- There are three independent UCI client implementations:
  - `useStockfishEngine.ts` (queue-based)
  - `useAiPlayer.ts` (770 lines; its own `worker.onmessage`, `uciok`/`bestmove` handling and fallback) — [src/hooks/useAiPlayer.ts#L545-L620](/src/hooks/useAiPlayer.ts#L545)
  - `reviewPoolRunner.ts` (its own `createEngine` with await/predicate waiters) — [src/engine/reviewPoolRunner.ts#L54](/src/engine/reviewPoolRunner.ts#L54)
- Inverted layering: 12 imports go from `src/engine/*` into `src/hooks/*`. For example, `reviewPoolRunner.ts` imports `parseInfoLine` from `hooks/useStockfishEngine` [src/engine/reviewPoolRunner.ts#L1](/src/engine/reviewPoolRunner.ts#L1); `analysis.ts` imports the `EngineLine` type from that hook; and seven engine modules import `GameNode` from `hooks/useGameTree` — [Measured: `grep "from '../hooks/" src/engine/*.ts`].
- Re-render cost: the docs say a production-build profile (60 plies, infinite analysis, MultiPV 3, 8 s) left the main thread "94% idle", and conclude "Split App.tsx for testability … not for speed" — [docs/architecture.md#L716-L738](/docs/architecture.md#L716) (not re-measured). Only 8 components use `memo()` — [Measured: grep]. The React Compiler is not enabled ([vite.config.ts](/vite.config.ts)).

### Inferences
- The obvious extraction seams follow the section markers and tabs:
  1. a game/session store: game tree, clock, play mode, AI loop and premove
  2. an analysis controller: engine settings, auto-analyze, arrows and threats
  3. a review feature module: batch review, pool, practice/drill and saved reviews
  4. Engine Lab
  5. a library/import/auto-save module
  6. a layout shell: panels, viewport and the top/bottom bars

  The right-panel JSX block (about 1,490 lines) and the top bar (about 660 lines) can become components once state is moved into a store or context. The sibling app web-katrain's Zustand `gameStore` is the documented target pattern ([docs/cross-app-learning-plan.md#L59-L60](/docs/cross-app-learning-plan.md#L59)).
- One shared UCI transport (queue, waiters and line parsing in `src/engine/`) could back all three clients, and would remove the engine→hooks inversion.

### Gaps
- I did not profile React renders or INP myself; the "94% idle" figure is the repo's own claim.
- I did not verify that the full CDN profiles load under `COEP: require-corp` (unpkg CORP headers).

## 2. Code health: gates, dependencies, hygiene, CSS, i18n, error handling

### Takeaway
Every local gate passes: typecheck 9.3 s, lint 12.0 s with 0 problems, and 2,178 of 2,179 unit tests in 25.3 s. Code hygiene is unusually clean: zero TODO/FIXME markers and one `any`. The debt is structural. CSS is one global 7,300-line sheet with 108 `!important`. There is no i18n layer and no production error telemetry. Two React-Compiler lint rules are switched off. Dependencies are drifting (Node 20 in CI is past EOL, Stockfish 19 is out, and Vite/Vitest/ESLint/TypeScript all have new majors). There are 8 dev-only advisories.

### Cited Findings
**Gate results**
- `npm ci`: 264 packages installed in 37.3 s; it reported "8 vulnerabilities (7 moderate, 1 critical)" — [Measured: `npm ci`].
- `npm run typecheck` (`tsc -b`): exit 0, 9.26 s wall — [Measured].
- `npm run lint` (`eslint .`): exit 0 with 0 problems, 11.98 s wall — [Measured].
- `npm test` (`vitest run`): 125 files, 2,178 passed, 1 skipped, 0 failed; Vitest duration 25.25 s, 25.7 s wall.
  - The skipped test is `reviewPalette.test.ts` "…records that best and good are all but the same dot".
  - Slowest files: `pgnRoundTrip.test.ts` 17.1 s and `gameInvariants.test.ts` 6.6 s — [Measured: `vitest --reporter=json`].
- `npm run build` (`tsc -b && vite build`): exit 0, 10.5 s wall, of which Vite took 2.16 s; 199 modules — [Measured].

**Dependencies**
- `npm audit`: 8 vulnerabilities. One is critical: `cross-spawn` 7.0.6, pulled in through eslint 9.39.4 (GHSA-ghv9-86vm-4v8m and others, Windows command injection). Seven are moderate: `minimatch` 7.0.0–11.0.7, pulled in through typescript-eslint ≤8.72.2. All are fixable with `npm audit fix`. `npm audit --omit=dev` reports 0 vulnerabilities, so all eight are dev-only — [Measured: `npm audit`, `npm audit --omit=dev`, `npm ls cross-spawn`].
- `npm outdated` (current → latest):
  - stockfish 18.0.7 → 19.0.1. npm's publish dates: 18.0.8 on 2026-06-15, 19.0.0 on 2026-09-15, 19.0.1 on 2026-10-10.
  - react / react-dom 19.2.6 → 19.3.1
  - react-chessboard 5.10.0 → 5.12.4
  - vite 7.3.7 → 8.4.1
  - vitest 4.1.12 → 5.1.2
  - eslint 9.39.4 → 10.16.0
  - typescript 5.9.3 → 7.0.2
  - @vitejs/plugin-react 5.2.0 → 6.3.1
  - typescript-eslint 8.60.0 → 8.74.0
  - playwright 1.62.1 → 1.65.2

  [Measured: `npm outdated`, `npm view stockfish time`]
- The deploy workflow pins `node-version: 20` [.github/workflows/deploy.yml#L30](/.github/workflows/deploy.yml#L30). Node 20's end of life was 2026-04-30 per the Node.js release schedule — [nodejs/release](https://github.com/nodejs/release#release-schedule).
- The shipped engine is byte-identical to the npm package: `public/engine/*.wasm` matches `node_modules/stockfish@18.0.7/bin/*` (`cmp` identical), and `src/engine/localStockfishBuild.json` records 18.0.7. These files are synced by `npm run sync:stockfish` — [scripts/sync-stockfish-assets.js](/scripts/sync-stockfish-assets.js); [Measured: `cmp`].

**Hygiene**
- Non-test `src` contains 0 `TODO`/`FIXME`/`HACK`/`XXX` markers, 1 `any`, 0 `@ts-ignore`/`@ts-expect-error`, about 2 non-null assertions and 1 `console.*` call — [Measured: grep].
- There are 3 `eslint-disable` comments, all for `react-hooks/exhaustive-deps`: [src/App.tsx#L5746](/src/App.tsx#L5746), [src/App.tsx#L6081](/src/App.tsx#L6081), [src/components/MoveListTree.tsx#L84](/src/components/MoveListTree.tsx#L84).
- The TypeScript config is strict, with `noUnusedLocals`, `noUnusedParameters`, `erasableSyntaxOnly` and `noUncheckedSideEffectImports` — [tsconfig.app.json](/tsconfig.app.json).
- The ESLint config turns off `react-hooks/refs` and `react-hooks/set-state-in-effect` [eslint.config.js#L23-L24](/eslint.config.js#L23). Re-enabling them produces 9 errors: App.tsx 4, CommandPaletteDialog 2, EngineConsoleOutput 1, NewGameDialog 1, useOpeningExplorer 1 — [Measured: `eslint src --rule …`].
- ESLint only lints `**/*.{ts,tsx}` [eslint.config.js#L11](/eslint.config.js#L11), and `tsconfig.node.json` only includes `vite.config.ts`. So the 1.78 MB of `scripts/*.cjs|js`, including the 1.67 MB browser suite, is neither linted nor type-checked — [tsconfig.node.json](/tsconfig.node.json); [Measured: `wc -c scripts/*`].
- Comments make up 18% of non-test TS/TSX lines (6,442 of 34,675). App.tsx has 1,665 comment lines (16%). The comments are long narrative "why" explanations, often recounting measured bugs — [Measured: grep].

**Dead code**
- The `coi-serviceworker` dependency [package.json#L21](/package.json#L21) and `public/coi-serviceworker.min.js` are unused. `public/sw.js` says the app "used to register coi-serviceworker" [public/sw.js#L4](/public/sw.js#L4), and no file references the `.min.js`. It is still copied into `dist/` (2,271 B) — [Measured: grep across src, index.html, public, dist].
- App.css: of 383 class tokens, only 11 have no literal match in TS/TSX, and most of those are composed dynamically (`quality-*`, `confidence-*`). So dead CSS is low — [Measured].

**CSS architecture**
- `src/App.css` is 7,323 lines and 190,012 bytes. It contains 108 `!important`, 48 `@media` blocks, 730 `var(--…)` uses and 92 `rgba()` literals — [Measured].
- `src/index.css` defines 145 custom properties, which act as design tokens; light and dark themes are built from them — [Measured]; [docs/architecture.md#L1002](/docs/architecture.md#L1002).
- There are 13 component CSS files besides App.css and index.css.
- `components/NewGameDialog.css` (1,284 lines) works as the shared dialog stylesheet. Five components import it (NewGameDialog, PgnDialog, LibraryDialog, CommandPaletteDialog, AutoSaveRecoveryDialog), so it ends up in the eager CSS chunk — [Measured: grep imports].
- There are no CSS Modules and no scoping. 47 of 914 top-level selector lines in App.css repeat — [Measured].

**i18n**
- There is no i18n library, and `<html lang="en">` is fixed [index.html#L2](/index.html#L2).
- Non-test TSX contains about 75 `aria-label="…"` literals, 39 `title="…"` literals and about 173 JSX text nodes. TS/TSX contains about 342 capitalized multi-word string literals, such as `SHARED_LINK_UNREADABLE` [src/App.tsx#L487](/src/App.tsx#L487).
- `toLocaleString` is used 11 times — [Measured: grep heuristics, approximate].

**Error handling and telemetry**
- A top-level `AppErrorBoundary` offers "Reload" and "Reset Workspace" [src/main.tsx#L11-L50](/src/main.tsx#L11), and a `LazyDialogBoundary` wraps lazy dialogs.
- Worker `onerror` handlers and startup timeouts trigger fallbacks (see §1).
- IndexedDB and storage readers reject or return empty rather than throw. The docs state "Storage readers must never throw on bad data" as an invariant — [docs/architecture.md#L1392](/docs/architecture.md#L1392).
- There is no telemetry or error reporting: grep finds no Sentry, analytics, gtag, posthog or sendBeacon. Network calls go only to lichess.org (cloud eval, explorer, tablebase), api.chess.com (archives) and unpkg (optional engines) — [Measured: grep].
- The Lichess token is held only in React state: `useState('')` [src/App.tsx#L787](/src/App.tsx#L787). No `innerHTML` or `dangerouslySetInnerHTML` is used.

### Inferences
- The clean static hygiene (strict TypeScript, almost no suppressions) shows a disciplined author or agent. The two disabled React-Compiler rules and the unlinted 1.67 MB script are the exceptions, and they sit exactly where the complexity is.
- Being English-only and holding hundreds of inline strings in a 10k-line component makes localization a large, mechanical but risky job. String extraction would naturally go together with breaking up App.tsx.
- With no telemetry, field failures (engine boot fallbacks, quota errors) are only seen when users report them or during manual QA sessions.

### Gaps
- I did not test whether `npm audit fix` or the major upgrades (Vite 8, Vitest 5, ESLint 10, TypeScript 7, Stockfish 19) build cleanly.
- The i18n string counts are regex heuristics, not an AST extraction.

## 3. Build output and performance budget: critical path, Stockfish assets, service worker, first-visit bytes

### Takeaway
The app shell is moderate. The critical path is 4 requests and 263,835 bytes on the wire (gzip, measured against the live site); the main chunk is 425 KB raw / 138 KB gzip, and App.tsx is 39% of it. The engine dominates everything else. A first-time visitor downloads about 5.6 MB of gzipped WASM before Stockfish can analyze, so about 5.87 MB in total, about 95% of it engine. GitHub Pages serves gzip only, with `max-age=600`. The doc figures for bundle size and load time are stale: the main chunk has grown about 67% since the docs' chunk table.

### Cited Findings
**Build output.** `npm run build` output: raw bytes; gzip -9 and brotli -11 computed locally with Node zlib — [Measured: `sizes.cjs` over `dist/`].

| asset | raw | gzip | brotli | when loaded |
|---|---:|---:|---:|---|
| `index.html` | 4,100 | 1,850 | 1,421 | navigation |
| `assets/index-DuUjDd9-.js` | 425,049 | 136,842 | 114,225 | critical (entry) |
| `assets/react-CIDWvPgF.js` | 192,492 | 60,228 | 51,939 | critical (modulepreload) |
| `assets/chess-CkC8Zd_q.js` | 118,313 | 37,251 | 30,025 | critical (modulepreload) |
| `assets/index-DID8ivA7.css` | 135,682 | 25,038 | 20,993 | critical, non-render-blocking (`media="print" onload`) |
| `assets/eco-Y2BFBEFE.js` | 469,575 | 59,811 | 48,448 | lazy: once the path has more than 1 node |
| `assets/reviewBackupWorker-DqYiTm0h.js` | 67,870 | 23,616 | 18,239 | lazy: review backup worker |
| `assets/PgnDialog-rhaMF0Sw.js` | 36,314 | 12,149 | 10,772 | lazy dialog |
| `assets/LibraryDialog-Dg_kuRGz.js` + `.css` | 16,392 + 5,374 | 5,540 + 1,367 | 4,932 + 1,137 | lazy dialog |
| `assets/NewGameDialog-DfsUEP6P.js` | 4,509 | 1,635 | 1,428 | lazy dialog |
| `engine/stockfish-18-lite.js` / `.wasm` (multi-thread) | 32,109 / 7,093,151 | 11,774 / 5,561,790 | 10,527 / 5,284,417 | engine boot when isolated |
| `engine/stockfish-18-lite-single.js` / `.wasm` | 20,670 / 7,295,411 | 7,911 / 5,614,117 | 7,107 / 5,330,012 | engine boot otherwise |
| `sw.js` | 10,227 | 4,038 | 3,340 | SW registration |
| `engine/Copying.txt`, icons, manifest, `coi-serviceworker.min.js` (dead) | — | — | — | — |
| **Total dist/** | **15,992,213** | **11,601,823** | **10,972,932** | |

**What is in each chunk**
- The `chess` chunk is react-chessboard 72.5 KB (61%) and chess.js 45.7 KB.
- The `react` chunk is 93.6% react-dom.
- `reviewBackupWorker` bundles its own copy of chess.js (45.5 KB, 67% of that chunk) — [Measured: sourcemap attribution].

**Critical path**
- Built `index.html` loads the entry script, modulepreloads `react` and `chess`, and attaches the stylesheet with `media="print" onload="this.media='all'"` plus a `<noscript>` copy — [Measured: `dist/index.html`]; transform in [vite.config.ts](/vite.config.ts) via `deferStylesheets`.
- An inline-CSS boot skeleton paints before any JS or CSS arrives. It is shown after 150 ms so a warm load does not flash it — [index.html#L15-L87](/index.html#L15).
- Dynamic imports: `NewGameDialog`, `PgnDialog` and `LibraryDialog` [src/App.tsx#L250-L261](/src/App.tsx#L250), plus the ECO table [src/hooks/useOpening.ts#L11](/src/hooks/useOpening.ts#L11). Engine Lab, review UI, trend graphs, saved reviews and the command palette are all eager.

**Live wire sizes (2026-12-05)**
- Live asset hashes match my local build exactly (`index-DuUjDd9-.js`, `react-CIDWvPgF.js`, `chess-CkC8Zd_q.js`, `index-DID8ivA7.css`), so the build is reproducible and live equals HEAD — [https://teozeng.dev/web-chess/](https://teozeng.dev/web-chess/); [Measured: curl].
- Bytes on the wire (gzip): html 1,859, index.js 137,870, react 60,805, chess 37,230, css 26,071. That is **263,835 B** before React can mount — [Measured: `curl -H 'Accept-Encoding: br, gzip'`].
- Headers on the wasm: `content-encoding: gzip` even when `br` is offered, `cache-control: max-age=600`, weak ETag, `server: GitHub.com`. Wire size is 5,593,469 B for `stockfish-18-lite.wasm` and 5,647,421 B for `stockfish-18-lite-single.wasm`. HTML is also `max-age=600` — [https://teozeng.dev/web-chess/engine/stockfish-18-lite.wasm](https://teozeng.dev/web-chess/engine/stockfish-18-lite.wasm); [Measured: curl].

**Stockfish assets**
- Only the "lite" builds are self-hosted: about 7.1–7.3 MB of wasm with the NNUE embedded. There is no separate `.nnue` fetch; the npm `bin/` contains only `.js`/`.wasm`.
- The full builds (112,992,459 and 113,007,340 B) are offered only via unpkg — [Measured: `ls node_modules/stockfish/bin`]; [src/engine/profiles.ts#L47-L64](/src/engine/profiles.ts#L47).
- Selecting multi- versus single-thread is covered in §1. There is no smaller "tiny" engine tier.
- The repo's own design doc flagged that the "full 113MB wasm hurts first load" — [docs/analysis-tool-design.md#L209](/docs/analysis-tool-design.md#L209).

**Bytes a first-time visitor downloads before the engine can analyze**
- Desktop Chromium, isolated, using lite-multi: about 263.8 KB shell + about 4 KB `sw.js` + 11.8 KB engine JS + 5,593.5 KB wasm ≈ **5.87 MB**. The single-thread path (no isolation) is ≈ **5.92 MB**.
- Once a game has moves, add the ECO chunk (about 61 KB gzip).
- The engine is about 95% of the bytes — [Derived from the measured wire sizes above].
- The default visit (Play, human-vs-human) loads no engine. Analysis or an AI game triggers it (see §1).

**Service worker (`public/sw.js`)** does both cross-origin isolation (it adds COOP/COEP/CORP to every response) and offline caching.
- Hashed `assets/*-xxxxxxxx.{js,css}` are served cache-first — [public/sw.js#L165-L195](/public/sw.js#L165).
- Everything else, including the engine `.js`/`.wasm` and documents, is network-first. When a cached copy exists, the network races a 2.5 s timeout, which drops to 400 ms for 20 s after a timeout — [public/sw.js#L52-L73](/public/sw.js#L52), [#L221-L249](/public/sw.js#L221).
- Only `status === 200` responses are stored, so 206 Range responses are not cached [#L157-L159](/public/sw.js#L157). A 5xx falls back to the cache [#L245](/public/sw.js#L245).
- Install precaches only `./index.html` [#L84-L94](/public/sw.js#L84). The wasm is cached at runtime the first time it is fetched.
- `CACHE_VERSION = 'web-chess-v1'` is a constant, and `activate` deletes only caches with other names [#L38-L40](/public/sw.js#L38), [#L96-L108](/public/sw.js#L96).
- First visit: `index.html` registers `sw.js`. When the page is not yet cross-origin isolated it reloads on `controllerchange` or `updatefound`, or right away if a worker is already active [index.html#L128-L150](/index.html#L128). So a first-time visitor on GitHub Pages loads the document twice, the second time mostly from cache.
- The CI deploy builds with `npx vite build`, not `npm run build` [.github/workflows/deploy.yml#L35](/.github/workflows/deploy.yml#L35), so `tsc -b` never runs before publishing.

**Docs versus code (load and bundle claims)**
- `index.html` says "The board arrives when 214kB of stylesheet and JavaScript have landed … 1651ms behind a 4G connection and 5446ms behind a 3G one" [index.html#L17-L20](/index.html#L17). Today the same set is about 259–264 KB gzip, roughly 21–23% larger — [Measured].
- The "Chunks by what changes" table says index is 255 kB raw / 81 kB gzip [docs/architecture.md#L1339-L1342](/docs/architecture.md#L1339). Today it is 425 kB / 137 kB. The react (192/60), chess (118/37) and eco (470/61) rows still match.
- Audit pass 5 (Sep 2026) recorded, at 390×844, cold cache, 4× CPU — [docs/audit-2026-09-pass-5.md#L1046-L1062](/docs/audit-2026-09-pass-5.md#L1046), [#L1292-L1299](/docs/audit-2026-09-pass-5.md#L1292):
  - Stylesheet "113 kB"; it is 135.7 kB raw today.
  - First paint with the non-blocking CSS: 382 ms on 4G and about 650 ms on 3G.
  - "App renders": 1,599 ms on 4G and 5,457 ms on 3G.
  - Returning visits: 129 ms to paint, 391 ms to a move; offline 112 ms.
- The same doc says network emulation "does **not** reach a worker's own fetches, so the 7MB engine appearing to arrive in 767ms … means nothing" — [docs/audit-2026-09-pass-5.md#L1812-L1815](/docs/audit-2026-09-pass-5.md#L1812). The repo therefore has **no valid measurement of engine time-to-ready on a slow network**.
- `docs/architecture.md` says isolation is obtained "via `coi-serviceworker`" and "`lite-single-local` is the default" [docs/architecture.md#L88-L90](/docs/architecture.md#L88). The code now uses the custom `public/sw.js` and an `auto` profile that prefers lite-multi when isolated (see §1).
- The doc also says "a build with no threads … keep the single engine" for review [docs/architecture.md#L135](/docs/architecture.md#L135). But `planReviewPool` now pools single-threaded instances too ("Multiple single-threaded WASM instances need no SharedArrayBuffer") — [src/engine/reviewPool.ts#L81-L91](/src/engine/reviewPool.ts#L81).

### Inferences
- The JS budget is drifting upward and nothing enforces a limit. Lazy-loading Engine Lab, the review panel, TrendGraph and SavedReviews, which are eager today, is the cheapest critical-path win. With App.tsx at 39% of the entry chunk, that depends on breaking up App.tsx.
- The cold "app renders" timings in the docs were taken with roughly 50 KB less gzip JS than ships today, so they are probably optimistic now.
- The 5.6 MB engine payload is the main first-analysis cost. Options:
  - a smaller-network tier for phones or first boot
  - streaming compile with `compileStreaming`/`instantiateStreaming` (not checked inside the stockfish.js loader)
  - prefetching the wasm on idle while in Play mode
  - a host that supports brotli: measured locally, brotli saves about 5% on the wasm and about 16% on the JS/CSS shell
- Because `CACHE_VERSION` never changes and old hashed chunks are deliberately kept (the "deploy: a saved chunk survives removal" UI check), a returning user's Cache Storage gains a new set of hashed chunks with every deploy that changes them (`index` is 425 KB raw) and never evicts the old ones. With dozens of deploys per active day, that growth is unbounded.

### Gaps
- I did not measure real load timings, wasm compile/instantiate time or time-to-`uciok` under throttling (worker fetches are not throttled by page-level CDP emulation, as the repo's own audit notes).
- I did not test whether concurrently booting review-pool workers can download the wasm more than once on a cold cache.
- The threaded engine's memory footprint was not re-measured. A repo audit recorded the shared buffer growing from 393,936,896 to 472,776,704 bytes [docs/audit-2026-09-12.md#L148-L149](/docs/audit-2026-09-12.md#L148).

## 4. Testing: unit coverage, the 1.67 MB browser suite, visual regression, a11y and performance automation

### Takeaway
There are two tiers:
- **Unit tests:** fast and broad, but almost entirely on the pure `src/engine/` layer, which has 93.9% line coverage. App.tsx has 0%, hooks 10.6%, components 23.5%; overall line coverage is 40.4%.
- **A hand-written Playwright suite:** 24,901 lines and 1.67 MB, not generated. It drives the production build with a fake engine through 263 sequential checks and is the only tier that covers App-level wiring.

The browser suite takes about 30 minutes serially, runs only locally, and is not linted. There is no visual-regression baseline, no axe, no performance budget, and no CI.

### Cited Findings
**Unit tests**
- 125 test files, 20,279 lines, 2,179 tests. By area: `src/engine` 1,910 tests (103 files), components 146 (17 files), hooks 66 (4 files), `__fuzz.test.ts` 57 — [Measured: vitest JSON].
- The fuzz file feeds hostile PGN and FEN inputs (5,000-deep nesting, 200k-character tokens, 40k-move movetext) to the parsers — [src/__fuzz.test.ts](/src/__fuzz.test.ts).
- Component tests render to static markup through `react-dom/server` in 8 files. There is no @testing-library dependency, so the unit tier cannot simulate clicks — [Measured: grep]; the parity doc says "no unit test in this repo can drive that" [docs/parity.md#L35-L40](/docs/parity.md#L35).
- V8 coverage (`--coverage.all`, `src/**`): lines 40.43% (4,572/11,308), statements 40.52%, branches 39.1%, functions 40.26%.
  - By directory: `src/engine` 93.9% (3,917/4,171), `src/components` 23.5%, `src/hooks` 10.6%, `src/App.tsx` 0% (0/3,384). Excluding App.tsx the total is 57.7%.
  - Lowest files: `PgnDialog.tsx` 0%, `SavedReviews.tsx` 0%, `TrendGraph.tsx` 0%, `useGameLibrary.ts` 0%, `useGameTree.ts` 3.3%, `useModalFocus.ts` 5.6%, `useStockfishEngine.ts` 12.2% (91/748), `useAiPlayer.ts` 18.9%, `LibraryDialog.tsx` 28.4%.
  - High files: `pgn.ts` 99.2%, `analysis.ts` 99.4%, `reviewPoolRunner.ts` 96.8%.

  [Measured: `vitest run --coverage.enabled --coverage.provider=v8`]

**Browser suite (`scripts/test-ui-browser.cjs`)**
- 24,901 lines, 1,673,338 bytes, longest line 446 characters. It is hand-written prose-heavy JS: 2,406 comment lines, about 143 KB of comments, and no embedded fixtures. Fixtures live in `scripts/fixtures/` (`review-game.pgn`, `opera-game.pgn`, `analysis-stockfish-18.json`).
- It has 285 top-level functions, 265 of them `check*`. The default run is a 3-viewport smoke test (1280×800, 375×812, 844×390) followed by **263 sequential `await check…` calls** in one browser, with no parallelism — [scripts/test-ui-browser.cjs#L23667-L24895](/scripts/test-ui-browser.cjs#L23667); [Measured: grep].
- Each run builds first, serves with `vite preview` on port 4319 plus a second header-less server on 4320 that imitates GitHub Pages, and injects a fake Stockfish by replacing `new Worker` through `addInitScript` — [scripts/test-ui-browser.cjs#L1-L30](/scripts/test-ui-browser.cjs#L1), [#L137](/scripts/test-ui-browser.cjs#L137).
- `UI_TEST_ONLY` selects named focused checks, and `UI_TEST_BROWSER` selects chromium, firefox or webkit. Non-Chromium contexts get a 90 s default timeout because Firefox is flaky about one run in four on three checks — [#L23667-L23720](/scripts/test-ui-browser.cjs#L23667).
- Size has more than doubled within the visible history: 11,657 lines at the 2026-09-25 graft base, 24,901 at HEAD. 111 of 227 visible commits touch it; a typical fix adds about 68 lines (for example commit `37f6421`) — [Measured: git].

**What the browser suite checks**
- Built-in assertions include:
  - no page errors
  - no horizontal overflow
  - every visible button has an accessible name
  - 64 labelled squares before any interaction
  - piece boxes stay inside their squares
  - contrast sweeps that measure painted text against gradients (for example "141 measured, 0 under the floor")
  - SW deploy/offline/Range/outage behaviour

  [scripts/test-ui-browser.cjs#L23990-L24130](/scripts/test-ui-browser.cjs#L23990); [docs/parity.md#L42-L64](/docs/parity.md#L42); recorded run [docs/qa/2026-10-27/combined-browser-chromium.txt](/docs/qa/2026-10-27/combined-browser-chromium.txt).
- There is no visual regression. The suite has 71 `page.screenshot` calls, but they only write debugging PNGs to `/tmp`; nothing compares against a baseline.
- There is no axe-core or other standard a11y engine; grep finds none.
- No performance budget exists in any test or CI. Performance scripts (`benchmark-analysis-ui.cjs`, `benchmark-review-browser.cjs`, `benchmark-pv-browser.cjs`) and real-engine smoke tests (`smoke-engines-browser.cjs`, which needs a dev server on 4324) are run by hand — [README.md#L594-L630](/README.md#L594).

**My run of `npm run test:ui:browser`**
- The repo pins playwright 1.62.1, which expects chromium build 1234. The preinstalled browsers are build 1243, for Playwright 1.63. I used a scratch `-r` preload that resolves `require('playwright')` to the global 1.63.0, and did not run `playwright install`.
- The run was capped at 660 s. The build succeeded, then **372 check lines passed with 0 failures**. It reached call #92 of 263 (`checkImportValidation`) when the cap killed it, so it was about 35% through. Linear extrapolation gives about 30 minutes for a full Chromium run on this sandbox.
- The repo's recorded full Chromium run has 932 check lines and ends "Browser UI checks passed." — [Measured]; [docs/qa/2026-10-27/combined-browser-chromium.txt](/docs/qa/2026-10-27/combined-browser-chromium.txt).

**CI**
- The only workflow is `deploy.yml`: checkout, Node 20, `npm ci --no-audit`, `npx vite build`, then upload/deploy to Pages. No tests, lint, typecheck, audit or browser suite run in any workflow — [.github/workflows/deploy.yml](/.github/workflows/deploy.yml).
- The parity doc says "Commit `30bad69` deliberately removed `ci.yml` and the deployment verification steps" [docs/parity.md#L28-L33](/docs/parity.md#L28). The README states that the gates "are disabled in GitHub Actions" [README.md#L681-L686](/README.md#L681).
- Both sibling repos run their browser suites in `ci.yml` on PRs and main — [docs/parity.md#L73-L79](/docs/parity.md#L73).

### Inferences
- The suite is 1.67 MB because each fix is written up as a prose-documented regression check, with no cleanup or consolidation, not because anything is generated. At about 70 lines per fix and a cadence of dozens of fixes per active day, runtime and maintenance cost grow without limit. Splitting it into parallel Playwright Test spec files with sharding would cut wall-clock time several-fold.
- The real engine is never exercised in any automated tier. The fake-engine seam keeps the suite deterministic, but WASM boot, isolation and fallback regressions are caught only by manual smoke runs.
- Coverage is inverted relative to risk. The most concurrency-heavy, failure-prone code (the engine hook, AI player, App wiring and dialogs) has the least unit coverage. It depends entirely on a slow, local-only suite.

### Gaps
- Firefox and WebKit runs and the real-engine smoke script (`smoke-engines-browser.cjs`) were not run.
- The full-suite time is extrapolated, not measured end to end.
- I could not inspect commit `30bad69` because the clone is shallow (`git rev-parse --is-shallow-repository` returns `true`), so the reason CI was removed cannot be checked from history.

## 5. Documentation and process: README, docs/, commit style, onboarding

### Takeaway
The repo is heavily over-documented in narrative form. There is about 1.03 MB of markdown (about 154k words) plus 31 MB of committed QA artifacts. The README is mostly a feature catalogue. Several key architecture statements no longer match the code. The visible history comes from an AI-agent-driven fix→"verify in production" loop at very high cadence. That produces thorough evidence but low signal for a new contributor.

### Cited Findings
**README and docs size**
- `README.md` is 706 lines, 51,143 bytes and 8,249 words. Lines 20–538 (about 73%) are a feature list ("Playing", "Studying", "Throughout"). Getting Started is three steps (L663–679).
- `README.md#L701` calls `docs/audit-2026-09-pass-5.md` "the latest audit", but `audit-2026-10-25.md` and `audit-2026-10-27.md` exist — [README.md#L701](/README.md#L701); [Measured].
- `docs/` holds 18 markdown files totalling 1,026,414 bytes and about 153,800 words (including README). The largest are `audit-2026-10-25.md` (247 KB), `audit-2026-09-12.md` (129 KB), `audit-2026-09-pass-5.md` (116 KB), `audit-2026-10-27.md` (114 KB), `cross-app-learning-plan.md` (86 KB) and `architecture.md` (77 KB, 1,411 lines) — [Measured: `wc`].
- `docs/qa/` holds 2,101 committed files: 1,564 `.txt`, 259 `.json`, 94 `.jsonl`, 162 `.png`, 22 `.cjs`. `docs/` is 31 MB on disk, and the shallow clone's `.git` is 27 MB.
- Within the visible history, `docs/qa` grew from 321 to 2,101 files and docs markdown from 665,862 to 1,026,414 bytes — [Measured: `du`, `git ls-tree`].
- `architecture.md` is valuable but inconsistent. It mixes an overview (Runtime Overview mermaid diagram, Engine Boundary, Review pool, Storage, Project Invariants) with about 30 incident write-ups ("The board had no labels until it was touched", "The strongest local engine never started", …) — [docs/architecture.md headings](/docs/architecture.md). Its stale statements are listed in §3.
- A root-level `ANALYSIS_DESIGN.md` (13.9 KB) duplicates the purpose of `docs/analysis-tool-design.md` — [Measured: `ls`].

**Commit history**
- The visible history is 227 commits from 2026-09-25 to 2026-10-28, on only 5 calendar days: 33, 44, 16, 84 and 50 commits. Author names: "Amy" 131, "Claude" 92, "Teo Zeng" 4.
- 47 commits use a conventional prefix (23 `docs:`, 21 `fix:`, 2 `feat:`, 1 `test:`). 22 are `docs: verify … in production`. The rest are free-form imperative sentences — [Measured: `git log`].
- The typical pair:
  - A fix commit changes source and adds an audit paragraph, 6–9 QA log files and a browser check. For example, `37f6421` touched `docs/audit-2026-10-27.md` (+30 lines), 8 `library-save-presence-*.txt` logs and `scripts/test-ui-browser.cjs` (+68).
  - A follow-up `docs: verify … in production` commit adds three per-browser production logs (`a5ffd85`: +102 lines in 4 files)

  [Measured: `git show --stat`]
- Most frequently changed files in the visible history: `scripts/test-ui-browser.cjs` (111 commits), `src/App.tsx` (91), `docs/audit-2026-10-25.md` (83), `README.md` (53), `docs/audit-2026-10-27.md` (49), `src/App.css` (38) — [Measured: `git log --name-only`].
- Doc-maintenance rules exist ("Changes to the checks should keep this table synchronized") but are not enforced — [docs/parity.md#L33](/docs/parity.md#L33).
- Agent tooling is committed in the repo: `.claude/launch.json` (dev on port 5180) and `.codex/environments/environment.toml` — [Measured: `ls`].

### Inferences
- The evidence culture is a real strength: claims are measured, there are before/after logs, and regressions are verified by mutation. But the volume makes the repo hard to navigate. A new contributor cannot tell current truth from historical narrative, and the core architecture doc is wrong about file size, isolation mechanism, default profile and pool eligibility.
- Committing QA logs and screenshots into `docs/` inflates clone size and review noise. Release notes or CI artifacts would hold the same evidence without that cost.
- The cadence (up to 84 commits a day, mostly by an agent identity, every fix tied to App.tsx and the browser suite) suggests changes are rarely reviewed by humans. It also means App.tsx and the test script are merge-conflict hot spots for any parallel contributor.

### Gaps
- The clone is shallow, so the history before 2026-09-25, the overall project age and the long-term velocity cannot be assessed.
- I cannot tell from the repo whether the "Amy" and "Claude" identities are human or automated; the classification above is an inference from names and cadence.

## 6. Top 10 technical risks and debt items, and top 5 strengths to preserve

### Takeaway
The biggest risks are the App.tsx monolith and having no CI gates, made worse by a slow, local-only browser suite that is the only coverage of App wiring. The engine payload and an unenforced JS budget dominate performance. The strengths to protect are the well-tested pure-logic layer, the resilient engine and service-worker design, the lean privacy-respecting runtime, and the accessibility and evidence culture.

### Cited Findings
**Top 10 risks / debt, most severe first**
1. **The App.tsx monolith**
   - 10,414 lines, with `App()` spanning L513–10412.
   - 484 built-in hook calls and 0% unit coverage.
   - It was touched by 91 of 227 commits and grew from about 5.3k to 10.4k lines across the docs' snapshots.
   - The docs list breaking it up as the highest-payoff outstanding item.

   (§1, §4) — [src/App.tsx#L513](/src/App.tsx#L513); [docs/cross-app-learning-plan.md#L182](/docs/cross-app-learning-plan.md#L182)
2. **No CI quality gates**
   - Deploy runs `npx vite build` on Node 20 only, so type errors, lint failures and test failures can ship to production.
   - The workflow that used to gate this (`ci.yml`) was deliberately removed.

   [.github/workflows/deploy.yml#L30-L35](/.github/workflows/deploy.yml#L30); [docs/parity.md#L28-L33](/docs/parity.md#L28)
3. **An unsustainable browser-test tier**
   - 1.67 MB, 263 serial checks, about 30 minutes, run only locally.
   - Not linted or type-checked.
   - Playwright is pinned at 1.62.1, which needs a matching browser download.
   - It grows by about 70 lines per fix.

   It is nonetheless the only coverage of App wiring (§4).
4. **The engine payload on first analysis**
   - About 5.6 MB of gzip wasm, about 95% of the first-analysis bytes.
   - No brotli on GitHub Pages, and `max-age=600` on everything.
   - No smaller engine tier.
   - The first visit reloads once to become cross-origin isolated.
   - The repo has no valid slow-network time-to-engine measurement.

   (§3)
5. **Critical-path JS creep with no budget**
   - The entry chunk grew from 255 kB to 425 kB raw (81 → 137 kB gzip) against the docs' table.
   - App.tsx is 39% of it.
   - Engine Lab, review, graphs and saved reviews are not code-split.
   - The documented load timings are stale.

   [docs/architecture.md#L1339-L1342](/docs/architecture.md#L1339); [index.html#L17](/index.html#L17)
6. **Duplicated engine protocol code and inverted layering**
   - Three UCI clients: `useStockfishEngine` with 1,458 lines, `useAiPlayer` with 770, `reviewPoolRunner` with 252.
   - 12 imports from engine into hooks.

   (§1)
7. **Thin coverage of the stateful hooks and components**
   - `useStockfishEngine` 12%, `useAiPlayer` 19%, `useGameTree` 3%, `PgnDialog` / `SavedReviews` / `TrendGraph` 0%.
   - No interaction-capable component test harness.
   - The real WASM engine is exercised only manually.

   (§4)
8. **Doc sprawl and staleness**
   - About 1 MB of markdown plus 31 MB of QA artifacts committed.
   - Architecture-doc statements contradict the code: 6,400 lines, coi-serviceworker, default profile, pool eligibility.
   - The README points to an outdated "latest audit".
   - Onboarding cost is high and the clone is large (§5).
9. **Dependency and runtime drift**
   - Node 20 in deploy is past its 2026-04-30 EOL.
   - Stockfish 19.0.1 is available while 18.0.7 ships.
   - Pending majors: Vite 8, Vitest 5, ESLint 10, TypeScript 7, @vitejs/plugin-react 6.
   - 8 dev-only advisories, including 1 critical.
   - The `coi-serviceworker` dependency and its shipped file are dead.

   (§2)
10. **Operational blind spots and front-end debt**
    - No error or performance telemetry.
    - No i18n; the UI is English-only with hundreds of inline strings.
    - One global 7.3k-line stylesheet with 108 `!important`.
    - Two React-Compiler lint rules disabled; enabling them shows 9 violations.
    - Service-worker Cache Storage never evicts superseded hashed chunks (`CACHE_VERSION` is fixed), so it grows with every deploy for returning users.

    (§2, §3) — [public/sw.js#L38](/public/sw.js#L38); [eslint.config.js#L23-L24](/eslint.config.js#L23)

**Top 5 strengths to preserve**
1. **A tested pure-logic core**
   - `src/engine/` has 94 modules and 103 test files: 1,910 tests at 93.9% line coverage, plus a hostile-input fuzz suite.
   - Strict TypeScript, lint clean, 0 TODOs, 1 `any`, and the "new logic goes in src/engine with a test" invariant.

   (§2, §4) — [docs/architecture.md#L1357](/docs/architecture.md#L1357)
2. **Resilient, device-aware engine integration**
   - Capability-based profile choice, thread/hash/MultiPV sizing, and a pthread bootstrap.
   - Automatic single-thread fallback with a stated reason, and startup timeouts.
   - 100 ms UCI→React throttling, hidden-tab suspension and an analysis cache.
   - A 2–4-worker contiguous-block review pool; the docs claim about 5× faster reviews.

   (§1)
3. **A lean, private, lazily loaded runtime**
   - 6 runtime dependencies and 0 production advisories.
   - No trackers or analytics; the Lichess token stays in memory.
   - No engine until Analysis or an AI game is chosen.
   - Lazy dialogs and ECO table; vendor chunks split for long-term caching.
   - A boot skeleton and non-blocking CSS; reproducible builds whose hashes match production.

   (§2, §3)
4. **A carefully engineered offline/COI service worker**
   - One worker does isolation and caching, and cached responses carry the isolation headers too.
   - Cache-first for hashed assets, a network race with an adaptive timeout, a 206-safe store and a 5xx fallback.
   - Covered by browser checks: deploy, Range, outage and offline.
   - Docs report returning visits at 129 ms to paint and offline at 112 ms.

   [public/sw.js](/public/sw.js); [docs/audit-2026-09-pass-5.md#L1292-L1299](/docs/audit-2026-09-pass-5.md#L1292)
5. **Accessibility and evidence-driven quality culture**
   - 399 `aria-*` attributes and 131 `role=` in TSX; a fully labelled board; painted-contrast sweeps across themes and viewports; `prefers-reduced-motion` and `dvh` handling.
   - Measured before/after write-ups, and regression checks verified by mutation.

   (§4, §5) — [docs/parity.md#L35-L64](/docs/parity.md#L35); [Measured: grep counts]

### Inferences
Suggested roadmap ordering, my inference from the risks above:
- **Quick wins:**
  1. restore a CI workflow running `npm run verify` plus a size-limit check on `dist/assets`
  2. build with `npm run build` in deploy
  3. move deploy to Node 22/24
  4. `npm audit fix`
  5. remove the dead `coi-serviceworker`
  6. fix the stale doc claims
- **Medium term:**
  1. extract a store (Zustand or a reducer plus context) and feature modules out of App.tsx, starting with Engine Lab and review, which also enables lazy chunks
  2. unify the UCI transport
  3. convert the browser suite to sharded Playwright Test specs in CI
  4. add a component interaction test harness
- **Strategic:**
  1. a smaller engine tier or wasm prefetch
  2. Stockfish 19 evaluation
  3. i18n string extraction
  4. opt-in error telemetry

### Gaps
- The risk ranking is my judgement from the measured evidence. No user-impact data exists (there is no telemetry) to weight it.
- I did not verify any of the proposed remediations (for example whether the Vite 8 / Stockfish 19 upgrades are drop-in).
