# Free / open-source browser chess game-review tools: competitor notes (as of 2026-12-05)

Method note: Primary sources were the tools' own sites, their GitHub source code (Chesskit, WintrChess, and the abandoned freechess were shallow-cloned and read on 2026-12-05), GitHub search-API star counts, Chrome Web Store listings (scraped 2026-12-05), Semrush/Similarweb public pages, and the Hacker News Algolia API. Reddit (403 "Blocked") and chess.com forum/blog pages (403) could not be fetched, so Reddit sentiment is a gap. Where a claim comes only from a search-result snippet, it is marked "(snippet)". Many "comparison" pages are written by competing vendors, and they are marked as such.

## Q1. What each tool does: review method (labels, accuracy, estimated Elo), engine, import paths, free vs paid

### Takeaway
The field split into two groups by late 2026. The first is a few established free reviewers: Chessigma (the clear traffic leader, now a funded-looking freemium company), WintrChess (open source, in maintenance mode), Chesskit (open source, quiet since May 2026), and Chess Compass. The second is a fast-growing wave of 2026 clones (Chessiro, ChessGrader, ChessTensai, Chess It Up, RookAhead, and others). Almost all of them run Stockfish (17 to 19) as WASM in the browser and copy chess.com's Brilliant-to-Blunder scale. Monetization has moved to paid AI coaches, trainers, ad removal, and multi-threading, not to review limits. Chessvision.ai, nextchessmove, and ChessMonitor are adjacent rather than direct game-review competitors.

### Cited Findings

**Baseline the competitors position against (chess.com / Lichess)**
- Chess.com gives free (Basic) users one full Game Review per day, with unlimited reviews from Platinum. Its review runs Stockfish 18 NNUE on chess.com servers. This is a vendor-written comparison, updated 2026-10-28 — [ChessTensai](https://chesstensai.com/guides/free-chess-game-review-tools)
- Lichess analysis is free, but it has no Brilliant/Great/Miss labels, no estimated game rating, and no coach. Its output is an eval graph, accuracy, ACPL, and Inaccuracy/Mistake/Blunder flags. Vendor-written, updated 2026-11-12 — [ChessGrader](https://chessgrader.com/blog/best-free-chess-game-review-tools/)

**Chesskit (chesskit.org, GitHub GuillaumeSD/Chesskit), open source**
- The README describes it as "The Ultimate Chess Web App". Features: load and review games from chess.com and lichess, an analysis board with live eval, custom arrows, and an eval graph, move classification, Chess960 and puzzles, play vs Stockfish at any Elo, and "Store your games in your browser database". The README says AGPL-3; package.json says "GPL-3.0-only" — [Chesskit README](https://github.com/GuillaumeSD/Chesskit) / [package.json](https://github.com/GuillaumeSD/Chesskit/blob/main/package.json)
- Move labels: Blunder, Mistake, Inaccuracy, Okay, Excellent, Best, Forced, Opening, **Perfect**, **Splendid**. It renames chess.com's Brilliant to "Splendid" and Great to "Perfect", and has **no "Miss"** label — [moveClassification enum](https://github.com/GuillaumeSD/Chesskit/blob/main/src/types/enums.ts)
- Thresholds are based on win-percentage drop: Blunder < −20, Mistake < −10, Inaccuracy < −5, Okay < −2, otherwise Excellent. "Best" means the played move equals the engine's best move. "Splendid" requires a piece sacrifice where the result is not losing and the alternative was not already more than 97% winning. "Perfect" means the only good move or a move that changes the game outcome, and excludes simple recaptures — [moveClassification.ts](https://github.com/GuillaumeSD/Chesskit/blob/main/src/lib/engine/helpers/moveClassification.ts)
- Accuracy is a direct port of Lichess's AccuracyPercent. Per-move accuracy is 103.1668·e^(−0.04354·Δwin%) − 3.1669. The game score is the average of a volatility-weighted mean (sliding-window std-dev weights) and a harmonic mean. A commit on 2025-10-18 "improve player game accuracy formula" — [accuracy.ts](https://github.com/GuillaumeSD/Chesskit/blob/main/src/lib/engine/helpers/accuracy.ts)
- Estimated Elo uses Elo = 3100·e^(−0.01·ACPL), then adjusts it toward the player's actual rating via expected ACPL — [estimateElo.ts](https://github.com/GuillaumeSD/Chesskit/blob/main/src/lib/engine/helpers/estimateElo.ts)
- Engines bundled: Stockfish 11 (asm), 16, 16.1, 17, 17.1, and 18. Each comes in "lite-single" and full "single" (single-threaded) builds. The default engine is **Stockfish 18 Lite**, and the "strongest" option is Stockfish 18 (full) — [constants.ts](https://github.com/GuillaumeSD/Chesskit/blob/main/src/constants.ts), [public/engines](https://github.com/GuillaumeSD/Chesskit/tree/main/public/engines)
- Imports: chess.com username, lichess username (the Lichess API fetches the last 50 games), and PGN. Since 2025-07-04 it can also autoload a game from a base64 `?pgn=` URL param. It also queries the **Lichess cloud-eval API** for known positions — [lichess.ts](https://github.com/GuillaumeSD/Chesskit/blob/main/src/lib/lichess.ts), [commit log](https://github.com/GuillaumeSD/Chesskit/commits/main)
- Business model: completely free, with no ads in the code. It uses Firebase Analytics (an "analyze_game" event) and Sentry, and is deployed on AWS (S3/CloudFront via CDK). Self-hosting is possible via Docker — [firebase.ts](https://github.com/GuillaumeSD/Chesskit/blob/main/src/lib/firebase.ts), [README](https://github.com/GuillaumeSD/Chesskit)

**WintrChess (wintrchess.com, GitHub WintrCat/wintrchess), open source (GPL-3.0)**
- It is a rebuild of WintrCat's earlier "Game Report" (freechess). It is a monorepo with a React client, an Express server, and a shared package. Accounts use better-auth with MongoDB and an "archive" feature. The README says "Looking for maintainers!" (added 2025-11-09) and asks for Ko-fi donations — [WintrChess README](https://github.com/WintrCat/wintrchess/blob/master/readme.md)
- Labels: Brilliant, **Critical** (its "Great"), Best, Excellent, Okay, Inaccuracy, Mistake, Blunder, **Theory** (book), Forced, and **Risky**. It has no "Miss". It exports PGN NAGs, for example Brilliant = $3 and Risky = $5 — [Classification.ts](https://github.com/WintrCat/wintrchess/blob/master/shared/src/constants/Classification.ts)
- Its model is "expected points": 1/(1+e^(−0.0035·cp)). A move is Best if the point loss is under 0.01 and Excellent under 0.045 (the further thresholds are in the same file). Mate-to-mate cases have their own rules — [pointLoss.ts](https://github.com/WintrCat/wintrchess/blob/master/shared/src/lib/reporter/classification/pointLoss.ts), [expectedPoints.ts](https://github.com/WintrCat/wintrchess/blob/master/shared/src/lib/reporter/expectedPoints.ts)
- Accuracy: per-move accuracy is 103.16·e^(−4·pointLoss) − 3.17, and game accuracy is a **plain mean**, with no volatility weighting — [accuracy.ts](https://github.com/WintrCat/wintrchess/blob/master/shared/src/lib/reporter/accuracy.ts)
- Estimated rating is **hard-coded as a placeholder** (`estimatedRatings: { white: 2000, black: 1000 }`) in report.ts. GitHub issue #8 "Add Game Rating feature" has been open since 2025-08-17 — [report.ts](https://github.com/WintrCat/wintrchess/blob/master/shared/src/lib/reporter/report.ts), [issues](https://github.com/WintrCat/wintrchess/issues). This conflicts with ChessGrader's claim that WintrChess outputs an "estimated game rating" — [ChessGrader](https://chessgrader.com/blog/best-free-chess-game-review-tools/)
- Engines: Stockfish 17 full single-threaded (6-part WASM), Stockfish 17 Lite single-threaded, an asm.js fallback, and "lichess-cloud" (cloud-eval). The code has a `setThreadCount` hook — [EngineVersion.ts](https://github.com/WintrCat/wintrchess/blob/master/shared/src/constants/EngineVersion.ts)
- Imports: PGN, FEN (a fix on 2025-08-03), and chess.com/lichess account game pickers. The board auto-orients to the user's color — [commit log](https://github.com/WintrCat/wintrchess/commits/master)
- Business model: free. It runs Google AdSense (ads.txt with pub-3914142339921252 and an `Advertisement` component), added Google Analytics on 2025-12-23, and takes Ko-fi donations — [ads.txt](https://github.com/WintrCat/wintrchess/blob/master/client/public/ads.txt), [commit log](https://github.com/WintrCat/wintrchess/commits/master)
- Predecessor **freechess ("WintrCat's Game Report") is marked "ABANDONED"**. chess.wintrcat.uk now 301-redirects to wintrchess.com — [freechess README](https://github.com/WintrCat/freechess); redirect observed via curl on 2026-12-05

**Chessigma (chessigma.com), proprietary, operated by "Arche Labs Ltd", founded 2025**
- The site calls itself "a free chess analyzer that runs on your device". It offers chess.com/Lichess username or PGN (paste or upload), recent games load automatically, and "No restrictions on time control or number of games". Every move is graded "from Brilliant to Blunder". Other features: opening ID, eval graph, analysis board, opening trainer, puzzles, and an Elo calculator — [Chessigma home](https://www.chessigma.com)
- Its analysis page says "Chessigma runs Stockfish directly in your browser using WebAssembly" and "There are no server costs per analysis, so there's no reason to charge". Its FAQ names **Stockfish 16** and lists the labels Brilliant, Great, Good, Inaccuracy, Mistake, Blunder — [Chessigma analysis](https://chessigma.com/products/analysis). This conflicts with ChessGrader, which says Stockfish 17 — [ChessGrader](https://chessgrader.com/blog/best-free-chess-game-review-tools/). The FAQ page may be stale.
- Its top label is apparently called "**Sigma**", which its own benchmark maps to Brilliant — [Brilliant Benchmark](https://www.chessigma.com/benchmarks/brilliant)
- Paid plans: Monthly **$14/mo**, Yearly $97/yr ($8.08/mo), Lifetime $490. Game review is unlimited and free. Paid tiers unlock a personalized training plan, an unlimited Opening Trainer (5 lines free), unlimited human-like bots (2 free), Woodpecker sets, and the "Froggy" AI coach (200/mo free on the table). Blunder Fix/Shield, the "Chess DNA" report, Supercoach, and no ads appear on the paid side, but the table is unclear — [Chessigma pricing](https://chessigma.com/pricing)
- Distribution surface: a Chrome extension, iOS and Android apps, and desktop apps for Mac, Windows, and Linux (v1.0.4 released 2026-11-27) — [Chessigma download](https://www.chessigma.com/download). There is also a public API ("Chessigma API", HN post 2026-11-06) — [HN](https://news.ycombinator.com/item?id=50388562)

**Chess Compass (chesscompass.com), proprietary freemium**
- Features: analysis board, game review ("Report" panel), puzzles, Puzzle Rush, "Guess the move", bots, opening guides, an "Explode the position" view of all legal moves, and an "Ideal placement" tool. No account is needed — [Chess Compass](https://www.chesscompass.com)
- Labels, in its own wording: precise, good, inaccuracy, mistake, blunder, brilliant, superb. It shows accuracy per player. No rating estimate was found — [Chess Compass](https://www.chesscompass.com)
- Engine: Stockfish 19 compiled to WASM, client-side. "The free build uses one CPU core" — [Chess Compass home](https://www.chesscompass.com/home/)
- Imports: a chess.com or Lichess game link, PGN, FEN, a username picker, and a board editor — [Chess Compass](https://www.chesscompass.com)
- Premium: **$2.99/mo or $29.99/yr**, with a 7-day trial that needs a card. Premium adds multi-threaded engines (all cores, defaulting to one fewer than the device has), no ads (free tier ads sit "beside the board and along the bottom"), all themes and a custom theme editor, and "the biggest share of the coach" — [Chess Compass Premium](https://www.chesscompass.com/premium/)

**Chessvision.ai (web, extension, mobile), adjacent rather than a game reviewer**
- Its core product is position recognition: scan diagrams on any web page, video, or PDF ebook, or from a phone photo. It also offers a video app that matches YouTube videos to positions, and bots for Twitter, Telegram, Discord, and Reddit. The site mentions no game review or move classification — [Chessvision.ai](https://chessvision.ai)
- Extension scans are "currently free and unlimited, with an analysis board and engine included". Membership adds full video search results and unlimited Library Studies and Flashcards. In Chrome it "adds video search to supported Chess.com and Lichess analysis pages" — [Chessvision extension page](https://chessvision.ai/chess-extension)

**nextchessmove.com and AnalyzePGN (same creator)**
- nextchessmove is a "best move" calculator ("Drag pieces… press Calculate next move"). On fetch (2026-12-05) it displayed "NCM could not start" with a stack trace. It now promotes AnalyzePGN — [nextchessmove](https://nextchessmove.com)
- AnalyzePGN ("From the creator of nextchessmove.com") rents cloud Stockfish 19 by the minute on up to 192 cores. It loads Syzygy 6-piece tablebases on servers with 64+ cores, offers Maia 3 human-move predictions and tactic-only (non-AI) blunder explanations, and imports from chess.com, Lichess, or PGN. It is free during the beta (1,000 credits). It shows **no move classifications or accuracy** — [AnalyzePGN](https://analyze-pgn.com)

**ChessMonitor (chessmonitor.com), adjacent: stats and opening prep**
- Billed as "All-in-one chess prep and analysis". It offers an opening/move explorer over your own games, an "Ultra Database" (10M games), Studio with a repertoire editor, Stockfish 19 (3 lines), iOS and Android apps, and light/dark themes. It says Anish Giri joined in 2025 — [ChessMonitor](https://www.chessmonitor.com)
- The free Basic plan includes the Move Explorer, opening stats, win-rate stats, and 1 chess.com + 1 lichess account. Plus and Pro add Studio beta, 5 or 10 accounts per site, custom PGN databases, and Ultra DB. Prices did not render — [ChessMonitor pricing](https://www.chessmonitor.com/pricing)
- No dedicated move-by-move "game review" is described.

**Notable 2025–2026 entrants (review-focused, mostly browser Stockfish, "unlimited free")**
- **Chessiro** (blog updated 2026-08-05) runs Stockfish 19 in the browser. Its labels are genius, smart, best, good, book, inaccuracy, mistake, blunder, banded by win-probability loss. It has an AI coach (per-move sentences, Q&A, arrows, voice read-aloud, 24 languages), key moments on the eval graph, a time graph colored by move quality, phase breakdown, an opening DB of 2.9M games, and "Recommended Training". Reviews are "free and unlimited — no daily cap, no card" — [Chessiro blog](https://chessiro.com/blog/inside-chessiro-game-review). A search snippet said Stockfish 18 (snippet).
- **ChessGrader** runs Stockfish 18 WASM at 100,000 nodes per move and re-verifies critical moments at 600,000. Labels run Brilliant to Blunder, including Great, Forced, and Miss. It shows accuracy, an estimated rating, an eval graph, and mistake drills. It publishes its methodology ("V2-inspired expected points", "CAPS2-inspired" accuracy) and quotes "about one minute per game on a modern phone". It has no opening explorer. Self-published, updated 2026-11-12 — [ChessGrader](https://chessgrader.com/blog/best-free-chess-game-review-tools/)
- **Chess It Up** is free with ads. Free analysis runs at depth 12 and Premium at up to depth 25. Labels: Brilliant, Great, Best, Excellent, Good, Inaccuracy, Mistake, Blunder, **Miss**, Book. Accuracy is a simple average of fixed points per grade (Best 96, Good 85, Inaccuracy 60, Mistake 35, Blunder 10). It has a Chrome extension — [Chess It Up](https://chessitup.com)
- **ChessTensai** runs browser Stockfish with unlimited reviews and no account. It adds short AI coach notes, sorts mistakes into 18 categories, and shows a dashboard after 20 games. Self-published — [ChessTensai](https://chesstensai.com/guides/free-chess-game-review-tools)
- Small open-source clones found on GitHub (2026):
  - **rookahead.com**: Stockfish 19, uses a "Legendary" label, 6 stars — [GitHub](https://github.com/rookahead/rookahead)
  - **whatsthisposition.com**: Stockfish 19, review from screenshots, chess.com extension, 7 stars — [GitHub](https://github.com/acunli/whatsthisposition)
  - **MoveLens**: an "offline-first PWA" with Retry mode, built on FastAPI — [GitHub](https://github.com/SanjayMarathi/MoveLens)
  - **T-Julsgaard/Chess-Review**: an extension that claims "1000+ daily users", 31 stars — [GitHub](https://github.com/T-Julsgaard/Chess-Review)
- 2026 vendor SEO comparison pages also exist for Audit Chess, Mated, Doathingy, ChessDNA, ChessDream, BetterChess, ImproveMyChess, and KingChess, each pushing "free chess.com game review alternatives" — [search results incl. auditchess.com](https://www.auditchess.com/chess-com-alternatives), [mated.gg](https://mated.gg/best-chess-game-review-websites), [chessdna.app](https://chessdna.app/learn/free-chess-com-game-review-alternative.html), [kingchess.io](https://www.kingchess.io/compare/chess-com-game-review-alternatives/)
- "Chess.c"-style clones: no site literally named "Chess.c" was found. The closest pattern is URL-hack clones such as **RV Chess**, where typing "rv" before chess.com in a game URL opens a Stockfish 19 review — [RV Chess](https://rvchess.com/extension)

### Inferences
- "Unlimited free review with Brilliant/Great labels, Stockfish in the browser" is now table stakes. At least 8 sites make exactly that pitch, so a new free reviewer cannot differentiate on review alone.
- Paid features have converged on AI coaching and explanations (Chessigma's Froggy/Supercoach, Chessiro, ChessTensai, Chess Compass's "coach"), trainers (opening trainer, Woodpecker, drills), multi-threading (Chess Compass), deeper search (Chess It Up), and ad removal.
- Chesskit and WintrChess, the two open-source references, both lack a "Miss" label, a real (WintrChess) or published (both) methodology document, an opening explorer, tablebases, offline/PWA support, and line drills. These are gaps a fully client-side app with those features could fill.
- Label naming is fragmented: Splendid/Perfect, Critical/Risky/Theory, genius/smart, precise/superb, Sigma, Legendary. This suggests sites avoid chess.com's exact trademarked-sounding names or want to brand themselves. Users still map everything back to "Brilliant/Great/Miss".

### Gaps
- Chessigma's exact current Stockfish version (its FAQ says 16, a third party says 17), its accuracy formula, and its estimated-Elo method are not published.
- Chess Compass's accuracy formula, any rating estimate, and whether its "coach" is an LLM.
- ChessMonitor's actual prices (they did not render) and whether it has any move-classification review.
- Chessvision.ai membership prices: not shown on pages fetched. A Lichess forum snippet says prices are location-dependent.

## Q2. UI/UX: first screen, time/clicks to first review, mobile vs desktop, classification visuals, eval graph, sound, themes; patterns worth copying

### Takeaway
The best flows are "username, then game list, then auto-start review". Chessigma also offers a search-box URL template and a one-click extension, and Chesskit auto-analyzes as soon as a game loads. Newer tools compete on review richness rather than speed to start: clickable key moments on the eval graph, time graphs, phase breakdowns, and coach text that highlights squares. Hard data on time-to-first-review is scarce. The only published figure is ChessGrader's "about one minute per game on a modern phone".

### Cited Findings
- **Chessigma**: the home page asks directly for a "Chess.com or Lichess username", and recent games load automatically. It exposes a sitelinks-search URL template `https://www.chessigma.com/games?username={search_term_string}` (schema.org SearchAction in page HTML). Its extension flow is "Finish a game on Chess.com or Lichess, click the extension, and your review opens here." — [Chessigma home](https://www.chessigma.com), [Chessigma download](https://www.chessigma.com/download)
- **Chesskit**:
  - Review **auto-starts** once a game is loaded: a `useEffect` triggers evaluation when `!gameEval && readyToAnalyse` — [analyzeButton.tsx](https://github.com/GuillaumeSD/Chesskit/blob/main/src/sections/analysis/panelHeader/analyzeButton.tsx)
  - The load dialog has separate chess.com, Lichess, and PGN inputs — [loadGame](https://github.com/GuillaumeSD/Chesskit/tree/main/src/sections/loadGame)
  - Predictive username search shows the most recently used names first (2025-06-16). There is a keyboard hotkey to flip the board (2025-06-09), a board-responsiveness redesign (2025-12-10), and a Safari/iOS toolbar fix (2026-04-14) — [commit log](https://github.com/GuillaumeSD/Chesskit/commits/main)
  - Defaults are depth 14 and MultiPV 3 — [states.ts](https://github.com/GuillaumeSD/Chesskit/blob/main/src/sections/analysis/states.ts)
  - It ships 30+ piece sets (alpha, cburnett, california, etc.) plus sound files — [public/piece](https://github.com/GuillaumeSD/Chesskit/tree/main/public/piece)
- **Chesskit open UX issues**: "Make Previous/Next Buttons Bigger" (#83), "Exporting feature" (#88, 13 comments), "Feature: Show next best move" (#71), "How is this an Inaccuracy and not a book move?" (#79), "Strange Splendid move calculation" (#46), "Issue loading game from Chess.com username" (#95, 2026-08-04) — [Chesskit issues](https://github.com/GuillaumeSD/Chesskit/issues)
- **WintrChess**: the root redirects (302) straight to `/analysis` (curl, 2026-12-05). The board orients to the user's color for imported games (2025-08-02 commit). It ships move, capture, castle, check, promote, and game-end sounds and 11 UI languages (de, en, es, fr, hi, mr, pl, pt, ru, vi, zh) — [WintrChess repo](https://github.com/WintrCat/wintrchess/tree/master/client/public)
  - Open UX issues: "bug(mobile): Can't scroll when touching from the overlays" (#21), "Lagging while analysing" (#32), "FR: start analisis right after the game was choosen" (#16, so it is **not** auto-start), "PNG export" (#35), and "annotated PGN download with blunders, brilliancies, and critical moments" (#11) — [WintrChess issues](https://github.com/WintrCat/wintrchess/issues)
  - Its predecessor added a "ping sound when evaluations finish processing" and an eval graph (2024-05-30) — [freechess commits](https://github.com/WintrCat/freechess/commits/master)
- **Chessiro** has several distinctive patterns — [Chessiro blog](https://chessiro.com/blog/inside-chessiro-game-review):
  - key moments marked on the eval graph, where clicking a peak or drop jumps to that position
  - an eval bar readable "in plain-language terms or as a number"
  - a move list showing classification and remaining clock time
  - a time graph with bars colored by move quality
  - coach text whose moves and squares highlight on hover or tap (green for strong, red for mistakes, yellow for key squares)
  - glossary-linked chess terms, voice read-aloud, and 24 languages
  - a report comparing time management, longest think, premoves, and opening/middlegame/endgame phases
- **Chess Compass**: patterns include "Explode the position" (all legal moves), "Ideal placement", and "Guess the move". Free users see ads "beside the board and along the bottom of the screen". Themes are a paid upsell, including a "custom theme editor". It markets that everything runs "on phones and tablets as well as computers" — [Chess Compass Premium](https://www.chesscompass.com/premium/), [Chess Compass home](https://www.chesscompass.com/home/)
- **ChessGrader** claims "about one minute per game on a modern phone" at 100k nodes per move — [ChessGrader](https://chessgrader.com/blog/best-free-chess-game-review-tools/)
- **Chessiro** says review "starts immediately" because analysis is local — [Chessiro blog](https://chessiro.com/blog/inside-chessiro-game-review)
- **Duolingo** launched a chess Game Review and published an engineering post on choosing "key moments" (HN, 2026-09-09) — [Duolingo blog](https://blog.duolingo.com/engineering-game-review/), [HN](https://news.ycombinator.com/item?id=49633940)
- **Mobile apps** exist for Chessigma (iOS, Android, 50K+ downloads, 1.19K reviews on Google Play) and ChessMonitor (iOS/Android) — [Google Play](https://play.google.com/store/apps/details?id=com.chessigma.app), [ChessMonitor](https://www.chessmonitor.com)

### Inferences
- Minimum-click benchmark (inferred from the flows above): Chessigma or Chesskit take about 3 interactions (type username, pick game, review auto-runs). The extension flow on Chessigma, RV Chess, and similar tools is 1 click from the chess.com game-over screen. A share link like Chesskit's `?pgn=` param is 0 clicks. WintrChess needs an extra "analyze" click, per issue #16.
- Patterns worth copying:
  - auto-start the review on game selection
  - remember recent usernames
  - a `?username=` deep link
  - a `?pgn=` share link
  - clickable key moments on the eval graph
  - a clock/time graph colored by move quality
  - a sound on review completion
  - board auto-orientation to the user's color
  - hover-to-highlight squares in explanations
  - multi-language UI (WintrChess's Vietnamese/Indian traffic suggests i18n pays off; see Q3)
- Pain points to avoid, from open issues: small prev/next buttons on mobile, overlays blocking scroll, lag during analysis, no export (annotated PGN or PNG), and confusing book-vs-inaccuracy labels.

### Gaps
- I could not run the live sites in a browser, so there are no measured time-to-first-review numbers, no screenshots of mobile layouts, and no first-paint timings. Only vendor claims and source code were available.
- Sound and theme details for Chessigma and Chess Compass beyond what their pages state.

## Q3. Traction and sentiment (GitHub, Reddit/HN/Product Hunt, traffic, praise/complaints)

### Takeaway
Chessigma is by far the largest free reviewer: Similarweb global rank about #5,000 with very high engagement. WintrChess is a distant second at about 0.8M visits/month. Chesskit and Chess Compass each have about 0.13M visits/month. Together, these figures suggest attention is consolidating toward the commercial player (an inference). Open-source star counts are modest (hundreds), and Hacker News is irrelevant as a channel. Sentiment on Chesskit and WintrChess centers on accuracy and brilliant labels disagreeing with chess.com.

### Cited Findings

**GitHub (search API, 2026-12-05)**

| Repo | Stars | Last push / commit | Notes |
|---|---|---|---|
| WintrCat/freechess | 839 | last commit 2025-08-02 | Abandoned |
| GuillaumeSD/Chesskit | 449 | last commit on main **2026-05-08** ("MoveClassification turn bug fixed") | 12 open issues |
| WintrCat/wintrchess | 279 | last commit on master **2026-02-03** ("patch security vulnerabilities"); GitHub reports pushed_at 2026-04-24 | 26 open issues; "Looking for maintainers!" |
| WintrCat/wintrchess-lib | 32 | npm "wintrchess" library | |

Sources: [Chesskit](https://github.com/GuillaumeSD/Chesskit), [Chesskit issues](https://github.com/GuillaumeSD/Chesskit/issues), [WintrChess](https://github.com/WintrCat/wintrchess), [WintrChess issues](https://github.com/WintrCat/wintrchess/issues), [freechess](https://github.com/WintrCat/freechess), [wintrchess-lib](https://github.com/WintrCat/wintrchess-lib)

- Third parties build bridge extensions for both: "One-click Chrome extension to analyze Chess.com games in Chesskit" ([FranVault1/chesskit-analyzer](https://github.com/FranVault1/chesskit-analyzer)) and a WintrChess chess.com bridge ([scodes73](https://github.com/scodes73/chess-analysis-wintrchess)).

**Traffic (third-party estimates; treat as rough)**
- **Chessigma** (Similarweb, Oct 2026): global rank **#5,060**, US #6,169, #17 in Games > Board and Card Games. Bounce rate 26.47%, **35.39 pages/visit**, 7:28 average visit. The most similar sites are lichess.org, chess.com, wintrchess.com, nextchessmove.com (#30,804), chessitup.com (#51,415), and chessvision.ai — [Similarweb](https://www.similarweb.com/website/chessigma.com/competitors/)
- Semrush put Chessigma at about 845K visits in Dec 2025 (Oct 2025 about 717K), 49% direct and 40% google — [Semrush (sv)](https://sv.semrush.com/website/chessigma.com/overview). That is older data. Given its Oct 2026 rank of #5,060, current traffic is likely much higher (an inference, not a cited figure).
- **WintrChess** (Semrush): Oct 2026 813.25K visits, Sep 657.88K, Aug 778.51K. 48.84% direct, 29.44% google. Countries: US 30%, **Vietnam 10%**, India 8.2%, Brazil 5.7%, Germany 3.5%. Global rank 59,560. Semrush lists chesskit.org (128.99K) and chesscompass.com (129.12K) as its competitors — [Semrush](https://www.semrush.com/website/wintrchess.com/overview/)
- **Chesskit** (Semrush, updated 2026-11-11): Oct 2026 128.99K visits, Sep 96.22K, **Aug 286.4K**. 54% direct, 14% google. US 20.6%, Germany 11.6%, India 9.7%. Global rank 250,683 — [Semrush (pt)](https://pt.semrush.com/website/chesskit.org/overview)

**Hacker News (Algolia API)**
- Essentially zero traction for the category. "Chessigma API" got 1 point (2026-11-06) — [HN](https://news.ycombinator.com/item?id=50388562). "Show HN: A chess analyzer that runs in the browser" (whyblunder) got 3 points (2026-09-16) — [HN](https://news.ycombinator.com/item?id=49720669). "Show HN: FireChess" got 1 point and 5 comments (2026-02-25) — [HN](https://news.ycombinator.com/item?id=47149131). "A Better Chess.com Game Review" got 1 point (2025-10-24) — [HN](https://news.ycombinator.com/item?id=45695137). No HN stories at all for Chesskit or WintrChess.

**Sentiment and quality disputes**
- Chessigma's self-published "Brilliant Benchmark" (100 chess.com brilliant moves, first run 2026-07-11, last run 2026-07-31) — [Chessigma benchmark](https://www.chessigma.com/benchmarks/brilliant):
  - Caught: Chessigma 93, Chessiro 90, WintrChess 45, Chessitup 41, **Chesskit 23**
  - Precision: Chessigma 95%, Chessiro 75%, WintrChess 73%, Chessitup 62%, Chesskit 51%
  - Over-calls per 1,000 moves: Chessigma 0.7, others 2.3 to 4.2
  - An earlier run had Chessigma 82, Chessiro 39, Chessitup 24
  - **Conflict of interest**: Chessigma authored it and uses chess.com as ground truth
- ChessGrader compared its estimated Elo with Chessigma's on 5 games: mean difference 125 Elo, maximum 350 — [ChessGrader](https://chessgrader.com/blog/best-free-chess-game-review-tools/)
- WintrChess complaints:
  - a chess.com forum thread reports it "marked standard moves as 'brilliant'" and called a move a blunder while recommending it as best (snippet) — [chess.com forum](https://www.chess.com/forum/view/community/vive-la-wintrchess?lc=1)
  - a 2024 chess.com blog praised it as a free alternative with all icons and two engine lines but "no coach explanations" (snippet) — [chess.com blog](https://www.chess.com/blog/GM_of_Australia/free-game-review-with-wintrcat)
  - GitHub issues: "MASSIVE Difference In Accuracy b/w wintrchess and chess.com" (#7), "refining the accuracy and elo calculation parameters" (#24), "Proposal: improved overall game accuracy" (#39), "Analysis failed; your device or browser could be outdated." (#9) — [WintrChess issues](https://github.com/WintrCat/wintrchess/issues)
- Chesskit complaints: "Strange Splendid move calculation" (#46), "How is this an Inaccuracy and not a book move?" (#79), "Issue loading game from Chess.com username" (#95), "Chess 960 PGN import castling error" (#52) — [Chesskit issues](https://github.com/GuillaumeSD/Chesskit/issues)
- AlternativeTo lists Chessigma as free and ad-free, with no user reviews at indexing time — [AlternativeTo](https://www.alternativeto.net/software/chessigma/about/)

### Inferences
- Users judge free reviewers mainly by **how closely Brilliant/Great/accuracy match chess.com**. Divergence is the top complaint for both open-source tools. A new app should publish its methodology and possibly calibrate to chess.com-like outputs, or explicitly explain why it differs.
- Chesskit's traffic drop from Aug to Sep 2026 (286K to 96K) coincides with a period of no commits after May 2026. That is plausible evidence of stagnation, but the drop could also be a seasonal or Semrush-model artifact.
- Chessigma's 35 pages/visit and roughly 7.5-minute sessions suggest the review-plus-trainer loop retains users well. A pure "one review and leave" tool would not show this.
- WintrChess's Vietnam (10%) and India traffic plausibly comes from its 11-language i18n.

### Gaps
- **Reddit** (r/chess, r/chessbeginners, r/lichess) could not be fetched (HTTP 403 "Blocked"), and web search returned no Reddit threads for these tools. Reddit reception is therefore unverified.
- Product Hunt: no listings found for Chesskit, WintrChess, Chessigma, or Chess Compass.
- No Similarweb visit totals were readable, only ranks. Chess Compass's traffic is only known via Semrush's competitor list.

## Q4. Technology and performance (framework, engine download size, offline, COOP/COEP, review speed, privacy)

### Takeaway
Nearly every competitor runs Stockfish client-side as WASM. Most avoid cross-origin isolation by using single-threaded builds: Chesskit runs N parallel single-threaded workers, and Chess Compass gives free users 1 core and sells multi-threading. ChessMonitor is the only one observed sending COOP/COEP headers. Full-NNUE engine builds are very large (about 72 to 113 MB uncompressed), so tools default to "lite" nets (about 7 MB). None of the main competitors advertises offline/PWA review.

### Cited Findings

**Chesskit**
- Stack: Next.js 16.2.3 static export (`output: "export"`), React 19.2.5, MUI 6, Jotai, react-chessboard, chess.js, recharts, `idb` (IndexedDB), and Firebase Analytics plus Sentry. Deployed on S3 behind AWS CDK, with engines cached immutably for 365 days — [package.json](https://github.com/GuillaumeSD/Chesskit/blob/main/package.json), [next.config.ts](https://github.com/GuillaumeSD/Chesskit/blob/main/next.config.ts), [cdk/app-stack.ts](https://github.com/GuillaumeSD/Chesskit/blob/main/cdk/app-stack.ts)
- Engine file sizes on disk (repo, uncompressed):

| Build | Size |
|---|---|
| Stockfish 18 lite-single.wasm | **7.3 MB** |
| Stockfish 18 full single | **6 parts × 18.8 MB ≈ 113 MB** |
| Stockfish 17.1 full single | 6 parts × 13.2 MB ≈ 79 MB |
| Stockfish 17.1 lite | 7.3 MB |

  Source: [public/engines](https://github.com/GuillaumeSD/Chesskit/tree/main/public/engines)
- Parallelism without SharedArrayBuffer: it spawns multiple single-threaded Stockfish Web Workers. The recommended count is max(1, cores−4, ⌊2·cores/3⌋), capped by `navigator.deviceMemory` and by device type (8 desktop, 4 mobile, 2 iOS) — [worker.ts](https://github.com/GuillaumeSD/Chesskit/blob/main/src/lib/engine/worker.ts)
- No COOP/COEP, SharedArrayBuffer, or crossOriginIsolated references appear in the source. chesskit.org is served by "AmazonS3" with no isolation headers (curl, 2026-12-05) — [Chesskit repo](https://github.com/GuillaumeSD/Chesskit)
- There is a `site.webmanifest` but no service-worker code (inferred from source inspection), so there is no offline review — [public/](https://github.com/GuillaumeSD/Chesskit/tree/main/public)
- It uses Lichess cloud-eval to skip engine work on known positions and fixed "lichess api 429 in game eval" on 2026-04-13. This shows rate-limit exposure when many users hit cloud-eval — [lichess.ts](https://github.com/GuillaumeSD/Chesskit/blob/main/src/lib/lichess.ts), [commit log](https://github.com/GuillaumeSD/Chesskit/commits/main)
- Privacy: games are stored in a browser IndexedDB ("Store your games in your browser database"), and Firebase logs an "analyze_game" event — [README](https://github.com/GuillaumeSD/Chesskit), [firebase.ts](https://github.com/GuillaumeSD/Chesskit/blob/main/src/lib/firebase.ts)

**WintrChess**
- Stack: a React 18 client bundled with webpack, i18next, zustand, react-query, recharts, react-chessboard, and the ALTCHA captcha. The server runs Express 4, Mongoose/MongoDB, better-auth, and nodemailer. It is served via Cloudflare ("x-powered-by: Express") — [client package.json](https://github.com/WintrCat/wintrchess/blob/master/client/package.json), [server package.json](https://github.com/WintrCat/wintrchess/blob/master/server/package.json); headers via curl 2026-12-05
- Engines: Stockfish 17 lite-single.wasm at 6.9 MB, full single at 6 × 12 MB ≈ 72 MB, and an asm.js fallback at 9.5 MB. It sends no COOP/COEP — [client/public/engines](https://github.com/WintrCat/wintrchess/tree/master/client/public/engines)

**Chess Compass**
- A Next.js site on Cloudflare (`x-powered-by: Next.js`). No COOP/COEP was seen on its home page (curl 2026-12-05). It runs Stockfish 19 WASM, with the free tier on 1 core and Premium using "all cores", so the analysis route presumably enables isolation — [Chess Compass Premium](https://www.chesscompass.com/premium/)

**Chessigma**
- A Next.js site on Vercel with assets on cdn.chessigma.dev, and desktop apps of about 95 to 124 MB (Electron-size). It says "We don't interact with your account at all. We just fetch publicly available game data through their API." — [Chessigma download](https://www.chessigma.com/download), [Chessigma analysis](https://chessigma.com/products/analysis)

**ChessMonitor**
- Sends `cross-origin-opener-policy: same-origin` and `cross-origin-embedder-policy: require-corp` (served via BunnyCDN; curl 2026-12-05). This is consistent with multi-threaded Stockfish 19 WASM — [ChessMonitor](https://www.chessmonitor.com)

**AnalyzePGN**
- Server-side, the opposite approach: cloud Stockfish 19 on up to 192 EPYC cores, with Syzygy 6-piece tablebases on servers with 64+ cores — [AnalyzePGN](https://analyze-pgn.com)

**Review speed and depth (vendor claims)**
- ChessGrader: 100k nodes per move, about 1 minute per game on a modern phone — [ChessGrader](https://chessgrader.com/blog/best-free-chess-game-review-tools/)
- Chess It Up: free at depth 12 — [Chess It Up](https://chessitup.com)
- Chesskit: default depth 14, MultiPV 3 — [states.ts](https://github.com/GuillaumeSD/Chesskit/blob/main/src/sections/analysis/states.ts)
- ChessTensai notes that "a slow phone gives shallower analysis" — [ChessTensai](https://chesstensai.com/guides/free-chess-game-review-tools)

### Inferences
- For a GitHub Pages app, which cannot set COOP/COEP response headers, Chesskit's **parallel single-threaded workers** pattern is the proven way to get multi-core throughput for whole-game review without cross-origin isolation. A coi-serviceworker shim is the alternative for single-position multi-threaded analysis. This is an inference from the code; GitHub Pages header limits are not cited here.
- Defaulting to a lite net (about 7 MB) and offering the full net as an opt-in download is the norm. Shipping a 70 to 110 MB full net by default would hurt time-to-first-review, especially on mobile.
- Offline/PWA review, a local tablebase, and a local opening explorer are not advertised by Chessigma, Chesskit, WintrChess, or Chess Compass. These are genuine differentiators for a fully client-side app.
- Reliance on Lichess cloud-eval brings 429 rate-limit risk at scale (Chesskit hit this).

### Gaps
- Measured transfer sizes (gzip/brotli) and real review times for a 40-move game were not benchmarked; no live browser runs were possible.
- Chessigma's and Chess Compass's exact engine builds (lite or full, thread counts) and whether either uses a service worker or offline caching.
- Whether Chess Compass's Premium multi-threading uses COOP/COEP headers on analysis routes or a service-worker shim.

## Q5. Distribution: how these tools acquire users

### Takeaway
Acquisition relies on four things: (1) SEO against "free chess.com game review", where nearly every vendor runs comparison and alternative pages, (2) direct/brand traffic (about 49 to 54% for Chessigma, WintrChess, and Chesskit), (3) browser extensions that inject a "free review" button on chess.com's game-over screen, and (4) for Chessigma, multi-platform apps plus an API. Extension installs are fragmented and mostly small; the largest found is about 40K users. Hacker News is not a channel.

### Cited Findings
- Traffic mix: Chessigma (Dec 2025) 49% direct, 40% google — [Semrush](https://sv.semrush.com/website/chessigma.com/overview); WintrChess (Oct 2026) 48.8% direct, 29.4% google, 39.7K organic — [Semrush](https://www.semrush.com/website/wintrchess.com/overview/); Chesskit (Oct 2026) 54% direct, 14% google — [Semrush](https://pt.semrush.com/website/chesskit.org/overview)
- SEO content war: vendor-authored "best free game review tools 2026" pages from ChessGrader (2026-11-12), ChessTensai (2026-10-28), Audit Chess, Mated, ChessDNA, ChessDream, KingChess, BetterChess, and others. Each ranks itself and frames itself against chess.com's 1-review/day limit — [ChessGrader](https://chessgrader.com/blog/best-free-chess-game-review-tools/), [ChessTensai](https://chesstensai.com/guides/free-chess-game-review-tools), [Audit Chess](https://www.auditchess.com/chess-com-alternatives), [BetterChess](https://betterchess.co/chess-com-game-review-free). Chessigma's own FAQ contrasts with chess.com's "one game review per day" — [Chessigma](https://www.chessigma.com)
- Chessigma also publishes benchmark pages as linkable content — [Brilliant Benchmark](https://www.chessigma.com/benchmarks/brilliant)

**Chrome Web Store extensions (scraped 2026-12-05)**

| Extension | Users | Rating | Updated | What it does |
|---|---|---|---|---|
| "Chess Analyzer – Free Game Review" | **40,000** | 3.6/5 (56 ratings) | 2026-11-29 | Adds a review button on chess.com's game-over window; Stockfish 19 in the browser; "Nothing runs on a paid server" — [CWS](https://chromewebstore.google.com/detail/chess-analyzer-free-game/klhidcpkkhfcpmjhhikchaikmbefiajf) |
| Chessigma extension | 1,000 | 4.3/5 (7 ratings) | — | [CWS](https://chromewebstore.google.com/detail/chessigma-free-chess-game/bcgdcfpmengdnbjjoedmcljanocagdeb) |
| Chessvision.ai Position Scanner | 100K+ (own page, 2026-10-29) | 4.6/5 (784 ratings) | 2026-03-28 | [CWS](https://chromewebstore.google.com/detail/johejpedmdkeiffkdaodgoipdjodhlld), [Chessvision](https://chessvision.ai/chess-extension) |
| Free Chess Analyser | 747 | — | 2025-08-26 | [CWS](https://chromewebstore.google.com/detail/free-chess-analyser/jmngbgemffchkkpckadbipgliapofdna) |
| Oakmate – Game Review | 674 | — | 2025-09-19 | [CWS](https://chromewebstore.google.com/detail/oakmate-game-review/fdledmdlgggnfddaeillbpahblnblbne) |
| Chess Helper (sends games to freechessreview.com) | 601 | — | — | [CWS](https://chromewebstore.google.com/detail/chess-helper-free-analysi/jikbapnldlagjeghbghipabcimjmmekg) |
| Lichess Review (sends chess.com games to Lichess) | 95 | — | 2024-05-01 | [CWS](https://chromewebstore.google.com/detail/lichess-review/opmhgageiddnmbafeeokbcmapokjbepk) |
| ReviewChess | 26 | — | — | [CWS](https://chromewebstore.google.com/detail/reviewchess/pjfdpaolioglipkladofobfhiieodmpp) |
| "Chess Analyzer — Analyze free" | 9 | — | — | [CWS](https://chromewebstore.google.com/detail/chess-analyzer-%E2%80%94-analyze/mimmooakeodbiepgcpoonmjanikpacpl) |
| "Chess Review — Free chess analysis" | — | 4.7/5 (19 ratings) | 2026-12-05 | GitHub claims "1000+ daily users" — [CWS](https://chromewebstore.google.com/detail/chess-review/pdbffcjdmcadihmnmenkadndbdbigfam), [GitHub](https://github.com/T-Julsgaard/Chess-Review) |

- Other review-button extensions without scraped counts: ChessRamp's "Analyze on ChessRamp" (Stockfish 18 Lite) — [ChessRamp](https://www.chessramp.com/extension); RV Chess's "RV Review" button, plus a URL-prefix trick ("rv" before chess.com) — [RV Chess](https://rvchess.com/extension)
- Multi-platform: Chessigma ships iOS, Android (50K+ downloads), Mac/Windows/Linux desktop, a Chrome extension, a chess.com club, YouTube, X, and a developer API — [Chessigma download](https://www.chessigma.com/download), [Google Play](https://play.google.com/store/apps/details?id=com.chessigma.app), [HN: Chessigma API](https://news.ycombinator.com/item?id=50388562)
- Open-source "word of mouth": Chesskit's README includes a Discord invite, a public Notion feature backlog, and a star chart. WintrChess uses Discord and Ko-fi — [Chesskit README](https://github.com/GuillaumeSD/Chesskit), [WintrChess README](https://github.com/WintrCat/wintrchess/blob/master/readme.md)
- Hacker News launches in this category get 1 to 3 points — [HN whyblunder](https://news.ycombinator.com/item?id=49720669), [HN ChessLit](https://news.ycombinator.com/item?id=50139093)

### Inferences
- A one-click button on chess.com's game-over screen is the highest-intent entry point, but the extension market is crowded and installs are small except for one 40K-user listing (rated 3.6/5). Building an extension is cheap and fits a client-side app (open `yourapp/#pgn=...`), but it should not be the main growth bet.
- Brand/direct traffic is about half of all traffic for the leaders. Once users find a reviewer they bookmark it, so early SEO plus a memorable deep-link scheme (`?username=`, `?pgn=`, URL-prefix tricks) compound.
- The SEO niche "free chess.com game review" is saturated with vendor comparison pages in 2026. Ranking will likely require differentiated hooks: offline/PWA, opening explorer plus tablebase in one free tool, no ads and no account, open source, and a published, benchmarked methodology.

### Gaps
- No Reddit data on which launch posts drove traffic (Reddit blocked).
- Chrome Web Store user counts for the Chess It Up, ChessRamp, RV Chess, and WintrChess/Chesskit bridge extensions were not collected.
- No public Product Hunt launches were found for any of the main tools.
