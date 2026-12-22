import { useEffect, useState } from 'react'
import { openingReport, type OpeningReport } from '../engine/repertoireReview'
import { IconBooks } from './icons'
import type { RepertoireTarget } from './RepertoireDialog'
import { openingReportText } from './repertoireText'

type Props = {
  /** The reviewed line, in UCI from the first move. */
  moves: readonly string[]
  headers: Readonly<Record<string, string>>
  /** Changes when the repertoire may have: the note reads it again. */
  version: number
  onOpen: (target: RepertoireTarget) => void
  /** Put the board where the game left, before that move. */
  onShow: (ply: number) => void
}

/**
 * In a finished review, where the game left your repertoire and who left
 * first. Nothing at all for a game whose side is not known, or when none of
 * your other games began like it.
 */
export function RepertoireNote({ moves, headers, version, onOpen, onShow }: Props) {
  const [report, setReport] = useState<OpeningReport | null>(null)
  const line = moves.join(' ')
  useEffect(() => {
    let gone = false
    openingReport(line ? line.split(' ') : [], headers).then(found => { if (!gone) setReport(found) }, () => {})
    return () => { gone = true }
  }, [line, headers, version])
  if (!report) return null
  const { title, detail } = openingReportText(report)
  const { departure, side } = report
  const left = departure.kind === 'you' || departure.kind === 'they'
  const path = moves.slice(0, left ? departure.ply - 1 : departure.ply)
  return (
    <section className="deck-review-note" aria-labelledby="repertoire-note-title" data-testid="repertoire-note">
      <h3 id="repertoire-note-title"><span className="section-icon"><IconBooks /></span> Your opening</h3>
      <p className="panel-copy small"><strong>{title}</strong> {detail}{departure.kind === 'you' && report.asked && ' It is in your daily practice.'}</p>
      <div className="inline-actions">
        {left && <button type="button" onClick={() => onShow(departure.ply)}>Show the position</button>}
        <button type="button" onClick={() => onOpen({ side, path })}>Open your repertoire</button>
      </div>
    </section>
  )
}
