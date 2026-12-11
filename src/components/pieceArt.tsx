import { useEffect, useState, type CSSProperties } from 'react'
import { defaultPieces, type PieceRenderObject } from 'react-chessboard'
import { DEFAULT_PIECE_SET_ID, PIECE_CODES, type PieceCode } from '../engine/pieceSets'

/**
 * A piece set ready to draw: its SVG markup (for the position image), a URL
 * per piece (for `<img>`), and the render functions the board takes.
 *
 * The pieces are drawn as images rather than inlined: an SVG pasted into the
 * page 32 times repeats every `id` inside it, and a set that fills its pieces
 * with a gradient by id would then paint them all with the first one's.
 */
export type PieceArt = {
  id: string
  svgs: Record<PieceCode, string>
  urls: Record<PieceCode, string>
  board: PieceRenderObject
}

type SetModule = { default: Record<PieceCode, string> | null }

/** One chunk per set, so choosing one fetches only that one. */
export const PIECE_SET_LOADERS: Record<string, () => Promise<SetModule>> = {
  chessnut: () => import('../assets/pieces/chessnut/index.ts'),
  firi: () => import('../assets/pieces/firi/index.ts'),
}

const IMAGE_STYLE: CSSProperties = { display: 'block', width: '100%', height: '100%' }

function svgUrl(svg: string) {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

function artOf(id: string, svgs: Record<PieceCode, string>): PieceArt {
  const urls = {} as Record<PieceCode, string>
  const board: PieceRenderObject = {}
  for (const code of PIECE_CODES) {
    const url = svgUrl(svgs[code])
    urls[code] = url
    board[code] = props => (
      <img src={url} alt="" draggable={false} style={props?.svgStyle ? { ...IMAGE_STYLE, ...props.svgStyle } : IMAGE_STYLE} />
    )
  }
  return { id, svgs, urls, board }
}

const loaded = new Map<string, PieceArt>()
const pending = new Map<string, Promise<PieceArt | null>>()

/** The set's art if it is already in memory; null for the standard set. */
export function pieceArtNow(id: string): PieceArt | null | undefined {
  if (id === DEFAULT_PIECE_SET_ID || !PIECE_SET_LOADERS[id]) return null
  return loaded.get(id)
}

/**
 * Fetch a set once; null for the standard set or one that cannot be read, so
 * the board falls back to its own pieces rather than drawing none. A failed
 * fetch (offline before the set was ever cached) can be tried again.
 */
export function loadPieceArt(id: string): Promise<PieceArt | null> {
  const now = pieceArtNow(id)
  if (now !== undefined) return Promise.resolve(now)
  let request = pending.get(id)
  if (!request) {
    request = PIECE_SET_LOADERS[id]().then(
      module => {
        if (!module.default) return null
        const art = artOf(id, module.default)
        loaded.set(id, art)
        return art
      },
      () => {
        pending.delete(id)
        return null
      },
    )
    pending.set(id, request)
  }
  return request
}

/**
 * The art for the chosen set. While a newly chosen set loads, the previous
 * one stays on the board rather than flashing the standard pieces.
 */
export function usePieceArt(id: string): PieceArt | null {
  const [art, setArt] = useState<PieceArt | null>(() => pieceArtNow(id) ?? null)
  useEffect(() => {
    const now = pieceArtNow(id)
    if (now !== undefined) {
      setArt(now)
      return
    }
    let current = true
    void loadPieceArt(id).then(next => {
      if (current) setArt(next)
    })
    return () => {
      current = false
    }
  }, [id])
  return art
}

/** One piece, drawn in the chosen set, for anything other than the board. */
export function pieceImage(art: PieceArt | null, code: PieceCode, style?: CSSProperties) {
  if (art) return <img src={art.urls[code]} alt="" draggable={false} style={style ? { ...IMAGE_STYLE, ...style } : IMAGE_STYLE} />
  const Piece = defaultPieces[code]
  return Piece ? Piece({ svgStyle: style ? { ...IMAGE_STYLE, ...style } : IMAGE_STYLE }) : null
}
