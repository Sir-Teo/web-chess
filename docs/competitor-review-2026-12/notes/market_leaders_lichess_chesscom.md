# Market leaders: Lichess and Chess.com analysis, game review and play-vs-computer (as of 2026-12-05)

Method note: lichess.org, chess.com and support.chess.com returned HTTP 403 (Cloudflare) to direct fetches. Lichess facts below are therefore taken mostly from source code on the `master` branches of lichess-org repos (lila, fishnet, api, stockfish-web, mobile), fetched 2026-12-05, plus search-engine summaries of Lichess blog and changelog posts. Chess.com facts come from search-engine summaries of help-center, news and changelog pages, Chess.com forum threads, and dated third-party guides. Where a claim rests only on a search summary or a third-party page, it says so. Reddit could not be searched (the search tool blocks reddit.com), so user sentiment comes from Chess.com and Lichess forums, Trustpilot, app-store summaries and Substack.

## 1. Lichess: analysis board, Studies, explorer, tablebase, computer opponent, puzzles, Insights, mobile app. What changed in 2024-2026?

### Takeaway
In late 2026 Lichess's analysis stack is still free and unlimited at the feature level, and it has become stronger and more client-side. The browser engine picker now offers Stockfish 19 (94 MB), a 1 MB Stockfish 19 "smallnet" (the default) and a Stockfish 20 dev build. 2026 added tactic-motif visuals, maneuver arrows for the top engine line, accuracy split by game phase and a partial 8-piece tablebase. The Flutter mobile app gained offline play against the computer (12 levels plus a practice mode), Stockfish 18 and then 19, Maia opponents and a November 2026 redesign. One change matters for third-party apps: the official API spec now lists the opening explorer endpoints (explorer.lichess.org) as requiring OAuth2. Cloud eval and the tablebase still need no authentication.

### Cited Findings

**Local engine builds (browser analysis)**
- The lila engine registry (current `master`) lists browser engines in decreasing strength: "Stockfish 20 dev · 132MB" (`sf_dev`), "Stockfish 19 · 94MB" (`sf_19`), and "Stockfish 19 · 1MB" (`sf_19_smallnet`). The 1 MB smallnet is flagged `preferred: true`, which makes it the default. Also listed are Fairy-Stockfish 14+ NNUE builds for 7 variants, plus legacy SF 14 NNUE, SF 11 HCE, single-threaded "Stockfish WASM" and asm.js "Stockfish JS" fallbacks that apply only when the browser lacks features — [lila engines.ts](https://github.com/lichess-org/lila/blob/master/ui/lib/src/ceval/engines/engines.ts)
- Each modern build has a "relaxed SIMD" twin (`*_relaxed-simd.js`). Browsers that support relaxed SIMD get it, and the plain-SIMD build is marked `obsoletedBy: 'relaxedSimd'` — [lila engines.ts](https://github.com/lichess-org/lila/blob/master/ui/lib/src/ceval/engines/engines.ts)
- Node-efficiency calibration against fishnet, the server analysis: SF 19 and SF 20 dev are rated 1.0x fishnet per node, and the 1 MB smallnet 0.146x. That figure was measured with fastchess, 200-round binary searches, 1 thread — [lila engines.ts](https://github.com/lichess-org/lila/blob/master/ui/lib/src/ceval/engines/engines.ts)
- Minimum device memory: 2560 MB for SF 19 / SF 20 dev, 1536 MB for the smallnet. The big nets also carry `supportsCloudEval: true`. The smallnet does not — [lila engines.ts](https://github.com/lichess-org/lila/blob/master/ui/lib/src/ceval/engines/engines.ts)
- The stockfish-web repo README lists the builds as `sf_19_smallnet` (SF 19 with the sscg13/size-optimize-nnue rebase, net nn-61e7af4bb97d.nnue), `sf_19` (net nn-1a298aa575a0.nnue), `sf_dev` (dev-20261121-1c6f497a) and `fsf_14`. It describes the package as "optimized for the lichess.org website" and "not straight-forward to load and use". Builds use emscripten `-O3 --closure=1`, optional PGO, and a configurable `-sPTHREAD_POOL_SIZE` — [lichess-org/stockfish-web](https://github.com/lichess-org/stockfish-web)
- Superseded: Stockfish 17/17.1/18 builds are no longer in the web picker on `master`. Mobile moved to Stockfish 18 in the March 2026 cycle — [newreleases.io v0.21.9](https://newreleases.io/project/github/lichess-org/mobile/release/v0.21.9) — and reportedly to Stockfish 19 in v0.28.4 (Sept 2026, per secondary sources) — [whatsnew.fyi summary via search](https://whatsnew.fyi/product/lichess-mobile); [gamesranker](https://gamesranker.com/games/lichess/)

**Analysis board features and interactions**
- Keyboard shortcuts in the analysis board source:
  - Navigation: ←/k and →/j to step; ↑/0/Home and ↓/$/End to jump; Shift+←/→ for the previous/next branch; Shift+↑/↓ to step between lines.
  - Engine: `space` plays the engine's best move, or toggles the engine. `l` toggles the local engine.
  - Display toggles: `a` best-move arrows, `v` variation arrows, `x` threat mode, `z` mainline-analysis visibility, `Shift+C` comments, `Shift+I` inline notation.
  - Other: `f` flip, `e` opening explorer, `Shift+space` plays the top explorer move, `b` board editor, `h` action menu, `?` help dialog. A lone Shift or Ctrl press cycles variation forks.
  - Source: [lila keyboard.ts](https://github.com/lichess-org/lila/blob/master/ui/analyse/src/keyboard.ts)
- The same file shows the board's modes: "practice" (play against the engine from the current position), "retro" ("Learn from your mistakes"), and "gamebook" (interactive study lessons). `space` is disabled while solving in those modes — [lila keyboard.ts](https://github.com/lichess-org/lila/blob/master/ui/analyse/src/keyboard.ts)
- 2026 analysis additions:
  - February 2026: visual motifs for tactics and "piece maneuver arrows for the top engine line" — [Lichess Changelog Feb 2026 (search summary)](https://lichess.org/forum/lichess-feedback/lichess-changelog-february-2026); [More Than a Half-Year Update 2026 (search summary)](https://lichess.org/@/lichess/blog/more-than-a-half-year-update-2026/Bu77Rba1)
  - August 2026: computer analysis shows accuracy broken down by opening, middlegame and endgame — [Lichess Changelog August 2026 (search summary)](https://lichess.org/forum/lichess-feedback/lichess-changelog-august-2026)
  - Also in 2026: right-click options to copy sub-variations and prune to the main line, computer annotations included in downloaded imported games, and a light theme with a custom background image — [Lichess blog index / changelogs (search summary)](https://lichess.org/@/Lichess/blog)
- Server analysis ("Request a computer analysis") runs the latest Stockfish on Lichess servers (fishnet). A "Learn from your mistakes" button then appears. The feature is described as free and unlimited, with no ads — [Lichess blog: Learn from your mistakes](https://lichess.org/@/lichess/blog/learn-from-your-mistakes/WFvLpiQA); [lichess.org/features](https://lichess.org/features)
  - It requires a prior server analysis — [Lichess forum (search summary)](https://lichess.org/forum/lichess-feedback/learn-from-mistakes-feature-no-longer-exists-after-requesting-computer-analysis)
- Server-analysis request limits (code): `maxPerDay = 40` and `maxPerWeek = 200` per user. The daily cap falls to 2/3 once weekly use passes 2/3 of the weekly cap. There is also a per-IP limit of 120 requests/day — [lila FishnetLimiter.scala](https://github.com/lichess-org/lila/blob/master/modules/fishnet/src/main/FishnetLimiter.scala)
  - So "unlimited" applies to the feature, not to the number of server analyses.
- Accuracy formula (code):
  - Per move: accuracy = 103.1668·e^(−0.04354·ΔWin%) − 3.1669, plus a +1 "uncertainty bonus", clamped to 0-100. A move that does not lower win% scores 100.
  - Per game: the mean of a volatility-weighted mean and a harmonic mean. Window size is (plies−1)/10, clamped to 2-8, and window std-dev weights are clamped to 0.5-12.
  - Source: [lila AccuracyPercent.scala](https://github.com/lichess-org/lila/blob/master/modules/analyse/src/main/AccuracyPercent.scala)
- Move judgements are only Inaccuracy (?!), Mistake (?) and Blunder (??). Thresholds are a winning-chance drop of ≥0.1, ≥0.2 and ≥0.3 on Lichess's −1..+1 scale. Mate created or lost has special rules: for example, a lost mate is only an Inaccuracy if the eval is still >+999 cp — [lila Advice.scala](https://github.com/lichess-org/lila/blob/master/modules/tree/src/main/Advice.scala)
  - There is no Brilliant/Great/Best/Book taxonomy.
- Cloud eval API: "about 320 million positions" cached, up to 5 variations, `security: []` (no auth) — [lichess-org/api api-cloud-eval.yaml](https://github.com/lichess-org/api/blob/master/doc/specs/tags/analysis/api-cloud-eval.yaml)

**Opening explorer and tablebase**
- The features page says "all features are free for everybody, forever". It lists a global opening explorer over 6,000,000,000 games and a personal explorer that also works on other players — [lichess.org/features (search summary)](https://lichess.org/features)
- The explorer appears in game analysis, the analysis board, Studies and Broadcasts. In endgames it is replaced by a tablebase explorer — [Lichess blog: Opening Explorer (search summary)](https://lichess.org/@/lichess/blog/opening-explorer/Vs0xMTAA)
- The official API spec now gives the explorer host as `explorer.lichess.org` (older docs and clients use `explorer.lichess.ovh`). The Masters, Lichess and Player endpoints all declare `security: - OAuth2: []` — [masters.yaml](https://github.com/lichess-org/api/blob/master/doc/specs/tags/openingexplorer/masters.yaml); [lichess.yaml](https://github.com/lichess-org/api/blob/master/doc/specs/tags/openingexplorer/lichess.yaml); [lichess-api.yaml](https://github.com/lichess-org/api/blob/master/doc/specs/lichess-api.yaml)
  - Third-party plugin docs say authentication became required in March 2026 "to mitigate DDoS abuse", with a rate limit of 25 requests/minute per token. That figure is unverified against official docs — [Caissa plugin (obsidianstats)](https://www.obsidianstats.com/plugins/caissa); see also [tempo issue #3](https://github.com/aaweaver-actuary/tempo/issues/3) and [litchee PR #90](https://github.com/obazin/litchee/pull/90)
- The API supports OAuth "Authorization Code Flow with PKCE" for "unregistered and public clients (no client authentication, choose any unique client id)". It warns never to ship personal tokens in frontend bundles — [lichess-api.yaml](https://github.com/lichess-org/api/blob/master/doc/specs/lichess-api.yaml)
- The tablebase endpoint (`tablebase.lichess.org`) declares `security: []`, so no auth — [tablebase standard.yaml](https://github.com/lichess-org/api/blob/master/doc/specs/tags/tablebase/standard.yaml)
- "op1" partial 8-piece tablebase, announced early 2026: it covers 8-piece positions with at least one white and one black pawn opposing each other, "63 TiB", built with Marc Bourzutschky. It is available on the analysis board and API (third-party summary dated 2026-02-07) and for download — [Lichess blog: Op1 (search summary)](https://lichess.org/@/lichess/blog/op1-partial-8-piece-tablebase-available/1ptPBDpC); [fooqux summary](https://fooqux.com/article/2684)

**Studies**
- Interactive lessons (gamebook mode) guide the viewer with hints and right/wrong feedback. The mode is set per chapter — [Lichess blog: Interactive Lessons](https://lichess.org/@/lichess/blog/interactive-lessons/WtDErSQA); [Lichess forum (search summary)](https://lichess.org/forum/general-chess-discussion/how-do-i-make-a-study-interactive)
- Collaborative editing works across multiple users, and chapters can be reordered, duplicated and moved — [Mintlify lila docs mirror (secondary)](https://mintlify.com/lichess-org/lila/features/studies)
- A 64-chapter limit is cited only in a 2021 user guide (dated, unverified for 2026) — [search summary](https://lichess.org/@/jomega/blog/general-use-of-lichess-studies/2dIoggNY)

**Play vs computer**
- Web "play with the computer" still uses server-side fishnet levels 1-8, and levels below 3 are bumped to 3 when the clock is under 60 s:

  | Level | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 |
  |---|---|---|---|---|---|---|---|---|
  | Movetime (ms) | 50 | 100 | 150 | 200 | 300 | 400 | 500 | 1000 |
  | Stockfish "Skill Level" | −9 | −5 | −1 | 3 | 7 | 11 | 16 | 20 |
  | Depth cap | 5 | 5 | 5 | 5 | 5 | 8 | 13 | 22 |

  Sources: [fishnet api.rs](https://github.com/lichess-org/fishnet/blob/master/src/api.rs); [lila FishnetPlayer.scala](https://github.com/lichess-org/lila/blob/master/modules/fishnet/src/main/FishnetPlayer.scala)
- The server adds a humanizing delay: 2 s before both sides have moved, then roughly 1.1% of remaining clock, accelerated with ply, capped and randomized ±50% — [lila FishnetPlayer.scala](https://github.com/lichess-org/lila/blob/master/modules/fishnet/src/main/FishnetPlayer.scala)
- No official personality-bot system on web was found. Third-party comparisons describe "Stockfish at 8 strength levels" with no personalities, plus hundreds of community BOT accounts, Maia among them — [checkmatex comparison](https://checkmatex.app/blog/chess-com-bots-vs-lichess-computer-2026); [lichess.org/player/bots](https://lichess.org/player/bots)
- The mobile app's offline computer was its most requested feature. It offers "12 difficulty levels" or a practice mode with instant feedback (blog, ~spring 2026) — [Lichess Mobile App Update (search summary)](https://lichess.org/@/Lichess/blog/lichess-mobile-app-update/VGPcQtN3)
  - Release notes for v0.21.9 list "Offline computer" (#2585), "Computer from position" (#2591), "Practice with computer" (#2594) and "Stockfish 18" (#2627) — [newreleases.io v0.21.9](https://newreleases.io/project/github/lichess-org/mobile/release/v0.21.9)
  - Later releases added Maia opponents, offline time controls and blindfold mode for offline computer games — [whatsnew.fyi (search summary)](https://whatsnew.fyi/product/lichess-mobile); [Lichess changelog (search summary)](https://lichess.org/changelog)

**Mobile app (Flutter)**
- The repo README says "Install Flutter … `flutter pub get`" — [lichess-org/mobile](https://github.com/lichess-org/mobile)
- Recent releases:
  - 0.29.1 (1 Oct 2026): Learn and Practice features, explorer date-range filter, new-study button, and "add PGN to study from analysis".
  - 0.30.1 (15 Oct): board photo to editor, new puzzle themes, iOS Live Activity.
  - 0.31.8 (16 Nov): iOS "Liquid Glass" redesign, broadcast calendar, computer name/level shown in analysis, threat-mode fix.
  - 0.31.9 (27 Nov): long-running eval released in background.
  - 0.32.1 pre-release (3 Dec): Android daily-puzzle widget, account switcher.
  - Source: [lichess-org/mobile releases](https://github.com/lichess-org/mobile/releases)

**Puzzles / Insights**
- The mobile puzzle dashboard gained "strengths and improvement areas" (v0.21.9) — [newreleases.io v0.21.9](https://newreleases.io/project/github/lichess-org/mobile/release/v0.21.9)
- The puzzle collection is public domain and downloadable — [lichess-api.yaml](https://github.com/lichess-org/api/blob/master/doc/specs/lichess-api.yaml)

### Inferences
- Lichess's default-to-smallnet choice (1 MB, ~0.15x node efficiency) suggests that first-load speed beats raw strength for casual analysis. A client-side app should copy this: default to a small net and offer the 90+ MB net as an opt-in "Pro" download with a size label in the picker.
- Lichess's review is minimalist: accuracy %, three error grades, an eval graph and Learn-from-mistakes. A product with Chess.com-style grades on top of Lichess-style free/unlimited analysis sits between the two leaders, and that is a real gap.
- The explorer auth requirement is the biggest external-dependency risk for a "free, fully client-side" app. Anonymous explorer calls from the browser will likely fail. Options: "Login with Lichess" via PKCE (supported for public clients), degrade gracefully (cached top-N openings), or ship a small bundled ECO/opening book. Tablebase and cloud-eval calls can stay anonymous.
- The 2026 mobile app now covers "offline play vs engine with levels + practice mode", so offline PWA play is table stakes rather than a differentiator against Lichess on phones.

### Gaps
- Exact date and wording of the explorer auth change, and the official per-token rate limit: lichess.org pages were blocked, so only the API spec and third-party claims could be read.
- Lichess Insights 2024-2026 changes: none found.
- Exact current Studies chapter limit: only a 2021 figure was found.
- Exact mobile 12-level mapping (depth/skill/time) was not retrieved.
- Download size of the analysis page's JS/CSS bundles: lichess.org was blocked, so it could not be measured.

## 2. Chess.com: Game Review, Analysis board, bots, free vs paid, and 2025-2026 AI/LLM coaching changes

### Takeaway
Chess.com's moat is presentation and coaching on top of a Stockfish backend:
- a narrated "Coach" walk-through of Key Moments
- a 10-plus-label move taxonomy (Brilliant … Blunder, plus Miss)
- a per-game "Game Rating"
- "Retry" for missed key moves
- 2026 additions: Takeaways/Report Card (July), pause-on-move-type (May) and Skills (October)

Free users get one full Game Review per day. Platinum ($10.99/mo) is the cheapest unlimited tier, and Diamond ($16.99/mo or $119.99/yr in the US) adds coach explanations on every move and Insights. Coaching "AI" is mainly scripted explanations voiced by licensed ElevenLabs clones of star players (November 2025). No native LLM chat about your own games was found.

### Cited Findings

**Game Review mechanics**
- Game Review compares every move with the engine, grades each move, and gives each player an accuracy score and a Game Rating. Clicking "Start Review" lets the virtual coach walk through Key Moments, defined as "a critical move … that significantly influences the outcome" — [support.chess.com: How does Game Review work? (search summary)](https://support.chess.com/en/articles/8584089-how-does-game-review-work); [chess.com terms: Game Review](https://www.chess.com/terms/game-review)
- "Retry" replays a key position so the user can find a better move, and shows "what your accuracy would have been if you had found better moves" — [chess.com news: Game Review launch (search summary)](https://www.chess.com/news/view/chesscom-releases-new-game-review)
- Game Rating is "not your Chess.com rating and may be much higher or lower than your actual playing strength" — [support.chess.com (search summary)](https://support.chess.com/en/articles/8584089-how-does-game-review-work)
  - Users allege it depends heavily on players' listed ratings — [forum: "Estimated game rating is a LIE"](https://www.chess.com/forum/view/general/game-review-estimated-game-rating-is-a-lie-and-deceit)
- Move classifications (help article, via search summaries):
  - Brilliant (!!) is "a good piece sacrifice" that is best or nearly best, does not leave you in a bad position, and is not played when you were already completely winning.
  - Great (!) is a move "critical to the outcome", such as losing→equal, equal→winning, or the only good move.
  - Miss means "fail[ing] to capitalize on your opponent's mistake".
  - Most labels come from an "Expected Points Model", and Brilliant/Great are more generous for lower-rated players.
  - Exact thresholds are not published; third-party numbers are reverse-engineered.
  - Sources: [support.chess.com: How are moves classified? (search summary)](https://support.chess.com/en/articles/8572705-how-are-moves-classified-what-is-a-blunder-or-brilliant-etc); [onepawn](https://onepawn.io/learn/chess-move-classifications); [ChessGrader](https://chessgrader.com/blog/chess-move-classifications/)
- A blunder "must lose material or allow a forced checkmate". Moves that previously counted as blunders for missing an opportunity are now "Miss" — [forum thread quoting the announcement (search summary)](https://www.chess.com/forum/view/game-analysis/miss-101)
- Redesign history:
  - "Complete redesign" (dated July 2024 by a third party): coach front-and-center, engine's recommended move easier to see, and premium members get "feedback on their moves on the fly" — [chess.com news: Game Review design update (search summary)](https://www.chess.com/news/view/game-review-design-update); [playsquareone guide](https://playsquareone.com/guides/chesscom-game-review-alternative)
  - Later: "Report card with performance rating and grading", visual explanations of pieces and tactics — [chess.com news: Game Review v2 (search summary)](https://www.chess.com/news/view/chesscom-launches-game-review-v2)
  - "Course check": flags deviations from your Chess.com course repertoire — [chess.com news (search summary)](https://www.chess.com/news/view/announcing-game-review-course-check)
- 2026 changelog entries (Chess.com product changelog, last updated 1 Dec 2026, via search summary) — [chess.com: What's new](https://www.chess.com/blog/Product/whats-new-on-chess-com):
  - April 2026: step-back navigation after exploring a side line.
  - May 2026: Game Review can pause on chosen move types (for example every blunder or brilliant), plus a setting to turn off the Coach on the game-over screen.
  - 2 July 2026: "Takeaways" and an updated Report Card covering openings, tactics, strategy and endgames, with the full set reserved for Diamond.
  - 16 October 2026: "Skills", points across five skill categories earned as you play and review (Web/iOS/Android).

**Engine**
- Chess.com says Stockfish "powers all of Chess.com's analysis and Game Review". The Analysis page defaults to "a lite version of Stockfish", and users can switch to Torch (Chess.com's own engine) or Komodo. The cloud-engine setting affects only the Events page — [chess.com: How to use a chess engine (search summary; ~567 days old)](https://www.chess.com/article/view/how-to-use-chess-engine)
- Game Review runs server-side. Depth/nodes are not published — [ChessGrader](https://chessgrader.com/blog/is-chess-com-game-review-accurate/)
  - The older Stockfish 16 announcement says they "standardized the number of nodes analyzed per move" (superseded engine version) — [chess.com news: Stockfish 16](https://www.chess.com/news/view/stockfish-16-on-chesscom)

**Free vs paid (late 2026)**
- Basic (free): "one free Game Review every day". Viewing a previously generated review doesn't count toward the limit. Platinum and Diamond get unlimited reviews — [support.chess.com (search summary)](https://support.chess.com/en/articles/8584089-how-does-game-review-work)
  - A 2023 staff forum answer describes "shallower" extra reviews after the daily one — [playsquareone, Aug 2026](https://playsquareone.com/guides/chesscom-game-review-alternative)
- US prices (third-party, Aug–Nov 2026):

  | Plan | Monthly | Annual, per month |
  |---|---|---|
  | Gold | $6.99 | $4.17 |
  | Platinum | $10.99 | $6.67 |
  | Diamond | $16.99 | $10 ($119.99/yr) |

  All tiers had a 7-day free trial in August 2026 — [playsquareone, 13 Aug 2026](https://playsquareone.com/guides/chesscom-game-review-alternative); [pinclair, captured 14 Nov 2026 (search summary)](https://pinclair.de/en-us/blogs/news/chess-com-kosten)
  - Older and lower figures exist ($14.99 Diamond; $29/$49/$99 per year) and are superseded — [stork.ai](https://www.stork.ai/en/chess-com); [rsoblog](https://rsoblog.com/chess-com-gold-platinum-diamond-review/)
- India prices (taxes included, 3 Oct 2026): Gold ₹199/mo or ₹1,599/yr; Platinum ₹349 or ₹2,499; Diamond ₹549 or ₹3,799. There is also a ₹99 weekly Platinum pass and a ₹6,499/yr Diamond Friends & Family plan for up to 6 members — [checkmatex, 5 Oct 2026](https://checkmatex.app/blog/chess-com-gold-vs-platinum-vs-diamond-2026)
- Tier contents:
  - Gold removes ads and unlocks puzzles, lessons and bots, but not unlimited review.
  - Platinum is the first tier with unlimited review.
  - Diamond adds unlimited explanations, Insights/advanced stats and cloud analysis.
  - Free accounts get 3 puzzles/day and 1 Coach game/month.
  - Sources: [playsquareone](https://playsquareone.com/guides/chesscom-game-review-alternative); [checkmatex](https://checkmatex.app/blog/chess-com-gold-vs-platinum-vs-diamond-2026)
  - Chess.com's own plan list (updated 21 July 2026, via search summary) gives Platinum unlimited Game Review, puzzles and lessons, every bot and no ads — [thebackrank / search summary](https://thebackrank.com/blog/chess-com-diamond-vs-platinum)

**Bots / play vs computer**
- "Over 100 different bot personalities … all powered by Komodo". Adaptive personalities "challenge you more if you're doing well and ease off if you make mistakes". Some bots are locked for Basic members — [support.chess.com: Play bots (search summary)](https://support.chess.com/en/articles/8614091-how-can-i-play-against-the-chess-com-bots)
- A third-party count on 15 Nov 2026 found 218 bots on the Play Bots page in 14 categories, with Adaptive bots ranging 600–2000 — [chessmovefinder bots list](https://chessmovefinder.com/blog/chess-com-bots-elo-list)
- Early 2026: custom-position and assistance options were removed from personality bots and drew forum backlash. Staff said they would return, and a May 2026 blog says custom positions were restored (not verified on official pages) — [forum: Bot options changes remove functionality](https://www.chess.com/forum/view/site-feedback/bot-options-changes-remove-functionality); [chess.com blog: monthly bots](https://www.chess.com/blog/GuidanceForChessSucces/chess-com-new-monthly-bots-feature)
- Play Coach is an AI opponent that gives feedback during play, with a Hint button (announced ~mid-2025) — [chess.com news: Play Coach](https://www.chess.com/news/view/announcing-play-coach)

**AI coaching (2025-2026)**
- "Choose your coach" (November 2025): Magnus Carlsen, Hikaru Nakamura, Levy Rozman, Danny Rensch, Anna Cramling and the Botez sisters.
  - The voices are ElevenLabs generative clones built from star voice samples, following a dialogue tree.
  - The coach appears in Game Review, Puzzles, Lessons and Play Coach. All coaches give the same advice, and choosing one is free for all members.
  - Sources: [chess.com news: Choose your coach](https://www.chess.com/news/view/choose-your-coach-on-chesscom); [ElevenLabs blog](https://elevenlabs.io/blog/chess-dot-com-iconic-voices); [GamesBeat](https://gamesbeat.com/chess-com-will-let-you-choose-your-ai-coach-based-on-celebrity-voices/)
- No official Chess.com LLM chat ("ask about your game") was found as of late 2026. Third parties (Chessy, Improve My Chess "Ask", ChessGPT, aichess.coach) fill that niche — [search results](https://www.improvemychess.co/); [Chessy App Store](https://apps.apple.com/us/app/ai-chess-coach-chessy/id6761496636)

### Inferences
- Chess.com's value is the narrative layer: Key Moments, coach voice/explanations, Retry, Takeaways and Skills gamification. Engine strength is not the differentiator. A client-side app running Stockfish 19 locally can match or beat Chess.com's analysis depth for free, but it must invest in explanation and flow to compete on "review experience".
- Unlimited free reviews undercut Platinum's ~$80/yr core value proposition directly. Diamond's explanations and Report Card are harder to match without an LLM or a template engine.
- Chess.com hides its thresholds, which leaves room for a transparent, documented classification (publishing formulas the way Lichess does) as a trust differentiator.

### Gaps
- The official help-center text with exact classification thresholds and full plan matrix was not readable (403). Figures come via search summaries and third parties.
- Exact content of the free daily review, for example whether Coach explanations show for all moves or only some, is unconfirmed for 2026.
- Whether "Voice for Coach" dictation during practice is official is unverified.
- Whether Basic users can still access Insights at all, and Play Coach limits for Basic beyond "1 Coach game/month" (third party).

## 3. UX patterns that have become user expectations

### Takeaway
The baseline a new app is judged against:
- a vertical eval bar beside the board
- a clickable eval/advantage graph
- graded move glyphs inline in the move list (Lichess: ?!/?/??; Chess.com: coloured icons from Brilliant to Blunder)
- per-player accuracy %
- best-move and threat arrows
- one-key engine toggle and arrow-key navigation
- an explorer/tablebase panel
- a guided "next key moment / retry" flow
- many board and piece themes and selectable sound packs

Chess.com adds a coach avatar with speech bubbles and voice, and a per-game rating number.

### Cited Findings
- Lichess's shortcut set is the de facto power-user standard (arrows/j/k, Home/End, `space` best move, `l` engine, `x` threat, `a`/`v` arrows, `e` explorer, `f` flip, `?` help) — [lila keyboard.ts](https://github.com/lichess-org/lila/blob/master/ui/analyse/src/keyboard.ts)
- Lichess judgement glyphs are standard NAG glyphs: dubious ?!, mistake ?, blunder ?? — [lila Advice.scala](https://github.com/lichess-org/lila/blob/master/modules/tree/src/main/Advice.scala)
- Lichess offers 40 2D piece sets (cburnett default, plus merida, alpha, maestro, staunty, horsey, xkcd, letter, disguised and others) and 11 3D sets. There are 45 board-theme entries and 11 sound sets: standard, silent, speech, piano, nes, sfx, futuristic, lisp, woodland, robot, music — [PieceSet.scala](https://github.com/lichess-org/lila/blob/master/modules/pref/src/main/PieceSet.scala); [Theme.scala](https://github.com/lichess-org/lila/blob/master/modules/pref/src/main/Theme.scala); [SoundSet.scala](https://github.com/lichess-org/lila/blob/master/modules/pref/src/main/SoundSet.scala)
- 2026 Lichess analysis UX trends are visual teaching aids: tactic-motif overlays, maneuver arrows for the top engine line, and accuracy by game phase — [half-year update 2026 (search summary)](https://lichess.org/@/lichess/blog/more-than-a-half-year-update-2026/Bu77Rba1); [Aug 2026 changelog (search summary)](https://lichess.org/forum/lichess-feedback/lichess-changelog-august-2026)
- Chess.com patterns:
  - Coach-led "Start Review", Key Moments and Retry — [support.chess.com (search summary)](https://support.chess.com/en/articles/8584089-how-does-game-review-work)
  - Suggestion arrow and on-the-fly feedback — [playsquareone](https://playsquareone.com/guides/chesscom-game-review-alternative)
  - Pause-on-move-type navigation (May 2026), Takeaways/Report Card (July 2026), Skills points (Oct 2026) — [chess.com changelog (search summary)](https://www.chess.com/blog/Product/whats-new-on-chess-com)
  - Celebrity-voice coach — [chess.com news](https://www.chess.com/news/view/choose-your-coach-on-chesscom)
- Mobile: Lichess's app redesign (0.31.8, Nov 2026) adopted iOS "Liquid Glass" and redesigned screens. Recent fixes target accidental moves when using the analysis navigation buttons on iOS, which shows that bottom-bar navigation next to the board is a known hazard — [lichess-org/mobile releases](https://github.com/lichess-org/mobile/releases)
- Lichess mobile added "board photo to editor" (scan a physical or screenshot board), Live Activities and home-screen widgets in Oct–Dec 2026 — [lichess-org/mobile releases](https://github.com/lichess-org/mobile/releases)

### Inferences
- Users who arrive from Chess.com will expect its label vocabulary and colour-coded icons. Lichess veterans will expect its shortcuts and glyphs. A Coach/Pro toggle maps onto this split well:
  - Coach: Chess.com-style labels, key moments, retry, plain-language reasons.
  - Pro: Lichess-style multi-PV, glyphs, explorer, shortcuts.
- Sound packs and dozens of piece sets are cheap to add and widely expected. Lichess's open-licensed sets (many are free licenses in lila) may be reusable, but check each set's license.
- "Accuracy by phase" and "maneuver arrows" are now part of the leading free product, so the bar keeps rising.

### Gaps
- No primary source was retrievable for Chess.com's exact icon colours, mobile Game Review layout (bottom sheet versus panel) or onboarding flow.
- No measured data on first-screen and onboarding conversion for either site.

## 4. Common user complaints and pain points

### Takeaway
Chess.com complaints centre on three areas:
- Paywalls: one review per day, locked bots, ads for free users.
- Trust in numbers: accuracy differs between app and web, too many "Great" or "Brilliant" moves, Game Rating seen as rating-anchored.
- Redesign churn and app performance: battery drain against the computer, lag in bullet.

Lichess complaints centre on the mobile app's stability and the transition from the old app, on accuracy differences between app and web, on cheaters and bots, and on analysis being less guided. "Learn from your mistakes" needs a server analysis first, and server analyses are capped at 40/day.

### Cited Findings
- **Review paywall / limits:** one free Game Review per day; Gold does not lift it — [support.chess.com (search summary)](https://support.chess.com/en/articles/8584089-how-does-game-review-work); [playsquareone](https://playsquareone.com/guides/chesscom-game-review-alternative)
  - Forum threads object to bots becoming paid: "RIP free bots", "Why is it 'pay to play' against computer now?" — [forum](https://www.chess.com/forum/view/help-support/rip-free-bots); [forum](https://www.chess.com/forum/view/community/why-is-it-pay-to-play-against-computer-now)
- **Accuracy trust:**
  - One user saw 98% accuracy in the app and 93% on the web for the same game. Commenters blamed review-strength settings and engine horizon, and noted a "Great" move may only be "Best" at higher depth — [forum: Review is wrong!?](https://www.chess.com/forum/view/general/review-is-wrong-review-vs-analysis)
  - End-of-game summary counts didn't match the detailed review — [forum: I'm confused about Game Review](https://www.chess.com/forum/view/general/im-confused-about-game-review)
  - A Substack commenter says Chess.com uses different analysis depths by player rating, which makes accuracy numbers incomparable, and calls accuracy "a marketing tool" (opinion) — [saychess Substack comments](https://saychess.substack.com/p/what-chess-players-need-to-know-about/comments)
- **Brilliant/Great inflation:**
  - A 2024 arXiv paper argues Chess.com's approach "misses out on many other types of brilliant moves" but "may also be prone to falsely classifying a move as brilliant" — [arXiv 2406.11895](https://www.arxiv.org/abs/2406.11895)
  - An open-source clone reports Chess.com awarding 3 "Great" moves in one game that engines rate merely "Best" — [ksacheth/chess issue #3](https://github.com/ksacheth/chess/issues/3)
  - The algorithm "pretty much requires that you sacrifice a piece" — [saychess Substack](https://saychess.substack.com/p/finding-brilliant-moves-with-engines)
- **Redesign churn:** after the redesign, best-move suggestions were "almost useless" and lacked "why", and the eval bar was hidden for non-premium users. Staff said there were no plans to roll back, though some users were moved back to the old version — [forum: "New" Game Review – when fixed?](https://www.chess.com/forum/view/site-feedback/new-game-review-when-is-it-finally-going-to-be-fixed); [forum: new game review on app worse](https://www.chess.com/forum/view/site-feedback/the-new-game-review-on-the-app-is-a-lot-worse-than-the-old-one)
- **Ads:** shown to anonymous and free users only — [Wikipedia: Chess.com](https://en.wikipedia.org/wiki/Chess.com)
  - Trustpilot reviewers cite "lots of advertising", subscription pressure and "laggy as hell and pay 2 win" — [Trustpilot](https://uk.trustpilot.com/review/chess.com?page=20)
- **Performance / battery (Chess.com app):**
  - The app used "almost 15% of my battery" after 30 minutes against the computer — [Trustpilot](https://uk.trustpilot.com/review/chess.com?page=20)
  - "1:45 min playtime used 51% of my battery" on a Pixel — [forum: Android battery drain](https://www.chess.com/forum/view/help-support/android-battery-drain)
  - "Incredibly clunky, nothing like Lichess in terms of smoothness and speed" in bullet — [forum: Why is the chess.com app so bad (compared to Lichess)](https://www.chess.com/forum/view/general/why-is-the-chess-com-app-so-bad-compared-to-lichess)
  - Many battery threads are older (pre-2025).
- **Lichess app:**
  - A Google Play reviewer calls it "unusable for analysing your games" and says one game shows different accuracies in the app and the browser — [Google Play](https://play.google.com/store/apps/details?id=org.lichess.mobileV2&hl=en_US)
  - Android reviews report freezes — [chrome-stats reviews summary](https://chrome-stats.com/d/org.lichess.mobileV2/reviews)
  - An iOS reviewer says it is "worse than the old app" — [App Store reviews](https://apps.apple.com/us/app/lichess/id1662361230?see-all=reviews&platform=iphone)
  - Trustpilot complaints focus on cheaters and bots, with praise for the clean interface and free access — [Trustpilot Lichess](https://ie.trustpilot.com/review/lichess.org)
- **Lichess analysis friction:**
  - Learn-from-mistakes needs a requested server analysis — [Lichess forum (search summary)](https://lichess.org/forum/lichess-feedback/learn-from-mistakes-feature-no-longer-exists-after-requesting-computer-analysis)
  - Server analysis is capped at 40/day and 200/week per user — [FishnetLimiter.scala](https://github.com/lichess-org/lila/blob/master/modules/fishnet/src/main/FishnetLimiter.scala)
  - Users have requested cross-game Learn-from-mistakes — [Lichess forum](https://lichess.org/forum/lichess-feedback/create-learn-from-your-mistakes-across-all-games)

### Inferences
- The two biggest openings for a free client-side app are "unlimited guided review with no account" (against Chess.com's paywall) and "transparent, reproducible grading" (against accuracy and Brilliant scepticism). Showing the engine depth and net used, and making results deterministic per depth, directly addresses the app-versus-web accuracy complaints that both leaders face.
- Battery drain is a real risk for any engine-heavy app. Cap threads, depth and hash on mobile, and stop the engine when the tab or app is hidden. Lichess's mobile app now releases long-running evals in the background for this reason.

### Gaps
- Reddit (r/chess, r/chessbeginners, r/lichess) could not be searched, so sentiment volume and recency are under-sampled.
- No 2026 app-store rating figures were retrieved for either app.

## 5. Performance characteristics: engine builds, download sizes, COOP/COEP, mobile

### Takeaway
Lichess runs multi-threaded NNUE Stockfish in the browser only on cross-origin-isolated pages:
- COOP `same-origin` plus COEP `credentialless` on Chrome 96+ and desktop Firefox 119+, otherwise `require-corp`.
- Applied to analysis, game (round), puzzle and study pages.
- It feature-detects SharedArrayBuffer/SIMD/relaxed-SIMD and dynamic import in workers, and falls back to single-threaded or asm.js builds.
- Hash is capped by device class (512 MB desktop, 64 MB Android/iPad, 32 MB iPhone).
- The default net is a 1 MB smallnet, and the 94 MB and 132 MB nets are opt-in.

### Cited Findings
- COOP/COEP policy (code):
  - `crossOriginPolicy.forReq` returns COEP `credentialless` if `isChrome96Plus || (isFirefox119Plus && !isMobileBrowser)`, otherwise `require-corp`.
  - COOP is `same-origin` whenever COEP is not `unsafe-none`.
  - Static assets get `Cross-Origin-Embedder-Policy: require-corp // for Stockfish worker` and `Service-Worker-Allowed: /`.
  - Source: [lila ResponseHeaders.scala](https://github.com/lichess-org/lila/blob/master/modules/web/src/main/ResponseHeaders.scala)
- Pages that call `.enforceCrossSiteIsolation`: game analysis, user analysis board (and its embed), round (game) pages, puzzles and studies — [Analyse.scala](https://github.com/lichess-org/lila/blob/master/app/controllers/Analyse.scala); [UserAnalysis.scala](https://github.com/lichess-org/lila/blob/master/app/controllers/UserAnalysis.scala); [Round.scala](https://github.com/lichess-org/lila/blob/master/app/controllers/Round.scala); [Puzzle.scala](https://github.com/lichess-org/lila/blob/master/app/controllers/Puzzle.scala); [Study.scala](https://github.com/lichess-org/lila/blob/master/app/controllers/Study.scala)
- Feature detection:
  - Features detected: `wasm`, `sharedMem`, `simd`, `relaxedSimd`, `dynamicImportFromWorker`, `bigint`. SIMD and relaxed SIMD are checked by validating tiny wasm modules.
  - The shared-memory test creates a shared `WebAssembly.Memory` and posts its buffer.
  - It is explicitly disabled on Safari "version/26.2" to "Avoid WebKit crash: https://bugs.webkit.org/show_bug.cgi?id=303387".
  - Source: [lila device.ts](https://github.com/lichess-org/lila/blob/master/ui/lib/src/device.ts)
- Hash caps: 64 MB on Android ("budget androids are easy to crash @ 128"), 64 MB on iPad ("iPadOS safari pretends to be desktop but acts more like iphone"), 32 MB on iOS, and 512 MB elsewhere ("allocating 1024 often fails and offers little benefit over 512"). Default `minThreads: 2`, `maxThreads = navigator.hardwareConcurrency || 4` — [lila engines.ts](https://github.com/lichess-org/lila/blob/master/ui/lib/src/ceval/engines/engines.ts)
- Download sizes as labelled in the engine picker: SF 19 "94MB", SF 20 dev "132MB", SF 19 smallnet "1MB". The engine shows download progress (bytes/total) through a status callback — [lila engines.ts](https://github.com/lichess-org/lila/blob/master/ui/lib/src/ceval/engines/engines.ts)
- For comparison, the stockfish-web npm package (0.1.0, Oct 2023, superseded) is only a ~0.4 MB wasm. Lichess's current builds ship from its own asset path (`npm/stockfish-web`) with separate NNUE files — [jsDelivr package listing](https://www.jsdelivr.com/package/npm/stockfish-web); [lila engines.ts](https://github.com/lichess-org/lila/blob/master/ui/lib/src/ceval/engines/engines.ts)
- Chess.com's analysis page defaults to a "lite" Stockfish in the browser. Game Review runs server-side — [chess.com article (search summary)](https://www.chess.com/article/view/how-to-use-chess-engine); [ChessGrader](https://chessgrader.com/blog/is-chess-com-game-review-accurate/)
- Lichess mobile: 0.31.9 (27 Nov 2026) "releases a long-running evaluation in the background". Offline engine play exists, with Stockfish 18 in March 2026 and reportedly 19 from Sept 2026 — [mobile releases](https://github.com/lichess-org/mobile/releases); [newreleases.io v0.21.9](https://newreleases.io/project/github/lichess-org/mobile/release/v0.21.9)

### Inferences
- For a static-hosted PWA, `credentialless` COEP avoids having to CORP-tag every third-party resource on Chromium and desktop Firefox. Mobile Firefox and Safari need `require-corp`, which blocks un-CORP'd cross-origin images and fonts. Lichess's UA-based split is a proven template. On hosts that cannot set headers (for example GitHub Pages), a service-worker COOP/COEP shim (coi-serviceworker pattern) is the usual workaround. That is general knowledge, not sourced here.
- Safari 26.2 shows that shared-memory WASM can crash WebKit. Ship a single-threaded fallback and a kill-switch by user agent.
- Match Lichess's hash caps on mobile (≤64 MB Android, ≤32 MB iPhone) to avoid out-of-memory tab crashes on low-end phones.

### Gaps
- Total page weight (HTML/JS/CSS) of lichess.org/analysis and chess.com/analysis could not be measured (both blocked).
- No published benchmarks of nodes/sec for Lichess WASM builds on phones.
- No data on Chess.com's mobile engine implementation.

## 6. Where a small independent client-side app can and cannot compete

### Takeaway
A small app can credibly beat both leaders on these points:
- unlimited guided review without login or paywall (Chess.com locks it)
- transparent, documented grading (Chess.com hides thresholds)
- offline-first local library and PWA
- privacy, with no account
- speed of first analysis, via a smallnet default

It cannot match these:
- the network-effect assets: rated online play, ~6B-game explorer data, Masters DB, 320M-position cloud eval, 7-piece and op1 8-piece tablebase servers, human-voiced coach branding, community studies and broadcasts
- Lichess's free-for-everything positioning, if it simply clones Lichess

It also depends on Lichess APIs, and the explorer now requires OAuth.

### Cited Findings
- Lichess is free for everything ("all features are free for everybody, forever") — [lichess.org/features (search summary)](https://lichess.org/features)
- Chess.com reserves unlimited review for $10.99+/mo and explanations for $16.99/mo — [playsquareone](https://playsquareone.com/guides/chesscom-game-review-alternative)
- The free browser game-review niche is crowded: open-source Stockfish-WASM review tools, some installable as a PWA, plus many "free Game Review" sites and AI-coach apps targeting Chess.com refugees — [aiden-hayes/chess-review](https://github.com/aiden-hayes/chess-review); [chesscompass](https://www.chesscompass.com/); [chessyapp review](https://chessyapp.com/review); [kingchess alternatives](https://www.kingchess.io/compare/chess-com-game-review-alternatives/)
- External data dependencies a client-side app would use:
  - explorer — OAuth2 required (spec) — [masters.yaml](https://github.com/lichess-org/api/blob/master/doc/specs/tags/openingexplorer/masters.yaml)
  - tablebase — no auth — [tablebase standard.yaml](https://github.com/lichess-org/api/blob/master/doc/specs/tags/tablebase/standard.yaml)
  - cloud eval — no auth — [api-cloud-eval.yaml](https://github.com/lichess-org/api/blob/master/doc/specs/tags/analysis/api-cloud-eval.yaml)
  - Requests without a proper User-Agent "may be rejected or rate limited" — [lichess-api.yaml](https://github.com/lichess-org/api/blob/master/doc/specs/lichess-api.yaml)

### Inferences
- Positioning: "Chess.com-style guided review, Lichess-style openness, fully on your device." Lead with Coach mode (labels, key moments, retry, plain-language "why") and keep Pro mode at Lichess parity (multi-PV, threat mode, explorer, tablebase, shortcuts).
- Differentiate on transparency: show depth, net and thread count, and use reproducible thresholds (Lichess's win%-based formula is public and could be cited).
- Use Chess.com's label set for familiarity, but document the rules and cap "Brilliant" frequency to avoid the inflation critique.
- Plan for explorer auth: offer optional "Connect Lichess" (PKCE) for the live explorer, and ship an offline opening book so the anonymous, offline experience is not broken.
- Do not compete on bot personalities with voiced celebrities. A small set of well-calibrated levels (Lichess's 8-level table is a reasonable reference) plus a "practice from this position" mode covers most demand. Human-like Maia-style weak play is now offered by Lichess mobile, so it is an emerging expectation.

### Gaps
- No usage data on how many users abandon Chess.com review after hitting the daily limit.
- No evidence found on whether Lichess will allow anonymous CORS explorer use for low-volume web apps (for example with a registered client ID).
