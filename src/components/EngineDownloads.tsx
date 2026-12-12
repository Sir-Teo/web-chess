import { useEffect, useRef, useState } from 'react'
import { useEnginePreferences } from '../engine/enginePreferences'
import { installEngine, installed, removeEngine } from '../engine/installedEngine'
import build from '../engine/localStockfishBuild.json'
import { nativeRuntime, engineProfiles, type EngineProfile } from '../engine/profiles'

function Download({ profile, offline }: { profile: EngineProfile; offline: boolean }) {
  const [ready, setReady] = useState(false)
  const [progress, setProgress] = useState<number | null>(null)
  const [message, setMessage] = useState('')
  const request = useRef<AbortController | null>(null)
  useEffect(() => {
    let live = true
    installed(profile).then(value => { if (live) setReady(value) }).catch(() => {
      if (live) setMessage('Offline storage is unavailable in this browser.')
    })
    return () => { live = false; request.current?.abort() }
  }, [profile])
  useEffect(() => { if (offline) request.current?.abort() }, [offline])

  async function update() {
    const controller = new AbortController()
    request.current = controller
    setProgress(0)
    setMessage('')
    try {
      if (ready) await removeEngine(profile)
      else await installEngine(profile, controller.signal, setProgress)
      setReady(!ready)
      setMessage(ready ? 'Removed.' : 'Verified and available offline.')
    } catch (error) {
      setMessage(controller.signal.aborted ? 'Cancelled.' : error instanceof Error ? error.message : 'Storage failed.')
    } finally {
      setProgress(null)
      request.current = null
    }
  }

  const label = profile.requiresIsolation ? 'Full Multi' : 'Full Single'
  return <div>
    <button type="button" disabled={offline && !ready && progress === null}
      onClick={() => request.current ? request.current.abort() : void update()}>
      {progress !== null ? `Cancel ${label} · ${progress}%` : ready ? `Remove ${label}` : `Install ${label} · 99 MB`}
    </button>
    <p className="panel-copy small" role="status">{message || (ready ? 'Installed' : '')}</p>
  </div>
}

export function EngineDownloads() {
  const preferences = useEnginePreferences()
  if (nativeRuntime) return <details className="engine-lab-card" open>
    <summary>{nativeRuntime.name} · Native</summary>
    <p className="panel-copy small">{nativeRuntime.tables}</p>
    <p className="panel-copy small">NNUE nn-{nativeRuntime.network.slice(0, 12)} · {nativeRuntime.threads} threads · up to {nativeRuntime.hash} MB hash. Native only. No fallback.</p>
    <a href={'https://github.com/official-stockfish/Stockfish/tree/' + nativeRuntime.commit} target="_blank" rel="noreferrer">Stockfish source · {nativeRuntime.commit.slice(0, 8)}</a>
  </details>
  return <details className="engine-lab-card">
    <summary>Offline engines and networks</summary>
    <p className="panel-copy small">Keep this panel open during installation. Full Single works without threads. Full Multi needs isolation. Select the matching profile after installation. Removing files leaves running searches intact.</p>
    {engineProfiles.filter(profile => profile.strength === 'full').map(profile =>
      <Download key={profile.id} profile={profile} offline={preferences.privateMode} />)}
    <p className="panel-copy small">Stockfish.js {build.version} · Lite {build.liteNet} · Full {build.fullNet}. Each profile includes its network. Full files are verified with SHA-256 before use.</p>
    <a href={import.meta.env.BASE_URL + 'engine/source.txt'} target="_blank" rel="noreferrer">Engine source and build instructions</a>
    {' · '}<a href={import.meta.env.BASE_URL + 'engine/Copying.txt'} target="_blank" rel="noreferrer">GPLv3</a>
  </details>
}

export function EnginePreferences() {
  const prefs = useEnginePreferences()
  const [failed, setFailed] = useState(false)
  if (nativeRuntime) return <details className="engine-lab-card">
    <summary>Native engine and privacy</summary>
    <p className="panel-copy small">{nativeRuntime.name} runs locally. Online lookups are off. Maximum uses the game clocks.</p>
    <label className="switch-control"><input type="checkbox" checked={prefs.ponder} onChange={event => {
      try { prefs.set('ponder', event.target.checked); setFailed(false) } catch { setFailed(true) }
    }} /><span>Think during my turn at Maximum (uses more CPU)</span></label>
    {failed && <p role="alert">Could not save this setting.</p>}
  </details>
  return <details className="engine-lab-card">
    <summary>Engine and privacy</summary>
    {([
      ['private', prefs.privateMode, 'Local only'],
      ['full', prefs.fullPlay, 'Full Single for Maximum play'],
      ['clock', prefs.nativeClock, 'Stockfish clock management at Maximum'],
    ] as const).map(([name, checked, label]) => <label className="switch-control" key={name}>
      <input type="checkbox" checked={checked} onChange={event => {
        try { prefs.set(name, event.target.checked); setFailed(false) } catch { setFailed(true) }
      }} /><span>{label}</span>
    </label>)}
    {failed && <p role="alert">Browser storage is unavailable. The change was not saved.</p>}
    <p className="panel-copy small">Local only prevents new online lookups, account requests and engine downloads. Links you open still leave this site. Install Full Single in Engine Lab before using it offline. Otherwise Full may download 99 MB. Auto uses Lite.</p>
  </details>
}
