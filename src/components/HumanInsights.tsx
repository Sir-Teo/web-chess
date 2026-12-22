import { useEffect, useState } from 'react'
import type { ReviewRow } from '../engine/analysis'
import { humanInstalled, predictHuman } from '../human/humanModel'
import { chanceOf, mistakeText, sentence, shareText, TRICKY_MIN_CHANCE, trickCandidates, type Trick } from '../human/humanInsights'
import { useHumanSettings } from '../human/humanSettings'
import { HumanModelCard } from './HumanModelCard'

type Props = {
  /** Every row of the reviewed line, whatever the report is filtered to. */
  rows: readonly ReviewRow[]
  /** The mistakes the board stands at. */
  mistakes: readonly ReviewRow[]
  positions: ReadonlyArray<{ fen: string }>
  moveName: (row: ReviewRow) => string
  reachable: (row: ReviewRow) => boolean
  onGoTo: (row: ReviewRow) => void
}

/** The game up to the position before a move. */
const before = (positions: Props['positions'], row: ReviewRow) =>
  positions.slice(Math.max(0, row.ply - 8), row.ply).map(position => position.fen)

/**
 * The human model's part of a review. Every sentence says whose estimate it
 * is, and with the model not installed there is only the offer of it.
 */
export default function HumanInsights({ rows, mistakes, positions, moveName, reachable, onGoTo }: Props) {
  const { level } = useHumanSettings()
  const [ready, setReady] = useState(false)
  const [tricks, setTricks] = useState<Array<Trick & { chance: number }>>([])
  const [texts, setTexts] = useState<ReadonlyMap<number, string>>(new Map())
  useEffect(() => {
    let live = true
    humanInstalled().then(value => { if (live) setReady(value) }, () => {})
    return () => { live = false }
  }, [])

  useEffect(() => {
    if (!ready) return
    let live = true
    void Promise.all(trickCandidates(rows).map(async trick => {
      const moves = await predictHuman(level, before(positions, trick.mistake))
      return { ...trick, chance: chanceOf(moves, trick.mistake.uci) }
    })).then(found => { if (live) setTricks(found.filter(trick => trick.chance >= TRICKY_MIN_CHANCE)) }, () => { if (live) setTricks([]) })
    return () => { live = false }
  }, [level, positions, ready, rows])

  useEffect(() => {
    if (!ready || !mistakes.length) return
    let live = true
    void Promise.all(mistakes.map(async row =>
      [row.ply, mistakeText(await predictHuman(level, before(positions, row)), row.uci, row.bestMove, level)] as const,
    )).then(found => { if (live) setTexts(new Map(found)) }, () => {})
    return () => { live = false }
  }, [level, mistakes, positions, ready])

  const shownTexts = ready ? mistakes.filter(row => texts.has(row.ply)) : []
  return (
    <div className="human-insights" data-testid="human-insights">
      <div aria-live="polite">
        {shownTexts.map(row => <p key={row.ply} className="panel-copy small"><strong>{moveName(row)}.</strong> {texts.get(row.ply)}</p>)}
      </div>
      {ready && tricks.length > 0 && (
        <div className="key-moment-group" role="group" aria-label="Tricky moves">
          <h4>Tricky moves</h4>
          <div className="critical-moment-list">
            {tricks.map(({ row, mistake, chance }) => (
              <div key={row.ply} className={`critical-moment-row quality-${row.quality}`}>
                <button type="button" className="critical-moment-main" disabled={!reachable(row)} onClick={() => onGoTo(row)}>
                  <span className="visually-hidden">Review position before </span>
                  <span className="critical-moment-move">
                    <strong>{moveName(row)}</strong>{' '}
                    <span>{sentence(shareText(chance))} of players rated {level} would answer {mistake.san}, a {mistake.quality}</span>
                  </span>
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
      <details>
        <summary>{ready ? 'Compare with players at your level' : 'How hard was it for players at your level?'}</summary>
        <HumanModelCard choice="level" onInstalled={setReady} />
      </details>
    </div>
  )
}
