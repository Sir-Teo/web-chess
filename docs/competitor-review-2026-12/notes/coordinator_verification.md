# Coordinator spot-checks of researcher claims (2026-12-05)

Independent re-checks run by the coordinator against the repo and live site. Use these to calibrate claims in the other notes files.

## Confirmed

- **Stockfish version drift.** `src/engine/localStockfishBuild.json` = `{"version": "18.0.7"}`; package-lock pins `stockfish@18.0.7`; `npm view stockfish` shows `19.0.1` published (unpackedSize ~205 MB for the whole package, i.e. all flavours).
- **Cross-origin isolation is already folded into the app's own service worker.** `public/sw.js:82-136` sets `Cross-Origin-Embedder-Policy` (credentialless or require-corp) itself; `index.html` comments say "Both live in public/sw.js". So the browser-tech note's inference "merge isolation into your own service worker" is ALREADY DONE — do not recommend it. The `coi-serviceworker` npm dependency and `public/coi-serviceworker.min.js` are leftovers (code-audit note says unused).
- **Opening explorer auth.** `src/engine/openingExplorer.ts:55-60,169,367` already targets `https://explorer.lichess.org`, sends `Authorization: Bearer <token>` from a user-pasted, session-only token, and handles 401/403 with messages. So the explorer is not "broken"; the gap is friction (pasting a personal API token). "Login with Lichess" (OAuth2 PKCE, public client) is the improvement.
- **App.tsx hook counts** (token counts minus the import line): useState 129, useRef 91, useEffect 66, useLayoutEffect 5, useCallback 135, useMemo 58 — matches the code-audit note.
- **CI.** `.github/workflows/deploy.yml` is the only workflow: Node 20, `npm ci --no-audit`, `npx vite build`, deploy. No typecheck/lint/test/browser suite runs on push or PR.
- **docs/ weight.** `docs/qa` is 30 MB; `find docs -type f | wc -l` = 2,119 files.
- **Service-worker cache name is constant.** `public/sw.js:38` `CACHE_VERSION = 'web-chess-v1'`; activate only deletes caches with *other* names, so runtime entries for old hashed bundles under the same cache name are never evicted (supports the code-audit inference of unbounded growth; magnitude not measured).
- **HTTPS not enforced on the custom domain.** `curl -I http://teozeng.dev/web-chess/` → `HTTP/1.1 200 OK` with no redirect; `https://sir-teo.github.io/web-chess/` → `301 Location: http://teozeng.dev/web-chess/` (plain http). On http, `window.isSecureContext` is false, so index.html skips SW registration → no offline, no cross-origin isolation → single-threaded engine only. Fix is a GitHub Pages setting ("Enforce HTTPS"), zero code.
- **Licence.** Repo `LICENSE` = MIT for "Web Chess application code"; the shipped `stockfish` package is GPL-3.0. Maia-3 weights are AGPL-3.0 per the coaching note — adopting them is a licensing decision for the owner, flag it as such.

## Partially confirmed / nuance

- **"Three page loads on first visit."** Mechanism confirmed in code: `index.html:137-146` adds `registration.addEventListener('updatefound', reload)` after `register()` resolves, and also a `controllerchange` → reload listener. `sw.js` install does `cache.add('./index.html')` then `skipWaiting()`; activate does `clients.claim()`. So the first reload fires when installation *starts*; if the install fetch is slow the reloaded page is uncontrolled and `clients.claim()` triggers a second reload via `controllerchange`.
  - Coordinator re-measurement with Playwright, 2 runs each: desktop unthrottled → 2 page loads (1 extra reload, at ~0.3-0.7 s); Pixel 7 + CDP Fast-4G + 4x CPU → 2 page loads. CDP throttling does not shape the service worker's own fetches, which is why the live-UX researcher (who shaped *all* traffic with a relay) saw 3 loads.
  - Report it as: "every first visit reloads at least once; on a realistically slow link it reloads twice (3 loads), costing ~0.6-0.9 s on a phone before the final board." The fix is to drop the `updatefound` reload and reload only on `controllerchange` (or when `registration.active && !controller`).

## Added after the report draft: review-speed A/B (coordinator, 2026-12-05)

Same 4-vCPU container, desktop 1440x900, Opera Game PGN, no move navigation during the review, live site. Script: scratchpad/verify/review-ab.js.

| Variant | crossOriginIsolated | Engine | Review complete |
|---|---|---|---|
| default (service worker allowed) | true | Lite Multi (stockfish-18-lite.wasm) | 28.4 s, 18.2 s |
| service worker blocked | false | Lite Single (stockfish-18-lite-single.wasm) | 6.1 s, 6.5 s |

Mechanism: `profiles.ts:146` gives 3 threads on 4 cores; `reviewPool.ts:93-99` sets byThreads = floor(3/2) = 1, so the threaded plan collapses to one 3-thread engine; unthreaded, byThreads = 3, byCores = 2, so 2 single-threaded workers. Multi-threaded progress shows a long tail on the final positions (26/33 at 8.8 s, done at 18.2 s).
