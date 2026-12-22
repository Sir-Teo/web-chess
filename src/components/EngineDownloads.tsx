import './EnginePreferences.css'
import { useEffect, useId, useRef, useState } from 'react'
import { installTables, OFFLINE_TABLES_BYTES, removeTables, tablesInstalled } from '../engine/offlineTables'
import { HumanModelCard } from './HumanModelCard'
import { OptionalDownload } from './OptionalDownload'
import { useEnginePreferences } from '../engine/enginePreferences'
import { installEngine, installed, installSize, removeEngine } from '../engine/installedEngine'
import build from '../engine/localStockfishBuild.json'
import { IconDownload, IconBooks } from './icons'
import { nativeRuntime, engineProfiles, canRunThreads, type EngineCapabilities, type EngineProfileId, type EngineProfile } from '../engine/profiles'

type DownloadProps = {
  capabilities: EngineCapabilities
  active: EngineProfileId
  onSelect: (id: EngineProfileId) => void
}

function Download({ profile, offline, revision, onChange, capabilities, active, onSelect }: DownloadProps & {
  profile: EngineProfile; offline: boolean; revision: number; onChange: () => void
}) {
  const supported = !profile.requiresIsolation || canRunThreads(capabilities)
  const [checking, setChecking] = useState(true)
  const [ready, setReady] = useState(false)
  const [size, setSize] = useState<number | null>(null)
  const [progress, setProgress] = useState<number | null>(null)
  const [message, setMessage] = useState('')
  const request = useRef<AbortController | null>(null)
  useEffect(() => {
    let live = true
    Promise.all([installed(profile), installSize(profile)]).then(([value, bytes]) => {
      if (live) { setReady(value); setSize(bytes) }
    }).catch(() => {
      if (live) setMessage('Offline storage is unavailable in this browser.')
    }).finally(() => { if (live) setChecking(false) })
    return () => { live = false }
    // `revision`: installing or removing one Full engine changes what the other costs.
  }, [profile, revision])
  useEffect(() => () => { request.current?.abort() }, [])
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
      onChange()
      setMessage(ready ? 'Removed.' : 'Verified and available offline.')
    } catch (error) {
      setMessage(controller.signal.aborted ? 'Cancelled.' : error instanceof Error ? error.message : 'Storage failed.')
    } finally {
      setProgress(null)
      request.current = null
    }
  }

  const label = profile.requiresIsolation ? 'Full Multi' : 'Full Single'
  const busy = progress !== null
  return <div className="engine-download">
    <strong>{label}</strong>
    <span>{ready ? active === profile.id ? 'In use · Saved offline' : 'Saved offline' : checking ? 'Checking…' : size === null || size > 2e6 ? '99 MB' : 'Under 1 MB more'}</span>
    {!supported && <p>Multiple threads are unavailable here. Choose Full Single on this browser.</p>}
    {busy && !ready && <progress aria-label={label + ' download'} max={100} value={progress} />}
    <div className="runtime-actions">
      {ready && supported && active !== profile.id &&
        <button type="button" disabled={busy} onClick={() => onSelect(profile.id)}>Use {label}</button>}
      <button type="button" disabled={checking || (ready ? busy : (offline || !supported) && !busy)}
        onClick={() => request.current ? request.current.abort() : void update()}>
        {busy ? ready ? 'Removing…' : `Cancel ${label} · ${progress}%` : ready ? `Remove ${label}` : `Install ${label}`}
      </button>
    </div>
    <p role="status">{message}</p>
  </div>
}

export function EngineDownloads(props: DownloadProps) {
  const preferences = useEnginePreferences()
  const [revision, setRevision] = useState(0)
  if (nativeRuntime) {
    const count = nativeRuntime.tables.match(/Found (\d+) WDL and (\d+) DTZ/)
    return <details>
      <summary><IconBooks aria-hidden="true"/><span>Local tablebases</span>
        {count && <small>{count[1]} WDL</small>}
      </summary>
      <p>{nativeRuntime.tables}</p>
      <p>WDL gives the result with perfect play. DTZ measures the distance to a capture or pawn move. The largest piece count shown does not guarantee every ending is covered.</p>
      <p>Run <code>npm run native:tables</code> from the app folder to install or verify extra tables, then restart.</p>
      <p>Launcher limits · {nativeRuntime.threads} threads · {nativeRuntime.hash} MB hash. {nativeRuntime.eco ? 'Restart without --eco to restore standard limits.' : 'Start with --eco to limit CPU and memory.'}</p>
      <p>Network · nn-{nativeRuntime.network.slice(0,12)}</p>
      <a href={'https://github.com/official-stockfish/Stockfish/tree/' + nativeRuntime.commit} target="_blank" rel="noreferrer">Stockfish source · {nativeRuntime.commit.slice(0, 8)} ↗</a>
    </details>
  }
  return <details>
    <summary><IconDownload aria-hidden="true"/><span>Offline engines and tables</span></summary>
    <p>Lite comes with the app. Save a Full engine here, then use it for analysis. Stay in Engine Lab until verification finishes.</p>
    {preferences.privateMode && <p role="status">Downloads paused. Turn off Local only in Settings → Engine and privacy to install a new engine.</p>}
    {engineProfiles.filter(profile => profile.strength === 'full').map(profile =>
      <Download key={profile.id} profile={profile} offline={preferences.privateMode} revision={revision} onChange={() => setRevision(value => value + 1)} {...props} />)}
    <OptionalDownload label="Endgame tables" bytes={OFFLINE_TABLES_BYTES} offline={preferences.privateMode}
      help="The exact result of every ending with four pieces or fewer, without a connection."
      installed={tablesInstalled} install={installTables} remove={removeTables} />
    <HumanModelCard choice="both" />
    <p>Removing files keeps the current search running. Both Full engines share one 98 MB network. Every file is verified with SHA-256.</p>
    <p>Stockfish.js {build.version} · Lite {build.liteNet} · Full {build.fullNet}</p>
    <a href={import.meta.env.BASE_URL + 'engine/source.txt'} target="_blank" rel="noreferrer">Engine source</a>
    {' · '}<a href={import.meta.env.BASE_URL + 'engine/Copying.txt'} target="_blank" rel="noreferrer">GPLv3</a>
  </details>
}

export function EnginePreferences() {
  const prefs = useEnginePreferences()
  const [failed, setFailed] = useState(false)
  const id = useId()
  const choices = nativeRuntime ? [
    ['ponder', prefs.ponder, 'Think during my turn at Maximum', 'Stockfish predicts your reply. This uses more CPU and battery.'],
  ] as const : [
    ['private', prefs.privateMode, 'Local only', 'Block new online lookups, account requests and engine downloads. Links still open online.'],
    ['full', prefs.fullPlay, 'Full Single for Maximum play', prefs.privateMode
      ? 'Requires Full Single saved in Engine Lab. Lite is the fallback.'
      : 'May download 99 MB. Save Full Single in Engine Lab for offline play.'],
    ['clock', prefs.nativeClock, 'Stockfish clock management at Maximum', 'Let Stockfish divide its time using the game clock and increment.'],
  ] as const
  return <details className="engine-lab-card engine-preferences">
    <summary>{nativeRuntime ? 'Native engine and privacy' : 'Engine and privacy'}</summary>
    {nativeRuntime && <p className="panel-copy small">
      {nativeRuntime.name} · {nativeRuntime.eco ? 'Eco mode' : 'Native'} · Local only. Maximum uses the game clocks.
    </p>}
    {choices.map(([name, checked, label, help]) => <label className="switch-control" key={name}>
      <input type="checkbox" aria-label={label} aria-describedby={id + name} checked={checked} onChange={event => {
        try { prefs.set(name, event.target.checked); setFailed(false) } catch { setFailed(true) }
      }} />
      <span>{label}<small id={id + name}>{help}</small></span>
    </label>)}
    {failed && <p role="alert">Browser storage is unavailable. The change was not saved.</p>}
  </details>
}
