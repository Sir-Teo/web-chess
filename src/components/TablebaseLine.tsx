import { useEffect, useRef, useState } from 'react'
import { Chess } from 'chess.js'
import { exactTablebaseMove, fetchTablebase, type TablebaseResult } from '../engine/tablebase'

/** Keep this exploration separate from the user's game and its move history. */
export function TablebaseLine({ result }: { result: TablebaseResult }) {
  const active = useRef<AbortController | null>(null)
  const [busy, setBusy] = useState(false)
  const [line, setLine] = useState('')
  useEffect(() => () => active.current?.abort(), [])
  const move = exactTablebaseMove(result)
  const halfmoves = Number(result.fen.split(' ')[4])
  const distance = result.preciseDtz ?? result.dtz
  async function explore() {
    const controller = new AbortController()
    active.current = controller
    const game = new Chess(result.fen)
    const moves: string[] = []
    let current: TablebaseResult | null = result
    setBusy(true)
    setLine('')
    try {
      while (moves.length < 8 && !game.isGameOver()) {
        const next = exactTablebaseMove(current)
        if (!next) { setLine([...moves, 'No further confirmed move.'].join(' ')); break }
        moves.push(game.move(next).san)
        setLine(moves.join(' '))
        if (game.isGameOver() || moves.length === 8) break
        current = await fetchTablebase(game.fen(), controller.signal)
        controller.signal.throwIfAborted()
      }
    } catch (error) {
      setLine([...moves, controller.signal.aborted ? 'Stopped.' : error instanceof Error ? error.message : 'Lookup failed.'].join(' '))
    } finally {
      active.current = null
      setBusy(false)
    }
  }
  return <div>
    <p className="panel-copy small">50-move clock · {halfmoves}/100 half-moves.
      {distance != null && distance !== 0 && <> DTZ measures progress toward a capture, pawn move or mate. Values above 100 can include a 50-move-rule offset.</>}
      {['cursed-win','blessed-loss'].includes(result.category) && ' The 50-move rule can turn this result into a draw.'}
    </p>
    {move && halfmoves < 100 ? <button type="button" onClick={() => busy ? active.current?.abort() : void explore()}>
      {busy ? 'Stop line' : 'Explore up to 8 plies on Lichess'}
    </button> : <p className="panel-copy small">No confirmed continuation available.</p>}
    {line && <p role="status" className="panel-copy small">{line}</p>}
  </div>
}
