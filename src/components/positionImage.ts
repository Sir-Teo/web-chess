import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { defaultPieces, type PieceRenderObject } from 'react-chessboard'
import { LAST_MOVE_COLOR } from '../engine/boardMarks'
import { downloadFile, shareOrFallBack } from '../engine/fileHandoff'
import type { BoardTheme } from '../engine/boardThemes'
import { positionImageFileName, positionImageLayout, type ImageOrientation, type PieceCode } from '../engine/positionImageLayout'

/**
 * A PNG of a position, drawn the way the board draws it: the same theme, the
 * same pieces, the last move marked and the coordinates in the corners.
 *
 * Loaded on demand (`App.tsx`), so the canvas code costs nothing until a
 * picture is asked for.
 */

/** Square size in pixels: 720 across, sharp enough for a chat or a worksheet. */
const SQUARE = 90

export type PositionImageOptions = {
  fen: string
  orientation: ImageOrientation
  theme: Pick<BoardTheme, 'light' | 'dark' | 'ink'>
  lastMove?: { from: string; to: string } | null
  /** The set the board draws with; react-chessboard's own by default. */
  pieces?: PieceRenderObject
  /**
   * A chosen set's own SVG files (`components/pieceArt.tsx`), drawn as they
   * are; when given, `pieces` is not used.
   */
  svgs?: Partial<Record<PieceCode, string>>
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('A piece could not be drawn.'))
    image.src = url
  })
}

/**
 * Each piece the position holds, as an image loaded from a blob URL, which is
 * same-origin, so the canvas stays readable. A chosen set is already SVG
 * markup; the board's own set is rendered once with React into a detached
 * element and read back.
 */
async function pieceImages(pieces: PieceRenderObject, codes: Iterable<PieceCode>, svgs?: PositionImageOptions['svgs']): Promise<Map<PieceCode, HTMLImageElement>> {
  const markup = new Map<PieceCode, string>()
  if (svgs) {
    for (const code of codes) {
      const svg = svgs[code]
      if (svg) markup.set(code, svg)
    }
    return imagesOf(markup)
  }
  const host = document.createElement('div')
  const root = createRoot(host)
  try {
    for (const code of codes) {
      const render = pieces[code]
      if (!render) continue
      flushSync(() => root.render(render()))
      const svg = host.querySelector('svg')
      if (!svg) continue
      svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
      svg.setAttribute('width', String(SQUARE))
      svg.setAttribute('height', String(SQUARE))
      markup.set(code, new XMLSerializer().serializeToString(svg))
    }
  } finally {
    root.unmount()
  }
  return imagesOf(markup)
}

async function imagesOf(markup: Map<PieceCode, string>): Promise<Map<PieceCode, HTMLImageElement>> {
  const images = new Map<PieceCode, HTMLImageElement>()
  await Promise.all([...markup].map(async ([code, svg]) => {
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }))
    try {
      images.set(code, await loadImage(url))
    } finally {
      URL.revokeObjectURL(url)
    }
  }))
  return images
}

export async function renderPositionPng({ fen, orientation, theme, lastMove, pieces = defaultPieces, svgs }: PositionImageOptions): Promise<Blob> {
  const layout = positionImageLayout(fen, orientation, lastMove)
  const codes = new Set(layout.squares.flatMap(square => square.piece ? [square.piece] : []))
  const images = await pieceImages(pieces, codes, svgs)

  const canvas = document.createElement('canvas')
  canvas.width = SQUARE * 8
  canvas.height = SQUARE * 8
  const context = canvas.getContext('2d')
  if (!context) throw new Error('This browser cannot draw the picture.')

  for (const square of layout.squares) {
    const x = square.column * SQUARE
    const y = square.row * SQUARE
    context.fillStyle = square.light ? theme.light : theme.dark
    context.fillRect(x, y, SQUARE, SQUARE)
    if (square.lastMove) {
      context.fillStyle = `${LAST_MOVE_COLOR}38`
      context.fillRect(x, y, SQUARE, SQUARE)
      context.strokeStyle = LAST_MOVE_COLOR
      context.lineWidth = 4
      context.strokeRect(x + 2, y + 2, SQUARE - 4, SQUARE - 4)
    }
  }

  // Under the pieces, as on the board, with the same halo of the square's own
  // colour that keeps the ink readable where a piece's edge comes close.
  context.font = `600 ${Math.round(SQUARE * 0.19)}px system-ui, -apple-system, "Segoe UI", sans-serif`
  context.lineJoin = 'round'
  context.lineWidth = 3
  for (const label of layout.coordinates) {
    const x = label.column * SQUARE
    const y = label.row * SQUARE
    const inset = Math.round(SQUARE * 0.05)
    if (label.corner === 'bottom-right') {
      context.textAlign = 'right'
      context.textBaseline = 'bottom'
    } else {
      context.textAlign = 'left'
      context.textBaseline = 'top'
    }
    const textX = label.corner === 'bottom-right' ? x + SQUARE - inset : x + inset
    const textY = label.corner === 'bottom-right' ? y + SQUARE - inset : y + inset
    context.strokeStyle = label.onLight ? theme.light : theme.dark
    context.strokeText(label.label, textX, textY)
    context.fillStyle = theme.ink
    context.fillText(label.label, textX, textY)
  }

  for (const square of layout.squares) {
    const image = square.piece ? images.get(square.piece) : undefined
    if (image) context.drawImage(image, square.column * SQUARE, square.row * SQUARE, SQUARE, SQUARE)
  }

  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('The picture could not be saved.')), 'image/png')
  })
}

/** The picture as a file named for its move, ready to share or save. */
export async function renderPositionFile(options: PositionImageOptions): Promise<File> {
  const blob = await renderPositionPng(options)
  return new File([blob], positionImageFileName(options.fen), { type: 'image/png' })
}

/**
 * The picture, to the share sheet when asked and possible, otherwise saved
 * as a download; says so when it was saved, or when it could not be made.
 */
export async function handOverPositionImage(options: PositionImageOptions & { share: boolean; announce: (text: string) => void }): Promise<void> {
  try {
    const file = await renderPositionFile(options)
    const download = () => downloadFile(file, file.name)
    const result = options.share ? await shareOrFallBack({ files: [file], title: 'Chess position' }, download) : download()
    if (result === 'downloaded') options.announce('Position image saved')
  } catch {
    options.announce('The position image could not be made')
  }
}
