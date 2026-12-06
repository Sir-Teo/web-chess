# Web Chess 1.0

A browser chess app for playing, importing, and reviewing games with Stockfish-powered analysis.

The [December 5 review](docs/competitor-and-ux-review-2026-12-05.md) compares Web Chess
with Lichess, Chess.com and the free web reviewers on UI/UX, performance and code
health, and sets the current roadmap.
The [October 27 audit](docs/audit-2026-10-27.md) records the continuing study-navigation
improvements and browser verification. The [October 25 audit](docs/audit-2026-10-25.md) records the library,
import, position-setup, keyboard and dependency fixes with validation evidence.
The [September 12 audit](docs/audit-2026-09-12.md) includes real Stockfish
measurements, browser QA and the prioritized roadmap.

The earlier September 2026 audit records fixes, real-engine performance
measurements, browser QA, and prioritized beginner/pro study roadmap. It ran to
five passes: [the first](docs/audit-2026-09.md), a
[second](docs/audit-2026-09-pass-2.md), a [third](docs/audit-2026-09-pass-3.md),
a [fourth](docs/audit-2026-09-pass-4.md) over the interface on a phone and a
desktop side by side, and a [fifth](docs/audit-2026-09-pass-5.md) on
responsiveness in both its senses -- the layout answering the screen it is
given, and the app answering the reader who touches it.

## Features

### Playing

- **A first screen with something to do**: An empty board opens on a Start
  card — *Play Stockfish* on the level, side and clock you chose last time,
  one press and no dialog; *Choose settings* for the dialog; *Pass and play*;
  *Analyze a game*; the analysis board. When a game ends, the result card
  offers *Play again* on the same terms beside the review, an empty
  analysis board offers *Import or fetch a game* where the move list will be,
  and a game that has just been brought in is offered *Review this game* on
  the tab it landed on, one press, until the review has run.
  The level, side and clock are
  remembered between visits, and Random stays Random rather than becoming
  whichever it rolled. The difficulty dialog says what each level plays like
  and the Elo it asks the engine for, because Stockfish's lowest rating is
  about 1320 — a club player — and a learner deserves to know that before
  losing to it. **Learner**, below Beginner, goes under that floor: Skill
  Level 0 with no rating limit, looking one move ahead, and often choosing
  among the engine's weaker top lines. Measured against Beginner's own
  settings it scored 23% over 50 games, about 200 points weaker.
- **Play and watch modes**: Play human vs human, human vs Stockfish, or AI vs AI with adjustable difficulty, pause/resume controls, speed control, and single-step playback. The browser tab reports engine loading, thinking, pause, Step waiting and failure in both opponent and watch games. At *Maximum* the opponent searches on every thread the device can spare — the levels below it are capped by Elo, where extra threads buy nothing — and the panel says so. The two weakest levels vary their play by choosing among the engine's own top lines within a small window of the best, not by playing a random legal move: a Beginner that hangs its queen every third move is not one a learner can learn from. With a clock, a takeback, premoves and a resign button below, a game against the engine is a game rather than a position trainer.
- **Recover an unavailable opponent**: If both engine builds fail, **Retry opponent** in the opponent card or Commands restarts the simpler build in place, keeping the position, moves, clock banks and Step/Pause settings. Starting another AI game, including **Play from here**, also retries a failed opponent.
- **Either colour, or whichever**: The New Game dialog offered White or Black,
  so the default was White every game — and a player who only ever has the first
  move never practises the half of chess that starts a tempo down. Random is the
  third button, it is rolled when Start is pressed rather than when the board
  appears, and it stays selected for the next game: a random button that forgets
  is worse than none, because re-picking it every time is the thing you wanted
  automated.
- **A clock**: Pick a time control when you start a game — bullet through
  rapid, or none, which stays the default. The numbers mean minutes per side
  plus seconds added after each move. Both clocks sit in the strip
  above the board, the side to move is highlighted, tenths appear under ten
  seconds, and running out ends the game and records it in the PGN result. The
  engine plays to the clock rather than to a stopwatch: it takes a share of what
  it has left, so it cannot flag itself in a bullet game, and it uses a long
  clock when there is one to use.
  `Space` pauses the clock as well as the AI. Browsing moves keeps it paused;
  pressing `Space` again resumes for the side to move. Stepping out to Analysis
  stops it while you consult the engine.
  Timed pass-and-play games, and your turn in AI Step mode, also offer
  **Pause clock** and **Resume clock** in the bottom controls, including on
  touch screens. In Step mode the same slot advances the engine on its turn
  and shows **Thinking…** while it chooses the move.
  A Step queued during loading keeps the engine’s clock stopped and runs once
  it is ready, for that position. Starting another game clears the request.
- **Premoves**: While the engine is thinking, drag or tap your reply and it is
  held, both squares ringed, then played the instant the position arrives.
  With the keyboard, select your piece with Enter/Space, use arrows or Tab to
  a destination, then Enter/Space to queue it. The source names its queued
  destination and a status confirms it; targets are premoves, checked for
  legality only after the reply. **Escape** on the board cancels the queue. A
  premove the engine's reply made illegal is dropped without comment, a pawn
  reaching the last rank promotes to a queen without asking, and clicking
  anywhere else cancels — the same rules every other board uses, because they
  are the ones a premove has to follow to be worth having.
- **Hint**: When playing the computer, `H` or **Hint** asks what it would play
  and draws it on the board in the green the analysis side already uses for
  "the engine likes this". Asked at *full* strength rather than the opponent's,
  because the question is what the best move is — the engine is back at its own
  setting by its next move, which the tests check rather than assume.
- **Take back**: One button in Play mode, undoing back to the last position you
  were asked to move from — both plies when the engine has replied, one when it
  has not, and disabled with a reason when there is nothing of yours to undo.
  The move you took back stays in the game as a variation, and the clock is not
  refunded — but it does follow the turn back: a move presses the clock for
  the other side, and a takeback used to leave it there, so "White to move"
  sat over Black's clock counting down.
- **Who is up material**: A pill in the strip above the board reads "White +3"
  whenever the material is uneven, with what each side has taken spelled out in
  words for the tooltip and the screen reader. Material value follows the
  displayed board, including engine-line previews. Captures follow the selected
  line from its own starting position, so a FEN begins without invented captures,
  a promoted pawn is not reported as taken, and a captured promoted queen is
  named as a queen. Navigating back removes captures that have not happened yet.
- **Resign**: Concede the game rather than playing a lost position out to mate
  or waiting for the clock. Two clicks — Resign, then Confirm? — and never a
  keyboard shortcut, because one keystroke should not end a game. Against the
  engine it resigns for you whoever is on move, so you can give up in its
  thinking time; on a shared board it resigns for the side to move. The game
  ends properly: the clock stops, the board locks, the result is written, and
  the review is offered.
- **Move sounds**: A knock when a piece lands, heavier for a capture, a two-part
  knock for castling, and tones for check, promotion and the end of the game.
  Synthesized in the browser rather than shipped as audio files, and off with
  one switch in Settings. Moves you *navigate* to are silent — scrubbing a
  60-move review with the arrow keys should not be a hundred knocks.
- **A warning when your clock runs low**: two quick blips — and a buzz on a
  phone that can, for one on silent — the moment your own clock crosses the
  point where its face turns amber, once per crossing. Never for the engine's
  clock. One timer aimed at the crossing rather than a tick, and under the same
  Move sounds switch.
- **Check, on the board**: the king in check glows red, the way every other
  board shows it, and its square is announced as "in check" to a screen reader.
  Neither under the blindfold, where either would say where the king stands.
- **Turn the board for pass and play**: an opt-in switch in Settings turns the
  board to face whoever is on move after each move, take-back or new game.
  Stepping back through the game leaves it alone, and a flip by hand holds
  until the next move.
- **A review offered where the game ends**: when a game finishes in Play mode
  the result card offers to review it, rather than leaving you to find the
  Review tab yourself.
- **A word after a blunder, while it can still be taken back**: against the
  engine, a move that gives up a lot is pointed out as it is made — "Qh4 looks
  like a blunder: it gave up about 3.0 pawns", or "walks into a forced mate" —
  with the take-back beside it. Judged from the opponent's own two searches,
  the one before its last move and the one after your reply, so it costs no
  search of its own; and because the first of those is the engine's *best*
  line, a weak level that chose a worse move on purpose can only make the
  nudge miss a mistake, never invent one. Mistakes and blunders only, on the
  review's own ladder, and off with one switch in Settings.

### Studying

- **Beginner and pro analysis**: Coach mode keeps the right panel focused on plain-language move guidance — it opens with the evaluation *in words*, "Black is slightly better · 46% for White", rather than with `-0.48` — while Pro mode exposes MultiPV, WDL, cloud evals, opening stats, tablebase moves, and UCI controls.
- **Room for the board on smaller desktops**: Above the stacked layout, side
  panels share the available space to keep the board's full width visible. Enlarging
  text updates that allowance too. Panel widths return to your preferences when
  the window widens; dragging or using the resize handles' arrow keys adjusts
  the visible boundaries, and the widths you set are kept between visits and
  are what a collapsed panel reopens at.
- **Type a move**: Open "Enter a move by name" in Play or Analysis for `Nf3`,
  `e2e4` or `O-O`; lowercase `nf3`, `0-0` and `e8q` work too. The field keeps
  focus while the opponent moves and explains loading, waiting and Step mode.
  **Play move** returns focus to the field for the next move or a correction.
  Move and promotion examples match the side to move.
  Find it in **Commands** (`Ctrl/Cmd+K`) to open the panel and focus the field;
  reopening an existing field keeps its draft and selection. It is omitted
  while watching two engines. A held Enter submits once, so a wrong drill move
  counts as one attempt; Enter used to compose text does not play a move.
- **Move with the keyboard**: Focus a piece and press Enter or Space, use arrow
  keys or Tab to a legal destination, then Enter or Space to play. Arrows follow
  the current board orientation; Home/End move along the rank, and Escape
  cancels the selection. Focus follows the moved piece and respects your next
  selection.
- **Read longer variations**: Choose **+N more** in the move list to expand a
  variation, then **Show fewer** to restore its preview. Each branch expands
  independently; the selected move stays visible when collapsing. Both controls
  work with the keyboard and on touch screens. Deeply nested branches offer
  **Open deeper line**; the current move stays in the list at every nesting level.
- **Keep searching**: The automatic analysis stops at the depth slider, which
  on a desktop is over in a second. Pro mode has a switch under the Coach/Pro
  toggle that asks for `go infinite` instead, so the depth climbs for as long
  as you look; a new position replaces the search, Stop stops it, and a hidden
  tab parks it and resumes it when you come back. Pro only, because Coach mode
  is never left running the machine.
- **Release idle engine memory**: In Pro's Engine Lab, **Release engine** closes
  the idle engine while keeping the board and its displayed readings. **Load
  engine**, an explicit **Analyze**, **What is threatened?**, or **Review Game**
  loads it again. Automatic analysis and navigating moves respect the release.
  Saved settings remain;
  the engine's hash table, console position and session-only UCI options reset
  on reload. Stop a search or review before releasing its workers.
- **Copy diagnostics for a bug report**: Engine Lab's **Copy diagnostics** puts
  the build, the browser, what it supports (cross-origin isolation, threads,
  memory), the service worker's state, the engine profile chosen and the one
  actually loaded, and storage use on the clipboard, one fact per line. It holds
  no games, names or tokens and nothing past the page's path, and nothing is
  sent anywhere: the app has no telemetry, so this is the report a reader
  chooses to paste. If the clipboard refuses, the text appears to select by hand.
- **Retry a failed engine**: Analysis offers **Retry engine**, also available as
  **Retry analysis engine** in Commands, after a startup
  or runtime failure. It keeps the board, readings, saved settings and unsent console
  draft while replacing the worker. Automatic analysis resumes for the current
  position when enabled; otherwise the ready engine waits for an explicit
  analysis request. Its console position and session-only UCI options reset.
- **Read live console output**: Engine Lab follows new lines while you are at
  the end. Scroll back to read earlier output without being pulled down, then
  choose **Jump to latest output** or press End in the focused output to follow
  again. A new command or Clear starts following again.
  **Download** saves the displayed output as a dated text file, including when
  clipboard access is blocked.
  With the output focused, Ctrl/Cmd+A selects only its text for native Copy.
  Copied appears only while the displayed text matches the copied snapshot.
  In the command field, Up/Down recall history; Down past the newest command
  restores your unsent draft so you can keep typing.
  Pasted search commands accept Unicode spaces while keeping their original
  text in history; depth, node and time limits reach the engine as entered.
  Option commands also accept Unicode protocol spacing and mixed keyword
  case while preserving string value text. Checkbox values accept true/false
  in either case; invalid or missing values stay editable with an explanation.
  History’s **Clear** removes stored commands and preserves the output. It keeps
  your working draft, restoring it when you’re browsing recalled commands.
  Stopping a perft diagnostic releases its worker because native perft cannot
  process Stop while counting. **Load engine** starts a fresh console session;
  the board, displayed analysis, and saved controls remain available.
  The browser console does not support ponder searches or ponderhit; use a
  bounded search such as `go depth 12`, or `go infinite` followed by Stop.
  A mate goal alone also needs expert mode: `go mate 1` can keep searching
  when no mate is found. Add a stopping limit, such as `go mate 1 depth 12`,
  to run it as a bounded search.
- **Engine settings apply in order**: Numeric console options use the engine's
  advertised limits. Configuration finishes before another setting is sent,
  and keyboard focus returns after a temporarily disabled control is ready.
- **An evaluation bar that never goes blank**: The bar beside the board draws
  the engine's win/draw/loss split when it has one, and White's winning chances
  from the score when it does not — a Lichess cloud evaluation, an `[%eval]`
  read from a PGN and a search with WDL off all have a number and no split, and
  the bar used to sit at an even three-way split under every one of them,
  which in the opening was most of the time. The bar stays whatever the WDL
  switch says; the switch adds the draw band and the WDL graph.
- **Autoplay**: A play button beside the move navigation walks the moves on
  the board at the speed pills' pace, wherever no engine is on move — an
  imported game, a finished one, a pass-and-play game looked back over. It
  stops at the end of the line or the moment you take over. `Space` toggles it
  in Analysis; in Play mode `Space` still pauses the game.
- **Replay a completed game**: Choose **Replay game** on the result card to
  start watching from the first position in Analysis. Playback controls reopen
  so you can stop or change speed; the game clock stays paused.
- **Engine settings that stay set**: `Threads` is the setting that decides how
  much of the machine a search gets, and the app picks a default for the
  device. That default used to reassert itself: raise Threads to 12 in the
  Engine Lab on a 16-core machine, import a game, and the engine was quietly
  back on 8 with nothing on screen saying so, because `ucinewgame` produces a
  handshake and the handshake re-sent the recommendation. It is applied once
  per engine now, so what you set is what searches. Apply numeric or text
  options with Enter or by leaving the field. Enter keeps you in that field
  after the engine acknowledges the change.
- **Search diagnostics for pros**: Pro mode reports ordinary and selective depth, nodes, NPS, transposition-table occupancy, tablebase hits, and elapsed time from Stockfish's live UCI output, so Hash and Syzygy settings can be judged from evidence rather than guesswork.
- **Analyze book and tablebase moves**: Choose a ranked move to start a search
  restricted to that candidate, or analyze the top three book moves together.
  These actions work with Auto-analyze off and reload a released engine. The
  board stays in place; candidate scores leave the position score and review
  intact. Book suggestions stay hidden while a drill waits for your answer.
- **Understand the percentages**: A collapsed guide beside the charts explains
  human-game Winrate estimates and Stockfish's win/draw/loss model, including
  why a neutral 50% on one graph can accompany a high draw probability. It is
  available in Coach and Pro, including Review, with links to both models.
  Partial charts show reading coverage and explain when curves cross gaps.
  Missing readings retain the actual move notation, including setup positions
  and variations, in the visible readout and screen-reader value.
- **Game review, of the line you are on**: Import a PGN, run a review pass, filter critical moments by side, inspect accuracy, and jump from a review row back to the board. The review follows the branch the board is standing in, so a variation can be reviewed like the game — and when that is not the main line it says so. Accuracy and move labels are scored on winning chances rather than raw centipawns, so an imprecision in a decided game is not called a blunder. The labels are the ones readers arrive knowing: *Book* while a sound move stays in the opening table, *Best* for the engine's own move and nothing else, *Excellent* for one that gave up almost nothing, then Good, Inaccuracy, Mistake and Blunder — so a row never reads "Best e4" beside a move it also calls Best. A best-move hint appears only once a search deep enough to grade the move has run; the 70 ms import sweep's choice is not one.
- **What the searches reached**: a finished Pro review prints the depths its
  searches actually reached (range and median), the nodes searched in total
  and, for the lite builds that name it, the NNUE network that scored them —
  the target depth alone does not say, because the same target stops at
  different depths on different devices.
- **A grading method you can check**: **How moves are graded**, under the
  review's counts, gives every threshold the grades use (Excellent is at most
  20 centipawns or 1.8% winning chances, and so on), what Book, Best and
  Pending mean, and how accuracy is averaged, read from the code that applies
  them; [docs/grading.md](docs/grading.md) says the same at length.
- **Brilliant, Great and Miss in Coach view**: published rules, beside the
  grade and never instead of it. **Brilliant** is the engine's own move offering
  at least two points of material (counted one capture deep) with the mover
  still at least even; **Great** is the engine's move straight after the
  opponent's mistake or blunder; **Miss** is an inaccuracy or worse in the same
  spot. They change no grade, count or accuracy, and Pro view shows none.
- **Stop a running review**: The review button shows **Stop review** and its
  progress percentage while it works. Press it to stop; a held Enter cannot
  accidentally toggle the run back on or off.
- **Accuracy by phase**: When a line spans multiple phases, Opening,
  Middlegame and Endgame show both players’ accuracy and scored-move counts.
  Choose a phase to filter the review; choose it again to return to the whole
  line. Narrow panels and enlarged text stack these details to keep them readable.
- **A review that uses the whole machine**: the positions in a game review are
  independent of one another, so on a desktop the review runs several engines
  at once. The latest real Stockfish measurement uses the Opera Game's 33
  positions at depth 18 with a 64MB total hash budget: **16.478s on one worker,
  8.167s on four**, averaged across two runs each. That is 2.02× faster on this
  machine and fixture; the [audit](docs/audit-2026-09-12.md) records the limits.
  All four runs evaluated every target at the requested depth. The engines divide the
  Hash you set rather than multiplying it, and take a contiguous run of the
  game each so their transposition tables stay warm. A phone, a short queue, a
  machine with few cores, or a Hash too small to divide all keep the single
  engine, which is also what a failed boot falls back to.
- **Step through every mistake**: `‹ Previous` and `Next ›` under the review's
  quality counts walk the board from one inaccuracy, mistake or blunder to the
  next, landing on the position each was played *from* — the one with the
  decision still in it. Critical Moments ranks the five costliest and stops;
  everything past the fifth used to be reachable only by scrolling the move
  list for a coloured dot. It reads the rows the review is *reporting*, so
  narrowing to Black's middlegame steps Black's middlegame mistakes, and the
  label says where you are — "Mistake 3 of 11". Nothing wraps: at either end
  the button says there is none rather than jumping to the far end of the game.
  Both are in the command palette too, and the count holds still while you
  walk it: the report is scored from the evaluations the review pass itself
  produced, so "Mistake 3 of 11" is still out of eleven by the time you reach
  the last one.
- **The position stays in sight on a phone**: on a phone the board sits above
  the review, so stepping through the list used to mean scrolling back up to
  the board after every press. The Review tab now pins a small copy of the
  position to the top of the screen, with the move that led there, its grade
  and, when the stepper has landed before a costly move, that move as
  **Next**. Pressing a row or a stepper button then leaves the list where it
  is instead of scrolling the full board back into view. The copy is a
  picture: screen readers keep the real board and the move list. It pins only
  while it takes no more than 45% of the scrolling area, so at 200% text on a
  small phone it heads the tab unpinned and presses reveal the board as
  before.
- **A review that holds still**: Each run captures its engine and limits and
  keeps its own evaluations. It reuses sufficient readings only from the same
  engine profile, build and worker name. Grades, critical moments and Review
  graphs use that run, so browsing deeper or switching engines cannot change a
  completed report. The board, Coach and Analyze graphs continue to show live
  analysis. Winrate and WDL readouts follow the selected move. Stopped reports
  say when positions remain unevaluated.
- **Quick reviews with a clear next step**: A completed depth-6 review keeps its
  scores for reuse, saving and export. Readings below depth 10 do not receive
  move grades or contribute to accuracy, including opening-book readings.
  **Deepen review** requests depth 10 to finish grading those moves.
- **Refresh and share a Pro review**: **Fresh review** searches every target
  again, including positions already evaluated. **Export review** downloads the
  reviewed branch with its report's scores and engine identity, plus target
  depth, total hash budget, completion status and reuse count. Comments and
  clocks remain attached. If a download fails, the report remains available
  and Export review explains how to retry. Normal PGN export still exports
  the study's live evaluations. Choose Save review to keep the report after this session.
- **Saved reviews and comparisons**: In Pro, **Save review** keeps the report,
  engine limits, WDL and reviewed branch on this device. Open **Saved reviews**
  to reopen a run, rename it for a study session, delete its stored copy with a second press, or
  compare it with the open report for the same line. Pending opens yield if you
  start another game, change the line, leave Review or run a newer review.
  Untitled runs use the
  reviewed branch’s opening; real player and event names take priority. The picker starts with
  the run name, so typing its beginning selects it. **Search saved reviews**
  matches names, engines, depth (for example, D16), and complete/partial status;
  combine terms and use unaccented spellings. Clear search restores the full
  list, and review backups always include every saved run. Run names are included
  in review backups. Comparison shows scores from White's point of view,
  best-move and WDL differences, missing readings and links back to positions.
  **Show more positions** continues keyboard focus at the first new position;
  **Close comparison** returns to the comparison button.
  Mate distances stay distinct from pawn-score changes. Up to 50 runs are
  retained, with no automatic eviction (2,048 plies / 512 KB per run). These
  records are separate from the game library and its backup. **Export review
  backup** downloads all saved runs as JSON, including full WDL and timestamps.
  **Import review backup** restores them, skips identical runs and keeps
  different runs even when their IDs conflict. It checks the whole file and
  available space before adding anything; existing runs are never replaced.
  Choose a restored run to open it on the board. A failed browser write is
  reported instead of claiming the review was saved.

- **Drill a line from memory**: Opening preparation, which the explorer and the
  review between them could describe but never *ask* for — and a repertoire you
  can recognise is not one you can play. `Drill this line · White / Black` on
  the Analyze tab puts the board back at the top of the line you are standing
  in and asks you to produce it. The line answers back, so you are asked your
  next move rather than your opponent's reply; a wrong move snaps back and is
  never recorded, so a drill cannot fill the tree with the moves you were trying
  not to play; and the board's status shows the answer after two misses, as in review
  practice. **Show move** reveals it immediately when you want help, without
  counting a wrong attempt. The hint stays visible through retries and resets
  for the next question or Restart. Until revealed, hints stay hidden: the candidate arrows,
  the Coach's best move, its traits and line, the Pro lines, the cloud eval's
  lines, the tablebase's moves and the opening explorer's book moves are held
  back while the drill waits for your move, because each of them very often
  names the move being asked for. It is per side, because the same line is one thing to know as White
  and a different thing as Black. Deliberately not a new subsystem: a repertoire
  line here is a line in the game tree, which means it is also a game in the
  library, which means it already imports, exports, saves and shares — load a
  saved game and its line is drillable as it stands. Starting, stopping, returning and
  showing the drill move are in Commands too, each saying why it is unavailable rather than
  greying out in silence. Restart stops any replay and keeps the line you
  began drilling, even after browsing another branch; choose Drill this line
  to practise a new one. Return to drill brings back the question you left,
  keeping your progress and previous attempts.
- **Practice critical moments**: In Coach mode, a critical mistake becomes a
  playable retry. Engine answers and candidate arrows are hidden, wrong moves
  snap back without adding junk variations, and the answer appears after two
  misses. **Show move** asks for help immediately without counting a miss;
  the hint stays visible through retries and resets for a fresh question.
  **Show the practice move** in Commands offers the same help and returns
  keyboard focus to the board.
  Promotions are graded exactly, including the chosen piece. Done
  returns to the game, so the next critical moment is where you left it — the
  solved line stays in the tree as a variation. Starting practice stops the
  line drill, autoplay and marking mode.
- **Time trouble, in the review**: A move's clock reading rides with it — read
  from `[%clk]` on import, recorded from the running clock in a timed game, and
  written back out. So a review of a real blitz game shows *0:07* beside the
  blunder, which is the explanation the centipawns never carry. The same
  readings draw a **Move Times** graph in the left panel — White's thinks up
  from the midline, Black's down, the longest named — so the long think before
  a blunder and the flurry of instant moves in time trouble read at a glance
  rather than off sixty rows. It needs no engine, so it fills live during a
  timed game too.
- **Steppable engine lines**: Click any move in a principal variation — in the
  Lines panel or the Coach card — and the board walks into the line up to that
  move. It lands as a variation like any other, so it can be reviewed, promoted
  to the main line, or discarded.
- **See a line without playing it**: point at any move in a principal
  variation — in the Lines panel or the Coach card — and the board shows that
  position, ringed in green, with the move that reached it drawn on. Nothing
  else moves: not the evaluation, not the move list, not the engine. Take the
  mouse away and the board is back. Clicking is unchanged and still walks the
  line into the game as a variation, so reading three lines no longer means
  committing to three branches and navigating out of each. Borrowed from
  Nibbler, which answers the same question the same way.
- **Threats**: `T`, or the button in the Coach card, asks what the opponent is
  threatening — a null-move search, drawn on the board in violet so it reads as
  neither the move that was played nor a move the engine recommends.
- **Play from here**: On both analysis tabs — including Review, next to the
  critical moments, which is where the reader who wants it actually is. Hand the
  position on the board to the engine and take the
  move yourself — to try a critical moment again, or to see whether you can
  convert the endgame the review just graded. New Game always starts from the
  initial position; this does not.
- **Variations you can manage**: A move played from a mid-game position becomes
  a variation. Promote one to the main line and the review, the accuracy
  summary, both graphs and the exported PGN follow it; discard one and it is
  gone from all of them. The move list shows the branch you are standing in
  however deep you have gone, and says how much of it is still folded away.
  `↑` and `↓` step between the lines at a fork, the way they do in every
  desktop GUI; anywhere else they are the browser's and scroll. `End` goes to
  the end of the line you are standing in, not the game's.
- **Every variation, however deep, and the glyphs on it**: The move list
  draws a variation inside a variation in brackets within its row, numbered
  the way a PGN is, so an annotated game reads on screen as it does on paper.
  Narrow panels put each main-line move on its own numbered row and reduce
  branch indentation so enlarged notation stays readable and clickable.
  A `$1` in the file shows as `!` and a `$16` as `±`, and the current move can
  be judged from the list — `!!`, `!`, `!?`, `?!`, `?`, `??` — which is written
  as the move's suffix and exported with it. Notes and glyphs after a variation
  stay with their owning move, including inside nested variations. Closing game
  comments keep the final move's existing notes too.
- **Position studies with notes**: Annotate a setup position in **Position note**,
  save it to Library, or recover it after reload. The position and each played
  move keep separate notes through PGN export and reimport.
- **Interactive analysis visuals**: Clickable winrate/WDL graphs, move transcript navigation, and board arrows for the played move, best move, and candidate lines. Point at either graph and it reads the ply under the pointer — "12. Nf3 · 61.2% White", or the win/draw/loss split — with a hairline marking it; a click still goes there.
- **Your own arrows and marks**: Right-drag on the board to draw an arrow,
  right-click a square to mark it, `Shift` or `Ctrl` for the other two colours.
  They are blue, magenta and white rather than Lichess's green, because green
  already means "the engine likes this" on this board — amber is the move that
  was played, violet the threat, and red-to-green the candidate scale. Marks
  clear on your next move or left click, the way the drawn arrows do. On a
  touch screen, choose **Arrows**, then drag for an arrow or tap to mark. Turn
  **Marking** off or press Escape to move pieces again; completed drawings
  remain when you leave marking mode. **Clear** removes your drawings.
- **Opening and endgame intelligence**: Offline ECO names work immediately; optional session-only Lichess tokens unlock Masters/Lichess opening stats, while eligible endgames use Lichess tablebase data. Move rows keep complete verdicts and distances readable with enlarged text. Failed opening-database, tablebase and cloud-evaluation requests offer Retry, preserving the current position, filters and keyboard focus.

### Throughout

- **Room for enlarged text**: Desktop toolbars compact as text grows. Modes and
  actions remain reachable; Engine details holds the full readings beside a
  visible status button. The board accounts for its opening label, and keyboard
  focus reveals complete pieces and transport controls when scrolling is needed.
- **Dismiss slow-loading dialogs**: New Game, PGN and Library offer Cancel and
  Escape while their code downloads. The board is available again immediately;
  reopening can continue the same download.
- **Keyboard**: arrows walk the game, Home and End jump to its ends, F flips,
  N starts a new game. Escape clears a selection or queued premove, or leaves
  marking mode. `?` opens the full list at the top of Settings.

- **Export the library as PGN**: Alongside the JSON backup, which only this app
  reads, the whole library saves as one PGN database that Lichess, chess.com,
  SCID and ChessBase all open. It round-trips: the file it writes is one the
  database import above reads straight back. Missing result markers are added
  to the download so unfinished headerless games stay separate; saved originals
  keep their text. Setup-only studies also survive the roundtrip.
  Search or turn on **Starred only**, then **Export matches** to download that
  collection in the displayed sort order, including matches beyond the first
  page. **Export PGN** and **Export backup** still save the whole library.
- **Fetch your own games by username**: Type a Lichess or chess.com name on the
  Import tab and the last ten games — or up to fifty — arrive in the paste box,
  newest first, with no sign-in and no file to find. Both sites publish a
  player's games publicly and both allow the request from a browser. The result
  lands in the same box a pasted file does, so everything after it is the code
  that already ran for a paste. A chess.com month is walked back up to six
  months for a player who has not played lately, and the games are sorted by
  their own timestamps rather than trusted in file order: a July archive holds
  daily games that *finished* in July and started in June, out of order among
  themselves. A game in a variant this board does not play — Chess960 is the
  common one in a chess.com archive — is named and counted rather than reported
  as damaged.
  Successful fetches remember the source, game count and a separate username
  for each site on this device. Reopening restores the fields for the next fetch.
  A slow fetch can be canceled in place. Pasting text, choosing another file,
  or changing the archive request keeps late replies from replacing your newer draft.
  Press Enter in either the username or Games field to fetch. Repeated or held
  Enter keeps the current request running; **Cancel fetch** stops it explicitly.
  **A bookmark for your games**: `…/web-chess/#lichess=NAME`,
  `#chesscom=NAME` or `#username=NAME&site=chess.com` (Lichess when `site` is
  left out) opens this form with the player filled in and **Fetch** focused, so
  Enter brings the games in. The link fills the form and fetches nothing by
  itself: a link anyone can send does not make your browser contact another
  site until you press Fetch. A name the form would reject is explained instead
  of opened, and an offer to restore your last game is answered first.
- **Import a whole database**: Paste or open a PGN file with many games in it —
  which is what Lichess and chess.com hand you — and add the lot to the library
  in one go, each named from its own headers. A game in the file that will not
  parse is skipped and counted rather than silently dropped, and a file that
  would overflow the library says how many were left out. Collections without
  headers or Event tags work too; main-line results separate headerless games
  and their outcomes appear in the library and its search results.
- **Saved games**: Use **Save game to Library** in Commands to open the naming form for the current game or position study. Keep games in a library stored in IndexedDB, search them by player, event or opening (including “jose” for “José” and “lodz” for “Łódź”), star and rename them, and export or import the whole shelf as JSON. While a backup is being read, **Cancel import** or close Library to cancel it. Use **Starred only** to focus on saved favorites while keeping your search and sort order. Your chosen sort order is remembered between visits. **Game date** orders recorded dates newest first; partial dates stay with their known year or month, and unknown dates come last. Down from search enters the results; Up/Down moves the same action between games, and Home/End jumps to the first/last shown game. Up from the first row returns to search; Down from the last row reaches Show more when available. Rename inline with Enter to save or Escape to cancel. A rejected save keeps the name you typed so you can retry. The game in progress is auto-saved separately, so a reload offers to pick up where you left off — and for a game that was being *played*, that now includes the opponent, the side you had and the clock, stopped where it stood. Restore keeps the selected position too, including after a takeback or inside a variation.
- **Unreadable game recovery**: If restoring an auto-saved game fails, copy or
  download its original PGN before discarding it. Clipboard failures leave a
  retry and download available; the saved text stays intact until you discard it.
- **Manual copy recovery**: If clipboard access is blocked, select the whole
  FEN or PGN with one action, then use native Copy. Selection keeps unfinished
  position text and the current export options intact. Export text stays still
  while focused, then shows newer analysis when you leave the field. Copy
  confirmations track the displayed text or current share link.
  Read-only PGN and link fields support Ctrl/Cmd+A to select and Ctrl/Cmd+C
  to copy, including when the app's clipboard API is unavailable.
- **Promotion choices**: Choose a full named piece or press Q/R/B/N, including underpromotions for either color. The picker adapts to enlarged text and short screens, keeps keyboard focus visible, and preserves browser shortcuts and composing keystrokes.
- **PGN and FEN workflows**: Import/export annotated PGN, copy FEN/share links, and build custom FEN positions with editable pieces, side to move, castling rights, en passant targets, and move counters. Flip the setup board to work from either player's viewpoint; coordinates and keyboard movement follow the view while the position stays intact. File and rank labels identify setup squares. Editing a position preserves its en passant capture; changing the side or removing the required pawn clears it. The palette and board each use one Tab stop. Left/Right move through tools; all four arrows move between board squares. Enter/Space selects a tool or places/erases. Home/End jumps to the first/last tool or either end of a rank.
  **Import & Review** opens the game and starts the full review in one press
  (a PGN with no moves opens for analysis instead); **Import & Analyze** opens
  it on its final position with live analysis, where **Review this game** is
  then the main button until the review has run. **Import & Review**,
  **Import & Analyze** and **Load & Analyze** reopen the analysis panel at its
  saved width, including when loading saved games or position studies.
  Invalid starting positions are rejected without replacing the current study;
  the import stays open for correction.
  PGN export choices for variations, comments, engine evaluations and glyphs
  are remembered on this device when browser storage is available.
  PGN file reads show progress; **Cancel file read** keeps the import text you
  already have, and you can choose another file or paste instead.
  Declared castling rights require that side’s king and rook on their home squares.
- **Share a game, not just a position**: `Copy Game Link` on the Export tab puts
  the whole game in the URL — the position it started from and every move — so
  opening the link replays it rather than showing where it ended up. Copied
  from the middle of the game, it opens at that move, with the rest of the
  game a step forward. An 8-ply
  game is a 166-character link and a 120-ply one is under 1,200. Refused rather
  than truncated past 8,000 characters, and a link that has been edited or cut
  short plays as far as it really goes instead of being thrown away.
  A link with a starting position and no moves opens that position in Analysis.
  New valid links open directly even when an older recovery exists. Refreshing
  after editing a shared study offers its latest recovery; an invalid link
  keeps the current board and recovery available.
- **Blindfold**: A switch in Settings hides the pieces and leaves everything
  else — the coordinates, the move list, the opening name, the clock, whose
  move it is. The pieces are drawn transparent rather than left unrendered,
  because they still have to be picked up and dragged and a piece that is not
  there cannot be. A pill in the strip above the board says BLINDFOLD, which is
  the one thing standing between a training mode and "the pieces have gone".
  The accessible names are deliberately untouched: a blindfold is a thing you
  choose, and enforcing it by taking the board away from a screen reader would
  take it from someone who did not choose it.
- **Board themes**: Five schemes in Settings. Each ships its own coordinate ink
  rather than reusing one: the coordinates are drawn inside the squares, and an
  ink chosen by eye is how a board ends up with rank numbers nobody can read on
  the dark squares. Every ink clears WCAG AA against its own dark square and is
  no less legible than the original pair's, both computed in the tests rather
  than asserted in a comment. The move hints — the dots showing where a piece
  you picked up can go — are drawn in that same ink, for the same reason: they
  used to be one black dot and one orange disc shared by all five boards, and
  neither cleared the 3:1 a graphical object needs on any of them. A capture is
  told from a quiet move by shape, a ring against a dot, so the pair still reads
  when the hue does not.
- **A light theme**: Dark is the app's own look and the default; Settings
  offers Light, and System to follow the OS. The same token names draw both,
  so no stylesheet knows which theme it is drawing — the highlights, scrims
  and graph inks that a dark surface writes in white were the one kind of
  colour that could not survive a light one, and they became tokens first.
  The light review grades were chosen by the same colour-vision probe as the
  dark ones: a deuteranope keeps lightness and blue-yellow and little else,
  so on white the bad grades are a lightness ladder rather than a hue ladder.
- **Command palette**: `Ctrl`/`Cmd`+`K` opens a searchable list of every
  toolbar and mode action, with recently used commands first. `Copy FEN`,
  `Copy PGN`, `Copy position link` and `Copy game link` work without opening
  the PGN dialog. Position links open the exact board, including a variation
  or a study with no moves; game links share the main line. Copy PGN includes
  standalone position notes. `Export PGN` opens the export options directly
  for a download or manual copy of the game or position study.
  `Set up position` opens the current board in the piece editor.
  Analyze, Review and Engine Lab reopen a collapsed analysis panel at its
  saved width. Review game opens Review to show its progress and results.
  `Open in Lichess` takes the current line, while
  `Open in chess.com` takes the current position. Copies report success or
  explain how to copy manually when clipboard access is unavailable.
- **Installable app metadata**: PWA manifest and app icon are configured for hosted releases.

## Technology Stack

- **Framework**: React 19 + TypeScript
- **Build Tool**: Vite
- **Chess Logic**: `chess.js`
- **Chess Engine**: `stockfish.js`
- **UI Components**: `react-chessboard` plus local SVG icon components
- **Engine Profiles**: local Stockfish 19 lite assets (1.8 MB single-threaded, 1.7 MB
  multi-threaded; the Stockfish 18 lite builds they replaced were 7.3 and 7.1 MB) with optional
  full-strength CDN profiles. On a
  cross-origin-isolated page the multi-threaded build is chosen automatically and sized to the
  device; both the analysis engine and the opponent fall back to the single-threaded build if it
  cannot start, and say so.
- **Service worker**: `public/sw.js` does two jobs at once — it adds COOP/COEP
  to its own responses, which is the only way a host like GitHub Pages can give
  the page the cross-origin isolation multi-threaded Stockfish needs, and it
  caches what it serves so the app opens offline. They live in one worker
  because a second one registered at the same scope replaces the first. The
  cache holds the current and previous builds' chunks and one engine version;
  older ones are evicted (see "How long a chunk stays cached" in
  [docs/architecture.md](docs/architecture.md)).

## Quality Gates

Run every check with one command:

```bash
npm run verify
```

That is typecheck → lint → tests → build, chained so the first failure stops it.
Prefer it to running the parts by hand: `npm run typecheck | tail -2 && npm run
lint` reports `tail`'s exit code rather than the compiler's, so a real failure
reads as success. Note also that `npm test` typechecks nothing — Vitest
transpiles without checking, so a test can pass while failing to compile.

The parts, and the one thing `verify` leaves out:

```bash
npm run audit   # not in verify, so verify works offline
npm run typecheck
npm run lint
npm test
npm run build
```

Two more that `verify` leaves out because they drive a real browser:

```bash
npm run test:ui:install   # once per machine
npm run test:ui:browser
```

To rerun specific browser workflows after a fix, pass their names as a list:

```bash
UI_TEST_ONLY=library-editing,library-double-save,reveal-dialogs npm run test:ui:browser
```

`UI_TEST_ONLY=short-mobile` checks short responsive windows. To exercise
Chromium's native 100%/200%/400% page zoom, use `UI_TEST_ONLY=native-zoom`.
That optional check loads a temporary local extension in a fresh browser profile
and removes both afterward; it verifies viewport/DPR changes, board input,
focused corners, and a live import draft. It requires Playwright's full Chromium
installation and writes its measurements to `/tmp/web-chess-native-browser-zoom.json`
(override with `UI_ZOOM_OUTPUT`).

`test:ui:browser` builds the app, serves it, and drives Chromium with a fake Stockfish injected in place of the
real worker — so a review runs end to end, deterministically, in seconds and
with no WASM. The technique is borrowed from web-xiangqi, which has had it
longer. Network fixtures keep public-service outages from failing regressions.
The real-WASM review benchmark is separate: start Vite on port 4324 and run
`node scripts/benchmark-review-browser.cjs`.

For real-engine smoke coverage in Chromium, Firefox and WebKit, start the dev
server on port 4324, then run `node scripts/smoke-engines-browser.cjs` (install
the additional browsers with `npx playwright install firefox webkit`). Override
the URL with `SMOKE_URL`; results and screenshots go to `/tmp/web-chess-engine-smoke`
unless `SMOKE_OUTPUT` is set. This checks desktop and phone layouts, real UCI
analysis, engine identity, restricted candidates, Commands, board input,
complete and fresh game reviews, review PGN downloads, saving/reopening reports,
same-report comparisons, and keyboard access to
the chart explanations.
`node scripts/benchmark-pv-browser.cjs` measures repeated PV conversion alone
against the same dev server; it is not an end-to-end speed benchmark.

For a controlled production UI profile, build with `npm run build -- --sourcemap`,
start `npm run preview -- --host 127.0.0.1 --port 4336`, then run
`node scripts/benchmark-analysis-ui.cjs`. It uses a full game, five legal PVs,
fixed-rate UCI telemetry and board flips at 4× CPU throttle. Results and CPU
profiles go to `/tmp/web-chess-analysis-profile`; `BENCH_URL`, `BENCH_OUTPUT`,
`BENCH_WIDTH`, `BENCH_CPU_RATE` and `BENCH_SAMPLES` override its defaults.
Set `BENCH_FLIP_MS=0` to isolate stationary telemetry updates, or another
interval in milliseconds to change flip frequency. `BENCH_REDUCED_MOTION=1`
profiles the reduced-motion preference.
`BENCH_TRACE=scripts/fixtures/analysis-stockfish-18.json` replays recorded
Stockfish output at its original timings. Add `BENCH_CONSOLE=1` to profile
Engine Lab publication into a full 300-line buffer; results include output
publication counts and require every recorded line and the final depth.
It measures main-thread UI work with a simulated engine, not Stockfish speed
or field INP. Hold `dist/` fixed while profiling or running browser tests.

Play and Analysis support keyboard move entry: open **Enter a move by name** and
type SAN (`Nf3`) or UCI (`g1f3`). Clear lowercase piece moves such as `nf3`
and `bc4` work too; `b4` and `bxc3` remain pawn moves. Independent single-thread engines can now pool
long desktop reviews; the latest audit records the measured speedup and limits.

`npm run audit` uses `--audit-level=moderate`, matching the sibling apps. A bare
`npm audit` fails on any severity, which once blocked a release over a single
low advisory in a dev dependency.

## Stockfish Assets

Local browser engine files are synced from the installed `stockfish` npm package:

```bash
npm run sync:stockfish
```

The sync also updates `src/engine/localStockfishBuild.json`. Evaluations and
annotated PGNs record that synced build, the actual UCI engine name and profile,
so changing the selected engine does not relabel an older score. Keep the
manifest and copied engine assets in the same update.

The bundled Stockfish engine assets in `public/engine` are GPL-3.0 licensed. See `public/engine/Copying.txt`.

## Opening Explorer

The Lichess Opening Explorer endpoints require API authentication. In Opening
Intel, **Log in with Lichess** opens Lichess's own consent page in a popup and
signs the explorer's requests for the session: OAuth 2 with PKCE and no
scopes, which Lichess accepts from any site without registering it.
`public/lichess-callback.html` only relays the code back to the tab that holds
the verifier; the token lives in memory and is never saved, and **Log out**
revokes it. Logging in needs the page's `https://` address, because browsers
offer the hashing it relies on only to secure pages. Pasting a personal token
created at <https://lichess.org/account/oauth/token/create?> (no scopes) still
works. Local ECO opening names continue to work offline from
`src/assets/eco.json`.

## Getting Started

1. **Clone the repository:**
   ```bash
   git clone <repo-url>
   cd web-chess
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Start the development server:**
   ```bash
   npm run dev
   ```

## Continuous Deployment

GitHub Actions installs dependencies, builds the site with Vite, and deploys to
GitHub Pages whenever code is pushed to `main`; deployment is not gated on any
check. A separate CI workflow runs the dependency audit, typecheck, lint, unit
tests, production build and bundle-size budget on every pull request and push to
`main`, and reports the result without blocking deployment. The browser suite
runs locally only (`npm run test:ui:browser`).

## Related Apps

Two sibling apps share this one's shape — an engine in a worker, a move tree, a
review pass, a saved-game library — for Go and xiangqi:

- [web-katrain](https://github.com/Sir-Teo/web-katrain) — Go, KataGo in the browser
- [web-xiangqi](https://github.com/Sir-Teo/web-xiangqi) — xiangqi, Pikafish compiled to WASM

[`docs/parity.md`](docs/parity.md) is the feature matrix for the three, kept
current as things land here.
[`docs/cross-app-learning-plan.md`](docs/cross-app-learning-plan.md) compares the
three and tracks what is worth moving between them.
[`docs/architecture.md`](docs/architecture.md) covers this app on its own.
[`docs/competitor-and-ux-review-2026-12-05.md`](docs/competitor-and-ux-review-2026-12-05.md)
compares it with Lichess, Chess.com and the free web reviewers and sets the
current roadmap; the audits linked at the top of this file hold the earlier
measurements.

## License

Application code is distributed under the MIT License; see [LICENSE](LICENSE). Bundled Stockfish engine assets are distributed under GPL-3.0; see `public/engine/Copying.txt`.
