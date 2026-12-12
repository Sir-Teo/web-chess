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

Drag, click or tap the pieces. With keyboard focus on a piece, use arrows to
explore and Enter or Space to select the source and destination. The text
field accepts SAN or UCI, including promotion choices such as `b8=R` or
`b7b8r`. Moving a pawn to the last rank on the board opens a chooser.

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
depth within 10 to 16. Other moves are compared with the target in a
two-candidate search at a common depth using the review's Excellent
threshold. An inconclusive search gives no penalty.

The three-second deadline for generating a follow-up includes worker
startup. Without a verifiable reply and next move, the exercise stops with
the original credit intact. A draw or checkmate ends it immediately. If the
player has one legal continuation, it is demonstrated and left ungraded.
The comparison labels only relationships checked on the actual branch,
including a checking knight fork when the knight goes on to take the piece.
For quiet lines it offers the moves to inspect.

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
UI_TEST_ONLY=play-it-out,mistake-deck,insights,background-review,key-moments,accessibility,offline npm run test:ui:browser
UI_TEST_BROWSER=webkit UI_TEST_ONLY=play-it-out,insights,accessibility,offline npm run test:ui:browser
```

Before making this the default practice route, run a small voluntary pilot.
Have a chess reviewer check at least 50 positions for incorrect rejections
and for whether the second decision teaches something. Target 40 teachable
exercises and zero known invalid lines or false rejections. Check the
95th-percentile wait on a named mid-range phone, and complete both decisions
with a screen reader. Use ten consenting players and alternate which mode
they see first. Match positions by theme and difficulty. Record completion
time, skips, disputed grades and an explanation in their own words. Aim for
eight of ten completing three positions unaided in five minutes. After 48
hours compare their solutions on unfamiliar positions testing the same
ideas. Keep participation and notes outside the app. No tracker is needed.
