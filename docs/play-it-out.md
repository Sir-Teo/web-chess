# Play it out

The first question asks for a better move from a reviewed game. The second
asks what to do after a reply. Each exercise stops after at most two
decisions by the player.

## Try it

Open Commands, search for **Play it out** and choose **Try example** when
no positions are due. The example is also available from the empty quick
deck. It uses a fixed, checked line and saves nothing.

1. As Black, play **37...Nc2+**. White answers **38.Kc4**, one legal defense.
2. Play **38...Nxe1**. On the first move of the comparison, the board marks
   the checking knight, the king and the rook it attacks.
3. Select any move to see the board after it. The game continued **37...Ng2
   38.Ra1**. Choose **Start position** to compare from the same position.
4. Choose **Retry unscored** to try again. The summary keeps the original
   results for both decisions. **Close** returns to the untouched game.

Drag, click or tap the pieces. From the question, press Tab once to reach
your king. Use the arrows to explore the board and Enter or Space to choose
the source and destination. Press Tab again to type a move in SAN or UCI,
including a promotion such as `b8=R` or `b7b8r`. On the board, moving a pawn
to the last rank puts focus on the promotion choices. Screen readers get
the moves in words, including the reply and the move selected for comparison.

## Your games

- **Start** offers the short session alongside the full quick deck when cards
  are due. An unfinished second move can be resumed later that local day.
- **Key moments** opens a single unscored exercise from a finished review.
  The game can be unsaved. Navigate to a moment to choose the position.
- **Review your recent games** offers positions from completed games in
  that list. More games can finish without changing the current session.
- **Insights** offers practice by phase, expanded opening and low clock when
  the player's costly moves match cards in the deck. Counts on the buttons
  describe the next session. An unscored replay is available for a specific
  selection even when its cards are outside today's schedule.

The session resumes pending questions, takes due cards and fills remaining
places from the allowance of eight new cards per local day. It favors
different games within each group, skips repeated positions and avoids
neighboring moves where the source ply is known. It can be shorter than
three positions. The full quick deck remains available independently.

## How answers are checked

The first target comes from the review. The local single-threaded Stockfish
19 Lite worker searches from the move actually accepted, then from the
reply, using the position history. Each fresh search requests the review
depth within 10 to 16. The original game move prompts a retry on the first
question. For other alternatives, Stockfish compares the two candidates
at the same depth using the review's Excellent threshold. If a move falls
one grade short (Good), Play it out checks the pair again at depth 18.
The two comparisons share a three-second budget after engine startup.
An incomplete search or recheck carries no penalty.

The three-second deadline for generating a follow-up includes worker
startup. Without a verifiable reply and next move, the exercise stops with
the original credit intact. A draw or checkmate ends it immediately. If the
player has one legal continuation, it is demonstrated and left ungraded.
The comparison opens where the relevant squares tell the story. A recapture
shows the position after the opponent takes, and an escape can start with
the attack before the piece moves. Other explanations cover checks, forks,
discovered attacks and castling. They describe the line played without
claiming that it was forced. When no relationship is identified, the player
can inspect both lines move by move.

The two results distinguish first try, help or retry, and a shown answer.
A follow-up never changes the FSRS interval. The first answer writes one
schedule update and the last attempt on that card. A matching second answer
can complete that attempt once. Closing after the first move preserves
credit. Resuming rechecks the line and can give a different legal reply.
A card removed elsewhere stays removed.

## Storage and privacy

Practice runs locally. After the app and local engine have been cached, it
works offline. New cards carry the reversible move history needed to detect
repetition, the played reply if present, and the review's loss of winning
chances when known. The library backup carries those optional fields and
one versioned practice result per card. Older cards can recover history
from a matching saved game. Without a source or usable history an older
card can still be answered as a one-move exercise. Deleting a review removes
the link to it. Remove the card separately to remove it from practice.

## Release checks

Run `npm run verify`. For the focused browser suite, install the Playwright
browsers and their system dependencies, then run the following commands.

```sh
UI_TEST_ONLY=play-it-out,mistake-deck,insights,background-review,key-moments,accessibility,offline,offline-first-visit npm run test:ui:browser
UI_TEST_BROWSER=webkit UI_TEST_ONLY=play-it-out,mistake-deck,accessibility,offline npm run test:ui:browser
```

In a replay of 153 distinct positions from 60 rated Lichess games, 151
produced a second decision, one ended in mate and one stopped without a
verified continuation. Independent replay checked the highlighted board
relationships on 133 lines. The other 20 offered move comparison alone.

Across 50 of those exercises, a depth-18 Stockfish 17.1 check found
nine positions for closer review. Eight had a move below Excellent in
a two-candidate comparison. In the ninth, the engine chose the original
game move but preferred the app's move when comparing the pair. The
app accepted all 16 different, eligible engine alternatives tested.
Other alternatives and devices can give different results.

The built-in example also ran under Orca on Linux with Chromium and
scripted keyboard input. Check that both questions, the explanation and
the chosen game move are announced when repeating that test.

Before making this the default practice route, run a small voluntary pilot.
Have a chess reviewer check at least 50 positions for incorrect rejections
and for whether the second decision teaches something. Target 40 teachable
exercises and zero known invalid lines or false rejections. Check the
95th-percentile wait on a named mid-range phone and have a screen reader
user complete both decisions. Use ten consenting players and alternate
which mode they see first. Match positions by theme and difficulty. Record completion
time, skips, disputed grades and an explanation in their own words. Aim for
eight of ten completing three positions unaided in five minutes. After 48
hours compare their solutions on unfamiliar positions testing the same
ideas. Keep participation and notes outside the app. No tracker is needed.
