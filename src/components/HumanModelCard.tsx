import { useCallback, useEffect, useState } from 'react'
import { useEnginePreferences } from '../engine/enginePreferences'
import { humanInstalled, HUMAN_MODEL_BYTES, installHuman, removeHuman } from '../human/humanModel'
import { HUMAN_LEVELS, setHumanSettings, useHumanSettings, type HumanLevel } from '../human/humanSettings'
import { OptionalDownload } from './OptionalDownload'
import './EngineLab.css'
import './HumanModel.css'

type Props = {
  /** Which choice belongs where the card is shown. */
  choice: 'level' | 'opponent' | 'both'
  onInstalled?: (installed: boolean) => void
}

/** The human model: its download, the rating it compares you with, and whether the weakest opponents use it. */
export function HumanModelCard({ choice, onInstalled }: Props) {
  const settings = useHumanSettings()
  const { privateMode } = useEnginePreferences()
  const [ready, setReady] = useState(false)
  useEffect(() => {
    let live = true
    humanInstalled().then(value => { if (live) setReady(value) }, () => {})
    return () => { live = false }
  }, [])
  const changed = useCallback((value: boolean) => { setReady(value); onInstalled?.(value) }, [onInstalled])

  return <div className="human-model-card">
    {ready && choice !== 'opponent' && (
      <label className="human-model-choice">
        Compare me with players rated{' '}
        <select value={settings.level} onChange={event => setHumanSettings({ ...settings, level: Number(event.target.value) as HumanLevel })}>
          {HUMAN_LEVELS.map(level => <option key={level} value={level}>{level}</option>)}
        </select>{' '}
        on Lichess
      </label>
    )}
    {ready && choice !== 'level' && (
      <label className="human-model-choice">
        <input type="checkbox" checked={settings.opponent}
          onChange={event => setHumanSettings({ ...settings, opponent: event.target.checked })} />{' '}
        Learner and Beginner play like people
      </label>
    )}
    {(!ready || choice !== 'opponent') && <OptionalDownload label="Human model" bytes={HUMAN_MODEL_BYTES} offline={privateMode}
      help={choice === 'opponent'
        ? 'Lets Learner and Beginner play the moves, and make the mistakes, that people do.'
        : 'Maia predicts the moves players of a given rating make. It never changes a grade.'}
      installed={humanInstalled} install={installHuman} remove={removeHuman} onChange={changed} />}
  </div>
}
