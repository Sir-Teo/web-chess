# Your openings

A tree of the opening moves you play, read from your own games. No engine
runs for any of it, and nothing leaves the device except the request for your
public games.

## Where it comes from

- **Your games on Lichess or Chess.com**, up to 300 at a time.
- **Games saved here**, from the library and from saved reviews.
- **A PGN**, either as your games or as lines to learn. Variations count as
  lines. `[Orientation "black"]`, as Lichess studies write it, says which side
  a line is for.
- **Every game you review**, when the review knows which side you were.

Only the first 24 plies of a game are kept. Games from a set position and
variants are left out and counted.

## Which move is yours

In each position, the first of these that applies:

1. The move you chose, or none if you took the position out.
2. A move from a line you added.
3. The move you have played most, once you have played it twice. Another move
   played at least twice, in a quarter of the games there, is yours too.
4. Where you have been at least twice and a review graded what you play a
   mistake, the engine's move from that review.

A move that a review graded a mistake is never picked by rule 3. Positions are
matched whatever the move order, so a game that transposes back is back in
your repertoire.

## Where a game left

A finished review names the move that left and who played it:

- **You left**: you played something else than your move.
- **Your opponent left first**: they played a move you have no answer to yet,
  though you have one to others. If the game comes back to a position you
  know, it had not left.
- **To its end**: the game went past where your games agree.

The game under review is not evidence for its own moves. It is compared with
your other games only. Insights ranks the positions you leave most.

## The daily queue

One queue asks both kinds of card, by turns, on the same schedule. A position
becomes a card when you have left your move there, or when you chose or added
the move and have met the position in fewer than three games. The latest
departures come first. Leaving a move again in a reviewed game makes its card
due at once. Any of your moves in the position is a right answer, and a card
you remove stays removed until you choose a move there again.

## Files

| What | Module |
| --- | --- |
| The tree, choices, departures | `engine/repertoire.ts` |
| Cards for the daily queue | `engine/repertoireCards.ts` |
| PGN in and out | `engine/repertoirePgn.ts` |
| Changes from the dialog | `engine/repertoireActions.ts` |
| A review's note, backup restore | `engine/repertoireReview.ts` |
| Storage (IndexedDB `web-chess-repertoire`) | `engine/repertoireStorage.ts` |

```bash
npx vitest run src/engine/repertoire
UI_TEST_ONLY=your-openings,mistake-deck,insights npm run test:ui:browser
```
