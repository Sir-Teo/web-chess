# Pro-grade chess analysis GUIs and cloud-engine services (state as of 2026-12-05)

Scope: desktop, web and cloud tools that serious players and coaches use for analysis. The goal is to see where a free, fully client-side browser app with a "Pro mode" (MultiPV, WDL, UCI options, engine console, search diagnostics, infinite analysis, saved review comparisons, PGN databases in IndexedDB, line drills) meets or misses pro expectations.

Method notes: The GitHub REST API was blocked in this environment, so star and fork counts come from WebFetch captures of the github.com pages on 2026-12-05. GitHub release pages often hide the year. Where a year is inferred, the note says so. lichess.org API docs, the chess.com help center and the chess.com forums returned HTTP 403 to the fetcher. Claims from those sites come only from search-result snippets and are flagged as such.

## 1. En Croissant and its fork Pawn Appétit (open-source Tauri desktop GUIs)

### Takeaway
En Croissant is the leading free, cross-platform "ChessBase alternative" (about 2.1k stars). It was still shipping in Nov 2026 (v0.16.0/0.16.1, with a database "v2" rework), but releases are bursty, with long gaps. Pawn Appétit is a smaller GPL fork (about 200 stars) that released roughly monthly from Sep 2025 to Jan 2026, then slowed (last release v0.12.1, 2 Jun 2026). Its additions are UX-focused: a dashboard, and a graph view with collapsible nodes and transpositions. Both rely on native capabilities a browser app lacks: local UCI engine binaries, a local DB engine (DuckDB in En Croissant) and file-system DB management. Most of their analysis and training UX is portable, though.

### Cited Findings
**En Croissant: identity, traction, scope**
- Tagline "The Ultimate Chess Toolkit". The README says it is "an open-source, cross-platform chess GUI that aims to be powerful, customizable and easy to use". GPL-3.0. Capture on 2026-12-05: about 2.1k stars, 379 forks, 1,861 commits, 155 open issues, 72 open PRs, 17 watchers. — [GitHub: en-croissant](https://github.com/franciscoBSalgueiro/en-croissant)
- README feature list:
  - store and analyze games from lichess.org and chess.com
  - "Multi-engine analysis" supporting all UCI engines
  - "Prepare a repertoire and train it with spaced repetition"
  - simple engine and database installation and management
  - "Absolute or partial position search in the database"
  — [GitHub: en-croissant](https://github.com/franciscoBSalgueiro/en-croissant)

**En Croissant: release cadence and recent changes**
- Releases visible on page 1, years mostly not displayed: v0.16.1 and v0.16.0 on 10 Nov (2026 per asset timestamps), v0.15.1 on 05 Sep, v0.15.0 on 17 Mar, v0.14.2 on 27 Feb, v0.14.1 and v0.14.0 on 21 Feb, v0.13.0 on 31 Jan, v0.12.2 on 04 Jan, v0.12.1 on 26 Nov. There are 4 pages of releases in total. — [GitHub releases: en-croissant](https://github.com/franciscoBSalgueiro/en-croissant/releases)
- v0.16.0 highlights:
  - "Database v2 rework"
  - LAN support
  - custom URL handler for importing games
  - 3D board and piece themes
  - a Markdown source editor for annotations
  - toggles for sidebar and tab bar, plus a "responsive compact layout"
  - choice of piece animation speed
  - sanitized HTML in PGN comments
  - engine, PGN and puzzle fixes
  - an item rendered in the capture as "Chessq vision support" (exact meaning unverified)

  v0.16.1 fixed "bundling of the DuckDB extension on macOS" and "Prevented loading an old-format database as a reference". — [GitHub releases: en-croissant](https://github.com/franciscoBSalgueiro/en-croissant/releases)
- v0.15.1 (05 Sep, year not displayed) added:
  - an auto flip board setting
  - more formatter units
  - a file selector for SyzygyPath
  - a "total nodes" display, plus a later fix to nodes decimals
  - an updated chessground (10.1.1) to fix tile artifacts
  - a fix to the chess.com link-import regex

  Several items are community PRs, including some by the contributor "Disservin". — [GitHub tag v0.15.1](https://github.com/franciscoBSalgueiro/en-croissant/releases/tag/v0.15.1)

**En Croissant: sentiment**
- A 2026 roundup calls En Croissant arguably the best free answer to ChessBase and stresses that it runs on Windows, Mac and Linux, which ChessBase does not. — [TheChessWorld, "15 Best Chess Apps and PC Programs (2026)"](https://thechessworld.com/articles/general-information/best-chess-apps-and-pc-software-for-playing-and-training/)
- Chess.com forum users (search snippets only, page 403 to fetch, post dates unknown) praise it as easier to install and use than ChessBase, and free. One quoted critique says its "database functionality is generally very limited" compared to ChessBase. — [Chess.com forum: En Croissant](https://www.chess.com/forum/view/chess-equipment/en-croissant)
- AlternativeTo lists scidCommunity, Scid vs. PC and ChessX as the main free alternatives to En Croissant. — [AlternativeTo: En Croissant](https://alternativeto.net/software/en-croissant)

**Pawn Appétit (fork)**
- The README describes it as a fork of En Croissant "extended with additional features and refinements focused on user experience". GPL-3.0. It ships for Windows (.exe), macOS (.dmg, Apple Silicon and Intel) and Linux (.AppImage/.deb/.rpm), with Docker build support. Capture on 2026-12-05: 203 stars, 35 forks, 1,791 commits, 16 open issues. — [GitHub: pawn-appetit](https://github.com/Pawn-Appetit/pawn-appetit)
- Telemetry is optional. It collects app version, OS and architecture, an anonymized country code (via local detection or ip-api.com) and basic usage events, and can be disabled in settings. The README says no game content or IPs are collected. — [GitHub: pawn-appetit](https://github.com/Pawn-Appetit/pawn-appetit)
- Release history (years inferred by the fetcher except v0.12.1):
  - v0.7.0: 26 Sep 2025
  - v0.7.1: 30 Sep 2025
  - v0.7.2: 1 Oct 2025
  - v0.7.3: 5 Oct 2025
  - v0.8.0: 21 Oct 2025
  - v0.9.0: 9 Nov 2025
  - v0.10.0: 9 Dec 2025
  - v0.11.0: 9 Jan 2026
  - v0.12.0: 9 May 2026
  - v0.12.1: 2 Jun 2026

  Changelog highlights:
  - v0.12.1 updated the Lichess API endpoints and enhanced the Opening Explorer.
  - v0.12.0 added a game-tree "Graph view" with collapsible nodes, a main-line mode and transposition visualization, and bumped bundled Stockfish to v18.
  - v0.11.0 added a startup dashboard with quick actions, and changed repertoire practice to skip already-played moves.

  — [GitHub releases: pawn-appetit](https://github.com/Pawn-Appetit/pawn-appetit/releases)
- Third-party directories describe it as combining engine analysis, game management, opening repertoire training, puzzle solving and database search, built on Rust and Tauri. — [LinuxLinks: Pawn Appétit](https://www.linuxlinks.com/pawn-appetit-modern-chess-analysis-training-application/); [dev.to article](https://dev.to/gaspar_limarc_f1e8bca9ee/pawn-appetit-professional-chess-analysis-zero-cost-1c6d)

### Inferences
- Both apps were still alive as of late 2026. Pawn Appétit has had no release for about 6 months (Jun to Dec 2026), and En Croissant shipped a big v0.16 in Nov 2026. A web app competing for the same "free ChessBase alternative" niche faces an active desktop incumbent, not an abandoned one.
- **Features a browser app could adopt directly:**
  - spaced-repetition repertoire training (this team's "line drills" is the same idea; En Croissant markets it as a headline feature)
  - partial-position search over a user DB
  - a tree or graph view with transposition visualization (Pawn Appétit v0.12)
  - a "total nodes" readout and unit formatters
  - auto-flip
  - a compact or responsive layout
  - a Markdown annotation editor
  - sanitized HTML in PGN comments, a security point that matters equally in a web app
  - one-click import of lichess and chess.com games
- **What a browser cannot match:** "install any UCI engine binary", Syzygy path selection on disk, and a DuckDB-backed multi-million-game DB. Partial workarounds: Stockfish WASM, DuckDB-WASM or IndexedDB, and remote tablebase APIs.
- Pawn Appétit's opt-in telemetry is a reminder that pro users scrutinize privacy. "Fully client-side, no telemetry" is a credible differentiator.

### Gaps
- Exact years for En Croissant v0.12–v0.15 and Pawn Appétit v0.7–v0.12.0 could not be verified, because GitHub pages omit the year and the API was blocked. So the size of the gap before En Croissant v0.16 is uncertain.
- No Reddit r/chess sentiment was retrievable (no Reddit threads surfaced in search). The chess.com forum could not be fetched directly.
- En Croissant's "game report" or full-game analysis UX, engine-vs-engine and puzzle modes are not documented in the README capture. These are not verified here.
- A search snippet claimed Pawn Appétit uses Supabase for telemetry. This could not be tied to a specific source and is unverified.

## 2. Nibbler (Lc0-oriented GUI)

### Takeaway
Nibbler is a small, beloved Electron GUI by rooklift (about 770 stars), built around Leela's MCTS statistics. Its signature ideas are:
- several candidate moves drawn as arrows at once
- per-move N/P/Q/U/S/V/WDL stats
- a winrate graph
- hover-a-PV-to-preview it on the board without changing the analysed position
- `searchmoves` restriction

Its latest releases (v2.5.x) mostly react to Lichess explorer API changes. It is in maintenance mode rather than active feature development.

### Cited Findings
- Description: "Chess analysis GUI for UCI engines, with extra features for Leela (Lc0) in particular." GPL-3.0. Capture: 768 stars, 104 forks, 3,755 commits, 43 open issues, 14 open PRs. — [GitHub: nibbler](https://github.com/rooklift/nibbler)
- README features:
  - displays Leela's top choices graphically, plus a winrate graph
  - optional per-move Leela statistics (N, P, Q, S, U, V, WDL)
  - UCI `searchmoves` support
  - automatic full-game analysis
  - play against Leela, and Leela self-play from any position
  - PGN via menu, clipboard or drag-and-drop, with arbitrarily deep variations
  - FEN and Chess960
  - "hover over a PV (on the right) and see it play out on the board, without changing the position we're actually analysing"

  It also recommends a node limit of about 10 million to avoid running out of RAM. — [GitHub: nibbler](https://github.com/rooklift/nibbler)
- Stockfish "more-or-less works". For maximum strength the README advises setting MultiPV to 1 and configuring Threads and Hash. — [GitHub: nibbler](https://github.com/rooklift/nibbler)
- Arrow convention for alpha-beta engines: v1.7.0 notes say arrow filtering is disabled for A/B engines and "the number of arrows will be the MultiPV choice". The display can show winrate, node %, or policy. — [newreleases: nibbler v1.7.0](https://newreleases.io/project/github/rooklift/nibbler/release/v1.7.0) (via search snippet)
- Forum caveat (dated, talkchess): Lc0's tree is "so unevenly pruned compared to A/B engines" that depth readings can confuse. This is why Nibbler emphasizes node counts over depth. — [talkchess: Nibbler Lc0 GUI - updates](https://talkchess.com/viewtopic.php?p=844512) (via search snippet)
- User quote on forks' READMEs: "By far the best ICCF analysis tool for Leela." (jhorthos) — [GitHub: dav1312/nibbler](https://github.com/dav1312/nibbler)
- Origin: announced on the Lc0 blog in June 2019. — [Lc0 blog: Nibbler, an Lc0 GUI (2019)](https://lczero.org/blog/2019/06/nibbler-lc0-gui)
- Recent releases (year not displayed):
  - v2.5.8 (31 Mar) replaced HTML drag-and-drop with custom drag code
  - v2.5.7 (19 Mar) fixed a crash when no online API was selected
  - v2.5.6 (05 Mar) moved Lichess API calls to the explorer.lichess.org domain; the author warns that 2.5.5 and 2.5.6 are bugged
  - v2.5.4 added a workaround to read a `lichess_token` from config.json because the Lichess explorer API "requires an authentication token"

  — [GitHub releases: nibbler](https://github.com/rooklift/nibbler/releases); [newreleases: nibbler v2.5.4](https://newreleases.io/project/github/rooklift/nibbler/release/v2.5.4)

### Inferences
- Nibbler's ideas map almost one-to-one onto the team's Pro mode and cost little in a browser:
  - multi-arrow display sized by MultiPV
  - WDL and N/P/Q per line
  - hover-to-preview a PV on a ghost board
  - `searchmoves` ("analyse only these moves")
  - a node-limit safety cap
  - a winrate graph across the game

  The hover-preview pattern is the most-cited UX nicety and should be adopted.
- Showing node share and policy rather than depth is Lc0-specific. With Stockfish WASM only, the equivalent diagnostics are nodes, nps, hashfull, seldepth and tbhits. Policy (P) has no Stockfish analogue.
- Nibbler's recent churn over Lichess explorer authentication is directly relevant. Any browser app using the Lichess opening explorer now needs the user's OAuth token (see section 4).
- Nibbler appears maintenance-only. Its last feature-level change is undated here, but v2.5.x is mostly about API fixes. It is not abandoned, but not evolving either.

### Gaps
- The year of v2.5.8 could not be confirmed (31 Mar 2025 or 2026). The repo's pushed-at date was unavailable.
- Nibbler's exact arrow colour and thickness conventions are not documented in the fetched sources. Not verified here.
- Whether rooklift has formally stepped back was not found.

## 3. ChessBase ecosystem: ChessBase '26/'27, Fritz 20/21, web apps, Premium account, Engine Cloud, Let's Check

### Takeaway
ChessBase moved from version numbers (CB18) to year names. ChessBase '26 shipped 11 Nov 2025 and ChessBase '27 on 17 Nov 2026, at €249.90 Starter, €349.90 Mega and €499.90 Premium packages.

Pros pay for:
- curated reference databases (Mega/Big DB 2027, 12.5M+ games)
- a Lichess-derived opening tree (8B+ games)
- opponent preparation filters
- repertoire training
- CQL search
- deep cloud and remote engines
- Live Book and Let's Check
- coaching tools
- increasingly, AI layers ("Ask ChessBase" agent using the user's Anthropic or OpenAI key, Monte Carlo and "practical moves")

Fritz 21 (May 2026, €69.90) focuses on training and engine-style personalities. Browser-based Fritz Online and the web apps come with a Premium account.

### Cited Findings
**ChessBase '27 (launched Tue 17 Nov 2026, article 15 Nov 2026)**
- Packages: Starter €249.90, Mega €349.90, Premium €499.90. Mega Database 2027 €229.90; Data Package 2027 €299.90; Big Database 2027 €99.90 (12.5M+ games, 1475–2026). Install on up to 3 devices. A 12-month Premium Membership is included. — [ChessBase news: CB'27 all new functions](https://en.chessbase.com/post/chessbase-27-all-new-functions)
- AI and agents: "Ask ChessBase" is an agentic assistant that connects to Anthropic or OpenAI. It can build repertoires, annotate games, prepare against opponents and build endgame DBs. Users can bring their own API key. Usage up to 100 Ducats per week is free until 31 Dec 2026 and charged from 1 Jan 2027. — [ChessBase news: CB'27](https://en.chessbase.com/post/chessbase-27-all-new-functions)
- Openings:
  - "Opening Catalog": about 2,000 ECO entries, with profile graphs for sharpness, draw tendency, branching and endgame probability, plus repertoire suggestions, audio, puzzles and quizzes
  - a dedicated "Repertoire Training" mode
  - "Lichess Tree": an opening tree from 8B+ Lichess games with time-control filters and separate Chess960 and Atomic trees (Premium)

  — [ChessBase news: CB'27](https://en.chessbase.com/post/chessbase-27-all-new-functions)
- Database and search:
  - "Plans Explorer": recurring plans, with piece manoeuvres shown on the board
  - ML "Interesting Games" scores
  - CQL (Chess Query Language) search, for example for smothered mates, underpromotions and model mates
  - faster search, sort and maintenance

  — [ChessBase news: CB'27](https://en.chessbase.com/post/chessbase-27-all-new-functions)
- Engine and analysis:
  - "Practical Engine Moves": separates the objectively best move from near-equal moves that pose more practical problems, with a verbal difficulty assessment
  - a second independent "Analysis Board"
  - "Quick Annotation" from archived broadcast analysis
  - full Chess960 support
  - "Play against Fritz" with human-like play

  — [ChessBase news: CB'27](https://en.chessbase.com/post/chessbase-27-all-new-functions)
- Coaching: a coach system with a share link or QR code. Students join via a free web app on any device; 1 coach, up to 5 students and 25 teaching hours per month. — [ChessBase news: CB'27](https://en.chessbase.com/post/chessbase-27-all-new-functions)

**ChessBase '26 (released 11 Nov 2025)**
- Engines and analysis:
  - built-in cloud engine with a flat rate for Premium users
  - Monte Carlo analysis that adds "practical chances, move variety, and typical manoeuvres"
  - AI plan descriptions (with a hallucination warning)
- Databases and preparation:
  - access to 7B+ Lichess games through the ChessBase DB server
  - chess.com game download via API
  - opponent preparation by statistically matching accounts to Lichess games
  - duplicate detection described as 10x faster
  - new reference filters, such as one-click exclusion of blitz and rapid
- Platform: Windows 10/11, 8 GB RAM. ChessBase Mobile includes an online DB of 12M+ games (Premium required).

  — [ChessBase news: CB'26](https://en.chessbase.com/post/chessbase-26-expand-your-chess-horizon)
- Naming context: a 2026 roundup still refers to "ChessBase 18" as "a complete professional chess workstation". ChessBase is Windows-only, which the roundup contrasts with cross-platform En Croissant. — [TheChessWorld 2026](https://thechessworld.com/articles/general-information/best-chess-apps-and-pc-software-for-playing-and-training/)

**Fritz 21 (2026)**
- List price €69.90; upgrade from Fritz 18/19/20 €49.90; includes 3 months Premium. A retailer lists publication on 21 May 2026. ChessBase claims 3620 Elo, +40 over Fritz 20. — [ChessBase shop: Fritz 21 + Powerbook 2026](https://shop.chessbase.com/en/products/fritz_21_and_powerbook_2026); [Fritz 21 site](https://fritz21.chessbase.com/index_en.html) (via search snippets)
- Review (15 Jul 2026): "consistent evolution rather than a revolution", more training-oriented.
  - Features: a Style Engine (endgame specialist, tactician and so on, plus VIP personalities Lasker, Fischer and Tal), human-like bullet training, Assisted, Evaluated and Tactical Calculation training, blindfold mode, Monte Carlo analysis, full-game versus tactical-mistake analysis, and comparison of different engines' output.
  - Criticisms: some features need ChessBase online services; live commentary made basic errors; upgrading is marginal for Fritz 20 owners.

  — [ChessBase: Review Fritz 21](https://en.chessbase.com/post/review-fritz-21)
- For reference: Fritz 19 (2023) cost €89.90 and added "play against your own repertoire" opening training. — [ChessBase: Coming soon Fritz 19](https://en.chessbase.com/post/coming-soon-fritz-19-world-chess-software-champion)

**Web apps, Premium account, Engine Cloud, Let's Check**
- Fritz Online runs in a browser and needs only a Premium account. The engine is also embedded in the Live Database and "My Games" web apps. — [ChessBase support: Fritz is Online](https://en.chessbase.com/support-kb/content/details/505/Fritz%20is%20Online); [account.chessbase.com Fritz app](https://account.chessbase.com/en/apps/fritz)
- Starter accounts get limited Fritz browser analysis. Premium unlocks the full web apps. — [ChessBase shop advisor](https://shop.chessbase.com/en/shopping_advisor_CBAcc)
- Older pricing: Premium at €4.99/month or €49.90/year for new customers (date of announcement unclear). Current price not verified. — [ChessBase: Account access everywhere](https://en.chessbase.com/post/announcing-chessbase-account-access-everywhere)
- Engine Cloud: users rent third-party hardware from inside ChessBase or Fritz and pay in Ducats. A provider reports a 384-core dual AMD EPYC machine at about 320 MN/s with Stockfish 17, and over 400 MN/s in his own test. — [ChessBase: How does the Engine Cloud work?](https://en.chessbase.com/post/tutorial-how-does-the-engine-cloud-work); [ChessBase: Resource-saving analyses with the Engine Cloud](https://en.chessbase.com/post/123712)
- A March 2026 ChessBase FAQ for national federations references a "ChessBase Remote Engine" and Ducat packages (240,000 and 600,000), and claims about 45–50 MN/s on Stockfish 18. This is a vendor claim with incomplete context. — [ChessBase FAQ 2026 (PDF)](https://en.chessbase.com/portals/all/2026/03/Angebot%20Nationalsverbaende/FAQ2026.pdf); [ChessBase: Remote Engine in CB18](https://en.chessbase.com/post/122420)
- Let's Check is ChessBase's shared community analysis server. Cloud engines can be used on it like local engines (CB16 help, older). — [ChessBase 16 help: Let's Check](https://help.chessbase.com/cbase/16/eng/lets_check.htm)

### Inferences
- The pro moat is data and services, not the GUI:
  - curated and annotated Mega DB
  - 8B-game Lichess-derived trees served from ChessBase servers
  - Let's Check and Live Book (crowd-sourced deep evals)
  - rented 100–400 MN/s hardware

  A free client-side app cannot replicate these. It can approximate some via the Lichess explorer (with OAuth), Lichess cloud eval and ChessDB.
- Trend lines to watch, from CB'26/'27 and Fritz 21: "practical" or human-difficulty move ranking, Monte Carlo practical chances, AI explanations, CQL pattern search, and coach-student live sessions.
  - The team's "saved review comparisons" and "search diagnostics" are niche next to these.
  - A "practical difficulty" indicator (for example, how many near-equal alternatives exist, derived from MultiPV gaps) is cheap to compute client-side from MultiPV data. ChessBase now markets it as a premium feature.
- ChessBase's Windows-only desktop and paid upgrades leave Mac, Linux and Chromebook users to web apps. That is the audience a browser Pro mode can serve.

### Gaps
- The exact current Premium account price and a Ducat price list (for example, cost per hour of cloud engine) were not found.
- Whether a "ChessBase 19" exists: none was found. The lineage appears to go CB18 → ChessBase '26 → '27.
- Let's Check's current state (2025–2026) is not documented in fetched sources. It is only mentioned in CB'27 ad copy.

## 4. Cloud-engine services and cloud eval caches: Chessify, ChessBase Engine Cloud, Lichess cloud eval, chessdb.cn (CDB)

### Takeaway
Paid cloud engines sell raw speed:
- Chessify: 1 MN/s free, 10 MN/s at $79.99/yr, 25–100 MN/s at $349.99–$1,199.99/yr, dedicated 130–700 MN/s and "up to 1 BN/s" via coins, plus a dedicated Lc0 GPU
- ChessBase Engine Cloud providers: about 320–400 MN/s

That is one to two orders of magnitude beyond a home PC (about 5 MN/s by Chessify's estimate), and more beyond browser WASM. A free browser app's realistic complement is free eval caches:
- Lichess cloud eval: cached evals; the deepest entry for multiPv=1, shallower for more PVs
- chessdb.cn: an engine-built book with per-move scores, win/draw/loss rates and Syzygy integration

The Lichess opening explorer now requires an OAuth token.

### Cited Findings
**Chessify (pricing page fetched 2026-12-05; prices excl. VAT)**
- Plans:
  - Free: $0, shared server, 12 AI coins per day, 1 PGN storage
  - Amateur: $6.67/mo or $79.99/yr, 32 threads, "around 10x faster than Free", 500 PGN storage, 10M+ pro-games DB, video search
  - Master: $29.17/mo or $349.99/yr, 128 threads, unlimited PGN storage, plus a 2M+ ICCF DB and a 1-on-1 GM call
  - Grandmaster: $100/mo or $1,199.99/yr, 128 threads plus a dedicated Lc0 GPU

  — [Chessify pricing](https://chessify.me/pricing)
- Coins (1 coin = $0.01) for dedicated servers: 128 threads at 10 coins/min, 320 threads at 20/min, 704 threads at 60/min, 1024 threads at 80/min, Lc0 GPU at 10/min. A $100 package (11,000 coins) buys about 18 h at 128 threads or about 2.3 h at 1024 threads. Shared servers stop after 30 min with no moves unless a prompt is confirmed. The page is internally inconsistent: 13 vs 11 engines, and Master shared "with up to 3 users" vs "up to four". — [Chessify pricing](https://chessify.me/pricing)
- Engines named include Stockfish (NNUE), CorChess, LCZero, AsmFish, Berserk, Koivisto, SugaR AI and RubiChess. — [Chessify pricing](https://chessify.me/pricing)
- Speeds by tier (Stockfish 18 announcement): shared 1 MN/s (Free), 10 MN/s (Amateur), 25–100 MN/s (Master/GM); dedicated 130 MN/s, 300 MN/s and 700 MN/s. — [Chessify: Stockfish 18 available](https://chessify.me/news/stockfish-18-available-for-online-analysis) (via search snippet); homepage claims "up to 1 BN/s". — [Chessify](https://chessify.me/)
- A talkchess user renting the "1 BN/s" server measured 600–1300 MN/s depending on position, about 800 MN/s average (older thread). — [talkchess: Chessify 1 BN/S server](https://talkchess.com/viewtopic.php?p=921575)
- Chessify says a "typical home setup" runs Stockfish at about 5,000 kN/s (5 MN/s). It also says newer Stockfish versions (SF17+) have lower NPS due to larger networks. — [Chessify blog: NPS](https://chessify.me/blog/nps-what-are-the-nodes-per-second-in-chess-engine-analysis); [Chessify: SF17 upgrade](https://chessify.me/news/stockfish-17-chess-engine-upgrade)

**ChessBase Engine Cloud:** see section 3. Rented third-party machines, paid in Ducats; one 384-core provider at about 320–400 MN/s with SF17. — [ChessBase](https://en.chessbase.com/post/123712)

**Lichess cloud eval and explorer**
- `GET /api/cloud-eval` returns "the cached evaluation of a position, if available". Parameters: `fen`, `multiPv` (default 1), and variant. — [Lichess Analysis API (OpenAPI mirror)](https://apis.io/apis/lichess/lichess-analysis-api/); [lila issue #14278](https://github.com/lichess-org/lila/issues/14278)
- From the lila issue: requesting multiPv=1 guarantees "the deepest eval available". Most positions are stored with 1 PV at large depth, and "the larger the pv number, the lower the depth". — [lila issue #14278](https://github.com/lichess-org/lila/issues/14278)
- Rate limiting: the docs say "only make one request at a time". No numeric limit was found for cloud-eval. Lichess staff say the usual API limits apply. — [Lichess Analysis API mirror](https://apis.io/apis/lichess/lichess-analysis-api/); [Lichess forum: tablebase API throttle](https://lichess.org/forum/lichess-feedback/does-the-web-tablebase-api-throttle)
- The opening explorer now requires authentication. Anonymous requests are no longer allowed; it is "free and unlimited" for account holders, and API users must send an OAuth token. — [Lichess blog (thibault): The opening explorer now requires authentication](https://lichess.org/@/thibault/blog/the-opening-explorer-now-requires-authentication/FSWh9Zg3); corroborated by [Nibbler v2.5.4 notes](https://newreleases.io/project/github/rooklift/nibbler/release/v2.5.4)
- A GitHub issue reports explorer.lichess.ovh returning HTTP 429 for every request from about 23 Feb 2026. Resolution not confirmed. — [lila issue #19610](https://github.com/lichess-org/lila/issues/19610)
- The explorer backend is open source and "capable of handling trillions of positions". — [lila-openingexplorer](https://github.com/lichess-org/lila-openingexplorer)

**chessdb.cn (CDB)**
- Endpoint: `http(s)://www.chessdb.cn/cdb.php?action=...&board=<FEN>`. Actions:
  - `queryall`: all known moves, with fields move, score, rank, winrate, drawrate, lossrate, note
  - `querybest`, `query`, `querysearch`: best, random or candidate moves; candidates can be fed as UCI `searchmoves`
  - `queryscore`
  - `querypv`: score, depth and PV
  - `queue`: request analysis of a position
  - `store`: request analysis of a specific move

  Options include `endgame=1`, `egtbmetric=dtz|dtm` and `learn` (default 1, auto-learning on query). — [CDB API docs](https://www.chessdb.cn/cloudbookc_api_en.html)
- CDB is "a massive chess knowledge database, including an opening book and endgame tablebases". It is built from engine analysis of individual moves (not game results) on "a large distributed compute cluster". Queued moves may take "several minutes or even hours". It integrates Syzygy DTZ50. Move marks: "!" best, "*" good, "?" bad. Scores are from the side to move's perspective. No size, rate limit, CORS or terms are stated; the site asks users to "generally, please use the web-based query interface". — [CDB info](https://www.chessdb.cn/cloudbookc_info_en.html)
- Size is only known from dated forum posts: about 3B unique positions (2019) and about 10B (July 2020 snapshot). The current count was not found. Snapshots are available on request, and a Hugging Face dataset exists. — [talkchess: Database snapshot](https://talkchess.com/viewtopic.php?p=806608) (via search snippet); [HF: robertnurnberg/chessdbcn](https://huggingface.co/datasets/robertnurnberg/chessdbcn)
- A free web tool, "ChessDB Explorer" on chessboardmagic.com, was built at CDB's creator's request. It shows candidate moves with rank, score, win rate and notes, lets users play against ChessDB from any position, and later added an interactive tree. A Jan 2026 update shows natural-language commentary supplied by ChessDB. — [Lichess blog (HollowLeaf): New Tool ChessDB Explorer](https://lichess.org/@/HollowLeaf/blog/new-tool-chessdb-explorer/kanf84Uo); [Repertoire Builder Jan 2026](https://lichess.org/@/HollowLeaf/blog/repertoire-builder-14-jan-2026-release/QUMETcfi)

### Inferences
- Speed gap, using the cited numbers: browser WASM Stockfish < home native (about 5 MN/s) << Chessify Amateur (10 MN/s) << pro cloud (100–1000 MN/s). A browser app should not market "depth" as a pro feature. It should market:
  - transparency (nps, hashfull, seldepth, WDL)
  - infinite analysis that persists
  - complementing local search with cached deep evals (Lichess cloud eval for popular positions; CDB for opening and middlegame book moves with W/D/L)
- Use Lichess cloud-eval as a "first paint" for popular positions:
  - query multiPv=1 for the deepest eval
  - show it with a "cloud depth N" badge
  - serialize requests and cache in IndexedDB
- The Lichess explorer now needs OAuth. A client-side app can use Lichess's OAuth PKCE flow so users authorize with their own account and the token stays in the browser. Without it, there is no Lichess explorer.
- CDB's `queryall` W/D/L per move fits the team's WDL display well. CORS headers and acceptable automated use are undocumented. Test CORS before relying on it, rate-limit politely, and default `learn=0` or leave `queue` off unless the user opts in, to avoid polluting the CDB queue.

### Gaps
- A numeric rate limit for Lichess cloud-eval, and the exact date the explorer authentication change took effect, were not found (lichess.org/api returned 403).
- CDB's current size and whether it sends CORS headers were not verified.
- Chessify's Lc0 GPU model and nps, and the current ChessBase Ducat-per-hour pricing, were not found.

## 5. Other notable GUIs (Lucas Chess, Scid vs PC, Banksia, Arena, Hiarcs Chess Explorer, Cute Chess, ChessX) and 2024–2026 web entrants

### Takeaway
The desktop long tail is alive but mostly incremental:
- Lucas Chess moved to a new R6 line (R6.0.3 in Jul 2026; R2 declared final). It is the training-mode champion, with Maia levels and 61 bundled engines.
- Scid vs PC's last numbered release is 4.26 (2025), with 2026 commits but no new release found.
- Banksia remains active on engines and tablebases (Felicity prober in Oct 2026).
- Hiarcs Chess Explorer Pro v1.5 (Nov 2025, from $79.95) is the paid Mac/PC ChessBase alternative.
- Cute Chess, ChessX and Arena show little verifiable recent activity.

On the web, notable newcomers are free hobby-to-semi-pro tools layered on Lichess and ChessDB APIs (for example, Chessboard Magic's ChessDB Explorer and Repertoire Builder) rather than a full "ChessBase in the browser".

### Cited Findings
**Lucas Chess**
- R2.21-FP20 (19 Sep; year not shown, most likely 2026 since it bundles Stockfish 18) is "the last LucasChessR2 release"; development continues in LucasChessR6. It added:
  - tactical theme detection in game analysis
  - a Maia 2200 level
  - engine draw and resign offers
  - clipboard PGN import
  - a Chessnut eBoard driver
  - Stockfish 18

  R2.20b (06 May) added performance ratings for DB selections and a warning before selecting >20,000 records. Earlier R2 releases go back to R2.12d. — [GitHub releases: lucaschessR2](https://github.com/lukasmonk/lucaschessR2/releases)
- Lucas Chess Portable R 6.0.3 was released 20 Jul 2026 and now requires Windows 10/11 64-bit. — [PortableApps: Lucas Chess R 6.0.3](https://portableapps.com/node/82567)
- The SlackBuilds package of R2.21 notes 61 pre-installed engines, including Maia neural-network engines. R2.18c added keyboard coordinate training. — [SlackBuilds: LucasChess](https://www.slackbuilds.org/repository/15.0/games/LucasChess/); [Lucas Chess downloads](https://lucaschess.pythonanywhere.com/downloads)
- Described as having "many training aids for memory, openings, endgames, midgames" plus analysis and commentary tools. — [Chess.com blog: Lucas Chess R, a training suite](https://chess.com/blog/ghefley/lucas-chess-r-a-training-suite) (via search snippet)

**Scid vs PC**
- 4.26 announced and released in 2025. Sources differ on timing: openSUSE packaged 4.26 in Sep 2025, while another reference dates a Windows 4.26 bump to 19 Jan 2025. SourceForge shows development commits in Jan 2026, but no 4.27 release was found. The project README still links 4.25 source. — [Scid vs PC mailing list: Upcoming 4.26](https://sourceforge.net/p/scidvspc/mailman/message/59119762); [openSUSE scid_vs_pc.changes](https://build.opensuse.org/projects/games/packages/scid_vs_pc/files/scid_vs_pc.changes?expand=0); [SourceForge code](https://sourceforge.net/p/scidvspc/code); [Scid vs PC README](https://scidvspc.sourceforge.net/README.html)

**Banksia GUI**
- A cross-platform GUI for playing against UCI engines, engine tournaments and analysis. The developer's repo was active in late Nov 2026: a Felicity tablebase release needs "the Felicity prober of 2026-10-19 or later (the one in Banksia GUI)". The iOS app page says a new version is coming "soon". — [GitHub: BanksiaChessHub](https://github.com/nguyenpham/BanksiaChessHub); [App Store: BanksiaGUI](https://apps.apple.com/lc/app/banksiagui/id1534720619)
- It is still used as an engine-testing harness by engine bloggers, for example in a Feb 2026 "New Engines Test Banksia". — [Chess Engines Diary, 2026-02-18](https://chessengines.blogspot.com/2026/02/don-dev-20260215-wins-new-engines-test.html)

**HIARCS Chess Explorer Pro**
- v1.5 released Nov 2025 "with latest databases and books"; v1.4 was a free update in 2025. Features:
  - a database format for up to 30M games
  - online access to endgame tablebases and a GM opening book
  - unlimited UCI engines
  - Mac and PC

  Price from £62.45 / €74.95 / $79.95 (Pro); the standard edition is from $54.95. — [HIARCS: Chess Explorer Pro for PC](https://www.hiarcs.com/pc-chess-explorer-pro.html); [HIARCS home](https://www.hiarcs.com/); [HIARCS news](https://www.hiarcs.com/news.htm)
- A Lichess blog review (2022) called it "finally ... a ChessBase alternative". — [Lichess blog (HanSchut)](https://lichess.org/@/HanSchut/blog/finally-there-is-a-chessbase-alternative-hiarcs-chess-explorer-pro/aFnL46NJ)

**ChessX, Cute Chess, Arena**
- ChessX: the latest verifiable changelog is 1.5.6 (multi-selection in DB list); 1.6.0 could not be confirmed. — [Softpedia: ChessX changelog](https://www.softpedia.com/progChangelog/ChessX-Changelog-73949.html)
- Cute Chess: still the de facto engine-match tool (CLI and GUI). The Chessprogramming wiki lists releases only up to 1.2.0. A 1.4.0 listing exists, but its date is unverified. — [Chessprogramming wiki: Cute Chess](https://www.chessprogramming.org/Cute_Chess)
- Arena: no 2024–2026 activity found in search. Treat it as effectively dormant (unverified).

**Web and platform tools**
- Chess.com analysis (help center, via search snippet; page 403):
  - toggles for eval bar, engine lines, suggestion arrows and move feedback
  - a choice of engine for browser vs cloud analysis
  - a setting for maximum depth and number of lines
  - an "Explore" tab showing lines that are more challenging for human opponents rather than pure engine-best (article date not visible)

  — [Chess.com Help: Analysis](https://support.chess.com/en/articles/8583825); [Chess.com news: Explore tab](https://www.chess.com/news/view/announcing-explore-tab); [Chess.com news: Game Review design update](https://chess.com/news/view/game-review-design-update)
- Chessboard Magic (Toan Hoang / HollowLeaf) is a free web suite with ChessDB Explorer, Repertoire Builder (v1.4 Jan 2026) and an opponent preparation tool. — [Lichess blog: ChessDB Explorer](https://lichess.org/@/HollowLeaf/blog/new-tool-chessdb-explorer/kanf84Uo); [Repertoire Builder Jan 2026](https://lichess.org/@/HollowLeaf/blog/repertoire-builder-14-jan-2026-release/QUMETcfi); [opponent preparation tool](https://lichess.org/@/HollowLeaf/blog/chessboardmagiccom-new-opponent-preparation-tool-and-more/acXzKvIl)
- ChessBase's own browser apps (Fritz Online, Live Database, My Games, the coach web app) are the most complete "ChessBase in the browser", but sit behind a Premium account. See section 3. — [ChessBase support: Fritz is Online](https://en.chessbase.com/support-kb/content/details/505/Fritz%20is%20Online)

### Inferences
- The training-mode benchmark for "line drills" is Lucas Chess: memory, openings, endgames, tactics with themes, coordinate training, and Maia human-like levels. En Croissant and Pawn Appétit (spaced repetition), ChessBase '27 (Repertoire Training) and Fritz 19+ (play against your own repertoire) all converge on repertoire drilling with SRS. It has become an expected pro feature.
- Engine-vs-engine matches and tournaments (Banksia, Cute Chess, Lucas Chess leagues) are a desktop pro expectation. In a browser this is feasible only at low strength: two WASM engines time-sharing CPU threads, or engine vs cloud. It is probably low priority for an analysis-first app.
- No full-featured open-source "ChessBase in the browser" was found. The web space is fragmented single-purpose tools built on Lichess and CDB APIs, which leaves room for an integrated client-side Pro mode.

### Gaps
- Exact years for Lucas Chess R2 releases, the content of R6 (new features vs R2), and whether R6 has a GitHub release page were not verified.
- Arena, ChessX and Cute Chess current release status could not be confirmed. Their GitHub pages were not fetched due to call budget and API blocks.
- Chess.com "Analysis Pro" or Diamond-tier specifics (engine options, depth caps) were not retrievable (403). No 2026 chess.com analysis announcement was found.
- Lichess's 2026 changes to analysis and engines (for example, its "More Than a Half-Year Update 2026" blog) could not be fetched (403).

## 6. Cross-cutting: pro must-haves vs what a browser-only app can deliver

### Takeaway
Across ChessBase, HIARCS, En Croissant and Nibbler, the recurring must-haves are:
- multi-engine analysis (including Lc0) with MultiPV and WDL
- position search and opening trees over large reference DBs and the user's own games
- repertoire building with spaced-repetition training
- annotation tools and PGN fidelity
- engine matches
- online tablebases and opening books
- increasingly, "practical" or human-centric evaluation and AI explanations

A client-side browser app can meet the analysis-UX and training expectations. It structurally misses raw engine power, GPU Lc0, multi-million-game reference DBs and arbitrary native engines. It can partly bridge these via cloud eval caches, Lichess OAuth and remote tablebase APIs.

### Cited Findings
- Multi-engine support for any UCI engine is a headline feature in En Croissant, Pawn Appétit and HIARCS ("add any number of UCI compatible chess engines"). — [En Croissant](https://github.com/franciscoBSalgueiro/en-croissant); [Pawn Appétit](https://github.com/Pawn-Appetit/pawn-appetit); [HIARCS](https://www.hiarcs.com/pc-chess-explorer-pro.html)
- Position search (absolute or partial) over DBs is standard in En Croissant. HIARCS supports DBs up to 30M games. ChessBase adds CQL pattern search and 8B-game Lichess trees. — [En Croissant](https://github.com/franciscoBSalgueiro/en-croissant); [HIARCS](https://www.hiarcs.com/pc-chess-explorer-pro.html); [ChessBase '27](https://en.chessbase.com/post/chessbase-27-all-new-functions)
- Repertoire plus SRS training is offered by En Croissant ("train it with spaced repetition"), ChessBase '27 ("Repertoire Training") and Fritz 19 ("play against your own repertoire"). — [En Croissant](https://github.com/franciscoBSalgueiro/en-croissant); [ChessBase '27](https://en.chessbase.com/post/chessbase-27-all-new-functions); [Fritz 19](https://en.chessbase.com/post/coming-soon-fritz-19-world-chess-software-champion)
- Lc0 specifics are valued by ICCF and correspondence users. Nibbler's per-move N/P/Q/U/WDL stats are prized ("best ICCF analysis tool for Leela"). Chessify reserves a dedicated Lc0 GPU for its $1,199.99/yr tier. — [Nibbler](https://github.com/rooklift/nibbler); [dav1312/nibbler](https://github.com/dav1312/nibbler); [Chessify pricing](https://chessify.me/pricing)
- "Human/practical" evaluation is a 2025–2026 trend:
  - ChessBase '27 "Practical Engine Moves" and '26 Monte Carlo practical chances
  - Fritz 21's Style Engine and human-like play
  - chess.com's Explore tab for lines that are challenging for humans
  - Lucas Chess Maia levels

  — [CB'27](https://en.chessbase.com/post/chessbase-27-all-new-functions); [CB'26](https://en.chessbase.com/post/chessbase-26-expand-your-chess-horizon); [Fritz 21 review](https://en.chessbase.com/post/review-fritz-21); [Chess.com Explore tab](https://www.chess.com/news/view/announcing-explore-tab); [Lucas Chess releases](https://github.com/lukasmonk/lucaschessR2/releases)
- Annotation and PGN hygiene are active issues even in leaders: En Croissant v0.16 added a Markdown annotation editor and HTML sanitization of PGN comments, and earlier fixed PGN date parsing. — [En Croissant releases](https://github.com/franciscoBSalgueiro/en-croissant/releases); [v0.15.1](https://github.com/franciscoBSalgueiro/en-croissant/releases/tag/v0.15.1)
- Online tablebases and books: HIARCS ships "online access to chess endgame tablebases & GM opening book". CDB integrates Syzygy DTZ50. — [HIARCS](https://www.hiarcs.com/pc-chess-explorer-pro.html); [CDB info](https://www.chessdb.cn/cloudbookc_info_en.html)

**Browser constraints**
- Lichess's original stockfish.wasm port is "superseded by Stockfish with NNUE and is passively maintained". Lichess has trialled multi-threaded WASM for client-side Stockfish. — [lichess-org/stockfish.wasm](https://github.com/lichess-org/stockfish.wasm); [Lichess forum: multi-threaded WebAssembly](https://lichess.org/forum/lichess-feedback/stockfish-testing-with-multi-threaded-webassembly)
- Lc0 in the browser exists only as experiments. lc0-js is an emscripten port that runs the net via TensorFlow.js on WebGL; without OffscreenCanvas, TF.js can't use the WebGL extensions. No production WebGPU Lc0 build was found. — [GitHub: frpays/lc0-js](https://github.com/frpays/lc0-js/)
- Speed reference: a home PC is about 5 MN/s Stockfish (Chessify's estimate). Cloud tiers run 10 MN/s to about 1 BN/s. — [Chessify NPS blog](https://chessify.me/blog/nps-what-are-the-nodes-per-second-in-chess-engine-analysis); [Chessify SF18](https://chessify.me/news/stockfish-18-available-for-online-analysis)

### Inferences
**Where the planned Pro mode MEETS pro expectations**
- MultiPV plus WDL plus infinite analysis plus per-line stats: Nibbler and ChessBase parity at the UX level. Add hover-to-preview PVs, arrows-per-MultiPV and `searchmoves`.
- UCI option controls and an engine console: a power-user staple (Nibbler exposes options and node limits). This beats chess.com and Lichess, which expose only depth, lines and engine choice.
- Search diagnostics (nps, hashfull, seldepth, nodes, tbhits): En Croissant only recently added a "total nodes" display, so this is a genuine differentiator.
- Line drills: on par with SRS repertoire trainers (En Croissant, ChessBase '27 Repertoire Training, Fritz) if it includes spaced repetition, "skip already-played moves" (Pawn Appétit v0.11), and play-vs-repertoire.
- PGN DBs in IndexedDB: adequate for personal DBs (thousands to low hundreds of thousands of games) and own-games opening trees.

**Where it likely MISSES (feasible but not listed)**
- Partial or absolute position search over the user DB, and an opening tree with stats from own games
- Lichess and chess.com account import
- NAG and annotation tooling with round-trip PGN fidelity: variations, comments, `%cal`/`%csl` arrows, clock tags
- A practical-difficulty indicator from MultiPV spreads
- A tree or graph view with transpositions
- Cloud-eval and CDB complements
- Online Syzygy probing
- Engine-vs-engine from a position at low strength
- Coach-share links (could be URL-encoded FEN/PGN with no backend)

**Out of reach in a browser (structural)**
- 100+ MN/s search and arbitrary native engines (Komodo, Berserk and others not compiled to WASM)
- GPU Lc0 at useful strength (no production WebGPU Lc0)
- Local Syzygy 6- and 7-man files (tens of GB to TB)
- Curated reference DBs (Mega/Big DB licensing; 10M+ game DBs strain IndexedDB quotas and search speed)
- Crowd-sourced Let's Check / Live Book
- Background analysis when the tab is closed
- Unrestricted file-system access (File System Access API is Chromium-only)

### Gaps
- No sourced benchmark of browser WASM Stockfish nps (single vs multi-threaded) was found in this pass. Other researchers covering engine/WASM performance should fill this in.
- No Reddit or talkchess 2025–2026 "must-have features" threads were retrievable (Reddit did not surface; talkchess returned 503). The must-have list above is triangulated from product feature lists and reviews, not from a user survey.
- IndexedDB practical limits for multi-million-game PGN DBs were not researched here.
