# AI coaching, training and human-like opponents in chess products (state as of 2026-12-05)

Scope note: Chess.com, Lichess, maiachess.com and the Psychological Science site blocked direct page fetches (HTTP 403/429), so some Chess.com and Lichess facts below come from search-result snippets of their official pages. Where a fact comes only from a third-party or competitor site, it says so. Many "best AI chess coach 2026" pages are SEO content from competing products and are treated as weak evidence.

## 1. Human-like opponents: Maia, Noctie, Chess.com and Lichess bots, licensing, in-browser feasibility

### Takeaway
Human-like play is now a well-established open research line. Maia-3 (ICLR 2026) covers roughly 600-2600 Elo in one rating-conditioned model and is already served fully client-side on maiachess.com via onnxruntime-web (WASM) with a ~46 MB fp16 model and ~0.2-0.3 s per inference. A 5M-parameter ONNX export is only ~11 MB. The main constraint for a free browser app is licensing: Maia-3 code and weights are AGPL-3.0, Maia-2 code is MIT, and Maia-1 is GPL-3.0.

### Cited Findings
**Maia model family (CSSLab, University of Toronto)**
- Maia-1 (KDD 2020) is nine separate networks, one per 100-point band from 1100 to 1900. It reaches about 52%+ move-matching within its band. Its code is GPL-3.0, and it plays on Lichess as BOT maia1/maia5/maia9 (first public bots December 2020). As of 28 Aug 2026, maia1 was rated 1643 classical and maia9 1789 — [chessdrive.io explainer](https://chessdrive.io/blog/maia-chess); repo license confirmed GPL-3.0 — [CSSLab/maia-chess LICENSE](https://raw.githubusercontent.com/CSSLab/maia-chess/master/LICENSE)
- The Maia repo describes the nets as "just brains (weights)" that "require a body to work" (i.e. lc0 or another host) — [CSSLab/maia-chess](https://github.com/CSSLab/maia-chess)
- Maia-2 (NeurIPS 2024) is one unified, skill-aware model trained on 169M games (9.1B positions, Lichess Jan 2013-Nov 2023). Its code is MIT — [chessdrive.io](https://chessdrive.io/blog/maia-chess); [CSSLab/maia2 LICENSE (MIT, 2024)](https://raw.githubusercontent.com/CSSLab/maia2/main/LICENSE). The Maia-3 paper lists Maia-2 at 23M parameters and 52.0% move-matching — [arXiv 2605.19091](https://arxiv.org/html/2605.19091)
- Maia-3 ("Chessformer: A Unified Architecture for Chess Modeling", Monroe, Eilender, Chalmers, Tang, Anderson; arXiv submitted 18 May 2026; ICLR 2026) — [arXiv 2605.19091](https://arxiv.org/html/2605.19091):
  - It is an encoder-only transformer with 79M, 23M and 5M checkpoints, plus a 3M ablation.
  - The 79M checkpoint reaches 57.1% move-matching, against 52.0% for Maia-2 (23M), 55.9% for Allie-Adaptive-Search (355M) and 53.7% for GPT-3.5.
  - Training data is rebalanced across 22 rating bins: 20 uniform bins from 600 to 2600, plus bins below 600 and above 2600.
  - Maia-3-5M costs 276M FLOPs per position. The paper reports no latency figures.
- Maia-3 training data is Lichess blitz games from Jan 2023 to Jul 2025 — [arXiv 2605.19091 via search summary](https://arxiv.org/html/2605.19091)
- Maia-3 code is AGPL-3.0 and ships as a UCI engine (`maia3-5m`, `maia3-23m`, `maia3-79m`) — [CSSLab/maia3](https://github.com/CSSLab/maia3)
  - Weights are on Hugging Face (UofTCSSLab/Maia3-5M/23M/79M). The repo recommends the 5M model for CPU use and GUIs.
  - UCI options: `Elo`, `SelfElo`, `OppoElo` (independent conditioning on own and opponent rating), `Temperature` (0 = argmax), `TopP` and `MultiPV`.
- Weights license: AGPLv3 on the 79M Hugging Face model card — [chessdrive.io](https://chessdrive.io/blog/maia-chess); the ONNX export also says AGPLv3, "inherited from the upstream Maia3 checkpoints" — [bqrio/maia3-onnx](https://huggingface.co/bqrio/maia3-onnx)
- Independent follow-ups:
  - ChessMimic (arXiv 2606.04473) places its 9M model between Maia-3 5M and 23M.
  - A temporal-conditioning paper (arXiv 2611.33106) reports beating the released Maia-3 79M checkpoint, especially on time-trouble positions.
  - Source: [search summary of arXiv listings](https://arxiv.org/html/2606.04473)
- Allie (CMU) is another human-like bot, with adaptive search and 355M parameters, playable on Lichess as AllieTheChessBot — [Lichess blog (yimingz3)](https://lichess.org/@/yimingz3/blog/play-against-alliethechessbot-yet-another-human-like-chess-bot/woUkVeHy); parameter count from [arXiv 2605.19091](https://arxiv.org/html/2605.19091)

**maiachess.com platform (late 2026)**
- Site routes: play, analysis, drills, openings, puzzles, turing (the "Bot-or-Not" human-vs-bot guessing game), leaderboard, broadcast, profile and settings — [maia-platform-frontend src/pages](https://github.com/CSSLab/maia-platform-frontend/tree/main/src/pages)
- The Drills page drills openings against Maia models calibrated to specific rating levels and shows a "Downloading Maia-3" progress indicator — [maiachess.com/drills via search](https://www.maiachess.com/drills)
- A search summary of the site reports a "November 11" update. It added practice mode with takebacks, resumable games, a faster analysis page and an improved rating system — [maiachess.com blog via search](https://www.maiachess.com/blog). The year was not visible; likely 2026, unverified.
- The frontend is open source under GPL-3.0 (Next.js/TypeScript) — [maia-platform-frontend README/LICENSE](https://raw.githubusercontent.com/CSSLab/maia-platform-frontend/main/README.md)

**In-browser feasibility: hard numbers from maiachess.com's own perf notes (measured 30-31 Oct 2026)** — [maia-platform-frontend LOADING.md](https://raw.githubusercontent.com/CSSLab/maia-platform-frontend/main/LOADING.md); [src/lib/engine/maia.ts](https://raw.githubusercontent.com/CSSLab/maia-platform-frontend/main/src/lib/engine/maia.ts)
- **How it runs:** Maia-3 runs entirely in a Web Worker with onnxruntime-web on the WASM backend, using `graphOptimizationLevel: 'basic'`. The model is cached in IndexedDB.
- **Download sizes:**
  - The production model is fp16, 45.7 MB (41.7 MB with Brotli).
  - The ORT WASM runtime is 11.8 MB. Importing ORT's Tensor on the main thread would have added ~480 KB of minified JS, so they avoided it.
- **Desktop latency:** Maia's move list appears 0.29-0.31 s after each move (warm). On a cold first visit it appears 3.6-3.7 s after load (44 MB model served from localhost).
- **Emulated mid-range Android phone (quarter-speed CPU):**

  | | WASM | WebGPU |
  |---|---|---|
  | Create session + first rating | 4.17 s | 2.01 s |
  | One rating | 185 ms | 188 ms |
  | 10 ratings | 1112 ms | 470 ms |

  WebGPU was "not pursued". It needs a fallback for browsers without `shader-f16`, adds ~2.5 MB of download, and shifts probabilities slightly.
- **Each rating is a full network pass:** rating is a network input, so a batch of 10 ratings took 439 ms in Node (ORT, 4 threads, fp16).
- **Quantization trade-offs:**
  - fp32 is 91 MB, with probabilities within 0.57 points of fp16.
  - 8-bit is 25 MB and faster (271 ms), but moves probabilities by up to 15.6 points and changes the top move in 116 of 3,297 cases.
- **iPhone gotcha:** ONNX Runtime reserves shared WebAssembly memory up to 4 GB. Reloads on iPhone can fail with "RangeError: Out of memory", so the site restarts the worker after 1/3/8/15 s delays and caps the reservations (268 MB for Maia, 134 MB for Stockfish).
- **Third-party ONNX export of all Maia-3 sizes** — [bqrio/maia3-onnx](https://huggingface.co/bqrio/maia3-onnx):
  - Sizes (fp16 / fp32): 5M 10.8 / 21.0 MB; 23M 45.8 / 91.0 MB; 79M 156.1 / 311.7 MB.
  - Inputs: `tokens` [b,64,12], `elo_self`, `elo_oppo`.
  - Outputs: 4352 move logits and 3 value logits (loss/draw/win).
  - Intended for onnxruntime-web on WASM or WebGPU. No latency figures are given.
- **Other browser routes:**
  - lc0-js is an emscripten port of lc0 — [spaskob/lc0-js](https://github.com/spaskob/lc0-js)
  - A community write-up runs Lc0 nets via ONNX Runtime Web (WebGPU with WASM fallback) and notes 50-200 MB downloads for standard-size nets — [search summary](https://thorin-prep.pages.dev/projects/play-lc0)
  - A Lichess community app ("Chessboard Magic"/Repertoire Builder by HollowLeaf) integrated Maia-2 — [Lichess blog](https://lichess.org/@/HollowLeaf/blog/integrating-maia2-the-human-like-chess-engine-into-my-chess-application/zi3EhDn5)
- onnxruntime-web is MIT-licensed. Its backends are WASM (default, SIMD), WebGPU, WebGL (legacy) and WebNN — [onnxruntime-web README](https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/README.md)

**Commercial human-like bots**
- **Noctie.ai** — [noctie.ai](https://noctie.ai/):
  - Claims bots trained on "over a billion human games" that make natural mistakes with human-like move timing, across 25 levels (~400-2800 Elo).
  - A rating test sets your starting level; ranked games are matched to your strength.
  - Opening practice covers 600+ named openings or your own PGN repertoire; directories say the bot plays the most common human replies.
  - Also: per-move color grades, game review with better alternatives, hints and takebacks, puzzles generated from your mistakes with spaced repetition (imports from Chess.com/Lichess), and 100+ IM-authored lessons.
  - Pricing: €14/month or €96/year, with a 7-day trial.
  - No independent in-depth reviews were found. One directory calls its game review "rudimentary" — [BestAITools via search](https://www.bestaitools.com/tool/noctie)
- **Chessiverse:** 1000+ "PersonaPlay" bots from 0-3300 Elo, with each bot's opening repertoire built from human games at its rating — [chessiverse.com/personaplay](https://chessiverse.com/personaplay); [how the bots are made](https://chessiverse.com/blog/how-we-build-human-like-chess-bots)
  - A press release says "Bots 4.0" is a complete rebuild on Maia-2, replacing an earlier mix of neural nets and server-side Stockfish — [Thailand Business News press release](https://www.thailand-business-news.com/pr-news/chessiverse-releases-bots-4-0-a-complete-rebuild-on-maia2-neural-networks-delivering-the-most-human-like-chess-ai-yet)
  - Free tier, no credit card; premium price not found.
- **Chess.com bots:**
  - Adaptive bots "play harder when they are behind and ease up when they have the advantage" — [Chess.com blog via search](https://www.chess.com/blog/AdviceCabinet/are-the-chess-com-adaptive-bots-truly-adaptive)
  - Monthly themed bot rotations continue; there is a December 2026 "Endgame heroes" set — [Chess.com news](https://chess.com/news/view/chesscom-bots-december-2026-endgame-heroes)
  - A competitor claims the personality bots are Komodo instances with personality modifiers and in-game chat — [Chessiverse comparison (competitor)](https://chessiverse.com/compare/chessiverse-vs-chess-com-bots)
- **Play Coach (Chess.com, announced 10 June 2025):**
  - Feedback: an AI opponent that praises good moves and gives real-time feedback when there is a learning opportunity.
  - Help tools: a Hint button that can highlight pieces, and Undo/takeback to "try to come up with a better alternative".
  - Settings: the level of help is adjustable, including move suggestions and the eval bar.
  - Sources: [Chess.com announcement](https://www.chess.com/news/view/announcing-play-coach); [support article](https://support.chess.com/en/articles/10877257-how-do-i-play-against-the-coach)
- **Community perception:**
  - Lichess users report Maia9 feels "truly more human-like" than rating-limited Stockfish — [Lichess blog](https://lichess.org/@/mullerrj/blog/maia9-bot-first-impression/JEa0nvpr)
  - The Maia team notes that Maia 1100 plays more like "a committee of 1100-rated players" than one player, i.e. it averages away individual quirks — [Lichess Maia announcement via search](https://lichess.org/blog/X9PUixUAANCqFRSh/introducing-maia-a-human-like-neural-network-chess-engine)

### Inferences
- **The app's low end is the weakest spot.** Its Stockfish `UCI_Elo` floor of ~1320 plus top-line randomization sits well above where Maia-3 (600+) and Noctie (~400) start. Beginners are exactly the audience for a learning-oriented app, so this matters most there.
- **Maia-3-5M in a worker is the realistic drop-in.** At ~11 MB fp16 it is roughly a quarter of maiachess.com's 46 MB 23M model, and the 23M model already runs at ~0.2 s per inference on an emulated mid-range phone.
- **Maia gives more than an opponent.** Its policy and value heads at a chosen rating can drive:
  - "what would a 1200 play here" probability bars (as maiachess.com does);
  - human-calibrated win chances: "at your level White scores ~46% here" differs from Stockfish's objective eval and is arguably more meaningful for Coach mode.
- **Licensing is the real gate.** Maia-3 weights are AGPLv3, and maiachess.com's own frontend is GPL-3.0.
  - Shipping Maia-3 weights inside the app likely triggers copyleft obligations, unless the app is already GPL/AGPL-compatible or loads the weights as a separately licensed, user-initiated download (a legal judgment, not verified here).
  - Maia-2 (MIT code) is the permissive alternative, but its weights' license was not confirmed.
  - Chessiverse's rebuild on Maia-2 suggests commercial users treat Maia-2 as usable.
- **Copy maiachess.com's mobile hardening:** lazy "Download Maia" consent, IndexedDB caching, a worker with a capped WASM memory reservation and restart/backoff, and WASM-first rather than WebGPU.

### Gaps
- Maia-1 network file sizes and Maia-2 weight license and file size were not confirmed from primary sources.
- No published desktop or phone latency exists for the Maia-3-5M ONNX model specifically; the maiachess.com numbers are for the 45.7 MB model.
- Whether maiachess.com uses the 23M checkpoint is inferred from the file size match (45.7 vs 45.8 MB), not stated.
- No independent reviews of Noctie, and no user counts for Noctie or maiachess.com, were found.
- Chess.com bot engine internals are only claimed by a competitor.
- Lichess's own "play with computer" levels were not re-checked for 2026 changes.

## 2. Explanation and coaching: DecodeChess, Aimchess, Chess.com Game Review Coach, LLM coaches, grounding and pricing

### Takeaway
No major platform has shipped an open-ended LLM "chat with your coach" as of late 2026. Chess.com's Coach stays a scripted, engine-backed explainer, with per-move explanations largely behind the Diamond tier, and users complain it is generic or occasionally wrong. LLM-only commentary hallucinates badly: GPT-5.4 gets 22% of factual sub-claims wrong without tools and 9.2% with Stockfish/board tools, and smaller open models exceed 40%. Credible products therefore use "engine finds facts, LLM only phrases them", plus automatic verification.

### Cited Findings
**Chess.com Game Review Coach**
- **What it includes:** accuracy, move classifications and Coach explanations. Free members still get Accuracy, classifications and Self Analysis, but unlimited Game Review and some advanced features need Premium — [Chess.com support: Game Review](https://support.chess.com/en/articles/8584089)
- **Tiers:**
  - Diamond lists unlimited Game Review plus "coach explanations on all of your moves" — [Chess.com Premium plans](https://support.chess.com/en/articles/8562418-what-does-each-level-of-membership-get-me)
  - Platinum users report unlimited reviews without unlimited explanations — [Chess.com forum](https://www.chess.com/forum/view/help-support/i-have-platinum-membership-but-do-not-have-unlimited-game-review)
- **Price:** third-party sources conflict on Diamond (one says $14/mo, another $119.99/yr) — [search summary of comparison sites](https://www.kingchess.io/blog/best-ai-chess-coach/). Not confirmed from Chess.com.
- **Complaints, mostly from Chess.com forums** — [forum threads and blogs via search](https://www.chess.com/forum/view/game-analysis/why-does-the-coach-occasionally-just-not-explain-why-a-move-was-evaluated-the-way-it-was):
  - The Coach sometimes gives no reason for a move's rating.
  - Explanations disappear after the first daily review for non-Diamond users.
  - The output is described as "engine lines with generic words layered on top".
  - A real tactical threat was explained with a vague "development" principle.
  - One blog collected cases where moves that hung a piece were called "solid" — [How I roasted Chess.com's Game Review](https://www.chess.com/blog/Elite-Reports/how-i-roasted-chess-coms-game-review)
  - Explanations were sometimes shown one move behind the board.
- **Chess.com's response:** it replaced the "Retry" button with "Explain" for deeper line explanations, citing community feedback — [Chess.com announcement via search](https://www.chess.com/announcements/view/update-game-reviews-coach-now-with-more-in-depth-line-explanation) (date not retrieved)
- **Celebrity-voiced coach personas** appear in Game Review — [GamesBeat](https://gamesbeat.com/chess-com-will-let-you-choose-your-ai-coach-based-on-celebrity-voices/)
- **No chat coach yet:** I found no official Chess.com chat-style coach. Forum threads from June and November 2025 were still requesting one — [Chess.com forum](https://www.chess.com/forum/view/general/chess-coach-chat-bot)

**DecodeChess**
- **What it is:** an "Explainable AI" tutor that combines Stockfish NNUE with "a unique AI algorithm". It has tabs for Threats, Good Moves, Plans, Functionality (each piece's role) and Concepts, and targets players up to ~2000.
- **Status:** the site footer reads "© 2022 Decodea LTD", the page shows no 2025-2026 features, and there is no mention of LLMs — [decodechess.com](https://decodechess.com/)
- **Pricing:** a directory describes it as freemium, with subscriptions and pay-as-you-go credit packs (Aug 2026) — [stork.ai](https://www.stork.ai/en/decodechess). No amounts were found.

**Aimchess (owned by Chess.com via Play Magnus)**
- **History:** acquired by Play Magnus Group in May 2021 — [Play Magnus Group](https://playmagnusgroup.com/chess-training-and-analytics-startup-aimchess-joins-play-magnus-group); Chess.com acquired PMG including Aimchess (completed Dec 2022) — [Chess.com news](https://www.chess.com/news/view/chesscom-acquires-pmg)
- **Status per a competitor page "last checked 30 Nov 2026"** — [Chessdock](https://chessdock.com/learn/what-happened-to-aimchess):
  - It has not shut down, but appears to be in maintenance mode.
  - The last mobile releases were iOS v1.3.1 (28 Jun 2024) and Android (2 Jul 2024).
  - A ~1-week outage happened in June 2024.
  - Users reported login, billing and premium-access issues in 2025-2026.
- **Features:** six skill areas (tactics, endgames, advantage capitalization, resourcefulness, time management, opening performance), compared against similar-rated players.
- **Plans:** the free plan gives one 40-game report per month plus a daily training session. Premium is $7.99/mo or $57.99/yr — [Chessdock](https://chessdock.com/learn/what-happened-to-aimchess)
- **Status label:** Aimchess should be flagged as **stagnant/maintenance mode, not shut down**.

**LLM-based coaches launched 2024-2026, all third-party**
- **No official vendor tutor:** I found no official ChatGPT, Gemini or Claude chess tutor from OpenAI, Google or Anthropic. All results were third-party apps — [search results](https://play.google.com/store/apps/details?id=org.iqchess.iqchess)
- **IQChess:** launched 2025, updated Nov 2026. The engine supplies moves and evaluations; the LLM writes the explanations — [IQChess](https://www.iqchess.org/ai-chess-coach.html)
- **Chessvia/"Chessy":** a browser extension plus web app that puts plain-language explanations on the analysis board and answers questions about your games — [chessvia.ai](https://www.chessvia.ai/)
- **Chessalyz.ai:** asks you Socratic questions about critical moments and grades your answers — [Chess.com blog by its creator](https://www.chess.com/blog/MattyDPerrine/we-just-made-a-big-upgrade-to-chessalyz-ais-feedback-algorithm)
- **"Chess Coach – AI Chess Tutor":** claims to use Gemini, GPT, Claude, DeepSeek and Qwen — [App Store](https://apps.apple.com/us/app/chess-coach-ai-chess-tutor/id6790447113)
- **Chessdock:** gives the LLM the position, evals from the user's side, the better move and checked engine lines — [Chessdock](https://chessdock.com/learn/ai-chess-analysis)
- **Open-source grounded pattern (alishaifthikhar/chess-coach)** — [GitHub README](https://raw.githubusercontent.com/alishaifthikhar/chess-coach/main/README.md):
  - The LLM receives the exact piece list, move played, engine best move and line, the opponent's best reply and any forced mate, and is told to use only those facts.
  - An auto-check verifies the text names the best move and mentions mate only when a mate exists.
  - The author's first version, given only position plus score, "confused which side moved and invented squares".
  - Large mate scores are relabelled as "missed a forced checkmate in N" rather than a centipawn loss.

**Research on hallucination and grounding**
- **"Hallucinations on the Board"** (Hebbar, Sheng, Oh, Viswanath; arXiv 2608.04240, v2 1 Dec 2026) — [arXiv PDF](https://arxiv.org/pdf/2608.04240):
  - **Benchmark:** 325 position-move pairs, 125 of them with expert gold "atoms".
  - **Errors without tools:** sub-claim error rates range from 10.0% (Gemini 3.1 Pro) to 55.5% (Qwen3-8B). GPT-5.4 errs on 22.0% of sub-claims.
  - **Errors with tools:** Stockfish eval and variations, legality checks, piece-location queries and attack/defense analysis cut GPT-5.4's errors to 9.2% and Claude Opus's by about a third.
  - **Coverage of expert ideas stays low:** best is 58.3% (Claude Opus 4.7 with tools). Recall is model-dependent; GPT-5.4 goes 44.6% → 44.0% with tools.
  - **Move-quality judgment:** models detect bad moves unreliably without engine access.
  - **LLM-as-judge fails:** one hallucinated commentary scored 4.9/5 on the earlier LLM-judge metric (GCC-Eval) even though 2 of its 3 main claims were wrong.
  - **Root cause:** errors stem from basic board comprehension (piece locations, legal moves, threats).
- **Concept-guided commentary** (Kim et al., arXiv 2410.20811, 2024, revised 2025) pairs an expert engine and concept extraction with GPT-4o — [arXiv](https://arxiv.org/abs/2410.20811). A secondary summary reports mate-in-one accuracy of 56.4% for GPT-4o alone vs 98.2% with expert engine input — [search summary](https://alphaxiv.org/overview/2410.20811v2) (not verified in the paper).

**Client-side LLM option**
- Chrome's Prompt API runs Gemini Nano on-device:
  - It shipped for Chrome Extensions (Chrome 138); an Intent to Ship for the open web was posted 1 Apr 2026 — [blink-dev](https://groups.google.com/a/chromium.org/g/blink-dev/c/iR6R7-nQeHI)
  - It needs ≥22 GB free disk, and the model downloads per origin on first use.
  - It is not supported on Chrome for Android, iOS, or non-Chromebook-Plus ChromeOS — [Chrome docs](https://developer.chrome.com/docs/ai/prompt-api)

### Inferences
- **The app is already close to Play Coach.** Its Coach mode (eval in words plus win %), blunder nudge with takeback, hints and threats display closely mirror Play Coach (June 2025), which Chess.com gates partly behind membership. Free, unlimited, client-side delivery of this is a real differentiator.
- **The highest-value next step is grounded "why" text.** Generate deterministic explanation templates from engine and board facts the app already computes:
  - hanging or under-defended pieces, the opponent's best reply and the threat it creates;
  - missed mate-in-N, material swing, and "your move allowed X";
  - each fact checked against the board.
- **An LLM layer is optional and risky.** Even frontier models with tools are wrong ~9% of the time and cover only ~half of expert ideas.
- **If an LLM is offered:**
  - Let it only phrase verified facts (piece list, best line, refutation line).
  - Add an automatic consistency check.
  - Always show the engine line.
  - Use it as progressive enhancement. On-device Gemini Nano is desktop-Chrome-only, with heavy disk requirements, and a BYO-API-key mode breaks "free and client-side" for most users.
- **Avoid known Chess.com failure modes:** silent "no explanation" moves, generic principles attached to concrete tactics, praising moves that hang material, and explanations out of sync with the board.

### Gaps
- Whether Chess.com's Game Review Coach text is LLM-generated or template/rule-based was not confirmed from an official source.
- Exact current free-tier explanation limits and Diamond pricing were not confirmed; Chess.com pages were not fetchable.
- DecodeChess's current activity, pricing amounts and ownership in 2026 are unconfirmed beyond a 2022 footer.
- I found no user-sentiment data (Reddit, etc.) on the third-party LLM coaches; their quality claims are self-reported.
- The date of Chess.com's "Explain" button change was not retrieved.

## 3. Training and repertoire products: spaced repetition algorithms and UX patterns

### Takeaway
FSRS has become the de facto modern scheduler for chess repertoire trainers. Chessbook, En Croissant (via ts-fsrs) and the Lichess-community Repertoire Builder all use it. Chessable's MoveTrainer is a fixed expanding-interval scheme that resets on error. Older free tools (Listudy) use Leitner-style boxes. The recurring UX levers are a due/review queue with counts, "next gap" navigation, priority lines, puzzles generated from your own mistakes, and theme-targeted replays.

### Cited Findings
**Chessable**
- **MoveTrainer:** quizzes "at longer and longer intervals" — [App Store listing](https://apps.apple.com/us/app/chessable/id1523279049)
  - Per a community post, review comes 4 hours after first sight or a failure, then 1 day, 3 days, then a week — [Lichess blog (mainsequence)](https://bn.lichess.org/@/mainsequence/blog/how-to-use-chessable-when-studying-openings/o1tKSyfA)
  - Chess.com support says gaps grow on correct answers and reset on mistakes — [Chess.com support](https://support.chess.com/en/articles/10319267-when-will-the-variations-be-ready-for-my-review)
  - I found no evidence that Chessable adopted FSRS.
- **Chessable 3.0 (May 2023)** — [Chess.com announcement](https://www.chess.com/news/view/announcing-chessable-3):
  - "Puzzle Connect" builds personalized puzzles from linked Chess.com mistakes (10 for Basic, up to 1,000 for PRO).
  - "Priority Lines" picks the most likely lines using an online-database algorithm or author selection.
- **Repertoire feature (March 2026):** add MoveTrainer variations or whole chapters to your own custom course, free for all — [Chess.com/Chessable announcement via search](https://www.chess.com/news/view/announcing-chessable-repertoire)
- **Chess.com Courses:** "powered by Chessable's MoveTrainer technology", with a marketing claim of improving "4.6 times faster" — [Chess.com announcement (title/snippet only)](https://www.chess.com/announcements/view/improve-4-6-times-faster-with-chesscoms-new-courses-feature)
- **Complaints:**
  - Reviews pile up after failures and frustrate users — [Lichess blog (mainsequence)](https://bn.lichess.org/@/mainsequence/blog/how-to-use-chessable-when-studying-openings/o1tKSyfA)
  - Reviews are "burdensome" even with adjusted settings — [Lichess forum](https://lichess.org/ublog/OEPayaq2/discuss)
  - Trustpilot has only ~9 reviews, too few to be meaningful — [Trustpilot](https://www.trustpilot.com/review/chessable.com)

**Chessbook**
- Spaced repetition is "based off of FSRS" — [Chessbook wiki via search](https://publish.obsidian.md/chessbookwiki/Chessbook+Spaced+Repetition+System)
- It merges openings from several sources into one repertoire and shows coverage gaps.
- Free users get 400 moves. Pro is US$7.99/mo or $79.99/yr, with regional pricing — [App Store](https://apps.apple.com/us/app/chessbook/id6466343415)
- One reviewer can't afford "the 10th chess app" subscription (a recurring sentiment) — [App Store DE via search](https://apps.apple.com/de/app/chessbook/id6466343415)

**En Croissant** (free, open-source desktop GUI)
- Its package.json (v0.16.1) depends on `ts-fsrs ^3.5.1` — [en-croissant package.json](https://raw.githubusercontent.com/franciscoBSalgueiro/en-croissant/master/package.json)
- Docs describe positions as practiced, due or unseen, with daily review of due positions — [Mintlify docs via search](https://www.mintlify.com/franciscoBSalgueiro/en-croissant/features/repertoire-training)
- Users describe "Go to your next gap" / "Go to your biggest gap" buttons — [Lichess blog (FrankWillow)](https://lichess.org/@/FrankWillow/blog/training-openings-with-en-croissant/r8PrLTGW)

**Lichess-community Repertoire Builder (HollowLeaf)**
- Its "Spaced Trainer" uses FSRS to estimate when you'll forget a move, and it credits Chessbook's creator — [Lichess blog](https://lichess.org/@/HollowLeaf/blog/chess-repertoire-builder-beta-update/hfMtn2Rs)
- A Jan 2026 release exists — [Lichess blog](https://lichess.org/@/HollowLeaf/blog/repertoire-builder-14-jan-2026-release/QUMETcfi)

**Listudy**
- It is a free, open-source spaced-repetition trainer where you learn openings by playing against your repertoire.
- Its 2020 post describes a Leitner system: a correct move raises the card value; a wrong move resets it to zero.
- Also offers tactics, blind and pieceless tactics, endgames, studies, achievements, and an "AI Tutor" link — [Listudy blog](https://listudy.org/en/blog/spaced-repetition-for-chess)
- AlternativeTo lists it as AGPL-3.0 — [AlternativeTo](https://alternativeto.net/software/listudy/about)

**ChessTempo**
- Opening repertoires train with spaced repetition. Training can be limited by branch or depth, and there is a mode for "the moves that are proving the most resistant" to spaced repetition.
- Other review modes: in order, and least-recently-seen.
- Premium adds theme-specific tactic ratings.
- Source: [ChessTempo manual/search summary](https://ChessTempo.com/manual/en/manual.html)

**Chessly (GothamChess)**
- Course-based, paid-only. Chessly 2.0 "keeps giving you similar positions until you truly improve" (adaptive, not explicit spaced repetition) — [Chess.com blog (promotional)](https://www.chess.com/blog/Sentopro2/gothamchess-introducing-chessly-2-0-a-new-era-for-chess-improvement); [itechguides](https://www.itechguides.com/products/chessly/)

**Lucas Chess** (free desktop)
- A tutor that analyzes each of your moves and suggests alternatives.
- "Play like a Grandmaster", "Learn tactics by repetition", and mate training from mate-in-1 to mate-in-7.
- It can turn a puzzle database into tactics training.
- Source: [search summary of ghacks/Chess.com blog](https://www.ghacks.net/2016/12/04/lucas-chess-play-and-train-chess/) (2016 source; mode details thin)

**Lichess puzzles**
- **Dashboard:** "Improvement areas" and "Strengths" by theme, with replay of failed or solved puzzles — [Lichess forum](https://lichess.org/forum/lichess-feedback/puzzle-improvement-areas-ie-thematic-weaknesses-concepts-discerning-power)
- **Mobile:** a Feb 2026 PR shows the top and bottom 3 themes, each with performance rating, solve % and play count — [lichess-org/mobile PR #2651](https://github.com/lichess-org/mobile/pull/2651)
- **Complaint:** puzzles carry overlapping themes, so a "weak theme" may be misattributed — [Lichess forum](https://lichess.org/forum/lichess-feedback/puzzle-improvement-areas-ie-thematic-weaknesses-concepts-discerning-power)
- **"Learn from your mistakes":** turns your own analysed game's errors into tactics. Puzzles generated from your games are also played by others — [Lichess blog](https://lichess.org/@/lichess/blog/learn-from-your-mistakes/WFvLpiQA)

**Mistakes-to-puzzles third-party tools**
- Chessie, CheckMyMate, "Learn From Your Blunders" and chess-self-coach (Stockfish plus spaced repetition over your Lichess/Chess.com games) — [PyPI chess-self-coach](https://pypi.org/project/chess-self-coach/); [Product Hunt Chessie](https://www.producthunt.com/p/chessie/chessie-2)

**FSRS facts**
- **Benchmark:** ~350M reviews from 9,999 Anki collections.
  - FSRS-6 has lower log loss than Anki's SM-2 in 99.6% of collections, beats FSRS-5 in 88.2%, and optimized parameters beat defaults in 84.3%.
  - Caveat: SM-2 was not designed to predict probabilities, so "there is no way to have a truly fair" comparison.
  - Source: [Expertium benchmark](https://expertium.github.io/Benchmark.html)
- **Dispute:** SuperMemo disputes these metrics — [SuperMemo blog](https://supermemo.com/en/blog/supermemo-is-better-than-fsrs-by-far)
- **Anki:** has shipped FSRS since 23.10 (Nov 2023) — [search summary](https://github.com/open-spaced-repetition/fsrs4anki)
- **ts-fsrs** — [ts-fsrs README](https://raw.githubusercontent.com/open-spaced-repetition/ts-fsrs/main/README.md); [npm registry](https://registry.npmjs.org/ts-fsrs/latest):
  - Latest is v6.0.1, MIT, ~850 KB unpacked.
  - It supports FSRS 3-7, and `DefaultScheduler()` defaults to FSRS-7.
  - It has `preview()`, which shows all four grade outcomes, and `review()`.
  - A separate binding package optimizes parameters from review logs.
  - The v6 README states a Node ≥24 requirement.

### Inferences
- **Two upgrades fit the app's existing line drills.** Converting "line drills from memory" and "practice critical moments" into per-position FSRS cards (ts-fsrs, MIT, small, storable in IndexedDB/localStorage) would give it:
  - a "Due today: N" queue;
  - automatic resurfacing of failed critical moments from past games, mirroring Noctie's, Lichess's and Chessable's mistake puzzles with zero server cost.
- **Use pass/fail grading.** Chess move recall is naturally pass/fail (Again/Good). Optionally map "needed a hint" to Hard. Chess trainers don't expose four-button grading in their UX.
- **Guard against review pile-up**, the main Chessable complaint:
  - cap new cards per day;
  - order due cards by retrievability;
  - offer "review only the most-missed" (the ChessTempo pattern) and "next gap" navigation (the En Croissant pattern).
- **Priority lines are cheap to approximate client-side**, by ordering drill lines by frequency from a bundled small opening book.

### Gaps
- Chessable's exact current interval table and any algorithm change after 2023 were not confirmed.
- Chessly's current features and pricing were not verified from chessly.com.
- Lucas Chess's 2026 version and full training-mode list were not retrieved.
- No source gave retention or improvement outcomes comparing FSRS vs fixed-interval schedules for chess specifically.

## 4. Personalized insights from one's own games: what's shown and what users find actionable

### Takeaway
Multi-game "insights" are in flux. Chess.com is retiring Insights in favour of Stats/Advanced Stats (Diamond), to user complaints about lost depth. Aimchess's six-skill radar is in maintenance mode. Lichess Insights offers a flexible metric × dimension query tool. Third-party ChessMonitor (with GM Anish Giri as co-owner since Oct 2025) focuses on opening win-rates. The most actionable outputs users cite are "worst-performing openings recently", accuracy or ACPL by game phase, and mistake-derived puzzles; generic radar scores draw skepticism.

### Cited Findings
- **Chess.com Insights retirement:**
  - Insights is "being retired"; chess.com/insights will redirect to the Stats page, where Diamond members can enable Advanced Stats — [Chess.com support via search](https://support.chess.com/en/articles/8708925-what-is-insights-on-chess-com)
  - Insights belonged to the Legacy Diamond plan (before 1 Sep 2022); current Diamond includes Advanced Stats instead — [Chess.com support](https://support.chess.com/en/articles/8609584-what-s-the-difference-between-the-legacy-and-current-premium-plans)
  - User complaints say Advanced Stats shows only the top 10 openings (Insights showed all) and lacks piece-by-piece accuracy and tactical-motif breakdowns. Staff said features "likely" will be added — [Chess.com forum via search](https://www.chess.com/forum/view/site-feedback/insights-have-disappeared)
- **Chess.com Insights content (2021-era):** how often you move each piece and your accuracy with it, plus opening, phase and time data — [Chess.com news](https://www.chess.com/news/view/chesscom-releases-new-insights-feature)
  - Opening Stats/Opening Insights also exist — [Chess.com support](https://support.chess.com/en/articles/8705347-how-can-i-see-my-opening-stats)
- **Lichess Insights:**
  - It indexes games by move times, game phase (opening/middlegame/endgame), material imbalance and rating gain.
  - Dimensions include piece moved, phase, variant, result and opponent strength. Metrics include ACPL and accuracy.
  - Sources: [Lichess "Chess Insights" blog](https://lichess.org/@/lichess/blog/chess-insights/VmZbaigA); [Lichess accuracy page](https://www.lichess.org/page/accuracy)
  - A user example: ACPL of 44.7 in the opening, 75.3 in the middlegame and 45.7 in the endgame — [Lichess forum](https://lichess.org/forum/general-chess-discussion/analyzing-average-centipawn-loss-by-game-phase)
- **Aimchess:** scores tactics, endgames, advantage capitalization, resourcefulness, time management and opening performance against similar-rated players, with a weekly study plan and daily training — [Chessdock](https://chessdock.com/learn/what-happened-to-aimchess)
- **ChessMonitor** — [Lichess blog (ChessMonitor)](https://lichess.org/@/ChessMonitor_Stats/blog/introducing-chessmonitor/FWt5cR1E); [search summary](https://chessmonitor.com/blog/2024-june-update-new-features):
  - It merges Chess.com and Lichess games.
  - Openings can be filtered by period and sorted by worst performance (e.g. "last six months, worst first").
  - It also has an opening explorer with win rates, a 10M-game masters DB, opponent stats and progress tracking.
  - It is freemium, and GM Anish Giri joined as co-owner in Oct 2025.
- **Chessalyz:** shows "the moment your game leaves your prep" — [Chess.com blog](https://www.chess.com/blog/MattyDPerrine/chessalyz-june-update-see-the-moment-your-game-leaves-your-prep)
- **Accuracy portability:** forum users note that accuracy-by-phase numbers are not comparable across sites, because each uses different formulas — [Lichess forum via search](https://lichess.org/forum/general-chess-discussion/comparing-accuracy-by-game-phase); [jk_182 comparison of accuracy formulas](https://lichess.org/@/jk_182/blog/comparing-different-ways-to-calculate-accuracy/6aeYnbh8)

### Inferences
- **The app can do a useful subset locally** over the games played in it:
  - accuracy by phase;
  - blunder count by phase and by piece;
  - "openings where you score worst / leave the line earliest" (where the game left the drilled line);
  - a running list of recurring mistake types feeding the spaced-repetition queue.
- **This avoids the paywalled, retired or stagnant state of the incumbents.**
- **Prefer concrete, clickable outputs over abstract radar scores.** Examples: "3 of your last 10 losses came from hanging a piece in the middlegame → drill these 5 positions". Lichess forum skepticism about theme attribution suggests not over-claiming a "weakness" from few samples; show counts.
- **Optional Lichess/Chess.com import is the obvious extension.** Both have public game APIs, though this introduces network calls. Insights from in-app games alone will be thin for most users.

### Gaps
- The retirement date of Chess.com Insights and the current Advanced Stats feature list were not retrieved (pages not fetchable).
- No survey data on which insight metrics users actually act on; evidence is forum anecdotes.
- ChessMonitor pricing amounts were not retrieved.

## 5. Evidence on what improves skill and engagement; common complaints

### Takeaway
The strongest 2026 evidence is a Psychological Science study of 44,213 Chess.com players. Over 90% of player time went to games, yet deliberate-practice-aligned activities were ~3.6× more efficient per unit time for rating gain, though not all were equally effective. Platform analyses suggest lessons help beginners, game review helps intermediates early, and puzzle training gives modest gains with diminishing returns. Streak mechanics measurably lift retention in learning apps (Duolingo data).

### Cited Findings
- **Southwick et al., "Not All Practice Is Created Equal: Longitudinal Evidence From Over 40,000 Chess Players"** (*Psychological Science* 37(7); online 23 Jun 2026) — [APS journal page via search](https://www.psychologicalscience.org/journals/psychological-science/09567976261452568/); [CiteDrive listing](https://www.citedrive.com/en/discovery/not-all-practice-is-created-equal-longitudinal-evidence-from-over-40000-chess-players/):
  - 44,213 Chess.com players with time-stamped practice and performance data.
  - Over 90% of time was spent on games.
  - Deliberate-practice-aligned activities had a 3.61× learning-efficiency advantage over gameplay.
  - "Not all deliberate practice-aligned activities were equally effective."
- **Burgoyne et al. 2019** (*American Journal of Psychology*): hours of serious study predicted current and peak rating better than formal instruction or tournament play. Tournament play contributes independently — [Burgoyne et al. 2019 PDF](https://englelab.gatech.edu/articles/2019/Burgoyne_et_al_2019_AJP.pdf)
- **Campitelli and Gobet** offer the counterpoint that not every type of practice leads to expertise, and starting age matters — [core.ac.uk PDF via search](https://core.ac.uk/download/334073.pdf)
- **Stanford student study published on Chess.com** (~96,000 users, Mar-Oct 2024) — [Chess.com article](https://www.chess.com/article/view/new-study-reveals-how-to-best-improve-on-chess-com):
  - Lessons were most effective for beginners (0-500).
  - For 500-1000 players, game review gave +31 points early and lessons +41 later.
  - 1600+ players improved least.
  - Caveats: the article admits the results were statistically insignificant, and it is published by Chess.com, a conflict of interest.
- **Lichess community analysis of the Woodpecker method** (431k puzzles, 60k rated games):
  - +8 to +11 Elo/week for trainers vs flat for non-trainers.
  - No extra benefit from heavy over light training.
  - Self-selection confounds acknowledged.
  - Source: [Lichess blog (DiscoChessApp)](https://lichess.org/@/DiscoChessApp/blog/woodpecker-method-training-431000-puzzles-60000-rated-games-and-35-elo/yrWsFF1N)
- **Puzzle vs game rating:** puzzle rating is only "moderately correlated" with game rating — [Lichess blog (ggSayItBack)](https://lichess.org/@/ggSayItBack/blog/do-puzzles-matter-a-data-analysis/twAyjQDX)
- **Duolingo streaks** (company-reported, not peer-reviewed):
  - Learners reaching a 7-day streak are 2.4× more likely to return the next day — [Duolingo blog](https://blog.duolingo.com/how-duolingo-streak-builds-habit)
  - The Streak Wager test raised Day-7 retention by 14% — [Duolingo blog](https://blog.duolingo.com/duolingo-streak-research/)
  - Allowing two streak freezes raised daily actives by 0.38%; Duolingo cites research that "slack" is more motivating than rigid rules — [Duolingo blog](https://blog.duolingo.com/improving-the-streak)
- **Common complaints across products:**
  - **Paywalled explanations and limited free reviews (Chess.com):** [Chess.com forum](https://www.chess.com/forum/view/help-support/coach-not-explaining-each-move-in-analysis)
  - **Generic or wrong coach text:** see section 2.
  - **Spaced-repetition review pile-ups (Chessable):** [Lichess blog](https://bn.lichess.org/@/mainsequence/blog/how-to-use-chessable-when-studying-openings/o1tKSyfA)
  - **Subscription fatigue across many chess apps:** [App Store review via search](https://apps.apple.com/de/app/chessbook/id6466343415)
  - **Stagnant or unreliable acquired products (Aimchess outages, billing issues):** [Chessdock](https://chessdock.com/learn/what-happened-to-aimchess)
  - **Lost features when Insights was retired:** [Chess.com forum](https://www.chess.com/forum/view/site-feedback/insights-have-disappeared)
  - **Misattributed puzzle themes:** [Lichess forum](https://lichess.org/forum/lichess-feedback/puzzle-improvement-areas-ie-thematic-weaknesses-concepts-discerning-power)
  - **Rating-limited engines feel non-human, the motivation for Maia:** [Lichess blog](https://lichess.org/@/mullerrj/blog/maia9-bot-first-impression/JEa0nvpr)

### Inferences
- **The evidence favours steering users from "just play" toward short, structured practice.** Examples: retry critical moments, drill due lines, solve puzzles from your own mistakes. The app's existing features already fit this. The missing pieces are scheduling (FSRS) and a daily entry point (a "today" queue).
- **Make streaks forgiving.** A daily-goal streak with built-in freezes or slack is supported by Duolingo's data and costs nothing client-side.
- **Don't over-index on puzzles.** Light, consistent training appears as good as heavy training, and puzzle skill only moderately transfers to games. This supports pairing puzzles with game-derived positions and human-like sparring.

### Gaps
- The per-activity breakdown in Southwick et al. 2026 (which activities, e.g. puzzles vs lessons vs analysis, were most efficient) could not be retrieved (paywall/403).
- No peer-reviewed evidence was found on the learning effect of engine "explanations" or LLM coaching specifically.
- No chess-specific evidence was found on streak/retention mechanics.

## 6. Which ideas a free, fully client-side browser chess app could realistically adopt

### Takeaway
Several competitor features can be reproduced at zero server cost with known, sized components:
- a Maia-3 human-like opponent in a Web Worker (~11 MB for the 5M model), subject to the AGPL question;
- FSRS scheduling via ts-fsrs;
- mistake-derived puzzles with a daily due queue;
- engine-grounded template explanations.

LLM chat should be optional progressive enhancement at most.

### Cited Findings
- **Human-like opponent:** Maia-3 5M ONNX is 10.8 MB fp16, with Elo inputs for self and opponent, 4352 move logits and a WDL value head — [bqrio/maia3-onnx](https://huggingface.co/bqrio/maia3-onnx)
  - maiachess.com runs its 45.7 MB Maia-3 in an ORT-WASM worker at ~0.2-0.3 s per inference, including on an emulated mid-range phone — [LOADING.md](https://raw.githubusercontent.com/CSSLab/maia-platform-frontend/main/LOADING.md)
  - License: AGPLv3 — [CSSLab/maia3](https://github.com/CSSLab/maia3)
- **Rating-conditioned sampling controls:** Temperature and TopP options already exist in the Maia-3 UCI wrapper — [CSSLab/maia3](https://github.com/CSSLab/maia3)
- **Opening drills against a rating-calibrated human model** (maiachess.com Drills) — [maiachess.com/drills](https://www.maiachess.com/drills)
- **Opening practice where the bot plays the most common human replies** (Noctie) — [noctie.ai](https://noctie.ai/)
- **Spaced repetition:** ts-fsrs (MIT, FSRS-7 default, preview/review API) — [ts-fsrs](https://raw.githubusercontent.com/open-spaced-repetition/ts-fsrs/main/README.md)
  - Precedent: En Croissant uses it for practiced/due/unseen states — [en-croissant package.json](https://raw.githubusercontent.com/franciscoBSalgueiro/en-croissant/master/package.json)
- **Puzzles from own mistakes with spaced repetition:** Noctie — [noctie.ai](https://noctie.ai/); Lichess Learn from your mistakes — [Lichess blog](https://lichess.org/@/lichess/blog/learn-from-your-mistakes/WFvLpiQA)
- **Grounded explanations:** give the LLM the piece list, best line, opponent's reply and mate facts, then auto-verify — [chess-coach README](https://raw.githubusercontent.com/alishaifthikhar/chess-coach/main/README.md)
  - Tool grounding cuts frontier-model factual errors from 22.0% to 9.2% — [arXiv 2608.04240](https://arxiv.org/pdf/2608.04240)
- **On-device LLM option (Gemini Nano Prompt API):** extension-shipped; web Intent to Ship April 2026; ≥22 GB disk; no Android/iOS — [Chrome docs](https://developer.chrome.com/docs/ai/prompt-api); [blink-dev](https://groups.google.com/a/chromium.org/g/blink-dev/c/iR6R7-nQeHI)

### Inferences
Ranked by value relative to effort for this app:
1. **FSRS-scheduled review queue.**
   - Turn existing line drills and "practice critical moments" into FSRS cards with a daily "Due: N" entry point and pass/fail grading.
   - Add new-card caps, a "most-missed" filter and a forgiving streak.
   - Small dependency, no server, directly addresses the Chessable pile-up complaint.
2. **Grounded "why" explanations without an LLM.**
   - Extend the blunder nudge and review text with deterministic facts already computable from Stockfish and the board: what the opponent's refutation is, what piece hangs, mate-in-N missed, best move's purpose (capture/check/threat).
   - Never emit a claim the engine/board didn't verify.
   - This targets the exact complaints about Chess.com's Coach.
3. **Human-like opponent and human-probability overlay (Maia-3-5M via onnxruntime-web WASM in a worker).**
   - Extends difficulty below the ~1320 Stockfish floor down to ~600.
   - Enables "X% of players at your level play this" and human-calibrated win chances in Coach mode.
   - Decide the AGPL question first; Maia-2 (MIT code) is the fallback if its weights license permits.
   - Copy maiachess.com's lazy download, IndexedDB cache, memory-capped worker and restart/backoff.
4. **Local insights over in-app games:** accuracy and blunders by phase/piece, worst openings, where the game left the drilled line. Show raw counts rather than opaque skill scores.
5. **Optional LLM layer, last:**
   - Only as a "rephrase these verified facts" step with an automatic consistency check.
   - On-device Gemini Nano where available, with templates as the universal fallback.
   - Expect frontier-model errors near 10% even with tools.

### Gaps
- No measured latency for Maia-3-5M in browsers; extrapolated from the 23M-sized production model.
- Legal interpretation of AGPL for model weights loaded by a client-side app was not researched.
- The quality of Gemini Nano for chess explanation is untested in any source found.
