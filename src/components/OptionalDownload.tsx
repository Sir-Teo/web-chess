import { useEffect, useRef, useState } from 'react'

type OptionalDownloadProps = {
  label: string
  bytes: number
  help: string
  /** Local only: nothing new may be downloaded. */
  offline: boolean
  installed: () => Promise<boolean>
  install: (signal: AbortSignal, progress: (percent: number) => void) => Promise<void>
  remove: () => Promise<void>
  onChange?: (installed: boolean) => void
}

/** One optional download: what it is for, its size, and installing or removing it. */
export function OptionalDownload({ label, bytes, help, offline, installed, install, remove, onChange }: OptionalDownloadProps) {
  const [ready, setReady] = useState<boolean | null>(null)
  const [progress, setProgress] = useState<number | null>(null)
  const [message, setMessage] = useState('')
  const request = useRef<AbortController | null>(null)

  useEffect(() => {
    let live = true
    installed().then(value => { if (live) setReady(value) }, () => {
      if (live) setMessage('Offline storage is unavailable in this browser.')
    })
    return () => { live = false }
  }, [installed])
  useEffect(() => () => { request.current?.abort() }, [])
  useEffect(() => { if (offline) request.current?.abort() }, [offline])

  async function change() {
    const controller = new AbortController()
    request.current = controller
    setProgress(0)
    setMessage('')
    try {
      if (ready) await remove()
      else await install(controller.signal, setProgress)
      setReady(!ready)
      onChange?.(!ready)
      setMessage(ready ? 'Removed.' : 'Verified and available offline.')
    } catch (error) {
      setMessage(controller.signal.aborted ? 'Cancelled.' : error instanceof Error ? error.message : 'Storage failed.')
    } finally {
      setProgress(null)
      request.current = null
    }
  }

  const busy = progress !== null
  const name = label.toLowerCase()
  return <div className="engine-download">
    <strong>{label}</strong>
    <span>{ready ? 'Saved offline' : ready === null && !message ? 'Checking…' : `${(bytes / 1e6).toFixed(1)} MB`}</span>
    <p>{help}</p>
    {busy && !ready && <progress aria-label={`${label} download`} max={100} value={progress} />}
    <div className="runtime-actions">
      <button type="button" disabled={ready === null || (ready ? busy : offline && !busy)}
        onClick={() => request.current ? request.current.abort() : void change()}>
        {busy ? ready ? 'Removing…' : `Cancel ${name} · ${progress}%` : ready ? `Remove ${name}` : `Install ${name}`}
      </button>
    </div>
    <p role="status">{message}</p>
  </div>
}
