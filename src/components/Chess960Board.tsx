import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { Square } from 'chess.js'
import { Chessboard, type PieceRenderObject } from 'react-chessboard'
import { boardThemeById, DEFAULT_BOARD_THEME_ID, notationHalo, type BoardTheme } from '../engine/boardThemes'
import { chess960Start, command960, move960, position960 } from '../engine/chess960'
import { createEngineProcess, type EngineProcess } from '../engine/engineProcess'
import { nativeRuntime, profileById } from '../engine/profiles'
import { syncRenderedBoardAccessibility } from './boardAccessibilitySync'

function formatMoveHistory(history: string[]): string {
  const parts: string[] = []
  for (let i = 0; i < history.length; i += 2) {
    const num = Math.floor(i / 2) + 1
    parts.push(history[i + 1] ? `${num}. ${history[i]} ${history[i + 1]}` : `${num}. ${history[i]}`)
  }
  return parts.join(' ')
}

export default function Chess960Board({
  theme = boardThemeById(DEFAULT_BOARD_THEME_ID),
  pieces,
  blindfold = false,
}: {
  theme?: BoardTheme
  pieces?: PieceRenderObject
  blindfold?: boolean
} = {}) {
  const [index, setIndex] = useState('518')
  const [game, setGame] = useState(() => position960(chess960Start(518)))
  const [square, setSquare] = useState('')
  const [typed, setTyped] = useState('')
  const [text, setText] = useState('')
  const [notice, setNotice] = useState('')
  const [promotion, setPromotion] = useState('q')
  const [busy, setBusy] = useState(false)
  const running = useRef<EngineProcess | null>(null)
  const boardRef = useRef<HTMLDivElement>(null)
  const [flipped, setFlipped] = useState(false)
  const end = game.isGameOver()
  const side = game.turn() === 'w' ? 'White' : 'Black'
  const moves = useMemo(() => game.moves({ verbose: true }), [game])
  const targets = useMemo(
    () => (square ? moves.filter(m => m.from === square).map(m => m.rookFrom ?? m.to) : []),
    [moves, square],
  )
  const squareStyles = Object.fromEntries(targets.map(to => [to, game.get(to)
    ? { boxShadow: 'inset 0 0 0 4px #105c51' }
    : { backgroundImage: 'radial-gradient(circle, #105c51 19%, transparent 21%)' }]))
  useEffect(() => () => { running.current?.terminate(); running.current = null }, [])

  useLayoutEffect(() => {
    const container = boardRef.current
    if (!container) return
    const sync = () => {
      syncRenderedBoardAccessibility(
        game,
        (square || null) as Square | null,
        targets as Square[],
        blindfold,
        { boardId: 'chess960' },
      )
    }
    sync()
    const observer = new MutationObserver(sync)
    observer.observe(container, { subtree: true, childList: true })
    return () => observer.disconnect()
  }, [blindfold, game, square, targets])

  function replace(input: string) {
    try {
      setGame(position960(input))
      setTyped('')
      setSquare('')
      setNotice('')
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Invalid position.') }
  }
  function loadStartNumber() {
    const trimmed = index.trim()
    const parsed = trimmed === '' ? NaN : Number(trimmed)
    if (!Number.isInteger(parsed) || parsed < 0 || parsed > 959) {
      setNotice('Choose a number from 0 to 959.')
      return
    }
    replace(chess960Start(parsed))
  }
  function stopAsk() {
    running.current?.terminate()
    running.current = null
    setBusy(false)
    setNotice('Search stopped.')
  }
  function play(input: string) {
    const move = moves.find(m => move960(m) === input || m.san === input)
    if (!move) { setNotice('Choose a legal move. To castle, move the king onto the rook.'); return }
    const next = position960(game.pgn())
    next.move(move.san)
    next.setHeader('Result', next.isCheckmate() ? (next.turn() === 'w' ? '0-1' : '1-0') : next.isDraw() ? '1/2-1/2' : '*')
    setGame(next)
    setNotice('')
    setSquare('')
    setTyped('')
  }
  function drop(from: string, to: string) {
    const pair = from + to
    play(moves.some(move => move960(move) === pair + promotion) ? pair + promotion : pair)
  }
  async function ask(playMove: boolean) {
    setBusy(true)
    setNotice('')
    let engine: EngineProcess | null = null
    try {
      engine = createEngineProcess(profileById('lite-single-local'))
      running.current = engine
      engine.send('uci')
      await engine.await(line => line === 'uciok', 30000, 'Stockfish')
      engine.send('setoption name UCI_Chess960 value true')
      engine.send('isready')
      await engine.await(line => line === 'readyok', 5000, 'ready')
      engine.send(command960(game))
      engine.send('go movetime 800')
      await engine.await(line => line.startsWith('bestmove '), 6000, 'reply')
      if (running.current !== engine) return
      const uci = engine.lines.find(line => line.startsWith('bestmove '))?.split(' ')[1]
      const candidate = moves.find(move => move960(move) === uci)
      if (!candidate) throw new Error('No legal reply received.')
      if (playMove) play(move960(candidate))
      else setNotice(`Stockfish suggests ${candidate.san} (${uci}).`)
    } catch (error) {
      if (running.current === engine) {
        setNotice(error instanceof Error ? error.message : 'Engine unavailable.')
      }
    } finally {
      if (running.current === engine) {
        running.current?.terminate()
        running.current = null
        setBusy(false)
      }
    }
  }
  const history = game.history()
  return <div className={`variant-board${blindfold ? ' blindfold' : ''}`} ref={boardRef}>
    <p className="panel-copy small">Tap a piece to see legal moves. Castle by moving the king onto its rook. Hints use {nativeRuntime?.name ?? 'Stockfish Lite'}.</p>
    <fieldset disabled={busy}>
      <form noValidate onSubmit={e => { e.preventDefault(); loadStartNumber() }}>
        <label className="engine-option-row">Start number
          <input type="number" inputMode="numeric" min={0} max={959} value={index} onChange={e => setIndex(e.target.value)} />
        </label>
        <div className="inline-actions">
          <button type="submit">Start position</button>
          <button type="button" onClick={() => {
            const n = Math.floor(Math.random() * 960)
            setIndex(String(n))
            replace(chess960Start(n))
          }}>Random start</button>
          <button type="button" onClick={() => setFlipped(!flipped)}>Flip</button>
        </div>
      </form>
      <p role="status">{game.isCheckmate() ? `${side} is checkmated` : end ? 'Draw' : `${side} to move${game.inCheck() ? ' · Check' : ''}`} {busy ? ' · Thinking…' : notice}</p>
      <Chessboard options={{
        id: 'chess960', position: game.fen(), boardOrientation: flipped ? 'black' : 'white',
        ...(pieces ? { pieces } : {}),
        darkSquareStyle: { backgroundColor: theme.dark },
        lightSquareStyle: { backgroundColor: theme.light },
        darkSquareNotationStyle: { color: theme.ink, textShadow: notationHalo(theme.dark) },
        lightSquareNotationStyle: { color: theme.ink, textShadow: notationHalo(theme.light) },
        allowDragging: !busy && !end, allowDrawingArrows: false, showAnimations: false,
        squareStyles: square ? { ...squareStyles, [square]: { backgroundColor: '#d8c646' } } : {},
        onPieceDrop: ({ sourceSquare, targetSquare }) => {
          if (!busy && !end && targetSquare) drop(sourceSquare, targetSquare)
          return false
        },
        onSquareClick: ({ square: to }) => {
          if (busy || end) return
          if (targets.some(target => target === to)) drop(square, to)
          else setSquare(square !== to && moves.some(move => move.from === to) ? to : '')
        },
      }} />
      {history.length > 0 && <p className="variant-history">{formatMoveHistory(history)}</p>}
      <form onSubmit={e => { e.preventDefault(); if (!busy && !end) play(typed.trim()) }}>
        <label className="engine-option-row">Chess960 move<input value={typed} placeholder="e4 or O-O" onChange={e => setTyped(e.target.value)} /></label>
        <label className="engine-option-row">Promote to<select value={promotion} onChange={e => setPromotion(e.target.value)}>
          {['Queen', 'Rook', 'Bishop', 'Knight'].map((name,i) => <option key={name} value={'qrbn'[i]}>{name}</option>)}
        </select></label>
        <div className="inline-actions">
          <button type="submit" disabled={end}>Play move</button>
          <button type="button" disabled={!history.length} onClick={() => {
            const next = position960(game.pgn())
            next.undo()
            next.setHeader('Result', '*')
            setGame(next)
            setSquare('')
            setNotice('')
          }}>Undo</button>
          <button type="button" disabled={end} onClick={() => void ask(false)}>Hint</button>
          <button type="button" disabled={end} onClick={() => void ask(true)}>Stockfish move</button>
        </div>
      </form>
      <p className="panel-copy small">Export and copy the PGN before leaving Engine Lab to keep this game.</p>
      <textarea spellCheck={false} placeholder="Paste FEN or PGN, or export below" aria-label="Chess960 FEN or PGN" rows={4} value={text} onChange={e => setText(e.target.value)} />
      <div className="inline-actions">
        <button type="button" onClick={() => replace(text)}>Load FEN or PGN</button>
        <button type="button" onClick={() => setText(game.pgn())}>Export PGN</button>
        <button type="button" onClick={() => setText(game.fen())}>Export FEN</button>
      </div>
    </fieldset>
    {busy && <div className="inline-actions"><button type="button" onClick={stopAsk}>Stop search</button></div>}
  </div>
}
