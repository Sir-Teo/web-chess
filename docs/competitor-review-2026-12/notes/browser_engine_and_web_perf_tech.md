# Browser chess engines and web-performance technology (state as of 2026-12-05)

Scope: what a free, fully client-side React 19 + Vite chess app on GitHub Pages (custom domain) should know about in-browser Stockfish and other engines, cross-origin isolation, caching of large engine assets, neural-net engines (Lc0/Maia) in the browser, front-end performance (Core Web Vitals, INP), and offline/PWA behavior.

Method note: besides web sources, some numbers come from my own measurements on 2026-12-05. I read package file lists from unpkg/jsDelivr, downloaded the published .wasm/.nnue files and compressed them locally (`gzip -9`, Python `brotli` at quality 5 and 11), and inspected live HTTP response headers with curl. These are marked "(measured)". GitHub API access was blocked in this session, so GitHub content was read via raw.githubusercontent.com or web pages.

---

## 1. Stockfish in WASM today: builds, sizes, speed, strength trade-off, and what others serve

### Takeaway
The npm `stockfish` package (nmrugg) is now at **19.0.1 (2026-10-10)**. Stockfish 19 cut the "lite" WASM from **7.3 MB (SF 18 lite-single) to 1.85 MB** (−75%) and the full build from **113 MB to 99 MB**. The app's pinned 18.0.x is therefore one major version behind, and the lite flavor is about 4× bigger than it needs to be. Lichess now defaults to a **Stockfish 19 "1 MB" smallnet** build, offers the 94 MB full net as opt-in, and needs shared memory/threads for all current builds. By Lichess's own calibration the smallnet needs about **6.8× more nodes** to match the full net's strength.

### Cited Findings
**Release timeline and versions**
- npm `stockfish` (nmrugg stockfish.js) release dates: 17.1.0 on 2025-08-13; 18.0.0 to 18.0.5 on 2026-02-11/12; 18.0.6/18.0.7 on 2026-04-01; 18.0.8 on 2026-06-15; **19.0.0 on 2026-09-15; 19.0.1 on 2026-10-10** (latest). — [npm registry metadata](https://registry.npmjs.org/stockfish)
- The stockfish.js README says it is "currently updated to Stockfish 19". It was "written for Chess.com's in-browser engine and is maintained as a general purpose project", and package.json lists Chess.com as a contributor. — [nmrugg/stockfish.js README](https://github.com/nmrugg/stockfish.js); [npm package.json](https://registry.npmjs.org/stockfish/latest)
- **Stockfish 19** was released on 2026-09-05. It gains "up to 44 Elo" over SF 18 and introduces the new **SFNNv16** net architecture, which "removes redundant threat features to reduce binary size" and adds pawn-pair features. It **retires the secondary network introduced in 16.1**, trains with Quantization-Aware Training, and officially adds **WebAssembly targets**. — [Stockfish 19 blog](https://stockfishchess.org/blog/2026/stockfish-19/); [GitHub releases](https://github.com/official-stockfish/Stockfish/releases)
- **Stockfish 18** was released on 2026-01-31: up to +46 Elo vs SF 17, SFNNv10 architecture with "Threat Inputs", trained on over 100 billion positions of Lc0 evaluation data. — [GitHub releases](https://github.com/official-stockfish/Stockfish/releases)
- Lichess's stockfish-web lists a development build, "Stockfish dev-20261121-1c6f497a", as `sf_dev`. Lichess labels it "Stockfish 20 dev · 132MB" (net nn-bddd9d57eb87). — [lichess-org/stockfish-web README](https://github.com/lichess-org/stockfish-web); [lila engines.ts](https://github.com/lichess-org/lila/blob/master/ui/lib/src/ceval/engines/engines.ts)

**nmrugg stockfish.js flavors and exact file sizes (measured from the npm package file lists)**

| Flavor | SF 18.0.8 .wasm | SF 19.0.1 .wasm | Threads | Needs COOP/COEP |
|---|---|---|---|---|
| Full (multi-threaded) | 113,007,340 B | 99,076,105 B | yes | yes |
| Full single-threaded | 112,992,459 B | 99,169,054 B | no | no |
| Lite (multi-threaded) | 7,093,151 B | 1,697,617 B | yes | yes |
| Lite single-threaded | 7,295,411 B | 1,845,971 B | no | no |
| ASM.js (no wasm) | 10,508,771 B (.js) | 3,155,627 B (.js) | no | no |

- JS loader files are only 21–33 KB each. — [unpkg stockfish@19.0.1 file list](https://unpkg.com/stockfish@19.0.1/?meta); [unpkg stockfish@18.0.8 file list](https://unpkg.com/stockfish@18.0.8/?meta)
- The README rounds these as Full ≈94 MB, Lite ≈1.6 MB, Lite single ≈1.7 MB, ASM-JS ≈3 MB. It describes the lite engines as using "a much smaller neural network, so they are far smaller and quite a bit weaker". It recommends **lite single-threaded** for most projects because the full engine "is so large that it can be very slow to load". ASM-JS is "very slow and weak… Use it only as a last resort". — [stockfish.js README](https://github.com/nmrugg/stockfish.js)
- Credits name sscg13's "Stockfish 19 lite nets" (nn-61e7af4bb97d) for the SF 19 lite builds. — [stockfish.js README](https://github.com/nmrugg/stockfish.js)
- Platform floor: "all modern browsers… on supported systems (Windows 10+/macOS 11+/iOS 16+/Linux/Android)". Multi-threaded builds need `Cross-Origin-Opener-Policy: same-origin` plus `Cross-Origin-Embedder-Policy: require-corp`. On single-threaded builds `setoption name Threads` has no effect. — [stockfish.js README](https://github.com/nmrugg/stockfish.js)
- Build options: `--split=6` splits the WASM into several parts "which can help browsers and CDNs that are slow with very large files". Syzygy probing is **stripped from WASM builds by default** (`--keep-syzygy` adds it back). The build uses emscripten 6.0.9. — [stockfish.js README](https://github.com/nmrugg/stockfish.js)

**NNUE net sizes (measured, downloaded from data.stockfishchess.org)**
- nn-1a298aa575a0 (SF 19 main net): **98,511,183 B**. nn-61e7af4bb97d (SF 19 lite/"smallnet"): **1,166,381 B**. nn-37f18f62d772 (older small net): 3,519,630 B. — [tests.stockfishchess.org nn API](https://tests.stockfishchess.org/api/nn/nn-1a298aa575a0.nnue); [smallnet](https://tests.stockfishchess.org/api/nn/nn-61e7af4bb97d.nnue)

**lichess-org/stockfish-web (what Lichess actually serves)**
- `@lichess-org/stockfish-web` latest is 0.6.1 (2026-11-21). Version 0.6.0 came out on 2026-11-12 and 0.5.0 on 2026-09-05. Unpacked package size is 4.5 MB across 18 files. — [npm registry](https://registry.npmjs.org/@lichess-org%2fstockfish-web)
- Engine wasm files ship **without** embedded nets, which are fetched separately. Sizes: sf_19.wasm 587,123 B; sf_19_smallnet.wasm 516,667 B; sf_dev.wasm 677,211 B; fsf_14.wasm (Fairy-Stockfish) 731,417 B. Each has a `_relaxed-simd` variant (for example sf_19_relaxed-simd.wasm at 586,174 B). — [jsDelivr file list for 0.6.1](https://data.jsdelivr.com/v1/packages/npm/@lichess-org/stockfish-web@0.6.1?structure=flat)
- The README says the package "is optimized for the lichess.org website… It is not straight-forward to load and use. Check out nmrugg/stockfish.js for a simpler browser Stockfish." sf_19 uses nn-1a298aa575a0. sf_19_smallnet is "Stockfish 19 with sscg13/size-optimize-nnue" with nn-61e7af4bb97d. — [stockfish-web README](https://github.com/lichess-org/stockfish-web)
- Lichess engine list (lila `engines.ts`, current master), strongest first:
  - "Stockfish 20 dev · 132MB": minMem 2560.
  - "Stockfish 19 · 94MB": minMem 2560, nodeEfficiencyVsFishnet 1.0.
  - "Stockfish 19 · 1MB": **`preferred: true`**, minMem 1536, **nodeEfficiencyVsFishnet 0.146**.
  - Fairy-Stockfish 14 NNUE/HCE for variants; SF 14 NNUE (obsoleted); SF 11 HCE fallbacks.
  - All current builds `require: ['sharedMem', 'simd', 'dynamicImportFromWorker']`. Each has a relaxed-SIMD twin that requires `relaxedSimd`.
  - The code comment defines nodeEfficiencyVsFishnet as the inverse multiple of 1,000,000 nodes needed to reach 50/50 strength parity with fishnet at 1M nodes/move. It was measured with fastchess using "200 round binary searches" for "the 1MB smallnet using 1 thread and default hash".
  - Source: [lila ui/lib/src/ceval/engines/engines.ts](https://github.com/lichess-org/lila/blob/master/ui/lib/src/ceval/engines/engines.ts)
- History for comparison: for SF 13 (2021), Lichess said NNUE "will require a download of about 10 MB (20 MB uncompressed)". — [Lichess blog, Stockfish 13 NNUE](https://lichess.org/blog/YDOKRxQAACgAREB3/stockfish-13-nnue-on-lichess)

**Chesskit (open-source competitor)**
- Chesskit offers Stockfish 18, 18 Lite, 17.1, 17.1 Lite, 17, 17 Lite, 16.1, 16.1 Lite, 16 NNUE, 16 and 11. — [Chesskit src/types/enums.ts](https://github.com/GuillaumeSD/Chesskit/blob/main/src/types/enums.ts)
- It loads **single-threaded** builds only (`stockfish-18-lite-single.js` or `stockfish-18-single-<hash>.js`). It runs parallelism by spawning multiple engine workers (`setWorkersNb`). — [Chesskit stockfish18.ts](https://github.com/GuillaumeSD/Chesskit/blob/main/src/lib/engine/stockfish18.ts); [uciEngine.ts](https://github.com/GuillaumeSD/Chesskit/blob/main/src/lib/engine/uciEngine.ts)
- Chesskit's Next.js config uses static export (`output: "export"`) with `reactCompiler: true`. It sets `Cache-Control: public, max-age=31536000, immutable` for `/engines/*` only in non-production phases. — [Chesskit next.config.ts](https://github.com/GuillaumeSD/Chesskit/blob/main/next.config.ts)

**Speed: WASM vs native**
- A Stockfish dev-build commit (8e711c29, by anematode, adding a WebAssembly SIMD path, dev build dated 2026-06-09) reports single-threaded speedtest results:
  - WASM: **902,523 nps**
  - Native SSE4.1: **1,155,380 nps**
  - Native avx512icl: **1,676,184 nps**
  - In other words, WASM runs at about **78% of SSE4.1 and 54% of AVX-512 native**. These are the author's local runs on one machine.
  - Source: [nextchessmove dev build 20260609-1735](https://nextchessmove.com/dev-builds/sf14/8e711c29fe7d5d9b317de46ec5f0cd848e56fbaf)
- An older study (USENIX ;login: 2019, Jangda et al.) found SPEC CPU code compiled to WASM ran on average 1.55× slower in Chrome than native. — [USENIX ;login: Fall 2019](https://usenix.org/system/files/login/articles/login_fall19_03_jangda.pdf)
- An anecdotal Lichess forum report saw about 1 MN/s in the Lichess browser engine vs 600 kN/s locally, yet the browser took longer to reach depth 30. Commenters attributed this to the smaller net and the WASM build, which makes raw nps a misleading cross-build metric. — [feedbagel summary of Lichess thread](https://feedbagel.com/post/performance-discrepancy-analysis-lichess-browser-stockfish-vs-local-setup)

### Inferences
- **Highest-value, low-risk change:** upgrade `stockfish` 18.0.x → 19.0.1.
  - The lite single-threaded fallback shrinks from 7.30 MB to 1.85 MB raw (about 1.1–1.2 MB on the wire, see §3).
  - The lite multi-threaded build shrinks from 7.09 MB to 1.70 MB.
  - SF 19's main engine is also about 44 Elo stronger than SF 18.
- If the app's multi-threaded build is the **full** net (113 MB in SF 18), it sits above GitHub's 100 MiB per-file git push limit. That may explain why some hosts use split or hashed files (Chesskit's `-single-6563532` suffix). SF 19's 99.17 MB (94.6 MiB) is just under that limit.
- In SF 19 the full .wasm (99.17 MB) is roughly the 98.51 MB main net plus about 0.66 MB of code. Practically all of the download is net weights, consistent with the secondary net being retired.
- Lichess's 0.146 node-efficiency figure means smallnet analysis at depth/nodes N is roughly comparable to the full net at about 0.15·N nodes. For game review (blunder detection) the 1–2 MB nets are the right default, with the ~94–99 MB net as an opt-in "max strength" download. This mirrors both Lichess (smallnet preferred) and nmrugg's recommendation.
- Lichess decouples engine code (~0.5–0.7 MB wasm) from net files. One net can then be cached once and shared across engine versions or relaxed-SIMD variants, and code updates do not re-download nets. nmrugg embeds the net in the .wasm, so every engine update re-downloads the net.
- Multi-worker review with single-threaded engines (the app's and Chesskit's approach) duplicates the net in each worker's memory. With the full net that is about 100 MB+ per worker plus hash. Lichess gates the full net at minMem 2560 vs 1536 for the smallnet, so a worker count tied to `navigator.hardwareConcurrency` and memory is prudent.

### Gaps
- Which build chess.com currently serves (lite vs full, sizes) is not documented publicly. Only the "written for Chess.com" statement was found.
- No controlled multi-threaded WASM-vs-native nps benchmark, and no Elo-per-second comparison of SF 19 lite vs full in the browser, was found. Lichess's 0.146 node-efficiency is the best strength proxy.
- Exact SF 19 vs SF 18 lite-net Elo difference: not found.
- Relaxed-SIMD browser support matrix and its speed gain: not researched in depth (Lichess ships relaxed-SIMD variants, implying a measurable gain in Chromium).

---

## 2. Cross-origin isolation (SharedArrayBuffer, COEP credentialless, coi-serviceworker) and hosting alternatives

### Takeaway
SharedArrayBuffer under cross-origin isolation works in about 97% of browsers, including Safari/iOS 15.2+. COEP `credentialless` is still unsupported in Safari, iOS Safari and Firefox Android as of Safari 27.x, so iOS users get `require-corp` semantics at best. GitHub Pages still cannot send custom headers: the request has been open since 2022 and GitHub said "no ETA" in 2023. coi-serviceworker is unmaintained since 2023 and forces a reload on first visit. Cloudflare/Netlify/Vercel can set real headers. Cloudflare caps static files at 25 MiB, which rules out the 99 MB full build without splitting or moving it to R2.

### Cited Findings
- **SharedArrayBuffer** support: Chrome 68, Edge 79, Firefox 79, **Safari 15.2, iOS Safari 15.2**, Samsung 15.0; global usage **97.11%**. — [caniuse SharedArrayBuffer](https://caniuse.com/sharedarraybuffer)
- **COEP: credentialless** support: Chrome/Edge 96+, Firefox 119+, Samsung Internet 17+, Chrome Android supported. **Safari (through 27.3) and Safari iOS (through 27.2): not supported**, and Firefox Android is not supported. Global usage **79.63%**. — [caniuse COEP credentialless](https://caniuse.com/mdn-http_headers_cross-origin-embedder-policy_credentialless)
- WebKit's tracking bug 230550 for credentialless remains open. A commenter notes that without it developers must choose between SharedArrayBuffer/pthreads and core site functions. — [WebKit bug 230550](https://bugs.webkit.org/show_bug.cgi?id=230550)
- **coi-serviceworker** behavior and rules:
  - It "will reload the page on the user's first load" to add COOP/COEP via a service worker.
  - It must be a separate file, cannot be bundled, and cannot be loaded from a CDN.
  - It needs HTTPS or localhost.
  - Options: `coepCredentialless` (default true) and `coepDegrade` (retry with `require-corp` if credentialless fails), plus `shouldRegister`, `shouldDeregister`, and `doReload` (to prompt instead of auto-reloading).
  - Source: [coi-serviceworker README](https://github.com/gzuidhof/coi-serviceworker)
- coi-serviceworker's last npm release is **0.1.7 (2023-07-09)**. — [npm registry](https://registry.npmjs.org/coi-serviceworker)
- Open coi-serviceworker issues include:
  - #14 "Code runs twice on first load: 'flash of non-COI code'" (2023)
  - #31 "First run OK, second run fails, from third one on is fine: Chrome/ium only" (2024)
  - #32 "Usable with PWA mode?" (2025)
  - Source: [coi-serviceworker issues](https://github.com/gzuidhof/coi-serviceworker/issues)
- **GitHub Pages custom headers:** community discussion #13309, "Allow setting COOP and COEP headers in Github Pages":
  - Opened 2022-03-23 with about 110 upvotes.
  - GitHub staff replied on 2023-07-10 that GitHub would support custom headers but gave **no ETA**.
  - Comments continue through **2026-10-25** ("+1 need this as well") with no sign it shipped.
  - Users report service-worker shims failing in some cases (Aug 2025: "hacky workaround no longer works"; a Firefox failure with coi-serviceworker). They recommend Netlify `_headers` or S3+CloudFront.
  - Source: [GitHub community discussion #13309](https://github.com/orgs/community/discussions/13309)
  - See also: [#54257 HTTP headers on Pages](https://github.com/orgs/community/discussions/54257)
- **Lichess sends real headers.** lichess.org/analysis responses carry `cross-origin-opener-policy: same-origin`, `cross-origin-embedder-policy: require-corp` and `cross-origin-resource-policy: same-origin` (measured 2026-12-05; the scripted request got a 403 bot page, but the headers were present). — [lichess.org/analysis](https://lichess.org/analysis)
- **Cloudflare Workers static assets / Pages** (Pages is being folded into Workers):
  - `_headers` supports up to 100 rules, 2,000 characters per line. It does not apply to responses generated by Worker code.
  - The **individual static asset limit is 25 MiB** on Free and Paid plans, for Workers and Pages alike.
  - The file count is 20,000 per version on Free and 100,000 on Paid (raised 2025-09-02; the 25 MiB cap stayed).
  - Sources: [Cloudflare Workers headers docs](https://developers.cloudflare.com/workers/static-assets/headers/); [Workers limits](https://developers.cloudflare.com/workers/platform/limits); [Pages limits](https://developers.cloudflare.com/pages/platform/limits/); [changelog 2025-09-02](https://developers.cloudflare.com/changelog/2025-09-02-increased-static-asset-limits/)
- Vercel documents setting up cross-origin isolation via its header configuration. — [Vercel docs: cross-origin isolation](https://vercel.com/docs/cdn-security/cross-origin-isolation)
- web.dev: with COEP every subresource must be served with CORP or CORS headers. — [web.dev COOP/COEP](https://web.dev/articles/coop-coep)
- Safari service-worker caveats seen in WebKit/Apple reports:
  - Service workers can be killed under memory pressure.
  - A WebKit bug (322883) covers a sw.js that adds COOP/COEP to every response, as coi-serviceworker does. It concerns module workers; per the bug, a coworker could not reproduce it on Safari 27.3.
  - Sources: [WebKit bug 322883](https://bugs.webkit.org/show_bug.cgi?id=322883); [Apple dev forum thread on SW killed under memory pressure](https://developer.apple.com/forums/thread/735307)

### Inferences
- On iOS Safari (no credentialless), coi-serviceworker in "degrade" mode falls back to `require-corp`. Any cross-origin `<img>`, font or script without CORP/CORS will then be blocked. `fetch()` calls to Lichess APIs (cloud-eval, tablebase, explorer) are CORS requests and should be unaffected, but third-party images, avatars, analytics and embeds are at risk.
- The first-visit reload (plus issue #14's "code runs twice") costs a full extra navigation on the very first load. It also interacts badly with a hand-written offline SW, since only one SW can control a scope. Merging the COOP/COEP header injection into the app's own SW is cleaner than running coi-serviceworker separately. Gating it with `shouldRegister` so it runs only when the user actually requests multi-threaded analysis avoids the reload for most visitors.
- Moving to Cloudflare (Workers static assets with `_headers`) gives real COOP/COEP with no reload. It works if the app ships only lite engines (1.7–1.85 MB) or loads ≤25 MiB chunks: split full builds via `--split`, or host the full net on R2/another CDN that sends CORP/CORS. Netlify `_headers` and Vercel `headers` are alternatives. Their per-file limits were not verified here (see Gaps).
- If moving off GitHub Pages is not acceptable, the realistic plan is to keep single-threaded engines as the default (no COI needed) and treat threads as an opt-in enhancement. That is Chesskit's approach.

### Gaps
- No authoritative source found on whether coi-serviceworker currently works reliably on iOS Safari 26/27, or in Firefox private browsing (where service workers have historically been unavailable).
- Netlify and Vercel per-file size limits for static assets were not verified.
- No sign of any 2026 GitHub Pages announcement on custom headers. Absence was confirmed only via the community thread.

---

## 3. Caching and delivering large engine/NNUE assets

### Takeaway
GitHub Pages serves `.wasm` **gzip-compressed (never Brotli)** with `Cache-Control: max-age=600` and weak ETags. Engine **code** compresses ~65–70%, but **NNUE weights compress only ~18–21%**, so a 99 MB full net is still about 77–79 MB on the wire. Durable caching therefore has to come from the app: a service worker cache-first strategy keyed by content-hashed URLs (Cache API), with `persist()` requested. V8 caches compiled WASM only for `compileStreaming`/`instantiateStreaming` on modules ≥128 kB.

### Cited Findings
- **GitHub Pages response headers (measured 2026-12-05)** for `application/wasm` on github.io (kripken.github.io/sql.js `sql-wasm.wasm`; webassembly.github.io/wabt `libwabt.wasm`):
  - `content-encoding: gzip` even when `Accept-Encoding: br, gzip` was sent.
  - `cache-control: max-age=600`.
  - Weak ETag and last-modified are present.
  - The same holds for a custom-domain Pages site behind Cloudflare (sql.js.org: gzip, max-age=600, `x-github-request-id`).
  - Sources: [kripken.github.io sql-wasm.wasm](https://kripken.github.io/sql.js/dist/sql-wasm.wasm); [webassembly.github.io libwabt.wasm](https://webassembly.github.io/wabt/demo/libwabt.wasm); [sql.js.org sql-wasm.wasm](https://sql.js.org/dist/sql-wasm.wasm)
- **Compression of engine assets (measured)**, raw → gzip -9 → brotli:
  - SF 19 lite-single .wasm: 1,845,971 → 1,201,579 (65%) → 1,148,651 (q5) / **1,105,642 (q11, 60%)**
  - Lichess sf_19_smallnet.wasm (code only, no net): 516,667 → 192,920 (37%) → 151,607 (q11, 29%)
  - SF 19 full-single .wasm: 99,169,054 → 79,167,107 (79.8%) → 77,712,620 (q5, 78.4%)
  - SF 19 main net nn-1a298aa575a0.nnue: 98,511,183 → 78,867,948 (80.1%) → 77,439,357 (q5, 78.6%)
  - SF 19 smallnet nn-61e7af4bb97d.nnue: 1,166,381 → 975,253 (83.6%) → 953,011 (q5, 81.7%)
  - Sources: files from [unpkg stockfish@19.0.1](https://unpkg.com/stockfish@19.0.1/?meta), [unpkg @lichess-org/stockfish-web@0.6.1](https://unpkg.com/@lichess-org/stockfish-web@0.6.1/sf_19_smallnet.wasm), [data.stockfishchess.org nets](https://tests.stockfishchess.org/api/nn/nn-1a298aa575a0.nnue)
- **V8 WASM code caching** (v8.dev, 2019-06-17):
  - Only `compileStreaming`/`instantiateStreaming` are cached.
  - The module must be **≥128 kB**.
  - Code is written only after TurboFan finishes.
  - Entries are keyed by URL (any URL change means a recompile) and invalidated when the resource returns 200 instead of 304, or when V8 updates ("at least every six weeks").
  - Compiled WASM in the code cache is limited to about **150 MB**, and compiled modules are often 5–7× the .wasm size.
  - It works in workers and service workers.
  - TurboFan can take "30 seconds to a minute or more" on large modules.
  - Source: [V8 blog: WebAssembly code caching](https://v8.dev/blog/wasm-code-caching)
- **Storage quotas.** Chrome: up to 80% of disk total and 60% per origin; Incognito ~5%. Firefox: up to 50% of free disk, 2 GB per eTLD+1 group (best-effort). Safari: the older behavior was ~1 GB with 200 MB prompts and a 7-day cap on script-writable storage without user interaction (since 13.1); home-screen PWAs are exempt. web.dev recommends the Cache Storage API for network resources the app needs, **OPFS "for file-based content"** and IndexedDB for other data. — [web.dev Storage for the web](https://web.dev/articles/storage-for-the-web)
- **Safari 17+ storage policy** (WebKit, 2023-08-10):
  - Origin quota is up to **60% of total disk** for browser apps (15% for other apps); overall up to 80% (20%).
  - Cross-origin frames get about 10% of the main frame's origin quota.
  - Home Screen web apps get the same quotas as the browser.
  - Eviction is per-origin LRU under quota or storage pressure, or after inactivity tied to ITP. Persistent-mode origins may be excluded.
  - `navigator.storage.persist()` is granted by heuristics, such as being opened as a Home Screen web app.
  - It covers localStorage, Cache API, IndexedDB, Service Worker and File System. HTTP cache and cookies are not quota-bound.
  - Source: [WebKit: Updates to Storage Policy](https://webkit.org/blog/14403/updates-to-storage-policy/)
- GitHub Pages limits: published site **≤1 GB**; **soft 100 GB/month bandwidth**; soft 10 builds/hour (not for custom Actions workflows); 10-minute deploy timeout. No per-file limit is stated on the page. — [GitHub Pages limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits)

### Inferences
- With `max-age=600`, any visit more than 10 minutes after the last one revalidates every engine file (one conditional request each, usually a 304). A cache-first SW (Cache API) with immutable, content-hashed filenames removes those round trips and works offline. Vite already hashes bundled assets; engine files copied from `node_modules` should be renamed with a hash or version too.
- Bandwidth: a single full-net download is about 79 MB gzip. The 100 GB/month soft cap equals only about 1,260 full-engine first loads per month, versus about 83,000 lite (1.2 MB) loads. Default to lite and gate full downloads behind an explicit user action. Optionally fetch large nets from a CDN (jsDelivr/unpkg serve npm files, subject to jsDelivr's 150 MB package limit, which `stockfish@19.0.1` already exceeds per its API error) or from Lichess-style separate net files.
- Because NNUE weights barely compress, converting assets to Brotli saves little for full nets (~2%). Brotli matters for JS/CSS and engine code, which GitHub Pages cannot provide. A Cloudflare front end can.
- `WebAssembly.compileStreaming(fetch(url))` (or emscripten's default `instantiateStreaming`) requires the correct `application/wasm` MIME type, which GitHub Pages sends. Serving the wasm from Cache API responses in a SW keeps the request streaming-eligible. Cache API responses should retain the original response headers (content-type).
- For the full net, the .wasm is 99 MB, but almost all of that is data segments, not code. Whether V8's ~150 MB compiled-code cache limit is hit is unclear (see Gaps).

### Gaps
- Whether GitHub Pages gzips very large (~100 MB) files, or files served as `application/octet-stream` (.nnue), was not tested.
- No benchmark found comparing Cache API vs OPFS vs IndexedDB read throughput for 100 MB blobs in 2026 browsers.
- No source found on whether V8 code caching applies to SF's 99 MB data-heavy module, or on Safari/Firefox equivalents of WASM code caching.

---

## 4. Beyond Stockfish: Lc0/Maia networks, ONNX Runtime Web, WebGPU and WebNN

### Takeaway
WebGPU has shipped in all four major engines: Chrome/Edge 113+, Chrome Android 121+, Firefox 141 on Windows and 145 on Apple-silicon macOS, and Safari 26 on macOS/iOS. That makes Maia/Lc0 inference via ONNX Runtime Web (WebGPU with WASM fallback) viable for a client-side app in 2026. Maia-2 is about 23M parameters (~90–100 MB fp32, ~46 MB fp16). WebNN is still only in origin/developer trials.

### Cited Findings
- **WebGPU availability** (web.dev, 2025-11-25):
  - Chrome/Edge 113 on Windows (D3D12), macOS and ChromeOS.
  - Chrome Android 121 on Android 12+ with Qualcomm/ARM GPUs.
  - **Firefox 141 on Windows** and **Firefox 145 on ARM64 macOS (Tahoe 26)**. Linux, Android and Intel Macs are in progress.
  - **Safari 26** on macOS, iOS, iPadOS and visionOS.
  - Source: [web.dev: WebGPU is now supported in major browsers](https://web.dev/blog/webgpu-supported-major-browsers); [WebKit: Safari 26.0 features](https://webkit.org/blog/17333/webkit-features-in-safari-26-0/)
- **WebNN:**
  - Chrome 146 started an origin trial (beta, Feb 2026) that was paused and re-enabled because of release-blocking issues. Android was excluded from the trial.
  - Edge's WebNN origin trial expired on 2026-08-11.
  - The W3C published an updated Candidate Recommendation Snapshot on 2026-01-22.
  - At TPAC in Oct 2026 the WG reported Chrome/Edge developer trials and ongoing Firefox work. It is not shipped stable anywhere.
  - Sources: [Chrome 146 beta blog](https://developer.chrome.com/blog/chrome-146-beta); [blink-dev Intent to Experiment: WebNN](https://groups.google.com/a/chromium.org/g/blink-dev/c/5CWKSChYo98); [blink-dev: Android excluded](https://mid.mail-archive.com/blink-dev@chromium.org/msg15857.html); [Edge OT page](https://developer.microsoft.com/microsoft-edge/origin-trials/trials/19857284-cf52-484b-8b09-8ca50ac9dccb); [W3C WebML WG minutes 2026-10-26](https://www.w3.org/2026/10/26-webmachinelearning-minutes.html)
- **ONNX Runtime Web WebGPU speedups:** Microsoft (2024-02-29) reported the Segment Anything encoder at **19×** and the decoder at **3.8×** faster on WebGPU vs WASM (RTX 3060 + Core i9). Community MiniLM embedding benchmarks report 4.6×–41× (user-submitted, varying batch sizes). — [Microsoft Open Source blog](https://opensource.microsoft.com/blog/2024/02/29/onnx-runtime-web-unleashes-generative-ai-in-the-browser-using-webgpu/); [Xenova WebGPU embedding benchmark discussions](https://huggingface.co/spaces/Xenova/webgpu-embedding-benchmark/discussions/93)
- Academic measurement (2024): in-browser DL inference showed an average **16.9×** latency gap vs native. — [arXiv 2402.05981, "Anatomizing Deep Learning Inference in Web Browsers"](https://arxiv.org/pdf/2402.05981v2.pdf)
- **Maia-2 / Maia-3 model sizes:**
  - A Lichess blog author reports the Maia frontend uses a single ONNX file, `maia_rapid.onnx`, "less than 100 MB", run with ONNX Runtime Web. — [Lichess blog: Integrating Maia2](https://lichess.org/@/HollowLeaf/blog/integrating-maia2-the-human-like-chess-engine-into-my-chess-application/zi3EhDn5) (page returned 403 to direct fetch; content via search snippet)
  - A Hugging Face mirror lists Maia-2 Rapid at **23.3M params (F32)**, about 93 MB by arithmetic. — [HF shermansiu/maia2-rapid](https://huggingface.co/shermansiu/maia2-rapid)
  - Community Maia-3 ONNX exports: 23M at **45.8 MB fp16 / 91.0 MB fp32**; 79M at about 156 MB fp16. Exports for older ONNX opsets exist for ORT-Web compatibility. — [HF bqrio/maia3-onnx](https://huggingface.co/bqrio/maia3-onnx); [HF cstr/maia-chess-onnx-opset15](https://huggingface.co/cstr/maia-chess-onnx-opset15)
  - The original per-rating Maia-1 nets are small, e.g. `maia-1200.onnx` and `maia-1100.onnx` at about 3.5 MB. — [HF lczerolens backends-demo onnx-models](https://huggingface.co/spaces/lczerolens/backends-demo/tree/main/demo/onnx-models)
  - Official repo: [CSSLab/maia2](https://github.com/CSSLab/maia2)
- **Lc0 in the browser:** "play-lc0" is a fully client-side app running Lc0 nets via ONNX Runtime Web, using WebGPU with WASM fallback. Nets are converted with `leela2onnx` and optionally quantized to FP16. Older ports used TensorFlow.js (lc0-js). — [play-lc0](https://thorin-prep.pages.dev/projects/play-lc0); [lc0-js](https://github.com/frpays/lc0-js)
- ONNX Runtime Web publishes guidance for working with large models in the browser. — [ORT docs: Working with Large Models](https://onnxruntime.ai/docs/tutorials/web/large-models.html)

### Inferences
- A "human-like move / likely mistake" feature using Maia is feasible fully client-side:
  - Maia-1 nets (~3.5 MB each) are cheap.
  - Maia-2/3 23M fp16 (~46 MB) is a reasonable opt-in download, cached like the full NNUE.
  - Use WebGPU when `navigator.gpu` exists and the WASM EP otherwise. The ORT WASM EP is itself multi-threaded only under cross-origin isolation.
- Do not plan on WebNN in 2026. WebGPU plus a WASM fallback is the portable path.
- Lc0-strength analysis in the browser remains niche: even small nets need GPU, and Stockfish smallnet already exceeds human strength. Maia's value is the human-likeness signal rather than playing strength.

### Gaps
- No measured per-position latency for Maia-2 or Lc0 nets on WebGPU vs WASM in browsers was found.
- Lc0 network ONNX file sizes for typical browser-friendly nets (e.g. T1-256) were not confirmed.
- WebGPU on Firefox Android, Linux and Intel Macs in late 2026: no update found after the Nov 2025 web.dev post.

---

## 5. Front-end performance practices for app-like SPAs (CWV, INP, React Compiler, bundles)

### Takeaway
The Core Web Vitals "good" thresholds are unchanged: LCP ≤2.5 s, INP ≤200 ms, CLS ≤0.1, at the 75th percentile. For a chess analysis SPA the main INP risk is main-thread work from high-frequency engine `info` lines re-rendering large React trees. React Compiler 1.0 is stable (Oct 2025) and usable with Vite 8. `scheduler.yield()` exists in Chromium (129+) and Firefox (142+) but not Safari, so a `setTimeout` fallback is required.

### Cited Findings
- Core Web Vitals "good" thresholds: LCP ≤2.5 s, INP ≤200 ms, CLS ≤0.1, measured at the 75th percentile of page loads. INP replaced FID as a Core Web Vital in March 2024. — [web.dev: Web Vitals](https://web.dev/articles/vitals)
- web.dev announced that "LCP and INP are now Baseline Newly available", meaning cross-browser measurability. Details were not fetched. — [web.dev blog](https://web.dev/blog/lcp-and-inp-are-now-baseline-newly-available)
- `scheduler.yield()`: Chrome/Edge 129+, **Firefox 142+ (Aug 2025)**, **Safari not supported (through 27; TP unknown)**. MDN recommends feature detection with a `setTimeout` fallback. — [caniuse scheduler.yield](https://caniuse.com/mdn-api_scheduler_yield); [Chrome blog: Use scheduler.yield()](https://developer.chrome.com/blog/use-scheduler-yield); [MDN scheduler.yield](https://developer.mozilla.org/docs/Web/API/scheduler/yield)
- **React Compiler**:
  - v1.0 stable released on **2025-10-07**.
  - With Vite 8, `@vitejs/plugin-react` v6 dropped Babel in favor of Oxc. The compiler is wired via `@rolldown/plugin-babel` or the Oxc integration in plugin-react 6.1 (Oxc blog, 2026-08-18).
  - An Aug 2026 snapshot lists babel-plugin-react-compiler 1.0.0 with Vite 8.2.x.
  - Sources: [React blog: React Compiler v1.0](https://react.dev/blog/2025/10/07/react-compiler-1); [Oxc: React Compiler support](https://oxc.rs/blog/2026-08-18-react-compiler-support); [recca0120: React Compiler 1.0 + Vite 8](https://recca0120.github.io/en/2026/04/14/react-compiler-vite-v6/); [VoidZero: What's new Aug 2026](https://voidzero.dev/posts/whats-new-aug-2026)
- Chesskit (a direct competitor) ships with `reactCompiler: true`. — [Chesskit next.config.ts](https://github.com/GuillaumeSD/Chesskit/blob/main/next.config.ts)

### Inferences
These follow from the mechanisms above; no chess-specific benchmark was found.
- **Engine output:**
  - Stockfish emits many `info` lines per second (one per depth/PV update per MultiPV line).
  - Parse them in the worker or a lightweight handler. Store the latest state in a ref or external store, and commit to React at most every ~100–250 ms or once per animation frame.
  - Mark eval-bar, PV-list and graph updates as `startTransition`/`useDeferredValue` so clicks and drags on the board stay urgent.
- **Board and history rendering:**
  - Keep the board subtree isolated from engine-state subscriptions (selector-based store or React Compiler memoization). An analysis update should not re-render the 64-square board or the move list.
  - Canvas (or a single SVG layer) for arrows and highlights reduces DOM churn.
- **Parallel game review:** posting progress per position from N workers can flood the main thread. Batch progress messages and yield between processing chunks (`scheduler.yield` where available, `setTimeout(0)` on Safari).
- **Code splitting:** lazy-load rarely used dialogs (settings, import/export, PGN editors), the engine-selection UI, and any Maia/ORT code (ORT-Web's WASM alone is multi-MB). Keep the initial JS budget small enough that LCP (likely the board) is not blocked. Engine wasm should load after first paint from a worker and never block LCP.
- React Compiler is a low-effort way to cut needless re-renders in a large React 19 tree. It is stable and already used by Chesskit.

### Gaps
- No documented page weights or CWV field data for lichess.org/analysis or chess.com/analysis. Lichess blocked scripted fetches (HTTP 403), and CrUX/HTTP Archive data for those URLs was not retrieved.
- No published measurements of INP impact from engine-info update frequency in chess UIs.
- Current React docs guidance on `useDeferredValue`/transitions was not re-fetched. The recommendations above are standard practice, not sourced numbers.

---

## 6. Offline/PWA best practice in 2026 (install, iOS limits, persistence, quotas)

### Takeaway
iOS 26 Safari now opens **any** site added to the Home Screen as a web app by default. There is still no `beforeinstallprompt` on Safari, so install education must be manual UI. Safari storage for browser apps and Home Screen apps is generous (up to 60% of disk per origin since Safari 17), but best-effort: `persist()` is granted heuristically, notably to Home Screen web apps. Non-installed sites remain subject to inactivity-based eviction (historically 7 days without interaction).

### Cited Findings
- iOS/iPadOS 26: when adding a website to the Home Screen it opens as a web app by default, even if the site has no manifest. Users can toggle "Open as Web App" off. — [heise: iOS 26 changed web app behaviour](https://heise.de/-10749652); [WebKit: Safari 26.0 features](https://webkit.org/blog/17333/webkit-features-in-safari-26-0/); [MacRumors how-to](https://www.macrumors.com/how-to/save-safari-bookmark-web-app-iphone-home-screen/)
- Safari has no automatic install prompt or `beforeinstallprompt` event. Developers are still requesting it on the Apple forums in 2025/2026. — [Apple Developer Forums thread 807603](https://developer.apple.com/forums/thread/807603); [MobiLoud PWA on iOS](https://www.mobiloud.com/blog/progressive-web-apps-ios)
- Web Push for Home Screen web apps has been available since iOS 16.4. A site in a normal Safari tab cannot send push; it must be added to the Home Screen. — [MagicBell iOS PWA limitations guide](https://www.magicbell.com/blog/pwa-ios-limitations-safari-support-complete-guide)
- Safari 17+ quotas, LRU eviction and the `persist()` heuristic: see §3. — [WebKit: Updates to Storage Policy](https://webkit.org/blog/14403/updates-to-storage-policy/)
- The 7-day cap on script-writable storage (IndexedDB, SW registrations, Cache API) without user interaction applies since Safari 13.1/iOS 13.4. Installed Home Screen PWAs are exempt. An installed PWA on iOS has its own storage container. — [web.dev Storage for the web](https://web.dev/articles/storage-for-the-web)
- coi-serviceworker has an open question about "PWA mode" compatibility (#32). — [coi-serviceworker issues](https://github.com/gzuidhof/coi-serviceworker/issues)

### Inferences
- **Request persistence at the right moment:** call `navigator.storage.persist()` when the user downloads a large engine/net or installs the app, and check `navigator.storage.estimate()` before fetching 80–100 MB nets. On iOS, nudge users to "Add to Home Screen" to gain the eviction exemption and a higher chance of `persist()` being granted.
- **iOS install is a separate storage container:** cached engines in Safari-tab storage do not carry over to the installed app. Expect a second download after install, and prefer lite nets on iOS.
- **Offline service worker:**
  - Precache the app shell and the lite engine.
  - Runtime-cache optional large nets on explicit user opt-in.
  - Version caches by content hash.
  - Since a single SW controls the scope, fold COOP/COEP header injection into it rather than running coi-serviceworker alongside a hand-written offline SW.
- Lichess network APIs (cloud eval, tablebase, explorer) are inherently online. Offline mode should degrade to the local engine and hide or mark those panels.

### Gaps
- No authoritative per-browser rules for when Chrome and Firefox grant `navigator.storage.persist()` were fetched in this session (Chrome is commonly described as engagement/install-based and Firefox as prompting, but this is unverified here).
- No confirmed list of new Home Screen web-app features in iOS 27 (Sept 2026). A single secondary source claims none.
- Current Safari behavior for very large Cache API entries (~100 MB) on iOS, such as quota prompts or failures, was not verified.
