# How Web Chess grades moves

This is the method the review uses, published so that any grade can be checked
by hand. The app shows the same rules under the review's counts, in **How
moves are graded**, with the numbers read from the code that applies them
(`GRADING_LADDER` in `src/engine/analysis.ts` and the constants in
`src/engine/coachNotes.ts`).

## A grade compares one move with the engine's best move

Each move is compared with the engine's best move from the same position, in
two readings:

- **Centipawns**: how much of the evaluation the move gave up.
- **Winning chances**: the same loss on Lichess's published curve
  (`50 + 50 · (2 / (1 + e^(−0.00368208 · cp)) − 1)`, capped at ±2000 cp).

The milder of the two readings sets the grade. At equality they agree; in a
position that is already decided, the winning-chances reading takes over, so a
slip at +9 is not called a blunder.

| Grade | Rule |
|---|---|
| Book | A sound move (Best, Excellent or Good) while the position is still in the opening table. A fault is never hidden behind Book. |
| Best | The engine's own move. Nothing else is called Best. |
| Excellent | Gives up at most 20 centipawns or 1.8% winning chances. |
| Good | At most 70 centipawns or 6.4%. |
| Inaccuracy | At most 140 centipawns or 12.6%. |
| Mistake | At most 260 centipawns or 22.3%. |
| Blunder | More than that. |
| Pending | No conclusive reading at the grading depth yet. The 70 ms pass that runs when a game is imported fills the graph but never grades a move. |

A move that lets the opponent mate shows **Allows mate in N** in place of a
cost in pawns. When the game was already going the other way (under 15%
winning chances) few chances were left to give up, so its grade can be mild;
Key moments then adds "already losing" beside it.

The winning-chances thresholds are the centipawn thresholds measured from a
level position on the curve above, so the two ladders are one ladder.

Each position is searched to the review depth (16 by default) or for 10
seconds, whichever comes first. A search that hits the time limit can show its
last reading on the board. A review accepts only scores at the requested
depth without a lower or upper bound. Missing readings leave the affected
moves pending, even if the search reached depth 10. The limit exists
because some positions never finish a fixed-depth search.

## What makes reviews reproducible

Every review search is made the same way: on one thread, with a 16 MB table
that is cleared before the position, by the review's own engines rather than
the one analysis uses. Your Threads and Hash settings shape analysis, not the
review. A position's reading then depends only on the position, the review
depth and the engine build, so a fresh review of one game gives the same
readings, grades and accuracy with one engine or four, and on the threaded
build or the single-threaded one. `tests/engine/reviewReproducible.test.ts`
checks this on the shipped builds.

It was not so before. Analysis spreads one search over several threads, which
makes its result depend on scheduling, and an engine's table carried over
whatever it had searched last. Reviewing the same game on one engine and then
on two changed the reading of 56 of its 117 positions, enough to move grades.
Clearing the table costs nothing measurable, because a position's own search
fills it far faster than its neighbours' leftovers help.

Three things can still make a review differ:

- A reading reused from an earlier review at a greater depth. A review reuses
  a reading only if a review made it, the same way; **Fresh review** searches
  every position again.
- The 10-second limit, on a device slow enough to reach it. It can leave a
  review incomplete.
  Use [Full verification](stockfish.md#analysis-and-review) to check the
  affected moves separately.
- Review engines that will not start at all. Then the analysis engine reviews
  the game instead, with your settings, and those readings are not reused by
  a later review. A review engine that crashes is restarted once and asked the
  same position again; if it crashes again, the review stops with what it has
  graded rather than finish on the analysis engine, and **Review Game** carries
  on from there.

## Accuracy weights sharp moments and does not let one disaster vanish

Each move scores from 0 to 100 by the winning chances it gave up, with
Lichess's formula: `103.1668 · e^(−0.04354 · loss) − 3.1669`, plus the one
point Lichess adds as an "uncertainty bonus", clamped to 0–100.
The game's figure is Lichess's published aggregate:

1. Weight each move by how volatile the game was around it: the standard
   deviation of winning chances over a window of nearby positions.
2. Average that weighted mean with the *harmonic* mean of the per-move scores,
   each floored at 1, so that one blunder is not diluted by fifty quiet moves.

The shape is Lichess's; the figures have not been checked against Lichess's
output move by move. See `src/engine/accuracyAggregate.ts` for the details.

## Practice accepts any move the review would grade Excellent

A practice question asks for a better move than the one played. The engine's
move is the answer, but not the only one. Any other move is checked by one
search of the position restricted to the two moves (`searchmoves` with
MultiPV 2), to the review's depth or for 3 seconds, whichever comes first.
The move is accepted when it gives up at most 20 centipawns or 1.8% winning
chances to the engine's move, which is the review's Excellent rung; any mate
counts as a mate, as it does in the review. Practice then says it is as good
as the engine's move, and names that move too.

Both moves are scored by the same search, at the same depth. Two separate
searches of the same position routinely differ by a few dozen centipawns,
which is a whole rung of the ladder.

A move the search did not score, or a check the engine could not run, is not
counted against the reader. Once the answer has been shown, practice asks for
that move and judges no other. The code is `src/engine/practiceJudge.ts`.

## Coach notes appear in Coach view only and change no count

Readers arriving from Chess.com expect Brilliant, Great and Miss. Chess.com
does not publish how it assigns them. Web Chess assigns its own by the rules
below, shows them **beside** the grade in Coach view only, and never changes a
grade, a count or the accuracy because of them. Pro view shows none.

| Note | Rule |
|---|---|
| Brilliant | The engine's own move (graded Best) that newly offers at least 2 points of material, net of anything the move itself took, with the mover still at 50% winning chances or better afterwards, by the search of the position after the move. Points: pawn 1, knight and bishop 3, rook 5, queen 9. The offer is counted one capture deep: for each of the mover's pieces, the opponent's best single capture of it, less the capturing piece if the mover can take back on that square. Only the increase over what the opponent could already have won from that piece, had the mover passed, is offered: a piece that was hanging before the move is not offered by it. A pawn that has just promoted counts as a pawn. |
| Great | The engine's own move, straight after the opponent's mistake or blunder: the reply that punishes it. |
| Miss | An inaccuracy or worse, straight after the opponent's mistake or blunder: the chance was let go. |

Every note needs a full review search behind both moves it reads.

### What the simple rules miss

- A sacrifice that only shows two captures deep, such as a knight for two
  pawns where the recapture is itself a capture, offers one point by this
  count, so it is not Brilliant. Morphy's 10.Nxb5 in the Opera game is one;
  16.Qb8+ in the same game is Brilliant, and so is the Greek gift, Bxh7+
  with the bishop safe before it.
- Moves that only look like sacrifices are not counted. A king stepping out
  of a fork that wins a rook anyway leaves the rook hanging, but the rook
  was hanging before the move too, so nothing is offered. In `e8=Q Rxe8
  Rxe8` the new queen is taken, but it was a pawn a move ago and the rook
  that takes it is lost, so the promotion offers nothing either. Before
  December 2026 both were counted, as five and four points.
- Great does not yet include "the only good move", which needs a second engine
  line for every position.
- A Miss is judged against the grade alone; it does not ask whether the chance
  was easy to see.

## Tricky moves need the human model

With the optional [human model](stockfish.md#the-human-model) installed, a review
also lists tricky moves. A move is tricky when all of these hold:

1. It is graded Book, Best, Excellent or Good.
2. The opponent's reply is a mistake or a blunder.
3. Maia estimates that at least 30% of players at the rating you chose would
   have made that same reply.

Both moves need a full review search. The list changes no grade and no count,
and names the share it is based on. On 336 serious mistakes from Lichess games,
22% passed the third rule. 5...exd5 in the Elephant Trap is tricky: Maia expects
56% of players rated 1100 to take the pawn with 6.Nxd5, which loses a piece.

What this misses: a trap the opponent did not fall into is not listed, and
neither is one they fell into in an unusual way. Chess.com's note of the same
name has no published rule, so the two will differ.

## Every mistake and blunder says why, from engine facts only

Standing at a mistake or a blunder, the Key moments card says why it was one in
a single sentence, and cites a line you can play through. Point at or focus a
move of the line to see where it lands. Press it to play the line on the board
as a variation. Nothing is written freely: every sentence is a template, filled
from the two readings that graded the move, and a template whose facts are not
all there is skipped. Chess.com charges for its explanations; text from a
language model gets 9–22% of its claims wrong (arXiv 2608.04240).

The first rule that applies is used:

| Sentence | When | The line cited |
|---|---|---|
| Mate in N was there | The reading before the move had mate for the mover, the move was not the engine's, and the reading after it no longer has mate for the mover. A slower mate is not a missed one. | The mate, from before the move. |
| This allows mate in N | The reading after the move has mate for the opponent, and the mover was not already being mated. | The mate, from after the move. |
| This leaves the knight on f6 to be taken | The move offers at least 2 points of material (the count Brilliant uses) and the engine's reply takes a piece other than a pawn. | The reply. |
| 15. Nxd5 would have won the knight on d5 | The engine's move was a capture that nets at least 2 points: the piece taken, less the taker where it can be taken back ("would have won a rook for a bishop"). The move played took less. | The engine's move. |
| This is stalemate, and the game is drawn | The move stalemates. | The engine's move. |
| The reply leaves Black winning | Otherwise, read off the reading after the move: winning from 3 pawns up, clearly better from 1.5, better from 0.5. Less than that is "brings the game level", and a swing the other way "takes back much of White's advantage". | The reply. |
| 15. Nxd5 was the move | No reading after the move to read a reply from. | The engine's move. |

A cited line is the engine's principal variation as the review stored it: up to
four plies, or the whole of a mate up to nine. It is checked move by move, and
stops at the first move that is not legal. A review saved before December 2026
kept only the first move, so it cites that.

Coach view keeps the engine's move out of sight until it has been practised,
and the lines follow the same rule: a line that starts where a practice
question is asked is held back until the answer is shown. That is the engine's
move from before a fault, and the reply to a blunder that the next move
missed, which is the same move. The sentence is still said, without the move:
"The knight on d5 could have been won".

The code is `src/engine/whyLines.ts`.
