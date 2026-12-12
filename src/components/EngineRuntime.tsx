import { engineProfiles, nativeRuntime, recommendedHashMb, recommendedMultiPv, recommendedThreadCount,
  type EngineProfile, type EngineProfileId } from '../engine/profiles'
import type { EngineLabPanelProps } from './EngineLabPanel'
import { IconZap, IconSettings } from './icons'
import build from '../engine/localStockfishBuild.json'

export function EngineRuntime({ lab, profile }: { lab: EngineLabPanelProps; profile: EngineProfile }) {
  const { capabilities, status, profileMessage, options, onSetOption, engineProfile, onEngineProfileChange } = lab
  const defaults = [recommendedThreadCount(profile, capabilities), recommendedHashMb(capabilities), recommendedMultiPv(capabilities)]
  const low = [1, 16, 1]
  const names = ['Threads', 'Hash', 'MultiPV']
  const rows = names.map(name => options.find(o => o.name === name))
  const current = rows.map((o, i) => {
    if (i === 0 && !o && !profile.requiresIsolation && !nativeRuntime) return 1
    return Number(o?.currentValue ?? o?.defaultValue) || null
  })
  const idle = !lab.busyDisabledReason && !lab.releaseDisabledReason && !!rows[1] && !!rows[2]
  const active = (values: number[]) => values.every((v, i) => v === current[i])
  const preset = (label: string, values: number[]) => (
    <button type="button" aria-pressed={active(values)} disabled={!idle}
      onClick={() => {
        // Only the last write requests readyok. Threads always needs that
        // handshake, so send it after the two ordinary UCI settings.
        const changes = [1, 2, 0].filter(i => rows[i] && values[i] !== current[i])
        changes.forEach((i, pos) => onSetOption(names[i], values[i], pos === changes.length - 1 ? undefined : 'batch'))
      }}>{label}</button>
  )
  const identical = defaults.every((v,i) => v === low[i])
  const released = status === 'unloaded'
  const source = nativeRuntime ? nativeRuntime.name + ' · Native' : 'Stockfish ' + build.version.split('.')[0]
  return <section className="engine-lab-card runtime-panel" aria-label="Analysis performance">
    <div className="runtime-title">
      <span className="lab-symbol"><IconZap aria-hidden="true" /></span>
      <div><strong>{source}</strong>
        <div className="runtime-caption">{nativeRuntime
          ? (nativeRuntime.eco ? 'Eco mode · Local only' : 'Local only · Native launcher')
          : profile.name + ' · Browser'}</div>
      </div>
    </div>
    {!nativeRuntime && <label className="engine-option-row profile-picker">
      <span>Engine profile</span>
      <select aria-label="Engine profile in Engine Lab" value={engineProfile}
        onChange={e => onEngineProfileChange(e.target.value as EngineProfileId)}>
        <option value="auto">Auto (recommended)</option>
        {engineProfiles.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select>
    </label>}
    {profileMessage && profileMessage !== profile.description && !released &&
      <p className="panel-copy small" role="status">{profileMessage}</p>}
    {!released && <>
      <dl className="runtime-metrics" aria-label="Analysis settings">
        {['Threads', 'Hash', 'Lines'].map((label,i) => <div key={label}>
          <dt>{label}</dt><dd>{current[i] ?? '–'}{i===1 && current[i] && <small> MB</small>}</dd>
        </div>)}
      </dl>
      {identical && active(defaults)
        ? <p className="runtime-caption">Low power · Recommended for this device</p>
        : <>
          <div className="runtime-presets" role="group" aria-label="Analysis presets">
            {!identical && preset('Low power', low)}
            {preset('Device defaults', defaults)}
          </div>
          <p className="runtime-caption">{status === 'analyzing' ? 'Stop analysis to change these settings.' :
            status === 'loading' ? 'Loading engine settings…' :
            lab.releaseDisabledReason ?? 'Low power uses one thread, 16 MB hash and one line. Threads reset on reload.'}</p>
        </>}
    </>}
    {released && <p className="panel-copy small">Engine released. Load it again when needed.</p>}
    <div className="runtime-actions">
      {released ? <button type="button" onClick={lab.onLoadEngine}>Load engine</button>
        : <button type="button" disabled={Boolean(lab.releaseDisabledReason)} title={lab.releaseDisabledReason ?? 'Free memory and keep saved analysis. Session options reset.'}
          onClick={lab.onReleaseEngine}>Release engine</button>}
      {status === 'analyzing' && <button type="button" onClick={lab.onStop}>Stop analysis</button>}
    </div>
  </section>
}

export function RuntimeInfo({ lab }: { lab: EngineLabPanelProps }) {
  const {capabilities, activeGoCommand} = lab
  return <details className="runtime-info">
    <summary><IconSettings aria-hidden="true"/> Engine details</summary>
    <p>{capabilities.hardwareConcurrency} logical cores · Isolation {capabilities.crossOriginIsolated ? 'on' : 'off'} · Shared memory {capabilities.sharedArrayBuffer ? 'available' : 'unavailable'}</p>
    <p className="command-summary">Active search · {activeGoCommand || 'none'}</p>
    <p>Releasing frees memory and keeps games, readings and analysis settings. The hash, console position and session options reset.</p>
    <p>Diagnostics include the app build, browser and engine settings. Games, names and tokens stay private.</p>
  </details>
}
