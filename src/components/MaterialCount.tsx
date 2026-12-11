import {
  describeMaterial, materialAdvantageLabel, materialLeader, netCaptures, type MaterialBalance,
} from '../engine/material'
import type { PieceCode } from '../engine/pieceSets'
import { pieceImage, type PieceArt } from './pieceArt'

type Props = {
  material: MaterialBalance
  /** The board's piece set, so the captures look like the pieces taken. */
  art: PieceArt | null
}

function Pieces({ letters, colour, art }: { letters: string[]; colour: 'w' | 'b'; art: PieceArt | null }) {
  return (
    <span className="material-pieces">
      {letters.map((letter, index) => (
        <span key={index} className={index > 0 && letters[index - 1] === letter ? 'is-repeat' : undefined}>
          {pieceImage(art, `${colour}${letter.toUpperCase()}` as PieceCode)}
        </span>
      ))}
    </span>
  )
}

/**
 * The board strip's material count: "White +1" and the captures that have not
 * cancelled out, drawn as the pieces they were (Black's knight and bishop
 * "for" White's rook after an uneven trade). Nothing while the game is level.
 * The pieces are for the eye; a screen reader hears the sentence instead.
 */
export function MaterialCount({ material, art }: Props) {
  const leader = materialLeader(material)
  const detail = describeMaterial(material)
  if (!leader || !detail) return null
  const net = netCaptures(material)
  const won = leader === 'w' ? net.byWhite : net.byBlack
  const given = leader === 'w' ? net.byBlack : net.byWhite
  const loser = leader === 'w' ? 'b' : 'w'
  return (
    <span className="board-meta-material" title={detail}>
      <span className="board-meta-material-visual" aria-hidden="true">
        <span className="board-meta-material-label">
          {leader === 'w' ? 'White' : 'Black'} {materialAdvantageLabel(material.delta, leader)}
        </span>
        {won.length > 0 && <Pieces letters={won} colour={loser} art={art} />}
        {won.length > 0 && given.length > 0 && (
          <>
            <span className="material-for">for</span>
            <Pieces letters={given} colour={leader} art={art} />
          </>
        )}
      </span>
      <span className="visually-hidden">{detail}</span>
    </span>
  )
}
