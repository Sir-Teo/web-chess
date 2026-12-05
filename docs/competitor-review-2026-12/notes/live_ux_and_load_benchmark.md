# Live UX and real-world load benchmark: Web Chess (teozeng.dev/web-chess) vs competitor web apps

All numbers below come from headless Chromium sessions run on 2026-12-05 between 20:08 and 20:50 UTC. Screenshots are in `research_notes/Web Chess competitor and UX review/screenshots/` (written below as `screenshots/<file>`). Scripts and raw JSON are in the scratchpad at `/tmp/claude-0/s/686937991952/scratchpad/live-ux/` (`measure.js`, `shaper.js`, `flows.js`, `review-time.js`, `comp-review.js`, `axe-comp.js`, raw runs in `results.jsonl`). The scratchpad can be cleared, so the numbers that matter are copied into these notes. "Measured" citations point at the live URL that was measured.

## How the measurements were taken, and how far they can be trusted

### Takeaway
Each site got two cold-cache runs per profile in a fresh browser: desktop at 1440x900 unthrottled, and mobile as a Pixel 7 on emulated Fast 4G with 4x CPU throttling. The network shaping was done at the TCP level, so it also covers service-worker and Web Worker traffic. The numbers are fine for comparing sites in this one harness. They are not field data.

### Cited Findings
- Browser: the preinstalled Playwright 1.63.0 with Chromium 158.0.8127.88, headless. The container has 4 vCPUs and 16 GB RAM. All traffic goes through the container's HTTPS agent proxy, a TLS-intercepting proxy on 127.0.0.1. — [Measured harness](https://teozeng.dev/web-chess/)
- Desktop profile: 1440x900, a normal Chrome 158 Linux user agent, no throttling. Mobile profile: Playwright's `Pixel 7` descriptor (412x839 viewport, DPR 2.625, Android UA, touch) plus CDP `Emulation.setCPUThrottlingRate` at 4x. Every run started a new browser process and context, so the HTTP cache, service workers and connection pools were all cold. — [Measured harness](https://teozeng.dev/web-chess/)
- How "Fast 4G" was applied: CDP `Network.emulateNetworkConditions` set on the page session does not reach requests made by a service worker, and Web Chess loads its 5.4 MB engine through its service worker. So I put a Node TCP relay (`shaper.js`) in front of the agent proxy instead. It is netem-like: one shared 9 Mbps downlink and 1.5 Mbps uplink, plus 75 ms of one-way delay in each direction, which adds 150 ms RTT on top of the path's own latency. Check: the 5.68 MB (gzip) `stockfish-18-lite-single.wasm` took 5.6 s through the shaped relay (about 8.1 Mbps effective) and 0.14 s unshaped. A small request on a fresh connection took 543 ms shaped vs 73 ms unshaped. Desktop runs went through the same relay with shaping off, so the "wire" byte counts mean the same thing in both profiles. — [Measured](https://teozeng.dev/web-chess/engine/stockfish-18-lite-single.wasm)
- Metrics:
  - TTFB, FCP and LCP come from each document's own Navigation Timing, `paint` and `largest-contentful-paint` entries. They are reported per document, because Web Chess reloads itself.
  - "Board visible" is an in-page 50 ms poll for a rendered 64-square board. The selector is per site: `[data-square]` for react-chessboard and cm-chessboard, `.board-cell` plus loaded piece images for Chess Compass, `cg-board piece` for Lichess. Its timestamp is milliseconds from the start of the first navigation.
  - "First eval" is an in-page poll for that site's evaluation text.
  - Bytes were counted two ways: per request (Playwright `request.sizes()`, with service-worker network events turned on and responses served by the service worker excluded to avoid double counting) and as total bytes down at the relay ("wire", TLS overhead included).
  — [Measured harness](https://teozeng.dev/web-chess/)
- Limits:
  - This is headless Chromium in a cloud data centre, with a TLS-intercepting proxy in the path, so the baseline TTFB of 190–700 ms on desktop includes the proxy.
  - Two runs per cell is enough to spot gross differences, not small ones.
  - CPU throttling appears not to reach the Stockfish Web Worker. A full review took 5.9–9.5 s unthrottled and 6.0–6.2 s at 4x CPU, so engine timings in the "mobile" profile overstate a real phone's engine speed.
  - Chessigma runs its engine in a `blob:` worker whose fetches the per-request accounting did not see. Its wire total is about 1.2 MB above its per-request total.
  — [Measured](https://www.chessigma.com/tools/analysis)
- Interruptions: another researcher ran `pkill -f chrome-headless-shell` partway through. Two passes were hit:
  - Chessigma mobile run 2 ended with "Target page, context or browser has been closed" after only 60 of about 210 requests. I discarded it and re-ran it as run "2b".
  - The first desktop pass of the Web Chess review-timing script also died ("Target page … closed"). I re-ran it.
  - The mobile and mobile-4x review passes had finished normally; I re-ran both once more to confirm, and the results matched (5.9/9.5 s and 6.2/6.0 s).
  - All other 23 matrix runs finished normally, with populated final-state data.
  — [Measured](https://www.chessigma.com/tools/analysis)
- An attribution bug in my first two Web Chess runs: during a reload the outgoing document can still paint while the next navigation is in flight, and my code credited those board paints to the wrong document. I fixed the attribution (keyed on each document's `timeOrigin`) and re-measured both profiles as run 3. Web Chess figures for the final board come from run 3, cross-checked against the final document's LCP in runs 1 and 2. — [Measured](https://teozeng.dev/web-chess/)

### Inferences
- The relay adds latency per packet, not per request, which is closer to real radio links than DevTools' per-request latency. It also shapes service-worker and worker traffic, which page-level CDP throttling would have missed for Web Chess's engine download.
- Because the 4x CPU setting did not reach the engine worker, a real mid-range phone will probably be slower than the "mobile" numbers here for the engine and review steps, more so than for page load.

### Gaps
- No real devices, no Safari or WebKit and no Firefox runs. iOS Safari behaviour (service worker, `SharedArrayBuffer`, memory limits) was not tested.
- With n=2, no variance statistics. WintrChess TTFB swung 0.7–8.6 s between runs, which is outside what n=2 can characterise.

## Load performance on desktop (1440x900, unthrottled, cold)

### Takeaway
Web Chess paints its boot skeleton fastest of the group (FCP about 0.5 s). Its first-load payload before the engine is very small: about 327 KB on the wire, no ads or analytics. But a first visit loads the document three times because of the service-worker isolation reload. The board is drawn three times and becomes final and interactive at about 1.2 s. The 5.4 MB engine is only fetched when analysis starts.

### Cited Findings
Desktop results, two runs per site. Times are ms from navigation start, wire sizes in KB.

| Site (URL measured) | TTFB | FCP | LCP | Board visible | CLS | Requests (third-party) | Wire total | Engine payload | First eval |
|---|---|---|---|---|---|---|---|---|---|
| Web Chess | 306–405 | 492–600 (boot skeleton) | 492–600 doc 1; final doc 1235–1337 | 857 doc 1 → 1011 doc 2 → **1208 final** (run 3) | ≤0.022 | 26–27 network + 11 served by the SW (1 to lichess.org) | 327 before analysis; 5835 after | 5463 KB wasm, via the SW, on demand | cloud +0.2 about 0.6 s after tapping "Analysis board"; local engine line at 0.65–1.7 s after the tap |
| Chesskit (chesskit.org) | 450–614 | 1000–1308 | 1080–1420 | 1022–1335 | **0.55** | 47 (9) | 6547–6555 | 5395 KB `stockfish-18-lite-single.wasm`, loaded on start | +0.19 at 1723–2142 (automatic) |
| WintrChess (wintrchess.com → /analysis) | 718 / **6467** | 2728 / 10448 | 2764 / 10448 | 2781 / 10462 | 0.04–0.08 | 63 (42: AdSense, Funding Choices, DoubleClick, GA, Google Fonts) | 2249–2303 | none on load (engine runs only for a review) | n/a |
| Chessigma (/tools/analysis) | 358–550 | 1140–1380 | 3492–3912 (IMG) | 2427–2813 | 0.02 | about 209 (cdn.chessigma.dev plus Facebook, GA, Ahrefs, PostHog) | 4245–4247 | not visible per request (blob worker) | "Best move for White: d4 +0.4" at 1157 (run 2; run 1 missed because of a regex bug) |
| Chess Compass (chesscompass.com) | 185–457 | 568–1080 | 996–1624 | 946–1573 | 0 | 65 (14: Clarity, GA, Bing, Sentry, Cloudflare) | 1623–1624 | 161 KB Stockfish 11 wasm | "0.5 Depth 5–7" at 1526–2353 (automatic) |
| Lichess (lichess.org/analysis) | 190–317 | 535–641 | 1512–1646 | 1497–1631 | 0 | 101–102 (0) | 1027 before the engine toggle; 2148 after | 910 KB NNUE + 166 KB `sf_19_smallnet` wasm when the local engine is switched on | +0.2 about 0.19 s after the toggle |
| Chess.com (/analysis) | 532 | 820 | 820 | **blocked** | – | 15 | 2434 (challenge page) | – | – |

- Sources for the table: [Web Chess](https://teozeng.dev/web-chess/), [Chesskit](https://chesskit.org/), [WintrChess](https://wintrchess.com/analysis), [Chessigma](https://www.chessigma.com/tools/analysis), [Chess Compass](https://www.chesscompass.com/), [Lichess](https://lichess.org/analysis), [Chess.com](https://www.chess.com/analysis).
- Web Chess transfer by type (run 1, desktop):
  - HTML 6 KB across three document loads, JS 245 KB (index 135 KB, react 60 KB, chess 37 KB, engine glue `stockfish-18-lite.js` 12 KB), CSS 26 KB, WASM 5463 KB. No fonts, no images, no NNUE file.
  - The only third-party request is `lichess.org/api/cloud-eval`. The other four "off-host" entries are `blob:` worker URLs.
  — [Measured](https://teozeng.dev/web-chess/)
- Competitor breakdowns:
  - Chesskit: JS 723–732 KB, wasm 5395 KB, fonts 80 KB, images 27 KB. Not cross-origin isolated (single-threaded build).
  - WintrChess: JS 1172–1226 KB, fonts about 560 KB (including a 284 KB TTF), HTML 99 KB.
  - Chessigma: JS about 1717 KB, images about 610 KB, fonts 249 KB, CSS 164 KB.
  - Chess Compass: JS 843 KB, CSS 97 KB.
  - Lichess: JS about 297 KB, fonts 98 KB.
  — [Chesskit](https://chesskit.org/); [WintrChess](https://wintrchess.com/analysis); [Chessigma](https://www.chessigma.com/tools/analysis); [Chess Compass](https://www.chesscompass.com/); [Lichess](https://lichess.org/analysis)
- Only Web Chess and Lichess end up `crossOriginIsolated` with a controlling service worker. Lichess gets isolation from response headers, with no reload. Chesskit, WintrChess, Chessigma and Chess Compass are not cross-origin isolated. — [Web Chess](https://teozeng.dev/web-chess/); [Lichess](https://lichess.org/analysis)
- Desktop main-thread long tasks over the run: Web Chess 1–2 (73–131 ms total, max 77 ms), Chesskit 1 (68–97 ms), WintrChess 1–2 (127–391 ms, max 326 ms), Chessigma 3 (245–285 ms), Chess Compass 1–2 (61–126 ms), Lichess 0–1 (≤50 ms). — [Measured](https://teozeng.dev/web-chess/)
- Main-thread JS heap at the end of the run (`performance.memory`, excludes workers and wasm): Web Chess 10–11 MB, Lichess 10 MB, WintrChess 14 MB, Chesskit 16–22 MB, Chess Compass 20–21 MB, Chessigma 36–40 MB, and the Chess.com challenge page 160 MB. — [Measured](https://teozeng.dev/web-chess/)
- Lichess `/analysis` loaded normally (HTTP 200) for headless Chromium with a normal desktop UA. Chess.com `/analysis` returned HTTP 403 with `cf-mitigated: challenge` ("Just a moment… Performing security verification", Cloudflare) on both tries, once in an exploration session and once in the benchmark. I recorded it and did not try to get around it. — [Chess.com](https://www.chess.com/analysis); screenshot `screenshots/load-chesscom-desktop.png`

### Inferences
- On first paint and before-engine payload, Web Chess is in Lichess's class (well ahead of Chesskit, WintrChess and Chessigma). The two extra document loads cost about 350 ms of "final board" time on desktop, on a path that would otherwise be about 0.85 s.
- Chesskit's CLS of about 0.55 means its layout visibly jumps while it loads. Its analysis panel appears to shift the board.
- WintrChess's TTFB varied 0.7–6.5 s on desktop and 4.8–8.6 s on mobile. Its server or origin looks slow or cold-starting, separate from its ad weight.

### Gaps
- I did not trace why Chessigma's LCP is an image at 3.5–3.9 s, or where exactly its engine binary is fetched from.
- I did not check whether Chess Compass's deep "Depth 46" reading seen at about 10 s comes from a local engine or a server.

## Load performance on a phone (Pixel 7, 9/1.5 Mbps + 150 ms RTT, 4x CPU)

### Takeaway
On emulated 4G, Web Chess shows its branded skeleton at about 0.8 s and a real board at about 1.8 s. That board is then torn down twice by the isolation reloads, and the final, isolated board arrives at about 3.8 s. That is still the second-best final-board time after Lichess (about 2.2–2.4 s LCP), and well ahead of Chesskit (3.8–4.0 s), Chess Compass (4.8–5.0 s), Chessigma (about 13 s) and WintrChess (14–18.5 s). Analysis takes a 5.5 MB download that arrives about 7 s after the tap.

### Cited Findings
Mobile results, two runs per site (plus run 3 for Web Chess). Times in ms from navigation start.

| Site | TTFB | FCP | LCP | Board visible | CLS | Long tasks (count / total / max ms) | Wire total (KB) | First eval |
|---|---|---|---|---|---|---|---|---|
| Web Chess | 573–597 | 796–800 (skeleton) | doc 1: 1796–1888; final doc ≈ 3737–3819 absolute | 1826 doc 1 → 2893 doc 2 → **3784 final** (run 3) | ≤0.03 | 3 / 498–518 / 293–343 | 327 before analysis; 5884–5885 after | cloud +0.2 about 1.2–1.4 s after tapping "Analysis board"; local engine line 6.9–7.1 s after the tap (D12–D14) |
| Chesskit | 901–1098 | 3684–3884 | 3684–3884 | 3794–4000 | 0.27 | 9 / 1091–1182 / 268–370 | 6571–6590 | +0.34/+0.43 at 11809–11969 (automatic) |
| WintrChess | 4818–8612 | 13748–18332 | 14868–27840 | 13969–18536 | **0.39** | 9–14 / 3463–3608 / **2090–2634** | 2155–2329 | n/a |
| Chessigma | 868–1284 | 4476–5164 | 16160–18380 (H2 `appScanTitle`) | 12985–13262 | 0.14 | 13–14 / 2062–2113 / 421–461 | 4199–4232 | 5154–5909 |
| Chess Compass | 641–910 | 2280–2508 | 2280–5252 | 4753–5008 | 0.001 | 8–12 / 1106–1870 / 269–683 | 2027–2038 | "0.5 Depth 7" / "0.3 Depth 8" at 7519–8034 (automatic) |
| Lichess | 735–894 | 1741–1907 | 2190–2385 (CG-BOARD) | LCP 2.2–2.4 s is the board (see note) | 0 | 2 / 156–174 / 100–118 | 1038 | not measured (engine toggle not found in the mobile layout) |

- Sources for the table: [Web Chess](https://teozeng.dev/web-chess/), [Chesskit](https://chesskit.org/), [WintrChess](https://wintrchess.com/analysis), [Chessigma](https://www.chessigma.com/tools/analysis) (runs 1 and 2b), [Chess Compass](https://www.chesscompass.com/), [Lichess](https://lichess.org/analysis).
- Web Chess's mobile engine download: `stockfish-18-lite.wasm` at 5516 KB on the wire, fetched by the service worker. The remaining 327 KB first-visit footprint was the same as on desktop. — [Measured](https://teozeng.dev/web-chess/engine/stockfish-18-lite.wasm)
- Lichess note: my piece-count board detector fired at about 9.6 s on mobile in both runs, while the LCP entry (the `cg-board` element) came at 2.19–2.39 s and the end-of-run screenshot showed a complete board. I treat the LCP as the board time and the detector result as an artifact. — [Lichess](https://lichess.org/analysis); `screenshots/load-lichess-mobile.png`
- After the scripted tap on "Analysis board", Web Chess's mobile view was scrolled so that only rank 1 of the board shows at the top. The screen is taken up by the Analysis panel: Analyze/Review/Engine Lab tabs, "Analyze position", Coach/Pro, and "POSITION · CLOUD +0.19 / D75 cloud". — [Measured](https://teozeng.dev/web-chess/); `screenshots/load-webchess-mobile.png`
- The end-of-run screenshots for each competitor's mobile view are `screenshots/load-<site>-mobile.png`. WintrChess shows a top ad banner and a sticky ad. Chessigma shows promotional overlays (Advent banner, app promo, "New" toasts) on its home page.

### Inferences
- Without the wasted first reload (next section), Web Chess's final mobile board would likely land near the doc 2 board time (about 2.9 s) or earlier, roughly Lichess territory. With no isolation reload at all, the 1.8 s doc 1 board would be final.
- On mobile, every competitor that runs an engine on load (Chesskit, Chess Compass, Chessigma) pays for it in time to first meaningful paint or in long tasks. Web Chess's choice to load the engine on demand keeps its first load light. The cost is moved to the first analysis tap (about 7 s on Fast 4G before the local line appears), which is partly hidden by the Lichess cloud eval showing first, about 1.3 s after the tap.

### Gaps
- No measurement on a real Android or iOS device. Real-phone CPU would slow both the engine and React more than this emulation did (see the limits above).
- I did not measure "Slow 4G" or 3G. The comment in Web Chess's own `index.html` quotes 1651 ms (4G) and 5446 ms (3G) to the board for the production build at 390x844, measured by its author. That is not independently re-verified here. — [Web Chess index.html](https://teozeng.dev/web-chess/)

## First-visit service worker, reloads and cross-origin isolation

### Takeaway
On a first visit, Web Chess loads its document three times: the original load, a premature reload while the service worker is still installing, and a second reload once the worker controls the page. Only the third document is cross-origin isolated, which the multi-threaded engine needs. The first reload looks avoidable.

### Cited Findings
- Every cold run, desktop and mobile, recorded three documents:
  - Doc 1 (`coi=false`, uncontrolled) rendered the board: desktop 818–857 ms, mobile 1760–1863 ms.
  - Doc 2 started at desktop 829–852 ms / mobile 2029–2036 ms and was still `crossOriginIsolated=false` and **not** controlled by the service worker. It also rendered a board (desktop 1011 ms, mobile 2893 ms in run 3).
  - Doc 3 started at desktop 937–962 ms / mobile 2658–2708 ms and was `crossOriginIsolated=true` and controlled.
  — [Measured](https://teozeng.dev/web-chess/)
- The deployed bundle registers `/web-chess/sw.js` from the main JS rather than from an inline script; the HTML has no registration script. The repo's registration code adds a `reloadForCrossOriginIsolation` listener to `registration` `updatefound` as well as to `controllerchange`. `public/sw.js` calls `skipWaiting()` on install and `clients.claim()` on activate. — [Deployed bundle](https://teozeng.dev/web-chess/assets/index-DuUjDd9-.js); repo `index.html` lines 132–146 and `public/sw.js` lines 84–107 (read locally, not modified)
- `https://sir-teo.github.io/web-chess/` → 301 → `http://teozeng.dev/web-chess/`. That target is plain HTTP, and `http://teozeng.dev/web-chess/` itself answers 200 over HTTP with no HTTPS redirect (curl). Chromium 158 upgraded the navigation to HTTPS on its own (an internal 307 to `https://teozeng.dev/web-chess/`), then loaded three 200 documents and ended `isSecureContext=true`, `crossOriginIsolated=true`, service worker controlling. — [Measured](https://sir-teo.github.io/web-chess/)
- Once isolated, the engine profile shown was "Stockfish 18 Lite WASM Multithreaded" / "Lite Multi (Local)" on desktop. In Pixel 7 emulation the app chose "Lite Single (Local)" for the opponent and the review. — [Measured](https://teozeng.dev/web-chess/); `screenshots/ux-webchess-mobile-review-complete.png`

### Inferences
- The likely sequence: on first registration, `updatefound` fires while the worker is still *installing*. The page reloads, the new document is not controlled yet, and when `clients.claim()` lands later, `controllerchange` triggers a second reload. Reloading only on `controllerchange`, or skipping the `updatefound` path when there is no active worker yet, should drop one full document load. That is about 0.15 s on desktop and about 0.6–0.9 s on emulated 4G (doc 2's whole lifetime), and it removes one board tear-down.
- A first-time visitor on a slow phone sees the board appear at about 1.8 s and then flash or reset twice before it is final at about 3.8 s. That reads as instability. A pointer interaction during that window would be lost to the reload; I did not test that.
- Without HTTPS enforcement on the custom domain (GitHub Pages "Enforce HTTPS"), a browser that does not auto-upgrade, or a corporate proxy, could land on HTTP. There `isSecureContext` is false, no service worker registers, and the engine stays single-threaded. Chromium hid this in my test.

### Gaps
- I did not verify the "Enforce HTTPS" setting itself (it lives in the repo's GitHub Pages settings), and I did not test Firefox or Safari's handling of the HTTP hop.
- I did not try a second visit (warm service worker) on 4G. The app's own comments claim about 110 ms to the board warm.

## Time to engine evaluation, and the engine payload

### Takeaway
Web Chess shows an evaluation quickly by showing Lichess's cloud eval first (desktop about 0.6 s, mobile about 1.3 s after the tap). Its own engine line follows once the 5.4–5.5 MB wasm has arrived. Competitors either start their engine automatically on load (Chesskit, Chess Compass, Chessigma), or need an explicit toggle with a much smaller download (Lichess: 1.08 MB).

### Cited Findings
- Web Chess:
  - Desktop: tap "Analysis board" → eval label "+0.2" in 596–680 ms (run 3: 623 ms), from Lichess cloud: "POSITION · CLOUD +0.19 … D75 cloud". The first local line ("Candidate line · local engine D9–D11") came 0.65–1.72 s after the tap.
  - Mobile: cloud +0.2 at 1.23–1.37 s; local line 6.9–7.1 s after the tap.
  - The engine (`stockfish-18-lite.js` 12 KB + `stockfish-18-lite.wasm` 5.46 MB gzip) was requested about 4 times. It goes through the service worker network-first. Each pthread worker re-requests the glue JS; the service worker answers those.
  — [Measured](https://teozeng.dev/web-chess/); `screenshots/explore-webchess-analysisboard-desktop.png`
- Chesskit evaluates the start position automatically on load. Desktop: three MultiPV lines (+0.19 e4…, +0.15 d4…, +0.14 Nf3…) at 1.7–2.1 s; mobile at 11.8–12.0 s; 5.4 MB single-thread wasm. — [Chesskit](https://chesskit.org/)
- Chess Compass evaluates automatically with Stockfish 11 wasm (161 KB): desktop 1.5–2.4 s (depth 5–7), mobile 7.5–8.0 s. It showed "Depth 46" by about 10 s in the exploration session. — [Chess Compass](https://www.chesscompass.com/)
- Chessigma's analysis board shows "BEST MOVE · Best move for White: d4 +0.4" with a PV automatically: desktop 1.2 s (run 2), mobile 5.2–5.9 s. Its page text says "Chessigma runs Stockfish 17 directly on your device". — [Chessigma](https://www.chessigma.com/tools/analysis)
- Lichess shows "SF 19 · 1MB NNUE · in local browser" with the engine off by default. Switching it on loads a 910 KB NNUE and a 166 KB wasm, and the first eval appears about 0.19 s after the toggle on desktop. — [Lichess](https://lichess.org/analysis)
- WintrChess does not evaluate the start position on load (static 0.0 eval bar). Its engine only runs as part of a game report. — [WintrChess](https://wintrchess.com/analysis)

### Inferences
- The cloud-first eval is effective UX: a newcomer sees a number about as fast as on Chesskit or Chess Compass desktop. On mobile, the 5.5 MB engine is the largest single cost in the app, roughly 5× Lichess's engine payload. A smaller first engine (Lichess-style about 1 MB smallnet, or the lite-single build) for phones, or prefetching the wasm in idle time after the first interaction, would shorten the local-engine wait.
- Web Chess's review is the only feature that depends on a third-party API (`lichess.org/api/cloud-eval`). It produced a console 404 for positions not in the cloud database (expected, but it shows in the console).

### Gaps
- I could not see the size or location of Chessigma's engine binary (blob worker).
- I did not measure Web Chess with the cloud lookup unavailable, for example with lichess.org blocked.

## First screen, visual hierarchy and layout (Web Chess, desktop and phone)

### Takeaway
The desktop first screen is clean and dark, and the board leads. One bright teal "Play Stockfish" button makes the primary action obvious. But the top bar carries 11 buttons in four groups, and the mode selector says "Human vs Human" while the call to action says "Play Stockfish". On a phone the board fits with no horizontal overflow and generous targets, but "Analyze a game" and "Analysis board" sit below the fold, and the toolbar icons have no labels.

### Cited Findings
- Desktop first screen (1440x900, `screenshots/ux-webchess-desktop-01-first-screen.png`):
  - Layout: a 650 px board (79 px squares) at x=235, y=175; a right "PLAY" panel with a START card; MOVES ("Moves will appear here as you play or explore."); a GAME card ("Show board arrow overlays", Take back, Resign); a bottom bar with navigation arrows and the status "Human vs Human · Engine ● Standby".
  - Top bar: "New game, Flip, PGN, Library, Commands | Play, Analysis | Human vs Human, Human vs AI, AI vs AI | Settings" (62 visible controls on the page).
  - The START card holds "Play Stockfish — Intermediate · as White · no clock" (teal primary), "Choose settings", "Pass and play", "Analyze a game" and "Analysis board".
  - The page does not scroll (scrollHeight 900).
  — [Measured](https://teozeng.dev/web-chess/)
- On a cold load the mode toggle highlights "Human vs Human" while the primary call to action offers Stockfish. After a game against Stockfish and a PGN import, the toggle still highlighted "Human vs AI" while the imported Morphy game was under review. — [Measured](https://teozeng.dev/web-chess/); `screenshots/ux-webchess-desktop-04b-after-import.png`, `screenshots/ux-webchess-desktop-05b-review-done.png`
- Opening the analysis board on desktop switches to a three-column layout:
  - Left column: "Chart guide", WHITE SCORE (51.7%), WDL TREND, and a "HISTORICAL LIBRARY · 10 games" list of Carlsen games with Load buttons.
  - Right column: ANALYSIS with Analyze / Review / Engine Lab tabs, "Enter a move by name", "How to read this analysis", "Analyze position", "Play from here", "DRILL THIS LINE White/Black", Coach/Pro, a COACH card ("Level · 52% for White", POSITION · CLOUD +0.19, BEST MOVE e4, REPLY e5, POSITION DEPTH D75 cloud, "Candidate line · local engine D16", "What is threatened?", tag "Center").
  — [Measured](https://teozeng.dev/web-chess/); `screenshots/explore-webchess-analysisboard-desktop.png`
- Phone first screen (Pixel 7, 412x839, `screenshots/ux-webchess-mobile-01-first-screen.png`, full page `screenshots/ux-webchess-mobile-01b-first-screen-full.png`):
  - Toolbar: "New game" plus four icon-only buttons (flip, import, library, commands), with a separate gear.
  - A big Play/Analysis segmented control, then the status strip "White to move · Move 1" with an "Arrows" button.
  - The board is 396 px (48 px squares) at y=193. No horizontal overflow (scrollWidth 412). Bottom: a fixed navigation bar and "Human vs Human · Engine ● Standby".
  - The START card's "Play Stockfish", "Choose settings" and "Pass and play" are visible. "Analyze a game" and "Analysis board" are below the fold.
  — [Measured](https://teozeng.dev/web-chess/)
- Touch targets on the phone: 58 visible controls. Only 3 measured under 44 px: the two skip links at 29 px tall, and the 21x21 checkbox "Show board arrow overlays", the only control under the 24 px WCAG 2.2 minimum. On desktop, 27 of 62 controls are under 44 px (toolbar buttons are 35 px tall), which is fine for a mouse. — [Measured](https://teozeng.dev/web-chess/)
- Truncated text: only the visually hidden keyboard help paragraph measured as overflowing. No visible ellipsis truncation was detected on either profile. — [Measured](https://teozeng.dev/web-chess/)
- Theme: `<meta name="color-scheme" content="dark">`. With `prefers-color-scheme: light` emulated, the app still rendered dark (body background `rgb(8, 9, 11)`). Settings offers THEME Dark / Light / System, with Dark selected by default. Board themes: Classic, Ocean, Forest, Slate, Dusk. — [Measured](https://teozeng.dev/web-chess/); `screenshots/ux-webchess-desktop-prefers-light.png`, `screenshots/ux-webchess-mobile-08-settings.png`
- Visual style: a dark slate background with teal accents, monochrome glyph-style pieces on a brown/cream board, coordinates inside the squares, a thin eval bar left of the board in analysis, and green arrows for engine moves. — [Measured](https://teozeng.dev/web-chess/); `screenshots/explore-webchess-desktop.png`

### Inferences
- The primary action is clear (one press to play Stockfish, labelled with level, side and clock), which beats Chesskit's empty-analysis first screen and WintrChess's ad-led one. The "Human vs Human" highlight on first load contradicts it, though, and the top bar's three toolbar groups with 11 buttons make the default view feel like a power-user tool.
- The analysis view is dense for a newcomer. The left column fills with charts and a historical library unrelated to the user's game. Jargon ("WDL TREND", "Engine Lab", "D75 cloud", "Lite Multi (Local)", "Background graph sampling: 5/33", "Wire-to-wire", Coach vs Pro) sits next to the primary actions.
- Ignoring the OS light preference on first load is a small mismatch, given that a "System" option exists.

### Gaps
- Landscape phone and tablet sizes were not captured.
- Light theme was not walked through for contrast; axe ran in dark only.

## Key flows: play, import + review, analysis, Settings/Library/Commands (clicks, timings, friction)

### Takeaway
Playing Stockfish takes one click, and moves feel normal (engine replies in about 1.6–2.4 s at Intermediate). Getting a full game review takes 4 interactions. Accuracy placeholders appear immediately, but completion takes about 33 s on desktop (multi-threaded) and 6–9.5 s in mobile emulation (single-threaded). The dialogs are proper modals and quick to open. The main friction points:
- "Import & Analyze" does not start the review; a separate "Review this game" press is needed.
- On a phone the board scrolls away during analysis and review.

### Cited Findings
- Flow 1, play vs Stockfish:
  - One click on "Play Stockfish" (Intermediate, as White, no clock) starts the game. Click-to-move on squares worked.
  - Engine reply times for my scripted moves (e4, Nf3, Bc4): desktop 2398 / 1614 / 1622 ms; Pixel 7 emulation 1708 / 1657 / 1641 ms (opponent "Lite Single (Local)" on mobile).
  - The engine answered with 2…d5 ("C40 Elephant Gambit") and captured the hanging bishop (3…dxc4). The strip showed "Black +3 … Black has taken a bishop".
  - On mobile the coach banner appeared: "Bc4 looks like a blunder: it gave up about 4.6 pawns. [Take it back] [Play on]". A Slow/Normal/Fast/Step speed control and a Pause button take the bottom of the phone screen in Human vs AI mode.
  — [Measured](https://teozeng.dev/web-chess/); `screenshots/ux-webchess-mobile-03b-play-after-3-moves.png`, `screenshots/ux-webchess-desktop-03b-play-after-3-moves.png`
- Flow 2, import the Opera Game (Morphy, Paris 1858) and review:
  - The path: "Analyze a game" (or toolbar "PGN") → the "PGN Import & Export" modal (Import/FEN/Export tabs; "BRING IN YOUR OWN GAMES" Lichess/Chess.com username + count + Fetch; "Open PGN File"; textarea; Cancel / **Import & Analyze**) → paste → Import & Analyze. That lands on the final position ("Checkmate · White wins", "1-0 Paul Morphy vs Duke Karl / Count Isouard", "C41 Philidor Defense").
  - On the landing screen the teal primary button is "Analyze position". "Review this game" is a secondary outlined button below it. The COACH card shows "BEST MOVE None / REPLY None / POSITION DEPTH Final".
  - 4 interactions to a review: open the dialog, paste, Import & Analyze, Review this game.
  — [Measured](https://teozeng.dev/web-chess/); `screenshots/ux-webchess-desktop-04a-pgn-dialog-filled.png`, `screenshots/ux-webchess-desktop-04b-after-import.png`
- Review timing (`review-time.js`, the clock starts at the "Review this game" click):

| Profile | Import & Analyze → Review click | First accuracy figure | 33/33 positions evaluated |
|---|---|---|---|
| Desktop | 1.5 s | 0.69 s | 33.4 s (a separate flow run: about 32.6 s) |
| Pixel 7 emulation, unthrottled | 0.86–0.88 s | 0.35 s | 5.9 s / 9.5 s |
| Pixel 7 emulation, 4x CPU | – | 0.53–0.64 s | 6.2 s / 6.0 s |

  - Desktop progress stalled at 22/33 between 9.4 s and 15.9 s and at 28/33 between 17.6 s and 28.8 s.
  - Placeholders ("OVERALL -- WHITE -- BLACK -- EVALUATED 0/33") appeared about 1.8 s after Import & Analyze in the flow runs.
  — [Measured](https://teozeng.dev/web-chess/)
- Review output (`screenshots/ux-webchess-desktop-05b-review-done.png`, `screenshots/ux-webchess-mobile-review-complete.png`):
  - "Completed review"; Both/White/Black filter; Overall 93.2–93.9, White 98.2–100.0, Black 85.8–89.7 (varied by run); OPENING / MIDDLEGAME rows per side (e.g. W 99.1 B 85.8, 20 moves).
  - Chips: Book 5, Best 14–17, Excellent 3–6, Good 4–6, Inaccuracy 2–4, Mistake 0, Blunder 0, Pending 0; then "Wire-to-wire", "White led from the opening on.", "3 costly moves", Previous/Next.
  - The left column shows WHITE SCORE and WDL TREND charts.
  - The bottom status kept reading "Lite Multi (Local) · Analyzing" after the review completed.
  — [Measured](https://teozeng.dev/web-chess/)
- On the phone, once the review completed, the screen showed only the analysis panel. The board was scrolled entirely out of view, and the "Previous" button was half-covered by the fixed bottom navigation bar. — [Measured](https://teozeng.dev/web-chess/); `screenshots/ux-webchess-mobile-review-complete.png`
- Flow 3, analysis lines: covered in the time-to-eval section. Cloud eval, a local candidate line and arrows appear without pressing "Analyze position". That button still shows as the teal primary action next to an already-evaluated position. — [Measured](https://teozeng.dev/web-chess/); `screenshots/explore-webchess-analysisboard-desktop.png`
- Flow 4, panels:
  - Commands: a modal (`aria-modal=true`) titled "Commands · 45 commands", 512x548 px on desktop, full-width on the phone, with shortcut hints (New game N, Flip board F, …). It opened well within the script's fixed 700 ms wait.
  - Library: a modal with "SAVE THE CURRENT GAME · Save · Nothing saved yet · Import backup · Export backup · Export PGN · Done".
  - Settings on the phone: a bottom sheet with Workspace/Engine readouts, Auto-analyze, Show board arrow overlays, Move sounds (with explanation), Blindfold, Point out my mistakes while playing, Turn the board for pass and play, BOARD themes, THEME Dark/Light/System, and Done.
  - Escape closed every modal I opened. No modal stacking was seen.
  — [Measured](https://teozeng.dev/web-chess/); `screenshots/ux-webchess-desktop-07-commands.png`, `screenshots/ux-webchess-desktop-09-library.png`, `screenshots/ux-webchess-mobile-08-settings.png`
- My desktop script failed to open Settings (it matched no element named "Settings" under its locator after the review), so there is no desktop Settings screenshot. — [Measured](https://teozeng.dev/web-chess/)

### Inferences
- "Import & Analyze" reads like it starts the review, but it only lands on the final position with live analysis. Folding the review into it (or making "Review this game" the primary button after an import) would cut the flow to 3 interactions and match WintrChess's paste-and-go.
- The desktop review (about 33 s) is slower than WintrChess (28 s) and much slower than Chesskit (5.6 s, below), apparently because a few positions get long multi-threaded searches, judging by the stalls. Showing provisional accuracy immediately softens this. The mobile profile finished in 6–9.5 s, which suggests a different, lighter budget for the single-threaded engine.
- Grades differ a lot between tools for the same game. Web Chess found 0 mistakes and 0 blunders for Black and has no "Brilliant" category. WintrChess flagged 3 Brilliant moves for Morphy and 1 Black blunder. Chesskit rated Black at 72.9% accuracy. For a famous attacking game, a newcomer may find Web Chess's "no mistakes" verdict surprising.
- On phones, keeping a compact board pinned (or a mini-board) while the analysis panel scrolls would fix the "board scrolled away" problem seen in both the analysis and review states.

### Gaps
- I did not count time-to-first-move-grade per individual move, and did not test the Lichess/Chess.com username fetch, the drill feature, or Engine Lab.
- No video capture of the reload flashes; the evidence is the per-document timings above.

## Accessibility and runtime health

### Takeaway
Web Chess is the cleanest of the group under axe-core: 0 violations on the first screen (desktop and phone) and 1 moderate after a review. It has visible 2 px focus rings, skip links and a sensible heading/landmark outline. The console is clean apart from expected 404s from the Lichess cloud-eval API. Interaction latency during a review stayed under 200 ms.

### Cited Findings
- axe-core 4.10.2 (injected through `page.evaluate`, all rules, violations only):
  - Web Chess first screen: 0 violations on desktop and Pixel 7. After review/analysis: 1 moderate (`landmark-complementary-is-top-level` on `.mtree-current-comment`).
  — [Web Chess](https://teozeng.dev/web-chess/)
- axe-core 4.10.2 on competitor first screens (desktop):
  - Chesskit: 6 rules; 8 critical / 12 serious / 1 moderate nodes (`button-name` ×8, `aria-prohibited-attr` ×7, `aria-command-name`, `link-name`, `color-contrast`, `page-has-heading-one`).
  - WintrChess: 9 rules; 25 critical / 6 serious / 31 moderate (`image-alt` ×18, `button-name` ×6, `select-name`, `region` ×29, no `main`, no h1).
  - Chessigma: 1 serious (`svg-img-alt`).
  - Chess Compass: 5 rules; 1 critical (`meta-viewport`, which blocks zoom), 6 serious `color-contrast`, `region` ×11, no `main`.
  - Lichess: 8 rules; 9 critical (`button-name` ×4, `label` ×4, `aria-required-children`), 2 serious, 2 moderate, 1 minor, no h1.
  — [Chesskit](https://chesskit.org/); [WintrChess](https://wintrchess.com/analysis); [Chessigma](https://www.chessigma.com/tools/analysis); [Chess Compass](https://www.chesscompass.com/); [Lichess](https://lichess.org/analysis)
- Keyboard: the Tab order starts "Skip to board", "Skip to analysis", "New game", "Flip". Each focused control showed `outline: solid 2px rgb(59, 130, 246)`. Board squares carry `title` text such as "e2, White pawn", and a hidden help paragraph explains Enter/Space/arrow/Escape board control. — [Measured](https://teozeng.dev/web-chess/); `screenshots/ux-webchess-desktop-02-keyboard-focus.png`
- Structure: H1 "Web Chess", H2 "PLAY", H3 "START" / "MOVES" / "GAME"; landmarks are 1 `main`, 1 `nav`, 1 `aside` and 12 `header` elements; `lang="en"`. — [Measured](https://teozeng.dev/web-chess/)
- Console and network:
  - Load: no console errors or warnings and no failed requests on any Web Chess load run.
  - During review: `404 https://lichess.org/api/cloud-eval?fen=…` (positions missing from the cloud database), logged as a console error.
  - Competitors: WintrChess logged a 401 on every load, Chessigma logged Meta Pixel warnings and one `ERR_EMPTY_RESPONSE` on mobile, and Chess Compass logged WebGL/"fun-hooks" warnings.
  — [Measured](https://teozeng.dev/web-chess/)
- Long tasks and interaction latency during review (Event Timing, interactions = clicking "Go to next/previous move" every 1.5–2 s while the review ran):

| Profile | Long tasks during review | Worst interaction |
|---|---|---|
| Desktop | 0 (review-time run); 3 totalling 177 ms, max 65 ms (flow run) | 128–136 ms |
| Phone emulation, unthrottled | 0–2, max 71 ms | 56–104 ms |
| Phone emulation, 4x CPU | 1, 54–117 ms | 160–168 ms |

  — [Measured](https://teozeng.dev/web-chess/)
- Memory after review: main-thread `usedJSHeapSize` 23–26 MB on desktop and 13–25 MB in phone emulation (10–11 MB on a fresh load). `performance.measureUserAgentSpecificMemory` was "not available" in this headless build, so worker and wasm memory were not captured. — [Measured](https://teozeng.dev/web-chess/)

### Inferences
- Interaction latency during the heaviest workload stays inside the 200 ms "good" INP band even at 4x CPU, because the engine runs in workers. The main INP risk would be on real low-end phones where worker CPU competes with the UI thread, which this emulation does not reproduce.
- The 404s from the cloud-eval API are expected behaviour but look like errors in DevTools and to error monitors. They could be suppressed or handled quietly.

### Gaps
- No screen-reader walkthrough (NVDA or VoiceOver), and no check of the live-region announcements beyond the "Black, move 3: Pawn takes c4." text seen in the DOM.
- axe ran only in the dark theme; contrast in the light theme is untested.
- Worker and wasm memory (the multi-threaded hash tables) were not measured.

## How Web Chess compares with competitors on the first screen, clicks to a review, and polish

### Takeaway
For playing, Web Chess has the most purposeful first screen of the set: one-click play, no ads, no sign-up prompts, and the lightest first load apart from Lichess. For reviewing, it needs more clicks than WintrChess and takes longer than Chesskit. Its interface is the densest and uses the most jargon of the review-focused tools.

### Cited Findings
- Clicks or interactions from a cold first screen to a running game review of a pasted PGN (desktop):

| App | Interactions | Path | Accuracy shown | Review done | Result for the Opera Game |
|---|---|---|---|---|---|
| WintrChess | **2** | paste into the PGN box on the first screen → "Analyse" | – | 28.2 s ("Accuracies 97.1% / 88.5%"; progress shows "Evaluating… 64.7%", with a hint to lower engine depth) | Morphy Brilliant 3 / Critical 2 / Best 8 / Inaccuracy 1; Black Best 6 / Excellent 4 / Inaccuracy 2 / Blunder 1 / Theory 2 |
| Web Chess | 4 | "Analyze a game" → paste → "Import & Analyze" → "Review this game" | placeholders about 1.8 s after import | about 33 s | 93.2–93.9 overall |
| Chesskit | 6 | "LOAD GAME" → source dropdown (defaults to Chess.com) → "PGN" → paste → "ADD" → "ANALYZE" | 2.3 s after ANALYZE | 5.6 s | "86.4 % / 72.9 % Accuracy", "Game Rating 2159 / 1293"; categories Splendid/Perfect/Best/Excellent/Okay/Opening/Inaccuracy/Mistake/Blunder, 0 blunders |
| Chess Compass | 2 (visually) | "Paste a PGN, a FEN or a Chess.com or Lichess link" box + "Load" on the first screen, plus Review / Quiz tabs | not timed | not timed | not timed |

  — [WintrChess](https://wintrchess.com/analysis); [Web Chess](https://teozeng.dev/web-chess/); [Chesskit](https://chesskit.org/); [Chess Compass](https://www.chesscompass.com/); screenshots `comp-wintrchess-review-desktop.png`, `comp-chesskit-review-desktop.png`, `explore-chesscompass-desktop.png`
- First screens:
  - Chesskit: a bare analysis board with three engine lines running, an eval bar, and "LOAD GAME" / "ANALYZE" buttons in a "Game Analysis" card (`explore-chesskit-desktop.png`).
  - WintrChess: an orange YouTube promo banner, a row of AdSense "Discover more" link chips above the board, and a board that runs below the fold at 1440x900. The right card has "Load game from PGN/FEN/Chess.com/Lichess", Upload PGN File and Analyse, plus a sticky ad toast (`explore-wintrchess-desktop.png`).
  - Chessigma home: a marketing and engagement hub (Advent calendar banner, AI coach upsell, "Same review. 2.9× faster", "New" toast, a mobile-app takeover banner). Its analysis board lives at `/tools/analysis` (`explore-chessigma-desktop.png`, `explore-chessigma-analysis-desktop.png`).
  - Chess Compass: a light, textured board with eval arrows labelled with scores, an "Import a game" card, Chess.com/Lichess username lookup, and an SEO explainer below (`explore-chesscompass-desktop.png`).
  - Lichess: a minimal board, with the engine off by default (`explore-lichess-desktop.png`).
  — [Chesskit](https://chesskit.org/); [WintrChess](https://wintrchess.com/analysis); [Chessigma](https://www.chessigma.com/); [Chess Compass](https://www.chesscompass.com/); [Lichess](https://lichess.org/analysis)
- Ads and trackers on load: WintrChess 42 third-party requests (AdSense, Funding Choices, DoubleClick, adtrafficquality, GA, Google Fonts, Cloudflare Insights). Chessigma loads Facebook Pixel, GA, Ahrefs and PostHog (including `posthog-recorder.js`) beside its own CDN. Chess Compass loads Clarity, GA, Bing and Sentry. Chesskit loads GA, Firebase and Iconify. Web Chess and Lichess load none. — [WintrChess](https://wintrchess.com/analysis); [Chessigma](https://www.chessigma.com/tools/analysis); [Chess Compass](https://www.chesscompass.com/); [Chesskit](https://chesskit.org/)
- Chessigma advertises its review speed on its home page: "Now 3.9 s, Before 11.2 s — Same review. 2.9× faster. Median review on computers." That is the vendor's own claim, not verified here. — [Chessigma](https://www.chessigma.com/)

### Inferences
- Web Chess's strengths in this comparison: fast, ad-free first paint, the best axe results, a light first payload, multi-threaded isolation, and a one-click game vs the engine.
- The clearest gaps against the review-focused competitors:
  - review in 2 interactions (WintrChess, Chess Compass) vs 4 here;
  - review wall-time (Chesskit 5.6 s vs about 33 s on desktop);
  - a simpler review summary (Chesskit's "Game Rating", WintrChess's Brilliant/Critical tags are more newcomer-legible than "WDL TREND" and "Wire-to-wire");
  - keeping the board visible on phones.
- Visual polish: Web Chess looks consistent and modern (dark slate and teal). Its density, with three columns and many cards in analysis, is closer to a pro tool than Chesskit's or Chess Compass's sparse layouts.

### Gaps
- Chess Compass and Chessigma review timings were not run, for lack of time; only their first-screen paths were inspected.
- Lichess's and Chess.com's own game-review flows were not tested. Chess.com was blocked by a Cloudflare challenge, and Lichess's computer analysis of an imported game is server-side.
